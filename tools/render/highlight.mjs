/**
 * mousepad · Zero-Dependency Syntax Highlighter & HTML Escape Utilities
 * Supports Python, JS/TS, C/C++, Rust, Go, Java, SQL, TOML, JSON, and Bash.
 */

export function escHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function slugify(s) {
  return String(s)
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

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
    'git', 'node', 'pip', 'uv', 'cargo', 'rustc', 'rustup', 'cmake', 'python', 'pytest', 'godot'
  ]),
  gdscript: new Set([
    'extends', 'class_name', 'class', 'func', 'var', 'const', 'signal', 'enum', 'static',
    'if', 'elif', 'else', 'for', 'in', 'while', 'match', 'when', 'return', 'pass', 'break',
    'continue', 'await', 'super', 'self', 'is', 'as', 'and', 'or', 'not', 'true', 'false',
    'null', 'preload', 'load'
  ]),
  csharp: new Set([
    'using', 'namespace', 'public', 'private', 'protected', 'internal', 'partial', 'static',
    'readonly', 'const', 'class', 'struct', 'record', 'interface', 'enum', 'override', 'virtual',
    'abstract', 'sealed', 'async', 'await', 'void', 'return', 'if', 'else', 'for', 'foreach',
    'in', 'while', 'switch', 'case', 'default', 'break', 'continue', 'new', 'this', 'base',
    'null', 'true', 'false', 'var', 'out', 'ref', 'is', 'as', 'try', 'catch', 'finally', 'throw'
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
  java: new Set(['int', 'long', 'short', 'byte', 'float', 'double', 'boolean', 'char']),
  gdscript: new Set(['int', 'float', 'bool', 'void']),
  csharp: new Set(['int', 'long', 'short', 'byte', 'float', 'double', 'decimal', 'bool', 'char', 'string', 'object'])
};

const LANG_LABELS = {
  py: 'Python', python: 'Python',
  rs: 'Rust', rust: 'Rust',
  cpp: 'C++', 'c++': 'C++', c: 'C', h: 'C/C++', hpp: 'C++',
  js: 'JavaScript', mjs: 'JavaScript', jsx: 'JSX', javascript: 'JavaScript',
  ts: 'TypeScript', tsx: 'TSX', typescript: 'TypeScript',
  go: 'Go', golang: 'Go', java: 'Java',
  gd: 'GDScript', gdscript: 'GDScript',
  cs: 'C#', csharp: 'C#', 'c#': 'C#',
  sh: 'Bash', bash: 'Bash', zsh: 'Zsh', shell: 'Shell',
  toml: 'TOML', json: 'JSON', jsonc: 'JSON', yaml: 'YAML', yml: 'YAML',
  xml: 'XML', html: 'HTML', css: 'CSS', sql: 'SQL', md: 'Markdown', markdown: 'Markdown',
  text: 'Text', txt: 'Text'
};

export function formatLangLabel(lang) {
  const k = String(lang || 'text').toLowerCase();
  return LANG_LABELS[k] || (lang ? String(lang).toUpperCase() : 'Text');
}

export function normLang(lang) {
  const l = String(lang || '').toLowerCase();
  if (l === 'py' || l === 'python') return 'python';
  if (l === 'js' || l === 'mjs' || l === 'ts' || l === 'tsx' || l === 'jsx' || l === 'javascript' || l === 'typescript') return 'js';
  if (l === 'c' || l === 'cpp' || l === 'c++' || l === 'h' || l === 'hpp') return 'cpp';
  if (l === 'rs' || l === 'rust') return 'rust';
  if (l === 'go' || l === 'golang') return 'go';
  if (l === 'java') return 'java';
  if (l === 'gd' || l === 'gdscript') return 'gdscript';
  if (l === 'cs' || l === 'csharp' || l === 'c#') return 'csharp';
  if (l === 'sql') return 'sql';
  if (l === 'toml') return 'toml';
  if (l === 'json' || l === 'jsonc') return 'json';
  if (l === 'sh' || l === 'bash' || l === 'zsh' || l === 'shell') return 'bash';
  return l;
}

function classifyIdent(id, kws, primTypes) {
  if (kws.has(id)) return `<span class="tok-kw">${escHtml(id)}</span>`;
  if (primTypes && primTypes.has(id)) return `<span class="tok-ty">${escHtml(id)}</span>`;
  if (/^[A-Z][A-Za-z0-9_]*$/.test(id) && !/^[A-Z0-9_]+$/.test(id)) return `<span class="tok-ty">${escHtml(id)}</span>`;
  if (/^[A-Z][A-Z0-9_]{2,}$/.test(id)) return `<span class="tok-cn">${escHtml(id)}</span>`;
  return escHtml(id);
}

function runTokenizer(line, re, mapMatch) {
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(line)) !== null) {
    if (m.index > last) out += escHtml(line.slice(last, m.index));
    out += mapMatch(m);
    last = re.lastIndex;
  }
  if (last < line.length) out += escHtml(line.slice(last));
  return out || ' ';
}

