#!/usr/bin/env node
/**
 * mousepad · Zero-Dependency Markdown -> Fixed-Quality Interactive HTML Renderer
 *
 * Supports BOTH:
 *   1) Single-file mode:
 *        node tools/render/md-to-html.mjs <input.md> [output.html]
 *   2) Directory multi-page mode (each .md -> independent sibling .html + shared nav.js manifest):
 *        node tools/render/md-to-html.mjs <docs-dir>
 *      - `index.md` -> `index.html` acts strictly as the lightweight entry hub.
 *      - `nav.js` at the root dynamically hydrates the INDEX card, document tree, and breadcrumb.
 *      - Opening any `.html` file standalone outside the folder degrades cleanly to single-doc mode
 *        with zero broken sidebar links or missing-page navigation errors.
 *
 * Features (Zero external dependencies, works offline via file:///):
 *   - Fluid viewport layout + Left grouped navigation & active-doc TOC + Light/Dark toggle
 *   - Click-triggered Floating Code Window (syntax highlighting, full-width line highlight,
 *     dynamic width, drag/pin/resize, outside-click & 4.5s idle auto-close)
 *   - Zoomable / pannable SVG viewer stages with fullscreen Lightbox
 *   - Print-to-PDF stylesheet expanding the document's reference code & glossary appendix
 */
import fs from 'fs';
import path from 'path';
import { buildBookNavScript } from './book-nav-runtime.mjs';

if (!process.argv[2]) {
  console.error('Usage: node tools/render/md-to-html.mjs <input.md | docs-dir> [output.html]');
  process.exit(1);
}

const inputTarget = path.resolve(process.argv[2]);
if (!fs.existsSync(inputTarget)) {
  console.error(`Input path not found: ${inputTarget}`);
  process.exit(1);
}

const isDirMode = fs.statSync(inputTarget).isDirectory();
const rootDir = isDirMode ? inputTarget : path.dirname(inputTarget);

function escHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slugify(s) {
  return String(s)
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

// ---------------------------------------------------------------------------
// Single-pass zero-dependency syntax highlighter (colorblind-safe token classes)
// ---------------------------------------------------------------------------
const LANG_KEYWORDS = {
  python: new Set([
    'def', 'class', 'return', 'if', 'elif', 'else', 'for', 'in', 'while', 'with', 'as',
    'import', 'from', 'try', 'except', 'finally', 'raise', 'assert', 'pass', 'break',
    'continue', 'lambda', 'yield', 'and', 'or', 'not', 'is', 'del', 'global', 'nonlocal',
    'async', 'await', 'None', 'True', 'False', 'self', 'cls'
  ]),
  js: new Set([
    'function', 'const', 'let', 'var', 'return', 'if', 'else', 'for', 'of', 'in', 'while',
    'switch', 'case', 'break', 'continue', 'import', 'export', 'from', 'default', 'class',
    'extends', 'new', 'this', 'super', 'try', 'catch', 'finally', 'throw', 'async', 'await',
    'typeof', 'instanceof', 'null', 'undefined', 'true', 'false'
  ]),
  cpp: new Set([
    'int', 'float', 'double', 'void', 'bool', 'char', 'auto', 'const', 'constexpr', 'static',
    'struct', 'class', 'enum', 'namespace', 'using', 'return', 'if', 'else', 'for', 'while',
    'switch', 'case', 'break', 'continue', 'try', 'catch', 'throw', 'nullptr', 'true', 'false',
    'template', 'typename', 'public', 'private', 'protected', 'virtual', 'override', 'include'
  ]),
  rust: new Set([
    'fn', 'let', 'mut', 'const', 'static', 'struct', 'enum', 'trait', 'impl', 'for', 'in',
    'while', 'loop', 'if', 'else', 'match', 'return', 'break', 'continue', 'use', 'mod',
    'pub', 'crate', 'super', 'self', 'Self', 'as', 'where', 'type', 'ref', 'move', 'async',
    'await', 'unsafe', 'extern', 'dyn', 'true', 'false'
  ]),
  go: new Set([
    'func', 'var', 'const', 'type', 'struct', 'interface', 'map', 'chan', 'package', 'import',
    'return', 'if', 'else', 'for', 'range', 'switch', 'case', 'default', 'break', 'continue',
    'go', 'defer', 'select', 'fallthrough', 'nil', 'true', 'false', 'make', 'new', 'len', 'cap'
  ]),
  java: new Set([
    'class', 'interface', 'enum', 'record', 'extends', 'implements', 'public', 'private', 'protected',
    'static', 'final', 'abstract', 'synchronized', 'volatile', 'void', 'return', 'if', 'else',
    'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'try', 'catch',
    'finally', 'throw', 'throws', 'new', 'this', 'super', 'import', 'package', 'null', 'true', 'false', 'var'
  ]),
  sql: new Set([
    'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'ON', 'AS', 'AND', 'OR',
    'NOT', 'IN', 'IS', 'NULL', 'GROUP', 'BY', 'ORDER', 'HAVING', 'LIMIT', 'OFFSET', 'INSERT', 'INTO',
    'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'TABLE', 'INDEX', 'DROP', 'ALTER', 'WITH', 'CASE',
    'WHEN', 'THEN', 'ELSE', 'END', 'DISTINCT', 'UNION', 'ALL', 'select', 'from', 'where', 'join',
    'on', 'as', 'and', 'or', 'not', 'in', 'is', 'null', 'group', 'by', 'order', 'limit', 'with'
  ]),
  toml: new Set(['true', 'false']),
  json: new Set(['true', 'false', 'null']),
  bash: new Set([
    'if', 'then', 'else', 'fi', 'for', 'do', 'done', 'in', 'export', 'set', 'echo', 'cd',
    'git', 'node', 'pip', 'uv', 'cargo', 'rustc', 'rustup', 'cmake', 'python', 'pytest'
  ])
};

const LANG_TYPES = {
  rust: new Set([
    'i8', 'i16', 'i32', 'i64', 'i128', 'isize',
    'u8', 'u16', 'u32', 'u64', 'u128', 'usize',
    'f32', 'f64', 'bool', 'char', 'str'
  ]),
  go: new Set([
    'int', 'int8', 'int16', 'int32', 'int64', 'uint', 'uint8', 'uint16', 'uint32', 'uint64',
    'uintptr', 'float32', 'float64', 'bool', 'byte', 'rune', 'string', 'error', 'any'
  ]),
  java: new Set(['int', 'long', 'short', 'byte', 'float', 'double', 'boolean', 'char'])
};

const LANG_LABELS = {
  py: 'Python', python: 'Python',
  rs: 'Rust', rust: 'Rust',
  cpp: 'C++', 'c++': 'C++', c: 'C', h: 'C/C++', hpp: 'C++',
  js: 'JavaScript', mjs: 'JavaScript', jsx: 'JSX', javascript: 'JavaScript',
  ts: 'TypeScript', tsx: 'TSX', typescript: 'TypeScript',
  go: 'Go', golang: 'Go', java: 'Java',
  sh: 'Bash', bash: 'Bash', zsh: 'Zsh', shell: 'Shell',
  toml: 'TOML', json: 'JSON', jsonc: 'JSON', yaml: 'YAML', yml: 'YAML',
  xml: 'XML', html: 'HTML', css: 'CSS', sql: 'SQL', md: 'Markdown', markdown: 'Markdown',
  text: 'Text', txt: 'Text'
};

function formatLangLabel(lang) {
  const k = String(lang || 'text').toLowerCase();
  return LANG_LABELS[k] || (lang ? String(lang).toUpperCase() : 'Text');
}

function normLang(lang) {
  const l = String(lang || '').toLowerCase();
  if (l === 'py' || l === 'python') return 'python';
  if (l === 'js' || l === 'mjs' || l === 'ts' || l === 'tsx' || l === 'jsx' || l === 'javascript' || l === 'typescript') return 'js';
  if (l === 'c' || l === 'cpp' || l === 'c++' || l === 'h' || l === 'hpp') return 'cpp';
  if (l === 'rs' || l === 'rust') return 'rust';
  if (l === 'go' || l === 'golang') return 'go';
  if (l === 'java') return 'java';
  if (l === 'sql') return 'sql';
  if (l === 'toml') return 'toml';
  if (l === 'json' || l === 'jsonc') return 'json';
  if (l === 'sh' || l === 'bash' || l === 'zsh' || l === 'shell') return 'bash';
  return l;
}

function highlightLine(line, lang) {
  const nl = normLang(lang);
  const kws = LANG_KEYWORDS[nl];
  if (!kws) return escHtml(line) || ' ';
  const primTypes = LANG_TYPES[nl];

  if (nl === 'rust') {
    const rsRe = new RegExp(
      '(\\/\\/[^\\n]*)|' +
      '(r#*"[^"]*"#*|"(?:\\\\.|[^"\\\\])*"|\'(?:\\\\(?:x[0-9a-fA-F]{2}|u\\{[0-9a-fA-F_]+\\}|.)|[^\'\\\\])\')|' +
      '(#!?\\[[^\\]\\n]*\\]|\'[A-Za-z_][A-Za-z0-9_]*\\b(?!\'))|' +
      '(\\b0x[0-9a-fA-F_]+\\b|\\b\\d[\\d_]*(?:\\.[\\d_]+)?(?:e[+-]?\\d+)?(?:[iu](?:8|16|32|64|128|size)|f(?:32|64))?\\b)|' +
      '(\\b[A-Za-z_][A-Za-z0-9_]*!|\\b[A-Za-z_][A-Za-z0-9_]*\\b(?=\\s*(?:::<[^>]*>)?\\s*\\())|' +
      '(\\b[A-Za-z_][A-Za-z0-9_]*\\b)',
      'g'
    );
    let out = '';
    let last = 0;
    let m;
    while ((m = rsRe.exec(line)) !== null) {
      if (m.index > last) out += escHtml(line.slice(last, m.index));
      const [full, cmt, str, dec, num, fn, id] = m;
      if (cmt) out += `<span class="tok-cmt">${escHtml(cmt)}</span>`;
      else if (str) out += `<span class="tok-str">${escHtml(str)}</span>`;
      else if (dec) out += `<span class="tok-dec">${escHtml(dec)}</span>`;
      else if (num) out += `<span class="tok-num">${escHtml(num)}</span>`;
      else if (fn) {
        out += kws.has(fn) ? `<span class="tok-kw">${escHtml(fn)}</span>` : `<span class="tok-fn">${escHtml(fn)}</span>`;
      } else if (id) {
        if (kws.has(id)) out += `<span class="tok-kw">${escHtml(id)}</span>`;
        else if (primTypes && primTypes.has(id)) out += `<span class="tok-ty">${escHtml(id)}</span>`;
        else if (/^[A-Z][A-Za-z0-9_]*$/.test(id) && !/^[A-Z0-9_]+$/.test(id)) out += `<span class="tok-ty">${escHtml(id)}</span>`;
        else if (/^[A-Z][A-Z0-9_]{2,}$/.test(id)) out += `<span class="tok-cn">${escHtml(id)}</span>`;
        else out += escHtml(id);
      } else {
        out += escHtml(full);
      }
      last = rsRe.lastIndex;
    }
    if (last < line.length) out += escHtml(line.slice(last));
    return out || ' ';
  }

  if (nl === 'toml') {
    const tomlRe = /(#[^\n]*)|("(?:\\.|[^"\\])*"|'[^'\n]*')|(\[[^\]\n]+\])|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_-]*\b)(?=\s*=)|(\b(?:true|false)\b)/g;
    let out = '', last = 0, m;
    while ((m = tomlRe.exec(line)) !== null) {
      if (m.index > last) out += escHtml(line.slice(last, m.index));
      const [full, cmt, str, sec, num, key, boolv] = m;
      if (cmt) out += `<span class="tok-cmt">${escHtml(cmt)}</span>`;
      else if (str) out += `<span class="tok-str">${escHtml(str)}</span>`;
      else if (sec) out += `<span class="tok-ty">${escHtml(sec)}</span>`;
      else if (num) out += `<span class="tok-num">${escHtml(num)}</span>`;
      else if (key || boolv) out += `<span class="tok-kw">${escHtml(full)}</span>`;
      else out += escHtml(full);
      last = tomlRe.lastIndex;
    }
    if (last < line.length) out += escHtml(line.slice(last));
    return out || ' ';
  }

  if (nl === 'json') {
    const jsonRe = /(\/\/[^\n]*)|("(?:\\.|[^"\\])*")(?=\s*:)|("(?:\\.|[^"\\])*")|(-?\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)|(\b(?:true|false|null)\b)/g;
    let out = '', last = 0, m;
    while ((m = jsonRe.exec(line)) !== null) {
      if (m.index > last) out += escHtml(line.slice(last, m.index));
      const [full, cmt, key, str, num, kw] = m;
      if (cmt) out += `<span class="tok-cmt">${escHtml(cmt)}</span>`;
      else if (key) out += `<span class="tok-kw">${escHtml(key)}</span>`;
      else if (str) out += `<span class="tok-str">${escHtml(str)}</span>`;
      else if (num) out += `<span class="tok-num">${escHtml(num)}</span>`;
      else if (kw) out += `<span class="tok-kw">${escHtml(kw)}</span>`;
      else out += escHtml(full);
      last = jsonRe.lastIndex;
    }
    if (last < line.length) out += escHtml(line.slice(last));
    return out || ' ';
  }

  const commentPat = nl === 'python' || nl === 'bash' ? '#[^\\n]*' : (nl === 'sql' ? '--[^\\n]*' : '\\/\\/[^\\n]*');
  const tokenRe = new RegExp(
    `(${commentPat})|` +
    `("""[\\s\\S]*?"""|'''[\\s\\S]*?'''|"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*')|` +
    `(@[A-Za-z_][\\w.]*)|` +
    `(\\b\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?\\b)|` +
    `(\\b[A-Za-z_][A-Za-z0-9_]*\\b)(?=\\s*\\()|` +
    `(\\b[A-Za-z_][A-Za-z0-9_]*\\b)`,
    'g'
  );

  let out = '';
  let last = 0;
  let m;
  while ((m = tokenRe.exec(line)) !== null) {
    if (m.index > last) out += escHtml(line.slice(last, m.index));
    const [full, cmt, str, dec, num, fn, id] = m;
    if (cmt) out += `<span class="tok-cmt">${escHtml(cmt)}</span>`;
    else if (str) out += `<span class="tok-str">${escHtml(str)}</span>`;
    else if (dec) out += `<span class="tok-dec">${escHtml(dec)}</span>`;
    else if (num) out += `<span class="tok-num">${escHtml(num)}</span>`;
    else if (fn) {
      out += kws.has(fn) ? `<span class="tok-kw">${escHtml(fn)}</span>` : `<span class="tok-fn">${escHtml(fn)}</span>`;
    } else if (id) {
      if (kws.has(id)) out += `<span class="tok-kw">${escHtml(id)}</span>`;
      else if (primTypes && primTypes.has(id)) out += `<span class="tok-ty">${escHtml(id)}</span>`;
      else if (/^[A-Z][A-Za-z0-9_]*$/.test(id) && !/^[A-Z0-9_]+$/.test(id)) out += `<span class="tok-ty">${escHtml(id)}</span>`;
      else if (/^[A-Z][A-Z0-9_]{2,}$/.test(id)) out += `<span class="tok-cn">${escHtml(id)}</span>`;
      else out += escHtml(id);
    } else {
      out += escHtml(full);
    }
    last = tokenRe.lastIndex;
  }
  if (last < line.length) out += escHtml(line.slice(last));
  return out || ' ';
}

function highlightCode(code, lang) {
  return String(code).split('\n').map(ln => highlightLine(ln, lang)).join('\n');
}

function renderCodeBlock(code, lang, startLine = 1, highlights = []) {
  const hiSet = new Set(highlights);
  const rows = code.split('\n').map((ln, i) => {
    const lnNum = startLine + i;
    const hi = hiSet.has(lnNum) ? ' is-hi' : '';
    return `<div class="code-line${hi}"><span class="ln">${lnNum}</span><span class="lc">${highlightLine(ln, lang)}</span></div>`;
  }).join('');
  return `<div class="code-block" data-lang="${escHtml(lang)}"><div class="code-inner">${rows}</div></div>`;
}

// ---------------------------------------------------------------------------
// Zero-dependency offline TeX math -> semantic HTML renderer ($...$, $$...$$)
// ---------------------------------------------------------------------------
const TEX_SYMBOLS = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ',
  tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
  Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  top: '⊤', bot: '⊥', cdot: '·', times: '×', odot: '⊙', oplus: '⊕', otimes: '⊗',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', ll: '≪', gg: '≫', neq: '≠', ne: '≠',
  approx: '≈', equiv: '≡', sim: '∼', propto: '∝', infty: '∞',
  in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', supset: '⊃', cup: '∪', cap: '∩',
  to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftarrow: '⇐', leftrightarrow: '↔', mapsto: '↦',
  dots: '…', ldots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱',
  pm: '±', mp: '∓', partial: '∂', nabla: '∇', forall: '∀', exists: '∃', neg: '¬',
  star: '⋆', circ: '∘', bullet: '•', prime: '′', ell: 'ℓ',
  sum: '<span class="m-bigop">∑</span>',
  prod: '<span class="m-bigop">∏</span>',
  int: '<span class="m-bigop">∫</span>'
};
const TEX_OPS = new Set([
  'max', 'min', 'exp', 'log', 'ln', 'sin', 'cos', 'tan', 'arg', 'lim', 'sup', 'inf',
  'det', 'dim', 'ker', 'Pr', 'softmax', 'argmax', 'argmin', 'Var', 'Cov'
]);
const TEX_BB = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', E: '𝔼', P: 'ℙ', F: '𝔽' };
const TEX_SIZE_CMDS = new Set(['left', 'right', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr']);

function readTexGroup(src, start) {
  let i = start;
  while (i < src.length && /\s/.test(src[i])) i++;
  if (i >= src.length) return { content: '', next: i };
  if (src[i] === '{') {
    let depth = 1;
    let j = i + 1;
    while (j < src.length && depth > 0) {
      if (src[j] === '\\' && j + 1 < src.length) { j += 2; continue; }
      if (src[j] === '{') depth++;
      else if (src[j] === '}') depth--;
      j++;
    }
    return { content: src.slice(i + 1, j - 1), next: j };
  }
  if (src[i] === '\\') {
    let j = i + 1;
    if (j < src.length && /[A-Za-z]/.test(src[j])) {
      while (j < src.length && /[A-Za-z]/.test(src[j])) j++;
    } else if (j < src.length) {
      j++;
    }
    return { content: src.slice(i, j), next: j };
  }
  return { content: src[i], next: i + 1 };
}

function parseTex(src) {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }

    if (ch === '\\') {
      let j = i + 1;
      let cmd = '';
      if (j < src.length && /[A-Za-z]/.test(src[j])) {
        while (j < src.length && /[A-Za-z]/.test(src[j])) j++;
        cmd = src.slice(i + 1, j);
      } else if (j < src.length) {
        cmd = src[j];
        j++;
      }
      i = j;

      if (cmd === '!') continue;
      if (cmd === ',' || cmd === ';' || cmd === ':' || cmd === ' ') { out += '<span class="m-sp"></span>'; continue; }
      if (cmd === 'quad') { out += '<span class="m-quad"></span>'; continue; }
      if (cmd === 'qquad') { out += '<span class="m-qquad"></span>'; continue; }
      if (cmd === '\\') { out += '<br/>'; continue; }
      if (cmd === '|') { out += '‖'; continue; }
      if (cmd === '{' || cmd === '}' || cmd === '%' || cmd === '_' || cmd === '&' || cmd === '$') {
        out += escHtml(cmd);
        continue;
      }
      if (TEX_SIZE_CMDS.has(cmd)) {
        while (i < src.length && /\s/.test(src[i])) i++;
        if (i < src.length) {
          if (src[i] === '.') { i++; continue; }
          if (src[i] === '\\') {
            const nxt = src[i + 1] || '';
            if (nxt === '{' || nxt === '}') { out += `<span class="m-delim">${nxt}</span>`; i += 2; continue; }
            if (nxt === '|') { out += '<span class="m-delim">‖</span>'; i += 2; continue; }
          } else {
            out += `<span class="m-delim">${escHtml(src[i])}</span>`;
            i++;
            continue;
          }
        }
        continue;
      }
      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
        const num = readTexGroup(src, i);
        const den = readTexGroup(src, num.next);
        i = den.next;
        out += `<span class="m-frac"><span class="m-num">${parseTex(num.content)}</span><span class="m-den">${parseTex(den.content)}</span></span>`;
        continue;
      }
      if (cmd === 'sqrt') {
        const arg = readTexGroup(src, i);
        i = arg.next;
        out += `<span class="m-sqrt-wrap"><span class="m-rad">√</span><span class="m-sqrt">${parseTex(arg.content)}</span></span>`;
        continue;
      }
      if (cmd === 'underbrace' || cmd === 'overbrace') {
        const body = readTexGroup(src, i);
        i = body.next;
        let label = '';
        while (i < src.length && /\s/.test(src[i])) i++;
        if ((cmd === 'underbrace' && src[i] === '_') || (cmd === 'overbrace' && src[i] === '^')) {
          const lb = readTexGroup(src, i + 1);
          label = parseTex(lb.content);
          i = lb.next;
        }
        out += `<span class="m-under"><span class="m-under-body">${parseTex(body.content)}</span><span class="m-under-brace" aria-hidden="true"></span>${label ? `<span class="m-under-label">${label}</span>` : ''}</span>`;
        continue;
      }
      if (cmd === 'text' || cmd === 'textrm' || cmd === 'mathrm' || cmd === 'operatorname') {
        const arg = readTexGroup(src, i);
        i = arg.next;
        out += `<span class="m-text">${escHtml(arg.content)}</span>`;
        continue;
      }
      if (cmd === 'mathbf' || cmd === 'boldsymbol' || cmd === 'bm') {
        const arg = readTexGroup(src, i);
        i = arg.next;
        out += `<strong class="m-bf">${parseTex(arg.content)}</strong>`;
        continue;
      }
      if (cmd === 'mathbb') {
        const arg = readTexGroup(src, i);
        i = arg.next;
        out += `<span class="m-bb">${escHtml(arg.content.split('').map(c => TEX_BB[c] || c).join(''))}</span>`;
        continue;
      }
      if (cmd === 'hat' || cmd === 'bar' || cmd === 'tilde' || cmd === 'vec') {
        const arg = readTexGroup(src, i);
        i = arg.next;
        const accent = cmd === 'hat' ? '̂' : cmd === 'bar' ? '̄' : cmd === 'tilde' ? '̃' : '⃗';
        out += `${parseTex(arg.content)}${accent}`;
        continue;
      }
      if (TEX_OPS.has(cmd)) { out += `<span class="m-op">${escHtml(cmd)}</span>`; continue; }
      if (TEX_SYMBOLS[cmd]) { out += TEX_SYMBOLS[cmd]; continue; }
      out += `<span class="m-op">${escHtml(cmd)}</span>`;
      continue;
    }

    if (ch === '{') {
      const grp = readTexGroup(src, i);
      i = grp.next;
      out += parseTex(grp.content);
      continue;
    }

    if (ch === '^' || ch === '_') {
      let sup = null, sub = null;
      while (i < src.length) {
        while (i < src.length && /\s/.test(src[i])) i++;
        if (src[i] === '^' && sup === null) {
          const g = readTexGroup(src, i + 1);
          sup = parseTex(g.content);
          i = g.next;
        } else if (src[i] === '_' && sub === null) {
          const g = readTexGroup(src, i + 1);
          sub = parseTex(g.content);
          i = g.next;
        } else {
          break;
        }
      }
      if (sup !== null && sub !== null) {
        out += `<span class="m-scripts"><sup>${sup}</sup><sub>${sub}</sub></span>`;
      } else if (sup !== null) {
        out += `<sup>${sup}</sup>`;
      } else if (sub !== null) {
        out += `<sub>${sub}</sub>`;
      }
      continue;
    }

    if (ch === '\'') { out += '′'; i++; continue; }
    if (ch === '-') { out += '<span class="m-bin">−</span>'; i++; continue; }
    if (ch === '+' || ch === '=' || ch === '<' || ch === '>') {
      out += `<span class="m-bin">${escHtml(ch)}</span>`;
      i++;
      continue;
    }
    if (ch === ',') { out += ',<span class="m-comma"></span>'; i++; continue; }
    if (/[A-Za-z]/.test(ch)) { out += `<var>${ch}</var>`; i++; continue; }
    out += escHtml(ch);
    i++;
  }
  return out;
}