const RUST_RE = new RegExp(
  '(\\/\\/[^\\n]*)|' +
  '(r#*"[^"]*"#*|"(?:\\\\.|[^"\\\\])*"|\'(?:\\\\(?:x[0-9a-fA-F]{2}|u\\{[0-9a-fA-F_]+\\}|.)|[^\'\\\\])\')|' +
  '(#!?\\[[^\\]\\n]*\\]|\'[A-Za-z_][A-Za-z0-9_]*\\b(?!\'))|' +
  '(\\b0x[0-9a-fA-F_]+\\b|\\b\\d[\\d_]*(?:\\.[\\d_]+)?(?:e[+-]?\\d+)?(?:[iu](?:8|16|32|64|128|size)|f(?:32|64))?\\b)|' +
  '(\\b[A-Za-z_][A-Za-z0-9_]*!|\\b[A-Za-z_][A-Za-z0-9_]*\\b(?=\\s*(?:::<[^>]*>)?\\s*\\())|' +
  '(\\b[A-Za-z_][A-Za-z0-9_]*\\b)',
  'g'
);
const TOML_RE = /(#[^\n]*)|("(?:\\.|[^"\\])*"|'[^'\n]*')|(\[[^\]\n]+\])|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_-]*\b)(?=\s*=)|(\b(?:true|false)\b)/g;
const JSON_RE = /(\/\/[^\n]*)|("(?:\\.|[^"\\])*")(?=\s*:)|("(?:\\.|[^"\\])*")|(-?\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)|(\b(?:true|false|null)\b)/g;

export function highlightLine(line, lang) {
  const nl = normLang(lang);
  const kws = LANG_KEYWORDS[nl];
  if (!kws) return escHtml(line) || ' ';
  const primTypes = LANG_TYPES[nl];

  if (nl === 'rust') {
    RUST_RE.lastIndex = 0;
    return runTokenizer(line, RUST_RE, ([full, cmt, str, dec, num, fn, id]) => {
      if (cmt) return `<span class="tok-cmt">${escHtml(cmt)}</span>`;
      if (str) return `<span class="tok-str">${escHtml(str)}</span>`;
      if (dec) return `<span class="tok-dec">${escHtml(dec)}</span>`;
      if (num) return `<span class="tok-num">${escHtml(num)}</span>`;
      if (fn) return kws.has(fn) ? `<span class="tok-kw">${escHtml(fn)}</span>` : `<span class="tok-fn">${escHtml(fn)}</span>`;
      if (id) return classifyIdent(id, kws, primTypes);
      return escHtml(full);
    });
  }

  if (nl === 'toml') {
    TOML_RE.lastIndex = 0;
    return runTokenizer(line, TOML_RE, ([full, cmt, str, sec, num, key, boolv]) => {
      if (cmt) return `<span class="tok-cmt">${escHtml(cmt)}</span>`;
      if (str) return `<span class="tok-str">${escHtml(str)}</span>`;
      if (sec) return `<span class="tok-ty">${escHtml(sec)}</span>`;
      if (num) return `<span class="tok-num">${escHtml(num)}</span>`;
      if (key || boolv) return `<span class="tok-kw">${escHtml(full)}</span>`;
      return escHtml(full);
    });
  }

  if (nl === 'json') {
    JSON_RE.lastIndex = 0;
    return runTokenizer(line, JSON_RE, ([full, cmt, key, str, num, kw]) => {
      if (cmt) return `<span class="tok-cmt">${escHtml(cmt)}</span>`;
      if (key) return `<span class="tok-kw">${escHtml(key)}</span>`;
      if (str) return `<span class="tok-str">${escHtml(str)}</span>`;
      if (num) return `<span class="tok-num">${escHtml(num)}</span>`;
      if (kw) return `<span class="tok-kw">${escHtml(kw)}</span>`;
      return escHtml(full);
    });
  }

  const commentPat = nl === 'python' || nl === 'bash' || nl === 'gdscript' ? '#[^\\n]*' : (nl === 'sql' ? '--[^\\n]*' : '\\/\\/[^\\n]*');
  const tokenRe = new RegExp(
    `(${commentPat})|` +
    `("""[\\s\\S]*?"""|'''[\\s\\S]*?'''|"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*')|` +
    `(@[A-Za-z_][\\w.]*)|` +
    `(\\b\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?\\b)|` +
    `(\\b[A-Za-z_][A-Za-z0-9_]*\\b)(?=\\s*\\()|` +
    `(\\b[A-Za-z_][A-Za-z0-9_]*\\b)`,
    'g'
  );
  return runTokenizer(line, tokenRe, ([full, cmt, str, dec, num, fn, id]) => {
    if (cmt) return `<span class="tok-cmt">${escHtml(cmt)}</span>`;
    if (str) return `<span class="tok-str">${escHtml(str)}</span>`;
    if (dec) return `<span class="tok-dec">${escHtml(dec)}</span>`;
    if (num) return `<span class="tok-num">${escHtml(num)}</span>`;
    if (fn) return kws.has(fn) ? `<span class="tok-kw">${escHtml(fn)}</span>` : `<span class="tok-fn">${escHtml(fn)}</span>`;
    if (id) return classifyIdent(id, kws, primTypes);
    return escHtml(full);
  });
}

export function highlightCode(code, lang) {
  return String(code).split('\n').map(ln => highlightLine(ln, lang)).join('\n');
}

export function renderCodeBlock(code, lang, startLine = 1, highlights = []) {
  const hiSet = new Set(highlights);
  const rows = code.split('\n').map((ln, i) => {
    const lnNum = startLine + i;
    const hi = hiSet.has(lnNum) ? ' is-hi' : '';
    return `<div class="code-line${hi}"><span class="ln">${lnNum}</span><span class="lc">${highlightLine(ln, lang)}</span></div>`;
  }).join('');
  return `<div class="code-block" data-lang="${escHtml(lang)}"><div class="code-inner">${rows}</div></div>`;
}