function renderTex(tex, isDisplay = false) {
  const inner = parseTex(tex.trim());
  return isDisplay
    ? `<div class="math-block" role="math">${inner}</div>`
    : `<span class="math-inline">${inner}</span>`;
}

// ---------------------------------------------------------------------------
// 1. Discover Markdown files (single file OR multi-page directory)
// ---------------------------------------------------------------------------
const GROUP_ORDER = ['Overview', 'Architecture', 'Guide', 'Concepts'];
const GROUP_LABELS = {
  '': 'Overview',
  architecture: 'Architecture',
  guide: 'Guide',
  concepts: 'Concepts'
};

function discoverDocs() {
  if (!isDirMode) {
    const htmlPath = path.resolve(process.argv[3] || inputTarget.replace(/\.md$/i, '.html'));
    return [{
      absPath: inputTarget,
      htmlPath,
      relKey: path.basename(inputTarget),
      group: 'Overview'
    }];
  }

  const found = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'figs' || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.md')) {
        const relKey = path.relative(rootDir, full).replace(/\\/g, '/');
        const firstSeg = relKey.includes('/') ? relKey.split('/')[0] : '';
        const group = GROUP_LABELS[firstSeg] || (firstSeg ? firstSeg[0].toUpperCase() + firstSeg.slice(1) : 'Overview');
        found.push({
          absPath: full,
          htmlPath: full.replace(/\.md$/i, '.html'),
          relKey,
          group
        });
      }
    }
  }
  walk(rootDir);

  const indexOrder = new Map();
  const rootIndexPath = path.join(rootDir, 'index.md');
  if (fs.existsSync(rootIndexPath)) {
    const idxRaw = fs.readFileSync(rootIndexPath, 'utf8');
    let order = 0;
    for (const m of idxRaw.matchAll(/\[[^\]]+\]\(([^)#]+\.md)(?:#[^)]*)?\)/gi)) {
      const targetRel = path.relative(rootDir, path.resolve(rootDir, m[1])).replace(/\\/g, '/');
      if (!indexOrder.has(targetRel)) indexOrder.set(targetRel, order++);
    }
  }

  const rankFile = relKey => {
    const base = path.basename(relKey).toLowerCase();
    if (base === 'index.md') return 0;
    if (base === 'overview.md') return 1;
    if (base === 'api-reference.md') return 2;
    return 10;
  };
  found.sort((a, b) => {
    const ga = GROUP_ORDER.indexOf(a.group);
    const gb = GROUP_ORDER.indexOf(b.group);
    const gDiff = (ga === -1 ? 99 : ga) - (gb === -1 ? 99 : gb);
    if (gDiff !== 0) return gDiff;
    const ia = indexOrder.has(a.relKey) ? indexOrder.get(a.relKey) : 9999;
    const ib = indexOrder.has(b.relKey) ? indexOrder.get(b.relKey) : 9999;
    if (ia !== ib) return ia - ib;
    const rDiff = rankFile(a.relKey) - rankFile(b.relKey);
    if (rDiff !== 0) return rDiff;
    return a.relKey.localeCompare(b.relKey);
  });
  return found;
}

const discovered = discoverDocs();
if (!discovered.length) {
  console.error(`No .md files found in ${inputTarget}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 2. Parse each Markdown file independently
// ---------------------------------------------------------------------------
function resolveDocKind(rawKind, relKey) {
  const norm = String(rawKind || '').trim().toLowerCase();
  const byExplicit = [
    [/^(overview|intro|개요|입문)$/, { code: 'overview', label: '개요' }],
    [/^(concept|explanation|원리|개념|이론)$/, { code: 'concept', label: '원리' }],
    [/^(recipe|how-to|howto|tutorial|workshop|guide|레시피|실습|워크숍|가이드)$/, { code: 'recipe', label: '레시피' }],
    [/^(reference|api|ref|레퍼런스|명세)$/, { code: 'reference', label: '레퍼런스' }],
    [/^(analysis|architecture|분석|아키텍처|해부)$/, { code: 'analysis', label: '분석' }]
  ];
  for (const [re, res] of byExplicit) {
    if (re.test(norm)) return res;
  }
  const rel = String(relKey || '').toLowerCase();
  const base = path.basename(rel, '.md');
  if (base === 'index' || base === 'overview') return { code: 'overview', label: '개요' };
  if (/(?:^|-)reference(?:$|-)|api-ref|cheatsheet/.test(base)) return { code: 'reference', label: '레퍼런스' };
  if (rel.startsWith('guide/') || /^(?:recipe|workshop)-/.test(base)) return { code: 'recipe', label: '레시피' };
  if (rel.startsWith('architecture/') || /(?:^|-)analysis(?:$|-)/.test(base)) return { code: 'analysis', label: '분석' };
  if (rel.startsWith('concepts/')) return { code: 'concept', label: '원리' };
  return { code: 'concept', label: '원리' };
}

function parseDocument(entry) {
  const { absPath, htmlPath, relKey, group } = entry;
  const docDir = path.dirname(absPath);
  const rawMdOrig = fs.readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n');
  let rawMd = rawMdOrig;

  // Extract incremental book metadata (parent doc, exploration intent & doc kind) from fixed top header
  let parentRelHtml = null;
  let intent = '';
  let rawKind = '';

  const fmMatch = rawMd.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fmMatch) {
    const fm = fmMatch[1];
    const pm = fm.match(/^parent\s*:\s*['"]?([^'"\n]+)['"]?\s*$/mi);
    if (pm) {
      const target = pm[1].trim().split('#')[0];
      if (target) {
        const absP = path.resolve(docDir, target);
        parentRelHtml = path.relative(rootDir, absP).replace(/\\/g, '/').replace(/\.md$/i, '.html');
      }
    }
    const im = fm.match(/^(?:intent|question|purpose)\s*:\s*['"]?(.+?)['"]?\s*$/mi);
    if (im) intent = im[1].trim();
    const km = fm.match(/^(?:kind|type)\s*:\s*['"]?(.+?)['"]?\s*$/mi);
    if (km) rawKind = km[1].trim();
    rawMd = rawMd.slice(fmMatch[0].length);
  }

  // Scan top fixed metadata header block (lines before first H2 heading)
  const firstH2Idx = rawMd.search(/\n##\s+/);
  const headerSlice = firstH2Idx !== -1 ? rawMd.slice(0, firstH2Idx) : rawMd.slice(0, 1200);
  if (!parentRelHtml) {
    const parentBullet = headerSlice.match(/^-\s*\*\*(?:상위\s*문서|상위\s*장|부모\s*문서|Parent)\*\*\s*:\s*\[[^\]]+\]\(([^)#]+)(?:#[^)]*)?\)/mi);
    if (parentBullet) {
      const target = parentBullet[1].trim();
      if (target && !/^https?:/i.test(target)) {
        const absP = path.resolve(docDir, target);
        parentRelHtml = path.relative(rootDir, absP).replace(/\\/g, '/').replace(/\.md$/i, '.html');
      }
    }
  }
  if (!intent) {
    const intentBullet = headerSlice.match(/^-\s*\*\*(?:탐구\s*의도|탐구\s*질문|탐구\s*분기|목적|문서\s*목적|대상\s*독자|Intent|Purpose|Question)\*\*\s*:\s*(.+)$/mi);
    if (intentBullet) {
      intent = intentBullet[1]
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/`|\*\*|\*/g, '')
        .trim();
    }
  }
  if (!intent) {
    const keyQuestion = rawMd.match(/^>\s*\*\*핵심\s*질문\*\*\s*:\s*(.+)$/mi);
    if (keyQuestion) {
      intent = keyQuestion[1]
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/`|\*\*|\*/g, '')
        .trim();
    }
  }
  if (!rawKind) {
    const kindBullet = headerSlice.match(/^-\s*\*\*(?:문서\s*성격|문서\s*유형|유형|Kind|Type)\*\*\s*:\s*(.+)$/mi);
    if (kindBullet) {
      rawKind = kindBullet[1].replace(/`|\*\*|\*/g, '').trim();
    }
  }
  const docKind = resolveDocKind(rawKind, relKey);

  const refs = {};
  const refOrder = [];
  const terms = {};

  const refRegex = /<a\s+id="(ref-[a-zA-Z0-9_-]+)"><\/a>\s*<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g;
  let rm;
  while ((rm = refRegex.exec(rawMd)) !== null) {
    const [, id, summaryHtml, innerBody] = rm;
    const locMatch = summaryHtml.match(/<code>([^<]+)<\/code>/);
    const fileLoc = locMatch ? locMatch[1].trim() : id;
    const title = summaryHtml.replace(/<[^>]+>/g, '').replace(fileLoc, '').replace(/^\s*[—–-]\s*/, '').trim();

    const fenceMatch = innerBody.match(/```([^\n]*)\n([\s\S]*?)```/);
    let lang = 'text', startLine = 1, highlights = [], code = '';
    if (fenceMatch) {
      const tokens = fenceMatch[1].trim().split(/\s+/);
      lang = tokens[0] || 'text';
      for (const tk of tokens.slice(1)) {
        const [k, v] = tk.split('=');
        if (k === 'start' && v) startLine = parseInt(v, 10) || 1;
        if (k === 'highlight' && v) {
          highlights = v.split(',').flatMap(part => {
            if (part.includes('-')) {
              const [a, b] = part.split('-').map(n => parseInt(n, 10));
              return Array.from({ length: Math.max(0, b - a + 1) }, (_, idx) => a + idx);
            }
            const n = parseInt(part, 10);
            return Number.isFinite(n) ? [n] : [];
          });
        }
      }
      code = fenceMatch[2].replace(/\n$/, '');
    }

    const note = innerBody
      .replace(/```[\s\S]*?```/g, '')
      .replace(/\[↑[^\]]*\]\([^)]+\)/g, '')
      .trim();

    refs[id] = {
      id, fileLoc, title, lang, startLine, highlights, code, note,
      htmlLines: code.split('\n').map(ln => highlightLine(ln, lang)),
      maxCols: Math.max(0, ...code.split('\n').map(ln => ln.length))
    };
    refOrder.push(id);
  }

  const termRegex = /-\s*<a\s+id="(term-[a-zA-Z0-9_-]+)"><\/a>\s*\*\*([^*]+)\*\*\s*:\s*(.+)/g;
  let tm;
  while ((tm = termRegex.exec(rawMd)) !== null) {
    const [, id, term, def] = tm;
    terms[id] = { id, term: term.trim(), def: def.trim() };
  }

  let mainMd = rawMd;
  const refHeadingIdx = rawMd.search(/\n(?:---\s*\n+)?##\s+(?:\d+\.\s*)?(?:참조 코드|용어 정리|Glossary|Reference Code)/i);
  if (refHeadingIdx !== -1 && (refOrder.length > 0 || Object.keys(terms).length > 0)) {
    mainMd = rawMd.slice(0, refHeadingIdx).trim();
  }

  const toc = [];
  let docTitle = path.basename(relKey, '.md');
  let hasDocTitle = false;

  function renderInline(str) {
    const codeSpans = [];
    const mathSpans = [];
    let s = str.replace(/`([^`]+)`/g, (_, c) => {
      const idx = codeSpans.push(c) - 1;
      return `\x00CODE${idx}\x00`;
    });
    s = s.replace(/\\\$/g, '\x00DOLLAR\x00');
    s = s.replace(/\$\$([^$\n]+?)\$\$/g, (_, tex) => {
      const idx = mathSpans.push(renderTex(tex, true)) - 1;
      return `\x00MATH${idx}\x00`;
    });
    s = s.replace(/\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d)/g, (_, tex) => {
      const idx = mathSpans.push(renderTex(tex, false)) - 1;
      return `\x00MATH${idx}\x00`;
    });
    s = escHtml(s);

    s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, rawLabel, target) => {
      const label = rawLabel
        .replace(/\x00CODE(\d+)\x00/g, (__, i) => `<code>${escHtml(codeSpans[Number(i)])}</code>`)
        .replace(/\x00MATH(\d+)\x00/g, (__, i) => mathSpans[Number(i)])
        .replace(/\x00DOLLAR\x00/g, '$');
      if (target.startsWith('#ref-')) {
        const refId = target.slice(1);
        if (refs[refId]) {
          return `<button type="button" class="ref-chip" data-ref="${escHtml(refId)}" aria-label="코드 참조 ${escHtml(refs[refId].fileLoc)}"><span class="ref-dot" aria-hidden="true"></span>${label}</button>`;
        }
      }
      if (target.startsWith('#term-')) {
        const termId = target.slice(1);
        if (terms[termId]) {
          return `<button type="button" class="term-btn" data-term="${escHtml(termId)}">${label}</button>`;
        }
      }
      const isExternal = /^https?:\/\//.test(target);
      let href = target;
      let isCrossDoc = false;
      if (!isExternal && !target.startsWith('#')) {
        const [tPath, tHash = ''] = target.split('#');
        const absTarget = path.resolve(docDir, tPath);
        if (/\.md$/i.test(tPath) && fs.existsSync(absTarget)) {
          href = tPath.replace(/\.md$/i, '.html') + (tHash ? `#${tHash}` : '');
          isCrossDoc = true;
        }
      }
      const ext = isExternal ? ' target="_blank" rel="noopener"' : '';
      const cls = isCrossDoc ? ` class="cross-doc-link" data-doc-href="${escHtml(href)}"` : '';
      return `<a href="${escHtml(href)}"${cls}${ext}>${label}</a>`;
    });

    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/&lt;a\s+id=&quot;([a-zA-Z0-9_-]+)&quot;&gt;&lt;\/a&gt;\s*/gi, '<a id="$1"></a>');
    s = s.replace(/&lt;br\s*\/?&gt;/gi, '<br/>');
    s = s.replace(/\x00CODE(\d+)\x00/g, (_, i) => `<code>${escHtml(codeSpans[Number(i)])}</code>`);
    s = s.replace(/\x00MATH(\d+)\x00/g, (_, i) => mathSpans[Number(i)]);
    s = s.replace(/\x00DOLLAR\x00/g, '$');
    return s;
  }

  for (const t of Object.values(terms)) {
    t.defHtml = renderInline(t.def);
  }

  function parseBody(mdText) {
    const lines = mdText.split('\n');
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim() || /^<a\s+id="[^"]+"><\/a>\s*$/.test(line.trim())) { i++; continue; }
      if (/^---+\s*$/.test(line.trim())) { out.push('<hr class="section-rule"/>'); i++; continue; }

      if (/^<details(?:\s+open)?>\s*$/i.test(line.trim())) {
        const isOpen = /\bopen\b/i.test(line.trim());
        const buf = [];
        i++;
        while (i < lines.length && !/^<\/details>\s*$/i.test(lines[i].trim())) {
          buf.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++;
        const rawInner = buf.join('\n').trim();
        let summaryText = '심화 보기';
        let bodyText = rawInner;
        const sm = rawInner.match(/^<summary>([\s\S]*?)<\/summary>([\s\S]*)$/i);
        if (sm) {
          summaryText = sm[1].replace(/<\/?strong>/gi, '').trim();
          bodyText = sm[2].trim();
        }
        out.push(
          `<details class="deep-dive"${isOpen ? ' open' : ''}>` +
            `<summary class="deep-dive-sum"><span class="dd-caret" aria-hidden="true"></span><span>${renderInline(summaryText)}</span></summary>` +
            `<div class="deep-dive-body">${parseBody(bodyText)}</div>` +
          `</details>`
        );
        continue;
      }

      if (line.trim().startsWith('$$')) {
        const trimmed = line.trim();
        if (trimmed.length > 4 && trimmed.endsWith('$$')) {
          out.push(renderTex(trimmed.slice(2, -2), true));
          i++;
          continue;
        }
        const buf = [];
        const firstRest = trimmed.slice(2).trim();
        if (firstRest) buf.push(firstRest);
        i++;
        while (i < lines.length && !lines[i].trim().endsWith('$$')) {
          buf.push(lines[i]);
          i++;
        }
        if (i < lines.length) {
          const endRest = lines[i].trim().slice(0, -2).trim();
          if (endRest) buf.push(endRest);
          i++;
        }
        out.push(renderTex(buf.join('\n'), true));
        continue;
      }

      if (line.trim().startsWith('```')) {
        const lang = line.trim().slice(3).trim().split(/\s+/)[0] || 'text';
        const buf = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) { buf.push(lines[i]); i++; }
        i++;
        const rawCode = buf.join('\n');
        const langLabel = formatLangLabel(lang);
        out.push(
          `<div class="code-card" data-lang="${escHtml(lang)}">` +
            `<div class="code-card-head">` +
              `<span class="code-lang">${escHtml(langLabel)}</span>` +
              `<button type="button" class="code-copy-btn" aria-label="코드 복사">복사</button>` +
            `</div>` +
            `<pre class="prose-code" data-lang="${escHtml(lang)}"><code>${highlightCode(rawCode, lang)}</code></pre>` +
          `</div>`
        );
        continue;
      }

      const hm = line.match(/^(#{1,6})\s+(.+)$/);
      if (hm) {
        const level = hm[1].length;
        const rawText = hm[2].trim();
        const plain = rawText.replace(/`|\*\*|\*/g, '');
        const secId = slugify(plain);
        if (level === 1) {
          if (!hasDocTitle) { docTitle = plain; hasDocTitle = true; }
          out.push(`<h1 id="${escHtml(secId)}">${renderInline(rawText)}</h1>`);
        } else {
          if (level === 2 || level === 3) toc.push({ id: secId, text: plain, level });
          out.push(`<h${level} id="${escHtml(secId)}">${renderInline(rawText)}</h${level}>`);
        }
        i++;
        continue;
      }

      if (line.trim().startsWith('>')) {
        const q = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) { q.push(lines[i].replace(/^>\s?/, '')); i++; }
        let qText = q.join(' ').trim();
        let calloutCls = 'callout';
        if (/^\[!(WARNING|CAUTION)\]/i.test(qText) || /^\*\*(주의|경고|함정|위험)/.test(qText)) {
          calloutCls = 'callout is-warn';
          qText = qText.replace(/^\[!(WARNING|CAUTION)\]\s*/i, '');
        } else if (/^\[!(TIP|IMPORTANT)\]/i.test(qText) || /^\*\*(팁|핵심|원칙|요약|포인트|관전\s*포인트)/.test(qText)) {
          calloutCls = 'callout is-tip';
          qText = qText.replace(/^\[!(TIP|IMPORTANT)\]\s*/i, '');
        } else if (/^\[!NOTE\]/i.test(qText) || /^\*\*(참고|사례|워크숍|관점|배경)/.test(qText)) {
          calloutCls = 'callout is-note';
          qText = qText.replace(/^\[!NOTE\]\s*/i, '');
        }
        out.push(`<blockquote class="${calloutCls}">${renderInline(qText)}</blockquote>`);
        continue;
      }

      const imgM = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (imgM) {
        const [, alt, src] = imgM;
        const absImg = path.resolve(docDir, src);
        const mediaHtml = src.endsWith('.svg') && fs.existsSync(absImg)
          ? fs.readFileSync(absImg, 'utf8')
          : `<img src="${escHtml(src)}" alt="${escHtml(alt)}"/>`;
        out.push(
          `<figure class="svg-stage" data-zoom-stage>` +
            `<div class="stage-bar">` +
              `<span class="stage-caption">${escHtml(alt)}</span>` +
              `<div class="stage-tools">` +
                `<button type="button" class="mini-btn icon-btn" data-zoom="out" title="축소">−</button>` +
                `<span class="zoom-readout" data-zoom-label>100%</span>` +
                `<button type="button" class="mini-btn icon-btn" data-zoom="in" title="확대">+</button>` +
                `<button type="button" class="mini-btn" data-zoom="reset" title="원래 크기 (더블클릭)">맞춤</button>` +
                `<button type="button" class="mini-btn" data-zoom="full" title="전체 화면 확대 보기">전체 화면</button>` +
              `</div>` +
            `</div>` +
            `<div class="stage-viewport" data-zoom-vp><div class="stage-canvas" data-zoom-canvas>${mediaHtml}</div></div>` +
          `</figure>`
        );
        i++;
        continue;
      }

      if (line.trim().startsWith('|') && i + 1 < lines.length && /^\|\s*:?-+:?\s*\|/.test(lines[i + 1].trim())) {
        const parseRow = r => {
          const inner = r.trim().replace(/^\||\|$/g, '');
          const cells = [];
          let cur = '', inTick = false, inMath = false;
          for (let k = 0; k < inner.length; k++) {
            const ch = inner[k];
            if (ch === '\\' && k + 1 < inner.length) {
              if (inner[k + 1] === '|') { cur += '|'; k++; continue; }
              cur += ch + inner[k + 1]; k++; continue;
            }
            if (ch === '`' && !inMath) { inTick = !inTick; cur += ch; continue; }
            if (ch === '$' && !inTick) { inMath = !inMath; cur += ch; continue; }
            if (ch === '|' && !inTick && !inMath) { cells.push(cur.trim()); cur = ''; continue; }
            cur += ch;
          }
          cells.push(cur.trim());
          return cells;
        };
        const headers = parseRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) { rows.push(parseRow(lines[i])); i++; }
        const lastHeader = headers[headers.length - 1] || '';
        if (headers.length >= 2 && rows.length >= 1 && /(프롬프트|prompt)/i.test(lastHeader)) {
          const singleCls = rows.length === 1 ? ' is-single' : '';
          const cards = rows.map(r => {
            const rawTitle = (r[0] || '').trim().replace(/^\*\*([\s\S]+)\*\*$/, '$1');
            const rawPrompt = (r[headers.length - 1] || '').trim();
            const cleanPrompt = rawPrompt
              .replace(/^`([\s\S]+)`$/, '$1')
              .replace(/^["“']([\s\S]+)["”']$/, '$1')
              .replace(/\*\*([^*]+)\*\*/g, '$1')
              .replace(/`([^`]+)`/g, '$1')
              .trim();
            const fieldsHtml = headers.slice(1, -1).map((h, idx) => {
              const val = (r[idx + 1] || '').trim();
              if (!val) return '';
              return `<div class="pc-field"><div class="pc-label">${escHtml(h)}</div><div class="pc-val">${renderInline(val)}</div></div>`;
            }).filter(Boolean).join('');
            return (
              `<div class="prompt-card" role="button" tabindex="0" data-prompt="${escHtml(cleanPrompt)}" title="클릭하여 요청 프롬프트 복사">` +
                `<div class="pc-head"><div class="pc-title">${renderInline(rawTitle)}</div><span class="pc-copy-pill">프롬프트 복사</span></div>` +
                (fieldsHtml ? `<div class="pc-fields">${fieldsHtml}</div>` : '') +
                `<div class="pc-prompt"><span class="pc-prompt-mark" aria-hidden="true">›</span><span class="pc-prompt-text">${escHtml(cleanPrompt)}</span></div>` +
              `</div>`
            );
          }).join('\n');
          out.push(`<div class="prompt-grid${singleCls}">${cards}</div>`);
        } else {
          const thead = `<thead><tr>${headers.map(h => `<th>${renderInline(h)}</th>`).join('')}</tr></thead>`;
          const tbody = `<tbody>${rows.map(r => `<tr>${r.map(c => `<td>${renderInline(c)}</td>`).join('')}</tr>`).join('')}</tbody>`;
          out.push(`<div class="table-wrap"><table>${thead}${tbody}</table></div>`);
        }
        continue;
      }

      if (/^-\s+/.test(line.trim())) {
        const items = [];
        while (i < lines.length && /^-\s+/.test(lines[i].trim())) { items.push(lines[i].trim().replace(/^-\s+/, '')); i++; }
        const paramRe = /^\*\*(`[^`]+`(?:\s*[·,]\s*`[^`]+`)*)\*\*\s+\*\((.+?)\)\*\s*(?:—|--|–|:)\s+([\s\S]+)$/;
        const parsedParams = items.map(it => it.match(paramRe));
        if (parsedParams.every(Boolean)) {
          const singleCls = parsedParams.length < 3 ? ' is-single' : '';
          const splitMetaParts = raw => {
            const parts = [];
            let cur = '', inTick = false;
            for (let k = 0; k < raw.length; k++) {
              const ch = raw[k];
              if (ch === '`') { inTick = !inTick; cur += ch; continue; }
              if (!inTick && ch === '·') {
                if (cur.trim()) parts.push(cur.trim());
                cur = '';
                continue;
              }
              cur += ch;
            }
            if (cur.trim()) parts.push(cur.trim());
            return parts;
          };
          const splitFnArgs = rawArgs => {
            const parts = [];
            let cur = '', depth = 0;
            for (let k = 0; k < rawArgs.length; k++) {
              const ch = rawArgs[k];
              if (ch === '<' || ch === '(' || ch === '[') depth++;
              else if (ch === '>' || ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
              if (ch === ',' && depth === 0) {
                if (cur.trim()) parts.push(cur.trim());
                cur = '';
                continue;
              }
              cur += ch;
            }
            if (cur.trim()) parts.push(cur.trim());
            return parts;
          };
          const renderOneFnArg = arg => {
            // Split optional default value outside <>/()
            let eqIdx = -1, d = 0;
            for (let k = 0; k < arg.length; k++) {
              const ch = arg[k];
              if (ch === '<' || ch === '(' || ch === '[') d++;
              else if (ch === '>' || ch === ')' || ch === ']') d = Math.max(0, d - 1);
              if (ch === '=' && d === 0) { eqIdx = k; break; }
            }
            const lhs = (eqIdx === -1 ? arg : arg.slice(0, eqIdx)).trim();
            const defPart = eqIdx === -1 ? '' : arg.slice(eqIdx).trim();
            const defHtml = defPart ? `<span class="pa-def"> ${escHtml(defPart)}</span>` : '';
            const longCls = lhs.length > 36 ? ' is-long' : '';

            // Function-pointer parameter e.g. void (*handler)(const std::string &msg)
            const fp = lhs.match(/^([\s\S]*?\(\*)([A-Za-z_]\w*)(\)[\s\S]*)$/);
            if (fp) {
              return `<span class="pa-pair${longCls}"><span class="pa-type">${escHtml(fp[1])}</span><span class="pa-var">${escHtml(fp[2])}</span><span class="pa-type">${escHtml(fp[3])}</span></span>${defHtml}`;
            }
            // Typed parameter e.g. const std::string &name | level::level_enum log_level | int x
            const tp = lhs.match(/^([\s\S]+?[\s*&>])([A-Za-z_]\w*)$/);
            if (tp) {
              return `<span class="pa-pair${longCls}"><span class="pa-type">${escHtml(tp[1])}</span><span class="pa-var">${escHtml(tp[2])}</span></span>${defHtml}`;
            }
            // Untyped parameter (e.g. Python/JS arg)
            return `<span class="pa-pair${longCls}"><span class="pa-var">${escHtml(lhs)}</span></span>${defHtml}`;
          };
          const buildFnArgsBlock = parts => {
            const collapse = parts.length >= 3;
            const visibleCount = collapse ? 2 : parts.length;
            const chunks = parts.map((arg, idx) => {
              const openP = idx === 0 ? '<span class="pa-punct">(</span>' : '';
              const comma = idx < parts.length - 1 ? '<span class="pa-punct">,</span>' : '';
              const closeP = idx === parts.length - 1 ? '<span class="pa-punct">)</span>' : '';
              const extraCls = idx >= visibleCount ? ' is-extra' : '';
              return `<span class="pa-arg${extraCls}">${openP}${renderOneFnArg(arg)}${comma}${closeP}</span>`;
            });
            if (collapse) {
              const hidden = parts.length - visibleCount;
              chunks.splice(
                visibleCount,
                0,
                `<span class="pa-more-wrap"><button type="button" class="pa-more" title="클릭하여 전체 인자 펼치기 (호버로 원본 선언부 보기)">+${hidden}개 인자</button><span class="pa-punct">)</span></span>`
              );
            }
            return `<div class="param-args${collapse ? ' is-collapsible' : ''}">${chunks.join(' ')}</div>`;
          };
          const buildDeclText = (retStr, fnName, rawArgs, parts) => {
            const prefix = (retStr ? `${retStr} ` : '') + fnName;
            const single = `${prefix}(${rawArgs})`;
            if (parts.length >= 3 || (parts.length >= 2 && single.length > 68)) {
              return `${prefix}(\n${parts.map(p => `    ${p}`).join(',\n')}\n)`;
            }
            return single;
          };

          const rows = parsedParams.map(m => {
            const rawNames = [...m[1].matchAll(/`([^`]+)`/g)].map(x => x[1]);
            const fnMatch = rawNames.length === 1 ? rawNames[0].match(/^([A-Za-z_][\w:<>~]*(?:\.[A-Za-z_][\w:<>~]*)*)\(([\s\S]*)\)$/) : null;
            const metaParts = splitMetaParts(m[2].trim());

            let retPrefixHtml = '';
            let cleanRetStr = '';
            const otherBadges = [];
            for (const part of metaParts) {
              const plainPart = part.replace(/`/g, '').trim();
              if (/^(->|→)/.test(plainPart)) {
                cleanRetStr = plainPart.replace(/^(->|→)\s*/, '');
                if (fnMatch) {
                  retPrefixHtml = `<code class="param-ret-prefix" title="반환 타입">${escHtml(cleanRetStr)}</code>`;
                } else {
                  otherBadges.push(`<span class="param-badge is-ret">${renderInline(part.replace(/->/, '→'))}</span>`);
                }
              } else if (/^(필수($|[\s,·])|required\b)/i.test(plainPart)) {
                otherBadges.push(`<span class="param-badge is-req">${renderInline(part)}</span>`);
              } else if (!/^(기본|default|인자\s*없음|no\s*args)/i.test(plainPart) && /^`/.test(part) && /`$/.test(part)) {
                otherBadges.push(`<span class="param-badge is-type">${renderInline(part)}</span>`);
              } else {
                otherBadges.push(`<span class="param-badge is-def">${renderInline(part)}</span>`);
              }
            }

            const descHtml = renderInline(m[3].trim());
            if (fnMatch) {
              const fnName = fnMatch[1];
              const fnArgs = fnMatch[2].trim();
              const argParts = fnArgs ? splitFnArgs(fnArgs) : [];
              const emptyParens = fnArgs ? '' : '<span class="param-empty-parens">()</span>';
              const argsBlock = argParts.length ? buildFnArgsBlock(argParts) : '';
              const fnMetaRow = otherBadges.length ? `<div class="param-submeta">${otherBadges.join('')}</div>` : '';
              const fullDecl = buildDeclText(cleanRetStr, fnName, fnArgs, argParts);
              const declAttr = escHtml(fullDecl).replace(/\n/g, '&#10;');
              return `<div class="param-item is-fn" data-decl="${declAttr}"><div class="param-head">${retPrefixHtml}<code class="param-name">${escHtml(fnName)}${emptyParens}</code></div>${argsBlock}${fnMetaRow}<div class="param-desc">${descHtml}</div></div>`;
            }
            const namesHtml = rawNames.map(n => `<code class="param-name">${escHtml(n)}</code>`).join('<span class="param-sep">·</span>');
            return `<div class="param-item"><div class="param-head">${namesHtml}${otherBadges.join('')}</div><div class="param-desc">${descHtml}</div></div>`;
          }).join('\n');
          out.push(`<div class="param-list${singleCls}">${rows}</div>`);
        } else {
          out.push(`<ul>${items.map(it => `<li>${renderInline(it)}</li>`).join('')}</ul>`);
        }
        continue;
      }

      if (/^\d+\.\s+/.test(line.trim())) {
        const items = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) { items.push(lines[i].trim().replace(/^\d+\.\s+/, '')); i++; }
        out.push(`<ol>${items.map(it => `<li>${renderInline(it)}</li>`).join('')}</ol>`);
        continue;
      }

      const p = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|>|---|```|\$\$|\||-\s|\d+\.\s|!\[|<a\s|<details\b|<\/details>)/i.test(lines[i].trim())) {
        p.push(lines[i].trim());
        i++;
      }
      if (p.length) out.push(`<p>${renderInline(p.join(' '))}</p>`);
    }
    return out.join('\n');
  }

  const mainHtml = parseBody(mainMd);

  const printRefsHtml = Object.values(refs).map(r =>
    `<section class="print-ref-item">
      <h4><code>${escHtml(r.fileLoc)}</code> — ${escHtml(r.title)}</h4>
      ${renderCodeBlock(r.code, r.lang, r.startLine, r.highlights)}
      ${r.note ? `<p class="ref-note">${renderInline(r.note)}</p>` : ''}
    </section>`
  ).join('\n');

  const printTermsHtml = Object.values(terms)
    .map(t => `<li><strong>${escHtml(t.term)}</strong>: ${renderInline(t.def)}</li>`)
    .join('\n');

  const appendixHtml = (printRefsHtml || printTermsHtml)
    ? `<section class="print-appendix">
        ${printRefsHtml ? `<h2>참조 코드 부록</h2>${printRefsHtml}` : ''}
        ${printTermsHtml ? `<h2>용어 정리</h2><ul>${printTermsHtml}</ul>` : ''}
      </section>`
    : '';

  return { absPath, htmlPath, relKey, group, title: docTitle, parentRelHtml, intent, kind: docKind, rawMd: rawMdOrig, toc, mainHtml, appendixHtml, refs, refOrder, terms };
}

const docs = discovered.map(parseDocument).map(d => {
  const relHtml = d.relKey.replace(/\.md$/i, '.html');
  const depth = relHtml.split('/').length - 1;
  const rootPrefix = depth === 0 ? './' : '../'.repeat(depth);
  return { ...d, relHtml, rootPrefix };
});
const multiPage = docs.length > 1;
const indexDoc = multiPage ? (docs.find(d => d.relKey.toLowerCase() === 'index.md') || null) : null;
const safeJson = obj => JSON.stringify(obj).replace(/</g, '\\u003c');

// ---------------------------------------------------------------------------
// 3. Emit shared nav.js manifest + independent HTML files (graceful standalone)
// ---------------------------------------------------------------------------
function hashBookId(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function buildNavManifest() {
  const nodeMap = new Map();
  const nodes = docs.map(d => {
    const n = {
      id: d.relHtml,
      relHtml: d.relHtml,
      relMd: d.relKey,
      title: d.title,
      group: d.group,
      kind: d.kind ? d.kind.code : 'concept',
      kindLabel: d.kind ? d.kind.label : '원리',
      parentId: null,
      intent: d.intent || '',
      children: [],
      num: '',
      depth: 0,
      descendantCount: 0
    };
    nodeMap.set(n.id, n);
    return n;
  });

  // Resolve explicit parent links (preventing self-loops and cycles)
  let explicitLinks = 0;
  for (const d of docs) {
    if (!d.parentRelHtml) continue;
    const child = nodeMap.get(d.relHtml);
    const parent = nodeMap.get(d.parentRelHtml);
    if (!child || !parent || child.id === parent.id) continue;
    // Cycle check: ensure child is not an ancestor of parent
    let cur = parent;
    let cyclic = false;
    while (cur) {
      if (cur.id === child.id) { cyclic = true; break; }
      cur = cur.parentId ? nodeMap.get(cur.parentId) : null;
    }
    if (!cyclic) {
      child.parentId = parent.id;
      explicitLinks++;
    }
  }

  // Backward-compatible auto-rooting when no explicit parent headers exist
  if (explicitLinks === 0 && nodes.length > 1) {
    const autoRoot =
      (indexDoc && nodeMap.get(indexDoc.relHtml)) ||
      nodes.find(n => n.relMd.toLowerCase() === 'overview.md') ||
      nodes[0];
    for (const n of nodes) {
      if (n.id !== autoRoot.id) n.parentId = autoRoot.id;
    }
  }

  // Build children adjacency lists
  for (const n of nodes) {
    if (n.parentId && nodeMap.has(n.parentId)) {
      nodeMap.get(n.parentId).children.push(n.id);
    }
  }

  // Identify roots (prioritizing index.md / overview.md first)
  const roots = nodes.filter(n => !n.parentId);
  roots.sort((a, b) => {
    const score = r => {
      const m = r.relMd.toLowerCase();
      if (m === 'index.md') return 0;
      if (m === 'overview.md') return 1;
      return 2;
    };
    return score(a) - score(b);
  });

  // Assign hierarchical chapter numbers, depths, descendant counts, and DFS linear reading order
  const linearOrder = [];
  let maxDepth = 0;
  function walkTree(node, numStr, depth) {
    node.num = numStr;
    node.depth = depth;
    if (depth > maxDepth) maxDepth = depth;
    linearOrder.push(node.id);
    let totalDesc = 0;
    node.children.forEach((cid, idx) => {
      const ch = nodeMap.get(cid);
      if (!ch) return;
      totalDesc += 1 + walkTree(ch, `${numStr}.${idx + 1}`, depth + 1);
    });
    node.descendantCount = totalDesc;
    return totalDesc;
  }
  roots.forEach((r, idx) => walkTree(r, String(idx + 1), 0));

  const rootTitle = roots[0] ? roots[0].title : path.basename(rootDir);
  return {
    bookId: hashBookId(`${path.basename(rootDir)}::${rootTitle}`),
    maxDepth,
    linearOrder,
    nodes
  };
}

function renderHtmlPage(doc) {
  const isIndexPage = Boolean(indexDoc && doc.relKey === indexDoc.relKey);
  const tocHtml = doc.toc.length
    ? doc.toc.map(it => `<a class="toc-link${it.level === 3 ? ' is-sub' : ''}" href="#${escHtml(it.id)}">${escHtml(it.text)}</a>`).join('\n')
    : '';
  const hasRefs = doc.refOrder.length > 0;
  const docMeta = {
    relHtml: doc.relHtml,
    group: doc.group,
    isIndex: isIndexPage,
    rootPrefix: doc.rootPrefix,
    multiPage
  };

  return `<!DOCTYPE html>
<html lang="ko" data-theme="light">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>${escHtml(doc.title)} — mousepad</title>
<style>
  :root {
    --bg: #FFFFFF;
    --bg-soft: #F8FAFC;
    --bg-panel: #FFFFFF;
    --ink: #0F172A;
    --sub: #475569;
    --muted: #64748B;
    --hair: #E2E8F0;
    --border: #CBD5E1;
    --navy: #13294B;
    --blue: #0B6E99;
    --blue-fill: #EDF6FB;
    --teal: #0F766E;
    --teal-fill: #ECF7F5;
    --plum: #5B4B8A;
    --plum-fill: #F3F1FA;
    --orange: #C2590A;
    --orange-fill: #FDF3EA;
    --code-bg: #F8FAFC;
    --code-hi: rgba(0, 114, 178, 0.13);
    --code-hi-edge: #0072B2;
    --tok-kw: #0052A3;
    --tok-fn: #002060;
    --tok-ty: #0E7490;
    --tok-str: #C2410C;
    --tok-num: #B45309;
    --tok-dec: #6D28D9;
    --tok-cn: #9A3412;
    --tok-cmt: #64748B;
    --shadow: 0 18px 42px rgba(15, 23, 42, 0.16), 0 4px 12px rgba(15, 23, 42, 0.08);
    --font-sans: Pretendard, 'Malgun Gothic', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif;
    --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  [data-theme="dark"] {
    --bg: #0B1120;
    --bg-soft: #111827;
    --bg-panel: #0F172A;
    --ink: #F1F5F9;
    --sub: #CBD5E1;
    --muted: #94A3B8;
    --hair: #1E293B;
    --border: #334155;
    --navy: #BFDBFE;
    --blue: #60B7E5;
    --blue-fill: rgba(96, 183, 229, 0.14);
    --teal: #5EEAD4;
    --teal-fill: rgba(94, 234, 212, 0.11);
    --plum: #C4B5FD;
    --plum-fill: rgba(196, 181, 253, 0.12);
    --orange: #F5A623;
    --orange-fill: rgba(245, 166, 35, 0.14);
    --code-bg: #0D1526;
    --code-hi: rgba(86, 180, 233, 0.18);
    --code-hi-edge: #56B4E9;
    --tok-kw: #60A5FA;
    --tok-fn: #93C5FD;
    --tok-ty: #38BDF8;
    --tok-str: #FDBA74;
    --tok-num: #FBBF24;
    --tok-dec: #C4B5FD;
    --tok-cn: #FB923C;
    --tok-cmt: #94A3B8;
    --shadow: 0 20px 48px rgba(0, 0, 0, 0.48), 0 4px 14px rgba(0, 0, 0, 0.3);
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--ink);
    font-family: var(--font-sans);
    font-size: 15.4px;
    line-height: 1.85;
    letter-spacing: -0.008em;
    word-break: keep-all;
    overflow-wrap: break-word;
    -webkit-font-smoothing: antialiased;
  }

  .shell {
    display: grid;
    grid-template-columns: 272px minmax(0, 1fr);
    width: 100%;
    min-height: 100vh;
  }
  .sidebar {
    position: sticky;
    top: 0;
    height: 100vh;
    padding: 20px 15px 18px 16px;
    border-right: 1px solid var(--hair);
    display: flex;
    flex-direction: column;
    gap: 14px;
    overflow-y: auto;
    background: var(--bg);
  }
  .brand { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
  .home-card {
    display: block;
    text-decoration: none;
    padding: 11px 12px;
    border-radius: 9px;
    border: 1px solid var(--border);
    background: var(--bg-soft);
    transition: border-color 0.14s, background 0.14s;
  }
  .home-card:hover { border-color: var(--blue); background: var(--blue-fill); }
  .home-card.active {
    background: var(--blue-fill);
    border-color: var(--blue);
    box-shadow: inset 3px 0 0 var(--navy);
  }
  .home-eyebrow {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    color: var(--blue);
    margin-bottom: 4px;
  }
  .home-icon { font-size: 13px; line-height: 1; }
  .home-pill {
    margin-left: auto;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0;
    padding: 1px 6px;
    border-radius: 999px;
    background: var(--navy);
    color: #FFFFFF;
  }
  [data-theme="dark"] .home-pill { color: #0B1120; }
  .home-back {
    margin-left: auto;
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0;
    color: var(--muted);
    opacity: 0.8;
  }
  .home-card:hover .home-back { color: var(--blue); opacity: 1; }
  .home-title {
    font: 700 13.8px/1.35 var(--font-sans);
    color: var(--ink);
  }
  .home-card.active .home-title { color: var(--navy); }

  .nav-tree-wrap {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 12px;
    border-top: 1px solid var(--hair);
  }
  .nav-section-label, .toc-label {
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
    padding: 0 4px 2px;
  }
  .doc-tree { display: flex; flex-direction: column; gap: 6px; }
  .tree-group { margin: 0; }
  .tree-folder {
    list-style: none;
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 5px 6px;
    border-radius: 6px;
    cursor: pointer;
    user-select: none;
    font: 700 12.2px/1.3 var(--font-sans);
    color: var(--sub);
  }
  .tree-folder::-webkit-details-marker { display: none; }
  .tree-folder:hover { background: var(--bg-soft); color: var(--ink); }
  .tree-folder.has-active { color: var(--navy); }
  .tree-caret {
    width: 0;
    height: 0;
    border-top: 4px solid transparent;
    border-bottom: 4px solid transparent;
    border-left: 5px solid var(--muted);
    transition: transform 0.14s ease;
    flex-shrink: 0;
  }
  .tree-group[open] > .tree-folder .tree-caret { transform: rotate(90deg); border-left-color: var(--blue); }
  .tree-name { flex: 1 1 auto; }
  .tree-count {
    font-size: 10.5px;
    font-weight: 600;
    color: var(--muted);
    background: var(--bg-soft);
    border: 1px solid var(--hair);
    border-radius: 999px;
    padding: 0 6px;
    line-height: 1.55;
  }
  .tree-branch {
    margin: 3px 0 4px 8px;
    padding-left: 11px;
    border-left: 1.5px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .doc-link {
    display: block;
    text-decoration: none;
    font: 500 12.8px/1.38 var(--font-sans);
    color: var(--sub);
    padding: 5px 8px;
    border-radius: 6px;
    border-left: 2px solid transparent;
  }
  .doc-link:hover { background: var(--bg-soft); color: var(--ink); }
  .doc-link.active {
    background: var(--blue-fill);
    color: var(--navy);
    font-weight: 700;
    margin-left: -12.5px;
    padding-left: 18px;
    border-left: 2.5px solid var(--navy);
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
  }

  #handbookTreeSlot:empty, #breadcrumbSlot:empty, #bookFooterSlot:empty { display: none; }
  .toc-wrap {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  #handbookTreeSlot:not(:empty) + .toc-wrap {
    padding-top: 12px;
    border-top: 1px solid var(--hair);
  }
  .toc-nav { display: flex; flex-direction: column; gap: 2px; }
  .toc-link {
    font-size: 12.4px;
    color: var(--sub);
    text-decoration: none;
    padding: 4px 8px;
    border-radius: 6px;
    border-left: 2px solid transparent;
  }
  .toc-link:hover { background: var(--bg-soft); color: var(--ink); }
  .toc-link.is-sub {
    font-size: 11.6px;
    color: var(--muted);
    padding: 3px 8px 3px 18px;
  }
  .toc-link.active { color: var(--navy); border-left-color: var(--blue); background: var(--blue-fill); font-weight: 600; }

  .breadcrumb {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 12.5px;
    color: var(--muted);
    margin-bottom: 10px;
  }
  .bc-home {
    color: var(--blue);
    text-decoration: none;
    font-weight: 600;
  }
  .bc-home:hover { text-decoration: underline; }
  .bc-sep { color: var(--border); }
  .bc-group { font-weight: 600; color: var(--sub); }

  .cross-doc-link.is-detached {
    color: var(--sub);
    text-decoration: none;
    border-bottom: 1px dashed var(--border);
    cursor: help;
  }
  .detached-toast {
    position: fixed;
    left: 50%;
    bottom: 24px;
    transform: translateX(-50%) translateY(10px);
    z-index: 130;
    max-width: min(92vw, 480px);
    background: var(--ink);
    color: var(--bg);
    font: 500 12.8px/1.45 var(--font-sans);
    padding: 10px 16px;
    border-radius: 9px;
    box-shadow: var(--shadow);
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.16s ease, transform 0.16s ease;
  }
  .detached-toast.open { opacity: 1; transform: translateX(-50%) translateY(0); }

  .sidebar-hint {
    font-size: 11.5px;
    line-height: 1.5;
    color: var(--muted);
    padding: 10px;
    border-radius: 7px;
    background: var(--bg-soft);
    border: 1px solid var(--hair);
  }
  .sidebar-actions {
    margin-top: auto;
    padding-top: 12px;
    border-top: 1px solid var(--hair);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .tool-btn {
    appearance: none;
    border: 1px solid var(--border);
    background: var(--bg-soft);
    color: var(--ink);
    font: 500 12.5px/1 var(--font-sans);
    padding: 8px 10px;
    border-radius: 7px;
    cursor: pointer;
    text-align: left;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .tool-btn:hover { border-color: var(--blue); color: var(--blue); }

  .prose {
    padding: 40px clamp(30px, 4vw, 68px) 104px;
    width: 100%;
    max-width: 1460px;
    margin: 0;
  }
  /* Tier 1: Structural Headings (Editorial Rhythm & Tone-Mapped Accents) */
  .prose h1 { font-size: 31px; line-height: 1.3; margin: 0 0 18px; color: var(--navy); letter-spacing: -0.025em; }
  .prose h2 { font-size: 21px; line-height: 1.38; margin: 54px 0 18px; color: var(--navy); letter-spacing: -0.015em; }
  .prose h2::after {
    content: '';
    display: block;
    height: 2px;
    margin-top: 10px;
    border-radius: 2px;
    background: linear-gradient(90deg, var(--blue) 0%, var(--teal) 24%, var(--hair) 62%, transparent 100%);
  }
  .prose h3 { font-size: 16.8px; line-height: 1.42; margin: 34px 0 12px; padding-left: 11px; border-left: 3px solid var(--teal); color: var(--navy); letter-spacing: -0.01em; }
  .prose h2 + h3, .prose h2 + p + h3 { margin-top: 22px; }
  .prose h4 { font-size: 11.8px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; margin: 22px 0 8px; color: var(--muted); }
  .prose h5, .prose h6 { font-size: 13.8px; margin: 16px 0 6px; color: var(--sub); }
  .prose > p, .prose > ul, .prose > ol { max-width: 92ch; }
  .prose p { margin: 0 0 18px; }
  .prose strong { color: var(--ink); font-weight: 700; }
  .prose ul, .prose ol { margin: 0 0 22px; padding-left: 24px; }
  .prose li { margin-bottom: 10px; line-height: 1.82; }
  .prose li::marker { color: var(--teal); font-weight: 600; }
  .prose a { color: var(--blue); text-decoration: none; font-weight: 600; }
  .prose a:hover { text-decoration: underline; }
  .prose hr.section-rule {
    border: 0;
    height: 1px;
    margin: 40px 0;
    background: linear-gradient(90deg, transparent 0%, var(--border) 18%, var(--hair) 82%, transparent 100%);
  }
  .deep-dive {
    margin: 20px 0 24px;
    border: 1px solid var(--hair);
    border-left: 3px solid var(--plum);
    border-radius: 9px;
    background: var(--bg-soft);
    overflow: hidden;
  }
  .deep-dive-sum {
    list-style: none;
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 12px 16px;
    cursor: pointer;
    user-select: none;
    font: 600 13.8px/1.45 var(--font-sans);
    color: var(--navy);
  }
  .deep-dive-sum::-webkit-details-marker { display: none; }
  .deep-dive-sum:hover { background: var(--plum-fill); }
  .dd-caret {
    width: 0;
    height: 0;
    border-top: 4.5px solid transparent;
    border-bottom: 4.5px solid transparent;
    border-left: 6px solid var(--plum);
    transition: transform 0.14s ease;
    flex-shrink: 0;
  }
  .deep-dive[open] > .deep-dive-sum .dd-caret { transform: rotate(90deg); }
  .deep-dive-body {
    padding: 16px 20px 10px;
    border-top: 1px solid var(--hair);
    background: var(--bg);
    font-size: 14.5px;
    line-height: 1.8;
  }

  /* Zero-dependency Offline Math Typography */
  .math-inline, .math-block {
    font-family: 'Cambria Math', 'STIX Two Math', 'Latin Modern Math', Georgia, 'Times New Roman', serif;
    font-style: normal;
  }
  .math-block {
    margin: 16px 0 18px;
    padding: 14px 18px;
    border-radius: 8px;
    background: var(--bg-soft);
    border: 1px solid var(--hair);
    text-align: center;
    font-size: 17px;
    line-height: 1.9;
    overflow-x: auto;
  }
  .math-inline { font-size: 1.03em; }
  .math-inline var, .math-block var { font-style: italic; }
  .m-text, .m-op { font-style: normal; font-family: var(--font-sans); font-size: 0.92em; }
  .m-op { margin-right: 0.14em; }
  .m-bf { font-weight: 700; font-style: normal; }
  .m-bb { font-style: normal; font-weight: 600; }
  .m-bin { margin: 0 0.2em; }
  .m-comma { display: inline-block; width: 0.18em; }
  .m-sp { display: inline-block; width: 0.18em; }
  .m-quad { display: inline-block; width: 1em; }
  .m-qquad { display: inline-block; width: 2em; }
  .m-delim { font-size: 1.15em; vertical-align: -0.04em; }
  .m-bigop { font-size: 1.35em; vertical-align: -0.1em; margin-right: 0.08em; }
  .m-frac {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    vertical-align: middle;
    margin: 0 0.16em;
    line-height: 1.15;
    font-size: 0.92em;
  }
  .m-num { padding: 0 4px 2px; border-bottom: 1.2px solid currentColor; }
  .m-den { padding: 2px 4px 0; }
  .m-sqrt-wrap { display: inline-flex; align-items: baseline; }
  .m-rad { font-size: 1.08em; margin-right: 1px; }
  .m-sqrt { border-top: 1.2px solid currentColor; padding: 1px 2px 0; }
  .m-scripts {
    display: inline-flex;
    flex-direction: column;
    vertical-align: middle;
    line-height: 1;
    margin: 0 0.08em;
    text-align: left;
  }
  .m-scripts sup, .m-scripts sub { position: static; font-size: 0.7em; line-height: 1.08; }
  .m-under {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    vertical-align: top;
    margin: 0 0.12em;
    line-height: 1.2;
  }
  .m-under-brace {
    width: 100%;
    height: 6px;
    border-bottom: 1.5px solid var(--blue);
    border-left: 1.5px solid var(--blue);
    border-right: 1.5px solid var(--blue);
    border-bottom-left-radius: 4px;
    border-bottom-right-radius: 4px;
    margin: 2px 0;
  }
  .m-under-label { font-size: 0.74em; color: var(--blue); }
  /* Tier 4: Soft Inline Code (never overpowers API identifiers or arguments) */
  .prose code {
    font-family: var(--font-mono);
    font-size: 0.85em;
    color: var(--ink);
    background: rgba(148, 163, 184, 0.14);
    border: none;
    padding: 1.5px 5px;
    border-radius: 4px;
  }
  .param-desc code {
    color: var(--sub);
    background: rgba(148, 163, 184, 0.12);
    font-size: 0.88em;
  }
  .prose .code-card {
    margin: 16px 0 20px;
    border: 1px solid var(--border);
    border-radius: 9px;
    overflow: hidden;
    background: var(--code-bg);
  }
  .prose .code-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 6px 12px;
    background: var(--bg-soft);
    border-bottom: 1px solid var(--hair);
  }
  .prose .code-lang {
    font-family: var(--font-mono);
    font-size: 11.2px;
    font-weight: 700;
    color: var(--sub);
    letter-spacing: 0.02em;
  }
  .prose .code-copy-btn {
    appearance: none;
    border: 1px solid var(--border);
    background: var(--bg-panel);
    color: var(--sub);
    font: 600 11.2px/1 var(--font-sans);
    padding: 4px 9px;
    border-radius: 5px;
    cursor: pointer;
    transition: border-color 0.14s, color 0.14s, background 0.14s;
  }
  .prose .code-copy-btn:hover { border-color: var(--blue); color: var(--blue); }
  .prose .code-copy-btn.is-copied,
  .tool-btn.is-copied {
    border-color: var(--teal);
    background: var(--teal-fill);
    color: var(--teal);
  }
  .prose pre.prose-code {
    background: var(--code-bg);
    border: 1px solid var(--hair);
    border-radius: 8px;
    padding: 14px 16px;
    overflow-x: auto;
    margin: 14px 0 18px;
    line-height: 1.55;
  }
  .prose .code-card pre.prose-code {
    border: none;
    border-radius: 0;
    margin: 0;
    padding: 13px 16px;
  }
  .prose pre.prose-code code { background: none; border: none; padding: 0; font-size: 13px; }
  .callout {
    margin: 20px 0 24px;
    padding: 14px 18px;
    border-left: 3.5px solid var(--blue);
    background: var(--blue-fill);
    border-radius: 0 9px 9px 0;
    font-size: 14.3px;
    line-height: 1.78;
    color: var(--ink);
  }
  .callout.is-tip { border-left-color: var(--teal); background: var(--teal-fill); }
  .callout.is-note { border-left-color: var(--plum); background: var(--plum-fill); }
  .callout.is-warn { border-left-color: var(--orange); background: var(--orange-fill); }
  .table-wrap {
    overflow-x: auto;
    margin: 18px 0 28px;
    border: 1px solid var(--hair);
    border-radius: 10px;
    background: var(--bg);
  }
  table { width: 100%; border-collapse: collapse; font-size: 13.8px; line-height: 1.7; }
  th, td { text-align: left; padding: 12px 16px; border-bottom: 1px solid var(--hair); vertical-align: top; }
  th { font-weight: 700; color: var(--navy); background: var(--bg-soft); border-bottom: 1.5px solid var(--border); white-space: nowrap; }
  tbody tr:last-child td { border-bottom: 0; }
  tbody tr:hover td { background: var(--bg-soft); }
  td code { overflow-wrap: anywhere; }

  /* Interactive Prompt Cards (Next Steps / Follow-up Scenarios) */
  .prompt-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(330px, 1fr));
    gap: 14px;
    max-width: 1360px;
    margin: 12px 0 22px;
  }
  .prompt-grid.is-single { max-width: 680px; }
  .prompt-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px 16px;
    border-radius: 10px;
    border: 1px solid var(--hair);
    background: var(--bg);
    cursor: pointer;
    transition: border-color 0.14s ease, box-shadow 0.14s ease, transform 0.14s ease, background 0.14s ease;
    outline: none;
  }
  .prompt-card:hover, .prompt-card:focus-visible {
    border-color: var(--blue);
    box-shadow: 0 4px 14px rgba(0, 114, 178, 0.10);
    transform: translateY(-1px);
  }
  .prompt-card.is-copied {
    border-color: var(--blue);
    background: var(--blue-fill);
  }
  .pc-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
  }
  .pc-title {
    font-size: 14.6px;
    font-weight: 700;
    line-height: 1.38;
    color: var(--navy);
  }
  .pc-copy-pill {
    flex-shrink: 0;
    font: 600 11.2px/1.2 var(--font-sans);
    padding: 4px 9px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--bg-soft);
    color: var(--blue);
    transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
  }
  .prompt-card:hover .pc-copy-pill {
    border-color: var(--blue);
    background: var(--blue-fill);
  }
  .prompt-card.is-copied .pc-copy-pill {
    border-color: var(--blue);
    background: var(--blue);
    color: #FFFFFF;
  }
  .pc-fields {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .pc-field { display: flex; flex-direction: column; gap: 2px; }
  .pc-label {
    font-size: 10.8px;
    font-weight: 700;
    letter-spacing: 0.03em;
    color: var(--muted);
  }
  .pc-val {
    font-size: 13.1px;
    line-height: 1.54;
    color: var(--sub);
  }
  .pc-prompt {
    margin-top: auto;
    display: flex;
    align-items: flex-start;
    gap: 7px;
    padding: 9px 11px;
    border-radius: 7px;
    background: var(--bg-soft);
    border: 1px dashed var(--border);
    font-size: 12.6px;
    line-height: 1.5;
    color: var(--ink);
  }
  .prompt-card:hover .pc-prompt,
  .prompt-card.is-copied .pc-prompt {
    border-color: var(--blue);
    background: var(--bg);
  }
  .pc-prompt-mark {
    color: var(--blue);
    font-weight: 700;
    flex-shrink: 0;
    line-height: 1.45;
  }
  .pc-prompt-text { word-break: keep-all; }

  /* Stripe / Mintlify-style API Parameter Stack (Compact Responsive Multi-Col Grid) */
  .param-list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    column-gap: 20px;
    row-gap: 4px;
    max-width: 1360px;
    margin: 6px 0 16px;
    border-top: 1px solid var(--border);
  }
  .param-list.is-single { grid-template-columns: 1fr; max-width: 780px; }
  .param-item {
    padding: 9px 6px 10px;
    border-bottom: 1px solid var(--hair);
    border-radius: 5px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    transition: background 0.12s;
  }
  .param-item:hover { background: var(--bg-soft); }
  .param-head {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 7px;
  }
  /* Tier 2: Primary API Identifier & Return Type Prefix */
  .prose code.param-name {
    font-family: var(--font-mono);
    font-size: 14.2px;
    font-weight: 700;
    color: var(--navy);
    background: none;
    border: none;
    padding: 0;
  }
  .prose code.param-ret-prefix {
    font-family: var(--font-mono);
    font-size: 11.6px;
    font-weight: 700;
    color: var(--blue);
    background: var(--blue-fill);
    border: none;
    border-radius: 4px;
    padding: 2px 6px;
    line-height: 1.35;
    flex-shrink: 0;
  }
  .param-empty-parens { font-weight: 400; color: var(--muted); }
  /* Tier 2.5: Function Arguments Block (Hanging-Indent Inline + Atomic Type-Var Pairs) */
  .param-args {
    display: block;
    font-family: var(--font-mono);
    font-size: 12.3px;
    line-height: 1.58;
    color: var(--ink);
    background: var(--bg-soft);
    border-left: 2.5px solid var(--blue);
    border-radius: 0 6px 6px 0;
    padding: 5px 10px 5px calc(10px + 1ch);
    text-indent: -1ch;
    margin: 3px 0 4px;
    overflow-wrap: break-word;
  }
  .pa-arg { display: inline; }
  .pa-pair { white-space: nowrap; }
  .pa-pair.is-long { white-space: normal; overflow-wrap: break-word; }
  .pa-arg.is-extra { display: none; }
  .param-args.is-expanded .pa-arg.is-extra { display: inline; }
  .param-args.is-expanded .pa-more-wrap { display: none; }
  .pa-more-wrap { display: inline-flex; align-items: baseline; gap: 2px; white-space: nowrap; text-indent: 0; }
  .pa-more {
    appearance: none;
    border: 1px solid var(--border);
    background: var(--bg-panel);
    color: var(--blue);
    font: 600 11px/1.25 var(--font-sans);
    padding: 1px 6px;
    border-radius: 999px;
    cursor: pointer;
    vertical-align: baseline;
    transition: border-color 0.12s, background 0.12s;
  }
  .pa-more:hover { border-color: var(--blue); background: var(--blue-fill); }
  .pa-type { color: var(--blue); font-weight: 700; }
  .pa-var { color: var(--sub); font-weight: 500; }
  .pa-def { color: var(--muted); font-weight: 400; font-size: 0.94em; overflow-wrap: anywhere; }
  .pa-punct { color: var(--muted); }
  .param-item.is-fn .param-head, .param-item.is-fn .param-args { cursor: default; }
  .decl-popover {
    position: fixed;
    z-index: 96;
    max-width: min(92vw, 760px);
    background: var(--bg-panel);
    border: 1px solid var(--blue);
    border-radius: 8px;
    padding: 8px 12px;
    box-shadow: var(--shadow);
    display: none;
    pointer-events: none;
  }
  .decl-popover.open { display: block; }
  .decl-pop-label {
    font: 700 10px/1.2 var(--font-sans);
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--muted);
    margin-bottom: 4px;
  }
  .decl-pop-code {
    font: 600 12.6px/1.5 var(--font-mono);
    color: var(--navy);
    white-space: pre-wrap;
    word-break: break-word;
  }
  .param-submeta { display: flex; flex-wrap: wrap; gap: 6px; margin: 1px 0 2px; }
  .param-sep { color: var(--muted); font-size: 11.5px; }
  .param-badge {
    display: inline-flex;
    align-items: center;
    font-size: 11.2px;
    font-weight: 600;
    line-height: 1.3;
    padding: 1.5px 7px;
    border-radius: 4px;
  }
  .prose .param-badge code {
    background: none;
    border: none;
    padding: 0;
    font-size: 11.2px;
    color: inherit;
  }
  .param-badge.is-req {
    border-radius: 999px;
    background: var(--orange-fill);
    color: var(--orange);
    border: 1px solid rgba(213, 94, 0, 0.30);
  }
  .param-badge.is-type {
    background: var(--blue-fill);
    color: var(--blue);
    border: none;
    font-family: var(--font-mono);
    font-weight: 700;
  }
  .param-badge.is-ret {
    background: var(--blue-fill);
    color: var(--navy);
    border: none;
    font-family: var(--font-mono);
    font-weight: 700;
  }
  .param-badge.is-def {
    background: transparent;
    color: var(--muted);
    border: 1px solid var(--hair);
    font-weight: 500;
  }
  .param-desc {
    font-size: 13.2px;
    line-height: 1.56;
    color: var(--sub);
  }
  @media (max-width: 780px) {
    .param-list { grid-template-columns: 1fr; }
  }

  /* Zoomable & Pannable SVG Stage */
  .svg-stage { margin: 18px 0 26px; padding: 0; border: 1px solid var(--hair); border-radius: 11px; background: var(--bg-soft); overflow: hidden; }
  .stage-bar { padding: 8px 12px 8px 14px; border-bottom: 1px solid var(--hair); display: flex; align-items: center; justify-content: space-between; gap: 10px; background: var(--bg-soft); }
  .stage-caption { font-size: 12.5px; font-weight: 600; color: var(--sub); }
  .stage-tools { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
  .zoom-readout { min-width: 42px; text-align: center; font: 600 11.5px/1 var(--font-mono); color: var(--navy); }
  .stage-viewport { position: relative; overflow: hidden; background: #FFFFFF; padding: 12px; user-select: none; touch-action: none; }
  .stage-viewport.is-zoomed { cursor: grab; }
  .stage-viewport.is-panning { cursor: grabbing; }
  .stage-canvas { transform-origin: center center; transition: transform 0.12s ease-out; will-change: transform; }
  .stage-viewport.is-panning .stage-canvas { transition: none; }
  .stage-canvas svg, .stage-canvas img { display: block; width: 100%; height: auto; border-radius: 6px; }

  .lightbox { position: fixed; inset: 0; z-index: 120; background: rgba(15, 23, 42, 0.78); backdrop-filter: blur(4px); display: none; flex-direction: column; padding: 20px; }
  .lightbox.open { display: flex; }
  .lightbox-inner { flex: 1 1 auto; display: flex; flex-direction: column; background: var(--bg-panel); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; box-shadow: var(--shadow); }
  .lightbox-vp { flex: 1 1 auto; overflow: hidden; background: #FFFFFF; display: flex; align-items: center; justify-content: center; padding: 20px; user-select: none; }
  .lightbox-vp.is-zoomed { cursor: grab; }
  .lightbox-vp.is-panning { cursor: grabbing; }
  .lightbox-canvas { width: min(94vw, 1400px); transform-origin: center center; transition: transform 0.12s ease-out; }
  .lightbox-vp.is-panning .lightbox-canvas { transition: none; }
  .lightbox-canvas svg, .lightbox-canvas img { display: block; width: 100%; height: auto; }

  /* Interactive Code Reference Chip & Term Trigger */
  .ref-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    appearance: none;
    background: var(--blue-fill);
    border: 1px solid var(--blue);
    color: var(--navy);
    font: 600 12.5px/1.2 var(--font-mono);
    padding: 2px 7px;
    border-radius: 5px;
    cursor: pointer;
    vertical-align: baseline;
    transition: background 0.12s, color 0.12s, border-color 0.12s;
  }
  .ref-chip code { background: none; border: none; padding: 0; font-size: inherit; color: inherit; }
  .ref-chip .ref-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--blue); flex-shrink: 0; }
  .ref-chip:hover, .ref-chip.is-active { background: var(--blue); color: #FFFFFF; }
  .ref-chip:hover .ref-dot, .ref-chip.is-active .ref-dot { background: #FFFFFF; }
  .ref-chip.is-pinned { background: var(--orange-fill); border-color: var(--orange); color: var(--orange); }
  .ref-chip.is-pinned .ref-dot { background: var(--orange); }

  .term-btn { appearance: none; background: none; border: none; border-bottom: 1.5px dashed var(--teal); color: var(--navy); font: inherit; font-weight: 600; padding: 0 1px; cursor: help; }
  .term-btn:hover { background: var(--teal-fill); border-radius: 3px; }
  .term-btn code { background: none; border: none; padding: 0; color: inherit; }

  /* Syntax Tokens (Colorblind-Safe) */
  .tok-kw { color: var(--tok-kw); font-weight: 600; }
  .tok-fn { color: var(--tok-fn); font-weight: 600; }
  .tok-ty { color: var(--tok-ty); font-weight: 600; }
  .tok-str { color: var(--tok-str); }
  .tok-num { color: var(--tok-num); }
  .tok-dec { color: var(--tok-dec); font-weight: 600; }
  .tok-cn { color: var(--tok-cn); font-weight: 600; }
  .tok-cmt { color: var(--tok-cmt); font-style: italic; }

  /* Floating Code Window */
  .float-win { position: fixed; z-index: 80; min-width: 360px; max-width: calc(100vw - 28px); max-height: min(72vh, 560px); display: none; flex-direction: column; background: var(--bg-panel); border: 1px solid var(--blue); border-radius: 11px; box-shadow: var(--shadow); overflow: hidden; }
  .float-win.open { display: flex; }
  .float-win.is-pinned { border-color: var(--orange); border-width: 1.5px; resize: both; min-height: 190px; }
  .float-head { padding: 10px 12px 10px 14px; border-bottom: 1px solid var(--hair); background: var(--bg-soft); display: flex; align-items: center; justify-content: space-between; gap: 10px; cursor: grab; user-select: none; }
  .float-head:active { cursor: grabbing; }
  .float-head-left { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .float-loc { font: 700 12.5px/1.25 var(--font-mono); color: var(--navy); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .float-status { font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px; background: var(--blue-fill); color: var(--blue); flex-shrink: 0; }
  .float-status.pinned { background: var(--orange-fill); color: var(--orange); }
  .float-actions { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
  .mini-btn { appearance: none; border: 1px solid var(--border); background: var(--bg-panel); color: var(--ink); font: 600 11px/1 var(--font-sans); padding: 5px 8px; border-radius: 6px; cursor: pointer; }
  .mini-btn:hover { border-color: var(--blue); color: var(--blue); }
  .mini-btn.icon-btn { padding: 5px 7px; }
  .float-title { padding: 8px 14px 6px; font-size: 12.8px; font-weight: 700; color: var(--ink); }
  .float-code-wrap { overflow: auto; flex: 1 1 auto; border-top: 1px solid var(--hair); border-bottom: 1px solid var(--hair); background: var(--code-bg); padding: 8px 0; font-family: var(--font-mono); font-size: 12.2px; line-height: 1.58; }
  .code-inner { display: inline-block; min-width: 100%; }
  .code-line { display: flex; align-items: baseline; width: 100%; padding: 0 16px 0 8px; border-left: 3px solid transparent; }
  .code-line.is-hi { background: var(--code-hi); border-left-color: var(--code-hi-edge); }
  .code-line .ln { width: 38px; flex-shrink: 0; color: var(--muted); user-select: none; text-align: right; padding-right: 12px; font-size: 11px; }
  .code-line .lc { white-space: pre; color: var(--ink); }
  .float-note { padding: 10px 14px; font-size: 12.5px; line-height: 1.56; color: var(--sub); background: var(--bg-panel); }

  .term-popover { position: fixed; z-index: 95; max-width: 340px; background: var(--bg-panel); border: 1px solid var(--teal); border-radius: 8px; padding: 10px 13px; box-shadow: var(--shadow); font-size: 13px; line-height: 1.6; display: none; }
  .term-popover.open { display: block; }
  .term-popover-title { font-weight: 700; color: var(--navy); margin-bottom: 4px; }
  .term-popover-body { color: var(--sub); }

  .print-appendix { display: none; }

  @media (max-width: 960px) {
    .shell { grid-template-columns: 1fr; }
    .sidebar { display: none; }
    .prose { padding: 28px 22px 72px; }
  }
  @media print {
    body { background: #FFFFFF; color: #0F172A; font-size: 11pt; }
    .shell { display: block; }
    .sidebar, .float-win, .term-popover, .decl-popover, .stage-tools, .lightbox, .detached-toast, .pa-more-wrap, .pc-copy-pill, .code-copy-btn { display: none !important; }
    .prompt-card { break-inside: avoid; box-shadow: none !important; transform: none !important; }
    .pa-arg.is-extra { display: inline !important; }
    .stage-canvas { transform: none !important; }
    .svg-stage { border-color: #CBD5E1; break-inside: avoid; }
    .prose { max-width: none; padding: 0; }
    .ref-chip { background: none; border: 1px solid #94A3B8; color: #0F172A; }
    .print-appendix { display: block !important; margin-top: 28px; padding-top: 16px; border-top: 2px solid #CBD5E1; page-break-before: always; }
    .print-ref-item { break-inside: avoid; margin-bottom: 18px; }
    .print-ref-item h4 { margin: 0 0 6px; font-size: 12pt; color: #002060; }
    .code-block { border: 1px solid #CBD5E1; border-radius: 6px; padding: 6px 0; background: #F8FAFC; font-family: var(--font-mono); font-size: 9pt; }
    .ref-note { font-size: 10pt; color: #334155; margin-top: 6px; }
  }
</style>
</head>
<body>
<div class="shell">
  <aside class="sidebar">
    <div id="handbookHomeSlot"><div class="brand">mousepad</div></div>
    <div id="handbookTreeSlot"></div>
    ${tocHtml ? `<div class="toc-wrap" id="tocWrap"><div class="toc-label">이 문서 목차</div><nav class="toc-nav" aria-label="문서 목차">${tocHtml}</nav></div>` : ''}
    ${hasRefs ? `<div class="sidebar-hint">파란 코드 참조 칩을 <strong>클릭</strong>하면 코드 창이 열립니다. 외부를 클릭하거나 바깥에 머무르면 자동으로 닫히며, <strong>고정</strong>·드래그할 수 있습니다. (<code>Esc</code> 닫기)</div>` : ''}
    <div class="sidebar-actions">
      <button type="button" class="tool-btn" id="themeToggle"><span>테마 전환</span><span id="themeBadge">Light</span></button>
      <button type="button" class="tool-btn" id="copyMdBtn" title="이 문서의 원본 Markdown을 클립보드에 복사"><span>원문 MD 복사</span><span id="copyMdBadge">MD</span></button>
      <button type="button" class="tool-btn" id="printBtn"><span>PDF 저장 / 인쇄</span><span>Ctrl+P</span></button>
      <div class="brand" id="footerBrand" style="display: none; padding: 2px 2px 0; text-align: right;">mousepad</div>
    </div>
  </aside>

  <main class="prose">
    <div id="breadcrumbSlot"></div>
    ${doc.mainHtml}
    <div id="bookFooterSlot"></div>
    ${doc.appendixHtml}
  </main>
</div>

<div class="float-win" id="floatWin" role="dialog" aria-label="코드 참조 창">
  <div class="float-head" id="floatHead" title="드래그하여 위치 이동">
    <div class="float-head-left">
      <span class="float-loc" id="fwLoc"></span>
      <span class="float-status" id="fwStatus">열림</span>
    </div>
    <div class="float-actions">
      <button type="button" class="mini-btn icon-btn" id="fwPrevBtn" title="이전 참조">◀</button>
      <button type="button" class="mini-btn icon-btn" id="fwNextBtn" title="다음 참조">▶</button>
      <button type="button" class="mini-btn" id="fwPinBtn">고정</button>
      <button type="button" class="mini-btn" id="fwCopyBtn">복사</button>
      <button type="button" class="mini-btn icon-btn" id="fwCloseBtn" title="닫기 (Esc)">✕</button>
    </div>
  </div>
  <div class="float-title" id="fwTitle"></div>
  <div class="float-code-wrap" id="fwCode"></div>
  <div class="float-note" id="fwNote"></div>
</div>

<div class="term-popover" id="termPopover" role="tooltip">
  <div class="term-popover-title" id="tpTitle"></div>
  <div class="term-popover-body" id="tpBody"></div>
</div>

<div class="decl-popover" id="declPopover" role="tooltip">
  <div class="decl-pop-label">원본 선언부</div>
  <div class="decl-pop-code" id="dpCode"></div>
</div>

<div class="lightbox" id="diagramLightbox" role="dialog" aria-label="도식 전체 화면 보기">
  <div class="lightbox-inner">
    <div class="stage-bar">
      <span class="stage-caption" id="lbCaption"></span>
      <div class="stage-tools">
        <button type="button" class="mini-btn icon-btn" id="lbOut">−</button>
        <span class="zoom-readout" id="lbLabel">100%</span>
        <button type="button" class="mini-btn icon-btn" id="lbIn">+</button>
        <button type="button" class="mini-btn" id="lbReset">맞춤</button>
        <button type="button" class="mini-btn icon-btn" id="lbClose" title="닫기 (Esc)">✕</button>
      </div>
    </div>
    <div class="lightbox-vp" id="lbVp">
      <div class="lightbox-canvas" id="lbCanvas"></div>
    </div>
  </div>
</div>

<div class="detached-toast" id="detachedToast" role="status" aria-live="polite"></div>

<script>window.__MOUSEPAD_DOC_META__ = ${safeJson(docMeta)};</script>
${multiPage ? `<script src="${escHtml(doc.rootPrefix)}nav.js"></script>` : ''}
<script>
(() => {
  const DOC_META = window.__MOUSEPAD_DOC_META__;
  const NAV = window.__MOUSEPAD_NAV__ || null;
  const REFS = ${safeJson(doc.refs)};
  const REF_ORDER = ${safeJson(doc.refOrder)};
  const TERMS = ${safeJson(doc.terms)};
  const RAW_MD = ${safeJson(doc.rawMd)};

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // If this multi-page HTML file is opened standalone outside its folder (nav.js missing),
  // keep pure single-doc mode with zero broken links and show a gentle toast on cross-doc clicks.
  if (!NAV && DOC_META.multiPage) {
    const toast = document.getElementById('detachedToast');
    let toastTimer = null;
    function showDetachedToast(msg) {
      if (!toast) return;
      toast.textContent = msg;
      toast.classList.add('open');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('open'), 2800);
    }
    document.querySelectorAll('a.cross-doc-link').forEach(a => {
      const target = a.dataset.docHref || a.getAttribute('href') || '';
      a.classList.add('is-detached');
      a.setAttribute('title', '연결 문서(' + target + ') — 전체 문서 폴더와 함께 열면 이동할 수 있습니다.');
      a.addEventListener('click', e => {
        e.preventDefault();
        showDetachedToast('단독 파일 모드입니다. 연결 문서(' + target + ')는 전체 문서 폴더에서 열면 이동할 수 있습니다.');
      });
    });
  }

  const IDLE_CLOSE_MS = 4500;
  let activeRef = null;
  let pinnedRef = null;
  let hideTimer = null;
  let userDragged = false;
  let pointerInside = false;

  const fw = document.getElementById('floatWin');
  const fwHead = document.getElementById('floatHead');
  const fwLoc = document.getElementById('fwLoc');
  const fwStatus = document.getElementById('fwStatus');
  const fwTitle = document.getElementById('fwTitle');
  const fwCode = document.getElementById('fwCode');
  const fwNote = document.getElementById('fwNote');
  const fwPinBtn = document.getElementById('fwPinBtn');
  const fwCopyBtn = document.getElementById('fwCopyBtn');
  const fwCloseBtn = document.getElementById('fwCloseBtn');
  const fwPrevBtn = document.getElementById('fwPrevBtn');
  const fwNextBtn = document.getElementById('fwNextBtn');

  function updateChipStates() {
    document.querySelectorAll('.ref-chip').forEach(el => {
      el.classList.toggle('is-active', fw.classList.contains('open') && el.dataset.ref === activeRef && pinnedRef !== el.dataset.ref);
      el.classList.toggle('is-pinned', el.dataset.ref === pinnedRef);
    });
  }

  function computeIdealWidth(r) {
    const maxW = Math.min(920, window.innerWidth - 28);
    const minW = Math.min(460, maxW);
    const est = Math.round((r.maxCols || 60) * 7.5 + 96);
    return Math.max(minW, Math.min(maxW, est));
  }

  function positionNear(anchorEl, targetW) {
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const w = targetW || fw.offsetWidth || Math.min(560, window.innerWidth - 28);
    const h = fw.offsetHeight || 340;
    let left = rect.left;
    if (left + w > window.innerWidth - 14) left = window.innerWidth - w - 14;
    if (left < 14) left = 14;
    const spaceBelow = window.innerHeight - rect.bottom - 14;
    const spaceAbove = rect.top - 14;
    const top = (spaceBelow >= Math.min(h, 280) || spaceBelow >= spaceAbove)
      ? Math.min(rect.bottom + 10, window.innerHeight - h - 14)
      : Math.max(14, rect.top - h - 10);
    fw.style.left = Math.max(14, left) + 'px';
    fw.style.top = Math.max(14, top) + 'px';
  }

  function openFloat(refId, anchorEl, { pinned = false } = {}) {
    const r = REFS[refId];
    if (!r) return;
    clearTimeout(hideTimer);
    activeRef = refId;
    if (pinned) pinnedRef = refId;

    fwLoc.textContent = r.fileLoc;
    fwTitle.textContent = r.title || r.fileLoc;
    fwNote.textContent = r.note || '';

    const hi = new Set(r.highlights || []);
    const lines = r.htmlLines || (r.code || '').split('\\n').map(esc);
    const rows = lines.map((htmlLn, idx) => {
      const n = (r.startLine || 1) + idx;
      return '<div class="code-line' + (hi.has(n) ? ' is-hi' : '') + '"><span class="ln">' + n + '</span><span class="lc">' + (htmlLn || ' ') + '</span></div>';
    }).join('');
    fwCode.innerHTML = '<div class="code-inner">' + rows + '</div>';

    const idealW = computeIdealWidth(r);
    if (!userDragged || !pinnedRef) {
      fw.style.width = idealW + 'px';
      fw.style.height = '';
    }

    const isPinned = pinnedRef === refId;
    fw.classList.add('open');
    fw.classList.toggle('is-pinned', isPinned);
    fwStatus.textContent = isPinned ? '고정됨' : '열림';
    fwStatus.classList.toggle('pinned', isPinned);
    fwPinBtn.textContent = isPinned ? '고정 해제' : '고정';

    if (anchorEl && (!userDragged || !pinnedRef)) {
      positionNear(anchorEl, idealW);
    } else if (!anchorEl) {
      const rect = fw.getBoundingClientRect();
      if (rect.right > window.innerWidth - 14) {
        fw.style.left = Math.max(14, window.innerWidth - fw.offsetWidth - 14) + 'px';
      }
    }
    updateChipStates();
    if (!isPinned && !pointerInside) scheduleHide();
  }

  function closeFloat() {
    clearTimeout(hideTimer);
    fw.classList.remove('open', 'is-pinned');
    pinnedRef = null;
    activeRef = null;
    userDragged = false;
    pointerInside = false;
    updateChipStates();
  }

  function scheduleHide() {
    if (pinnedRef || !fw.classList.contains('open')) return;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { if (!pinnedRef && !pointerInside) closeFloat(); }, IDLE_CLOSE_MS);
  }

  document.querySelectorAll('.ref-chip').forEach(chip => {
    chip.addEventListener('click', e => {
      e.stopPropagation();
      if (fw.classList.contains('open') && activeRef === chip.dataset.ref) {
        closeFloat();
      } else {
        const keepPin = Boolean(pinnedRef);
        pinnedRef = keepPin ? chip.dataset.ref : null;
        openFloat(chip.dataset.ref, chip, { pinned: keepPin });
      }
    });
  });

  fw.addEventListener('mouseenter', () => { pointerInside = true; clearTimeout(hideTimer); });
  fw.addEventListener('mouseleave', () => { pointerInside = false; scheduleHide(); });
  document.addEventListener('click', e => {
    if (!fw.classList.contains('open') || pinnedRef) return;
    if (!fw.contains(e.target) && !e.target.closest('.ref-chip')) closeFloat();
  });

  fwPinBtn.addEventListener('click', () => {
    if (!activeRef) return;
    if (pinnedRef === activeRef) {
      pinnedRef = null;
      fw.classList.remove('is-pinned');
      fwStatus.textContent = '열림';
      fwStatus.classList.remove('pinned');
      fwPinBtn.textContent = '고정';
      updateChipStates();
      if (!pointerInside) scheduleHide();
    } else {
      openFloat(activeRef, null, { pinned: true });
    }
  });
  fwCloseBtn.addEventListener('click', closeFloat);
  fwPrevBtn.addEventListener('click', () => {
    if (!REF_ORDER.length) return;
    const idx = REF_ORDER.indexOf(activeRef);
    openFloat(REF_ORDER[(idx - 1 + REF_ORDER.length) % REF_ORDER.length], null, { pinned: Boolean(pinnedRef) });
  });
  fwNextBtn.addEventListener('click', () => {
    if (!REF_ORDER.length) return;
    const idx = REF_ORDER.indexOf(activeRef);
    openFloat(REF_ORDER[(idx + 1) % REF_ORDER.length], null, { pinned: Boolean(pinnedRef) });
  });
  fwCopyBtn.addEventListener('click', async () => {
    const r = REFS[activeRef];
    if (!r) return;
    try {
      await navigator.clipboard.writeText(r.code);
      fwCopyBtn.textContent = '복사됨';
      setTimeout(() => { fwCopyBtn.textContent = '복사'; }, 1200);
    } catch (_) {
      fwCopyBtn.textContent = '실패';
      setTimeout(() => { fwCopyBtn.textContent = '복사'; }, 1200);
    }
  });

  let drag = null;
  fwHead.addEventListener('mousedown', e => {
    if (e.target.closest('button')) return;
    const rect = fw.getBoundingClientRect();
    drag = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    if (!pinnedRef && activeRef) openFloat(activeRef, null, { pinned: true });
    userDragged = true;
    e.preventDefault();
  });
  window.addEventListener('mousemove', e => {
    if (!drag) return;
    fw.style.left = Math.min(Math.max(8, e.clientX - drag.dx), Math.max(8, window.innerWidth - fw.offsetWidth - 8)) + 'px';
    fw.style.top = Math.min(Math.max(8, e.clientY - drag.dy), Math.max(8, window.innerHeight - 48)) + 'px';
  });
  window.addEventListener('mouseup', () => { drag = null; });

  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (lb.classList.contains('open')) closeLightbox();
      else if (fw.classList.contains('open')) closeFloat();
    }
  });

  function attachZoomPan(vp, canvas, labelEl, { min = 0.6, max = 2.8, step = 0.25 } = {}) {
    let scale = 1, tx = 0, ty = 0, pan = null;
    function apply() {
      if (scale <= 1) { tx = 0; ty = 0; }
      canvas.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale.toFixed(2) + ')';
      labelEl.textContent = Math.round(scale * 100) + '%';
      vp.classList.toggle('is-zoomed', scale > 1.01);
    }
    function zoomBy(delta) { scale = Math.max(min, Math.min(max, +(scale + delta).toFixed(2))); apply(); }
    function reset() { scale = 1; tx = 0; ty = 0; apply(); }
    vp.addEventListener('wheel', e => {
      if (!e.ctrlKey && !e.metaKey && !vp.closest('.lightbox')) return;
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? step : -step);
    }, { passive: false });
    vp.addEventListener('dblclick', reset);
    vp.addEventListener('mousedown', e => {
      if (scale <= 1.01) return;
      pan = { sx: e.clientX - tx, sy: e.clientY - ty };
      vp.classList.add('is-panning');
      e.preventDefault();
    });
    window.addEventListener('mousemove', e => { if (!pan) return; tx = e.clientX - pan.sx; ty = e.clientY - pan.sy; apply(); });
    window.addEventListener('mouseup', () => { if (!pan) return; pan = null; vp.classList.remove('is-panning'); });
    return { zoomIn: () => zoomBy(step), zoomOut: () => zoomBy(-step), reset };
  }

  const lb = document.getElementById('diagramLightbox');
  const lbCaption = document.getElementById('lbCaption');
  const lbVp = document.getElementById('lbVp');
  const lbCanvas = document.getElementById('lbCanvas');
  const lbLabel = document.getElementById('lbLabel');
  const lbCtrl = attachZoomPan(lbVp, lbCanvas, lbLabel, { min: 0.6, max: 3.2, step: 0.25 });
  function closeLightbox() { lb.classList.remove('open'); lbCtrl.reset(); }
  document.getElementById('lbIn').addEventListener('click', lbCtrl.zoomIn);
  document.getElementById('lbOut').addEventListener('click', lbCtrl.zoomOut);
  document.getElementById('lbReset').addEventListener('click', lbCtrl.reset);
  document.getElementById('lbClose').addEventListener('click', closeLightbox);
  lb.addEventListener('click', e => { if (e.target === lb) closeLightbox(); });

  document.querySelectorAll('[data-zoom-stage]').forEach(stage => {
    const vp = stage.querySelector('[data-zoom-vp]');
    const canvas = stage.querySelector('[data-zoom-canvas]');
    const label = stage.querySelector('[data-zoom-label]');
    const ctrl = attachZoomPan(vp, canvas, label);
    stage.querySelector('[data-zoom="in"]').addEventListener('click', ctrl.zoomIn);
    stage.querySelector('[data-zoom="out"]').addEventListener('click', ctrl.zoomOut);
    stage.querySelector('[data-zoom="reset"]').addEventListener('click', ctrl.reset);
    stage.querySelector('[data-zoom="full"]').addEventListener('click', () => {
      lbCaption.textContent = stage.querySelector('.stage-caption').textContent;
      lbCanvas.innerHTML = canvas.innerHTML;
      lbCtrl.reset();
      lb.classList.add('open');
    });
  });

  const pop = document.getElementById('termPopover');
  const tpTitle = document.getElementById('tpTitle');
  const tpBody = document.getElementById('tpBody');
  function showTerm(btn) {
    const t = TERMS[btn.dataset.term];
    if (!t) return;
    tpTitle.textContent = t.term;
    tpBody.innerHTML = t.defHtml || esc(t.def);
    pop.classList.add('open');
    const rect = btn.getBoundingClientRect();
    pop.style.top = Math.min(window.innerHeight - pop.offsetHeight - 12, rect.bottom + 8) + 'px';
    pop.style.left = Math.min(window.innerWidth - pop.offsetWidth - 12, Math.max(12, rect.left)) + 'px';
  }
  function hideTerm() { pop.classList.remove('open'); }
  document.querySelectorAll('.term-btn').forEach(btn => {
    btn.addEventListener('mouseenter', () => showTerm(btn));
    btn.addEventListener('mouseleave', hideTerm);
    btn.addEventListener('click', e => { e.stopPropagation(); showTerm(btn); });
  });
  document.addEventListener('click', hideTerm);

  const declPop = document.getElementById('declPopover');
  const dpCode = document.getElementById('dpCode');
  function showDecl(card) {
    const decl = card.dataset.decl;
    if (!decl || !declPop) return;
    dpCode.textContent = decl;
    declPop.classList.add('open');
    const head = card.querySelector('.param-head') || card;
    const rect = head.getBoundingClientRect();
    const popW = declPop.offsetWidth;
    const popH = declPop.offsetHeight;
    const left = Math.min(window.innerWidth - popW - 14, Math.max(14, rect.left));
    const top = rect.top - popH - 8 >= 10 ? rect.top - popH - 8 : Math.min(window.innerHeight - popH - 12, rect.bottom + 8);
    declPop.style.left = left + 'px';
    declPop.style.top = top + 'px';
  }
  function hideDecl() { if (declPop) declPop.classList.remove('open'); }
  document.querySelectorAll('.param-item.is-fn[data-decl]').forEach(card => {
    const head = card.querySelector('.param-head');
    const args = card.querySelector('.param-args');
    [head, args].filter(Boolean).forEach(el => {
      el.addEventListener('mouseenter', () => showDecl(card));
      el.addEventListener('mouseleave', hideDecl);
    });
    const moreBtn = card.querySelector('.pa-more');
    if (moreBtn && args) {
      moreBtn.addEventListener('click', e => {
        e.stopPropagation();
        args.classList.add('is-expanded');
        hideDecl();
      });
    }
  });
  window.addEventListener('scroll', hideDecl, { passive: true });

  function copyPlainText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopyText(text));
    }
    return fallbackCopyText(text);
  }
  function fallbackCopyText(text) {
    return new Promise(resolve => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (_) {}
      document.body.removeChild(ta);
      resolve();
    });
  }
  document.querySelectorAll('.code-card').forEach(box => {
    const btn = box.querySelector('.code-copy-btn');
    const codeEl = box.querySelector('pre.prose-code code');
    if (!btn || !codeEl) return;
    let timer = null;
    btn.addEventListener('click', () => {
      const text = codeEl.textContent || '';
      if (!text) return;
      copyPlainText(text).then(() => {
        btn.classList.add('is-copied');
        btn.textContent = '복사됨 ✓';
        clearTimeout(timer);
        timer = setTimeout(() => {
          btn.classList.remove('is-copied');
          btn.textContent = '복사';
        }, 1600);
      });
    });
  });

  document.querySelectorAll('.prompt-card[data-prompt]').forEach(card => {
    const pill = card.querySelector('.pc-copy-pill');
    let timer = null;
    function triggerCopy() {
      const sel = window.getSelection();
      if (sel && sel.toString().trim().length > 0) return;
      const text = card.dataset.prompt || '';
      if (!text) return;
      copyPlainText(text).then(() => {
        card.classList.add('is-copied');
        if (pill) pill.textContent = '복사됨 ✓';
        clearTimeout(timer);
        timer = setTimeout(() => {
          card.classList.remove('is-copied');
          if (pill) pill.textContent = '프롬프트 복사';
        }, 1800);
      });
    }
    card.addEventListener('click', triggerCopy);
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerCopy();
      }
    });
  });

  // Persist theme preference cleanly across independent HTML pages via localStorage
  const themeBtn = document.getElementById('themeToggle');
  const themeBadge = document.getElementById('themeBadge');
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    themeBadge.textContent = t === 'dark' ? 'Dark' : 'Light';
  }
  try {
    const saved = localStorage.getItem('mousepad-theme');
    if (saved === 'dark' || saved === 'light') applyTheme(saved);
  } catch (_) {}
  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem('mousepad-theme', next); } catch (_) {}
  });
  const copyMdBtn = document.getElementById('copyMdBtn');
  const copyMdBadge = document.getElementById('copyMdBadge');
  if (copyMdBtn) {
    let mdTimer = null;
    copyMdBtn.addEventListener('click', () => {
      if (!RAW_MD) return;
      copyPlainText(RAW_MD).then(() => {
        copyMdBtn.classList.add('is-copied');
        if (copyMdBadge) copyMdBadge.textContent = '복사됨 ✓';
        clearTimeout(mdTimer);
        mdTimer = setTimeout(() => {
          copyMdBtn.classList.remove('is-copied');
          if (copyMdBadge) copyMdBadge.textContent = 'MD';
        }, 1800);
      });
    });
  }
  document.getElementById('printBtn').addEventListener('click', () => window.print());

  // TOC active scroll-spy (tracks both H2 and H3 landmarks)
  const headings = Array.from(document.querySelectorAll('.prose h2[id], .prose h3[id]'));
  const tocLinks = new Map(Array.from(document.querySelectorAll('.toc-link')).map(a => [a.getAttribute('href').slice(1), a]));
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) {
        tocLinks.forEach(a => a.classList.remove('active'));
        const link = tocLinks.get(en.target.id);
        if (link) link.classList.add('active');
      }
    });
  }, { rootMargin: '-12% 0px -72% 0px' });
  headings.forEach(h => io.observe(h));
})();
</script>
</body>
</html>
`;
}

function buildLlmsTxt(manifest) {
  const nodeMap = new Map(manifest.nodes.map(n => [n.id, n]));
  const ordered = (manifest.linearOrder || manifest.nodes.map(n => n.id))
    .map(id => nodeMap.get(id))
    .filter(Boolean);
  const root = ordered[0];
  const bookTitle = root ? root.title : path.basename(rootDir);
  const lines = [`# ${bookTitle}`, ''];
  if (root && root.intent) {
    lines.push(`> ${root.intent}`, '');
  }
  lines.push(
    `이 색인(\`llms.txt\`)은 \`md-to-html.mjs\`가 폴더 내 증분 서적 계층(${ordered.length}편)을 스캔해 자동 생성했습니다.`,
    '',
    '## 서적 목차 (Incremental Book Chain)',
    ''
  );
  for (const n of ordered) {
    const indent = '  '.repeat(n.depth || 0);
    const relPath = `./${n.relMd}`;
    const numPrefix = n.num ? `${n.num}. ` : '';
    const kindTag = n.kindLabel ? `[${n.kindLabel}] ` : '';
    const desc = n.intent ? `: ${n.intent}` : '';
    lines.push(`${indent}- ${numPrefix}${kindTag}[${n.title}](${relPath})${desc}`);
  }
  lines.push('');
  return lines.join('\n');
}

if (multiPage) {
  const manifest = buildNavManifest();
  const navPath = path.join(rootDir, 'nav.js');
  const navSource = buildBookNavScript(manifest);
  fs.writeFileSync(navPath, navSource, 'utf8');
  console.log(`Generated shared navigator ${navPath} (${(navSource.length / 1024).toFixed(2)} KB)`);

  const llmsPath = path.join(rootDir, 'llms.txt');
  const llmsTxt = buildLlmsTxt(manifest);
  fs.writeFileSync(llmsPath, llmsTxt, 'utf8');
  console.log(`Generated agent index ${llmsPath} (${(llmsTxt.length / 1024).toFixed(2)} KB)`);
}

for (const doc of docs) {
  const html = renderHtmlPage(doc);
  fs.writeFileSync(doc.htmlPath, html, 'utf8');
  console.log(`Rendered [${doc.group}] ${doc.htmlPath} (${(html.length / 1024).toFixed(1)} KB, ${doc.refOrder.length} refs, ${Object.keys(doc.terms).length} terms)`);
}
