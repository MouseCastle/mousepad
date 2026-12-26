/**
 * mousepad · Source-Verified #ref-* Drift Verifier & Auto-Sync Engine
 *
 * Keeps code citations alive as repositories evolve:
 *   1. verifyRefsAgainstRepo(doc, repoDir):
 *        Read-only check comparing every #ref-* block's `file:start-end` & code snippet
 *        against the real repository files (MISSING_FILE, OUT_OF_RANGE, EMPTY_SNIPPET,
 *        LINE_DRIFT with moved-line hint, CONTENT_DRIFT).
 *   2. syncRefsInFile(mdPath, repoDir):
 *        Hydrates empty #ref-* code fences directly from source (saves agent output tokens),
 *        auto-tracks uniquely shifted line ranges (updating file:start-end, start=, highlight=),
 *        and refreshes modified snippets in place.
 */
import fs from 'fs';
import path from 'path';

const EXT_LANG = {
  '.js': 'js', '.mjs': 'js', '.cjs': 'js', '.jsx': 'js',
  '.ts': 'ts', '.tsx': 'ts',
  '.py': 'python', '.pyi': 'python',
  '.rs': 'rust',
  '.c': 'c', '.h': 'cpp',
  '.cc': 'cpp', '.cpp': 'cpp', '.cxx': 'cpp', '.hpp': 'cpp', '.hh': 'cpp', '.inl': 'cpp',
  '.cu': 'cuda', '.cuh': 'cuda',
  '.cs': 'csharp',
  '.gd': 'gdscript',
  '.go': 'go',
  '.sh': 'bash', '.bash': 'bash', '.zsh': 'bash', '.ps1': 'powershell',
  '.json': 'json', '.yaml': 'yaml', '.yml': 'yaml', '.toml': 'toml',
  '.html': 'html', '.css': 'css', '.md': 'markdown', '.sql': 'sql'
};

export function inferLangFromPath(relPath) {
  const ext = path.extname(relPath || '').toLowerCase();
  return EXT_LANG[ext] || 'text';
}

/**
 * Parse `path/to/file.ext:12-30#MyClass::step`, `path/to/file.ext:L12-L30`,
 * `path/to/file.ext:12`, `path/to/file.ext#step`, or `path/to/file.ext`.
 */
export function parseFileLoc(fileLoc, fallbackStart = null, fallbackLineCount = 0) {
  const s = String(fileLoc || '');
  if (!s.trim()) return null;
  const hashIdx = s.indexOf('#');
  const locPart = hashIdx >= 0 ? s.slice(0, hashIdx) : s;
  const symbol = hashIdx >= 0 ? (s.slice(hashIdx + 1).trim() || null) : null;

  const m = locPart.match(/^(.+?):L?(\d+)(?:\s*[-–]\s*L?(\d+))?\s*$/);
  if (m) {
    const relPath = m[1];
    const startLine = parseInt(m[2], 10);
    const endLine = m[3] ? parseInt(m[3], 10) : (fallbackLineCount > 1 ? startLine + fallbackLineCount - 1 : startLine);
    return { relPath, startLine, endLine, explicitEnd: Boolean(m[3]), hasLineSpec: true, symbol };
  }
  if (/[\\/.]/.test(locPart)) {
    const hasStart = Number.isFinite(fallbackStart) && fallbackStart > 0 && fallbackLineCount > 0;
    return {
      relPath: locPart,
      startLine: hasStart ? fallbackStart : null,
      endLine: hasStart ? fallbackStart + fallbackLineCount - 1 : null,
      explicitEnd: false,
      hasLineSpec: hasStart,
      symbol
    };
  }
  return null;
}

function formatFileLoc(relPath, startLine, endLine, symbol = null) {
  const base = startLine === endLine ? `${relPath}:${startLine}` : `${relPath}:${startLine}-${endLine}`;
  return symbol ? `${base}#${symbol}` : base;
}

function normLine(ln) {
  return String(ln || '').replace(/\r$/, '').replace(/[ \t]+$/, '');
}

function normTrim(ln) {
  return String(ln || '').trim().replace(/\s+/g, ' ');
}

function isTrivialLine(trimmed) {
  return !trimmed || /^[\{\}\(\)\[\];,]+$/.test(trimmed) || /^else\s*\{?$/.test(trimmed);
}

function multisetDice(listA, listB) {
  if (!listA.length && !listB.length) return 1;
  if (!listA.length || !listB.length) return 0;
  const freq = new Map();
  for (const s of listA) freq.set(s, (freq.get(s) || 0) + 1);
  let overlap = 0;
  for (const s of listB) {
    const c = freq.get(s) || 0;
    if (c > 0) {
      overlap++;
      freq.set(s, c - 1);
    }
  }
  return (2 * overlap) / (listA.length + listB.length);
}

/**
 * Normalized trimmed non-empty line Dice overlap in [0, 1].
 * For 5+ line blocks, weights substantial (non-brace) lines 70% so lone `}` cannot inflate rewrites.
 */
export function lineSimilarity(aLines, bLines) {
  const aAll = aLines.map(normTrim).filter(Boolean);
  const bAll = bLines.map(normTrim).filter(Boolean);
  if (!aAll.length || !bAll.length) return 0;
  const allScore = multisetDice(aAll, bAll);
  if (Math.max(aAll.length, bAll.length) < 5) return allScore;
  const aSubst = aAll.filter(l => !isTrivialLine(l));
  const bSubst = bAll.filter(l => !isTrivialLine(l));
  if (!aSubst.length || !bSubst.length) return allScore;
  return 0.7 * multisetDice(aSubst, bSubst) + 0.3 * allScore;
}

const CTRL_KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'catch', 'return', 'else', 'try', 'do', 'new', 'delete', 'sizeof']);

function extractSignatureHint(lines) {
  for (const raw of lines.slice(0, 6)) {
    const t = normTrim(raw);
    if (!t || /^(\/\/|\/\*|\*|#|--|"""|''')/.test(t)) continue;
    let m;
    if ((m = t.match(/^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|class|interface|type)\s+([A-Za-z_$][\w$]*)/))) {
      return m[1];
    }
    if ((m = t.match(/^(?:async\s+)?(?:def|class)\s+([A-Za-z_]\w*)/))) {
      return m[1];
    }
    if ((m = t.match(/^(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?(?:fn|struct|enum|trait|impl)\s+([A-Za-z_]\w*)/))) {
      return m[1];
    }
    if ((m = t.match(/^func\s+(?:\([^)]+\)\s*)?([A-Za-z_]\w*)/))) {
      return m[1];
    }
    if ((m = t.match(/(?:^|\s)([A-Za-z_]\w*(?:::[A-Za-z_~]\w*)?)\s*\([^;]*\)\s*(?:const\s*)?(?:noexcept\s*)?(?:override\s*)?(?:final\s*)?(?:->\s*[^{]+)?\{?$/))) {
      const name = m[1];
      const tail = name.split('::').pop();
      if (!CTRL_KEYWORDS.has(tail)) return name;
    }
    break;
  }
  return null;
}

function escapeRe(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const MAX_DECL_HEADER_LINES = 16;
const MAX_DECL_WALKBACK_LINES = 4;
const DECL_KEYWORD_RE = /^(?:(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|class|interface|type)\b|(?:async\s+)?(?:def|class)\b|(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?(?:const\s+)?(?:extern\s+(?:"[^"]*"\s+)?)?(?:fn|struct|enum|trait|impl)\b|func\b|template\s*<)/;
const PYTHON_DEF_RE = /^(?:async\s+)?(?:def|class)\b/;
const LEADING_DECL_LINE_RE = /^(?:template\s*<.*|(?:\[\[[^\]]*\]\]\s*)+|[A-Za-z_~][\w:<>,\s*&]*)$/;

function isSingleCharLiteral(ln, idx) {
  if (ln[idx] !== "'" || idx + 2 >= ln.length) return false;
  if (ln[idx + 1] === '\\') return idx + 3 < ln.length && ln[idx + 3] === "'";
  return ln[idx + 2] === "'";
}

function matchOperatorAngle(ln, idx) {
  const before = ln.slice(0, idx);
  if (!/\boperator\s*$/.test(before)) return 0;
  const rest = ln.slice(idx);
  const m = rest.match(/^(?:<<=|>>=|<=>|<<|>>|<=|>=|<|>)/);
  return m ? m[0].length : 0;
}

/**
 * Bounded scan of a declaration header starting at `startIdx`, tracking nested delimiters
 * `()`, `[]`, `<>`, nested `{}` inside params/initializers, comments, and literals.
 * Stops at the function-body opening `{`, Python header `:`, statement `;`, or `maxLines`.
 */
function scanDeclHeader(lines, startIdx, maxLines = MAX_DECL_HEADER_LINES) {
  const limit = Math.min(lines.length, startIdx + maxLines);
  const firstTrim = normTrim(lines[startIdx] || '');
  const isPythonDef = PYTHON_DEF_RE.test(firstTrim);

  let inBlockComment = false;
  let inDoubleQuote = false;
  let parenDepth = 0;
  let bracketDepth = 0;
  let angleDepth = 0;
  let nestedBraceDepth = 0;
  let sawParenOpen = false;
  let sawParenClose = false;
  let sawCtorInitColon = false;
  let unbalanced = false;
  let lastNonSpace = '';
  const parts = [];

  for (let k = startIdx; k < limit; k++) {
    const ln = lines[k];
    let buf = '';
    for (let c = 0; c < ln.length; c++) {
      const ch = ln[c];
      const next = c + 1 < ln.length ? ln[c + 1] : '';

      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          c++;
          buf += ' ';
        }
        continue;
      }
      if (inDoubleQuote) {
        buf += ch;
        if (ch === '\\' && c + 1 < ln.length) {
          buf += ln[++c];
        } else if (ch === '"') {
          inDoubleQuote = false;
          lastNonSpace = '"';
        }
        continue;
      }
      if (ch === '/' && next === '/') {
        buf += ' ';
        break;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        c++;
        buf += ' ';
        continue;
      }
      if (isPythonDef && ch === '#') {
        buf += ' ';
        break;
      }
      if (ch === '"') {
        inDoubleQuote = true;
        buf += ch;
        continue;
      }
      if (ch === "'" && isSingleCharLiteral(ln, c)) {
        const end = ln[c + 1] === '\\' ? c + 3 : c + 2;
        buf += ln.slice(c, end + 1);
        c = end;
        lastNonSpace = "'";
        continue;
      }

      // Skip arrow tokens `->` and `=>` without affecting angleDepth
      if ((ch === '-' || ch === '=') && next === '>') {
        buf += ch + next;
        c++;
        lastNonSpace = '>';
        continue;
      }

      // Skip C++ operator< / operator<= / operator<< / operator>> / operator<=>
      if ((ch === '<' || ch === '>') && parenDepth === 0 && bracketDepth === 0 && nestedBraceDepth === 0) {
        const opLen = matchOperatorAngle(ln, c);
        if (opLen > 0) {
          buf += ln.slice(c, c + opLen);
          c += opLen - 1;
          lastNonSpace = ln[c];
          continue;
        }
      }

      if (ch === '(') {
        parenDepth++;
        sawParenOpen = true;
        buf += ch;
        lastNonSpace = ch;
        continue;
      }
      if (ch === ')') {
        if (parenDepth === 0) {
          unbalanced = true;
        } else {
          if (nestedBraceDepth > 0) unbalanced = true;
          parenDepth--;
          if (parenDepth === 0) sawParenClose = true;
        }
        buf += ch;
        lastNonSpace = ch;
        continue;
      }
      if (ch === '[') {
        bracketDepth++;
        buf += ch;
        lastNonSpace = ch;
        continue;
      }
      if (ch === ']') {
        if (bracketDepth === 0) unbalanced = true;
        else bracketDepth--;
        buf += ch;
        lastNonSpace = ch;
        continue;
      }

      const topLevel = parenDepth === 0 && bracketDepth === 0 && nestedBraceDepth === 0;

      if (topLevel && ch === '<') {
        if (next === '=' || next === '<') {
          buf += ch + next;
          c++;
          lastNonSpace = next;
        } else {
          angleDepth++;
          buf += ch;
          lastNonSpace = ch;
        }
        continue;
      }
      if (topLevel && ch === '>' && angleDepth > 0) {
        angleDepth--;
        buf += ch;
        lastNonSpace = ch;
        continue;
      }

      if (ch === '{') {
        if (topLevel && angleDepth === 0) {
          // C++ constructor member-initializer list brace (e.g. `Foo(int a) : x{a} {`)
          if (sawCtorInitColon && /[A-Za-z0-9_>]/.test(lastNonSpace)) {
            nestedBraceDepth++;
            buf += ch;
            lastNonSpace = ch;
            continue;
          }
          parts.push(buf);
          return {
            kind: 'brace',
            braceLine: k,
            braceCol: c,
            colonLine: -1,
            headerRaw: parts.join(' '),
            unbalanced,
            truncatedByBound: false,
            sawParenOpen,
            sawParenClose
          };
        }
        nestedBraceDepth++;
        buf += ch;
        lastNonSpace = ch;
        continue;
      }
      if (ch === '}') {
        if (nestedBraceDepth > 0) {
          nestedBraceDepth--;
          buf += ch;
          lastNonSpace = ch;
          continue;
        }
        unbalanced = true;
        parts.push(buf);
        return {
          kind: 'incomplete',
          braceLine: -1,
          braceCol: -1,
          colonLine: -1,
          headerRaw: parts.join(' '),
          unbalanced: true,
          truncatedByBound: false,
          sawParenOpen,
          sawParenClose
        };
      }

      if (topLevel && angleDepth === 0 && ch === ';') {
        parts.push(buf);
        return {
          kind: 'statement',
          braceLine: -1,
          braceCol: -1,
          colonLine: -1,
          headerRaw: parts.join(' '),
          unbalanced,
          truncatedByBound: false,
          sawParenOpen,
          sawParenClose
        };
      }

      if (topLevel && angleDepth === 0 && ch === ':') {
        if (next === ':') {
          buf += '::';
          c++;
          lastNonSpace = ':';
          continue;
        }
        if (isPythonDef) {
          const rest = ln.slice(c + 1).replace(/#.*$/, '').trim();
          if (!rest) {
            parts.push(buf);
            return {
              kind: 'indent',
              braceLine: -1,
              braceCol: -1,
              colonLine: k,
              headerRaw: parts.join(' '),
              unbalanced,
              truncatedByBound: false,
              sawParenOpen,
              sawParenClose
            };
          }
        } else if (sawParenClose) {
          sawCtorInitColon = true;
        }
      }

      buf += ch;
      if (!/\s/.test(ch)) lastNonSpace = ch;
    }
    parts.push(buf);
  }

  const unclosed = parenDepth !== 0 || bracketDepth !== 0 || angleDepth !== 0 || nestedBraceDepth !== 0 || inBlockComment || inDoubleQuote;
  return {
    kind: 'incomplete',
    braceLine: -1,
    braceCol: -1,
    colonLine: -1,
    headerRaw: parts.join(' '),
    unbalanced: unbalanced || unclosed,
    truncatedByBound: limit < lines.length,
    sawParenOpen,
    sawParenClose
  };
}

function normalizeDeclHeader(raw) {
  let s = String(raw || '').replace(/\s+/g, ' ').trim();
  s = s.replace(/\s*\{\s*$/, '').replace(/\s*:\s*$/, '').trim();
  s = s
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/,\s*\)/g, ')')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\[\s+/g, '[')
    .replace(/\s+\]/g, ']')
    .replace(/\{\s+/g, '{')
    .replace(/\s+\}/g, '}')
    .replace(/<\s+/g, '<')
    .replace(/(?<![-=])\s+>/g, '>');
  return s.trim();
}

function stripLeadingTemplateAndAttrs(s) {
  let cur = s.trim();
  for (let pass = 0; pass < 6; pass++) {
    const before = cur;
    if (cur.startsWith('[[')) {
      let d = 0;
      let end = -1;
      for (let i = 0; i < cur.length; i++) {
        if (cur[i] === '[') d++;
        else if (cur[i] === ']') { d--; if (d === 0) { end = i; break; } }
      }
      if (end > 0) cur = cur.slice(end + 1).trim();
    }
    const tm = cur.match(/^template\s*</);
    if (tm) {
      let d = 0;
      let end = -1;
      for (let i = tm[0].length - 1; i < cur.length; i++) {
        if (cur[i] === '<') d++;
        else if (cur[i] === '>') { d--; if (d === 0) { end = i; break; } }
      }
      if (end > 0) cur = cur.slice(end + 1).trim();
    }
    if (cur === before) break;
  }
  return cur;
}

const SKIP_SPECIFIER_PARENS = new Set(['decltype', 'alignas', '__attribute__', '__declspec', 'typeof']);

function extractNameFromDeclHeader(headerNorm) {
  if (!headerNorm) return null;
  const s = stripLeadingTemplateAndAttrs(headerNorm);
  if (!s) return null;

  let m;
  if ((m = s.match(/^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|class|interface|type)\s+([A-Za-z_$][\w$]*)/))) {
    return m[1];
  }
  if ((m = s.match(/^(?:async\s+)?(?:def|class)\s+([A-Za-z_]\w*)/))) {
    return m[1];
  }
  if ((m = s.match(/^(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?(?:const\s+)?(?:extern\s+(?:"[^"]*"\s+)?)?(?:fn|struct|enum|trait|impl)\s+(?:<[^>]+>\s*)?([A-Za-z_]\w*)/))) {
    return m[1];
  }
  if ((m = s.match(/^func\s+(?:\([^)]+\)\s*)?([A-Za-z_]\w*)/))) {
    return m[1];
  }
  if ((m = s.match(/^(?:(?:export|public|private|protected|internal|abstract|final|sealed|static)\s+)*(?:class|struct|enum(?:\s+class)?)\s+([A-Za-z_]\w*(?:::[A-Za-z_]\w*)?)/))) {
    return m[1];
  }

  // Locate the first top-level parameter list `(...)` (skipping leading specifier parens like decltype(...))
  let angle = 0;
  let openIdx = -1;
  let closeIdx = -1;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '<') {
      const opLen = matchOperatorAngle(s, i);
      if (opLen > 0) { i += opLen - 1; continue; }
      angle++;
    } else if (ch === '>' && angle > 0) {
      angle--;
    } else if (ch === '(' && angle === 0) {
      let pDepth = 0;
      let endP = -1;
      for (let j = i; j < s.length; j++) {
        if (s[j] === '(') pDepth++;
        else if (s[j] === ')') {
          pDepth--;
          if (pDepth === 0) { endP = j; break; }
        }
      }
      if (endP === -1) return null;
      const prevWordM = s.slice(0, i).trim().match(/([A-Za-z_]\w*)$/);
      if (prevWordM && SKIP_SPECIFIER_PARENS.has(prevWordM[1])) {
        i = endP;
        continue;
      }
      openIdx = i;
      closeIdx = endP;
      break;
    }
  }
  if (openIdx <= 0 || closeIdx === -1) return null;

  const beforeParen = s.slice(0, openIdx).trim();
  if (!beforeParen || /[;=]/.test(beforeParen)) return null;

  // Reject statements starting with control keywords
  const firstWordM = beforeParen.match(/^([A-Za-z_]\w*)\b/);
  if (firstWordM && CTRL_KEYWORDS.has(firstWordM[1])) return null;

  const opM = beforeParen.match(/(?:^|\s)((?:[A-Za-z_]\w*::)?operator\s*(?:<<=|>>=|<=>|<<|>>|<=|>=|==|!=|&&|\|\||\+\+|--|->\*?|new\[\]|delete\[\]|new|delete|\(\)|\[\]|[+\-*/%^&|~!=<>]))$/);
  if (opM) return opM[1].replace(/\s+/g, '');

  const nameM = beforeParen.match(/(?:^|[\s*&>])([A-Za-z_~]\w*(?:::[A-Za-z_~]\w*)?)$/);
  if (!nameM) return null;
  const name = nameM[1];
  const tail = name.split('::').pop();
  if (CTRL_KEYWORDS.has(tail)) return null;
  return name;
}

function looksLikeIncompleteDecl(headerRaw) {
  const norm = normalizeDeclHeader(headerRaw);
  if (!norm) return false;
  const s = stripLeadingTemplateAndAttrs(norm);
  if (!s) return false;
  if (DECL_KEYWORD_RE.test(norm) || DECL_KEYWORD_RE.test(s)) return true;

  const openIdx = s.indexOf('(');
  if (openIdx <= 0) return false;
  const beforeParen = s.slice(0, openIdx).trim();
  if (!beforeParen || /[;=]/.test(beforeParen)) return false;

  const firstWordM = beforeParen.match(/^([A-Za-z_]\w*)\b/);
  if (firstWordM && CTRL_KEYWORDS.has(firstWordM[1])) return false;

  // Require a type/qualifier prefix before the identifier (avoid flagging bare calls like `process(\n arg1`)
  const nameM = beforeParen.match(/^(.*\S)\s+([A-Za-z_~]\w*(?:::[A-Za-z_~]\w*)?)$/);
  if (!nameM) return false;
  const tail = nameM[2].split('::').pop();
  return !CTRL_KEYWORDS.has(tail);
}

function countBodyBraces(lines, braceLine, braceCol) {
  let depth = 0;
  let opened = false;
  let closedAt = -1;
  let inBlockComment = false;
  let inDoubleQuote = false;

  for (let k = braceLine; k < lines.length; k++) {
    const ln = lines[k];
    const startCol = k === braceLine ? braceCol : 0;
    for (let c = startCol; c < ln.length; c++) {
      const ch = ln[c];
      const next = c + 1 < ln.length ? ln[c + 1] : '';

      if (inBlockComment) {
        if (ch === '*' && next === '/') { inBlockComment = false; c++; }
        continue;
      }
      if (inDoubleQuote) {
        if (ch === '\\' && c + 1 < ln.length) { c++; }
        else if (ch === '"') { inDoubleQuote = false; }
        continue;
      }
      if (ch === '/' && next === '/') break;
      if (ch === '/' && next === '*') { inBlockComment = true; c++; continue; }
      if (ch === '"') { inDoubleQuote = true; continue; }
      if (ch === "'" && isSingleCharLiteral(ln, c)) {
        c = ln[c + 1] === '\\' ? c + 3 : c + 2;
        continue;
      }

      if (ch === '{') {
        depth++;
        opened = true;
      } else if (ch === '}') {
        depth--;
        if (opened && depth === 0 && closedAt === -1) {
          closedAt = k;
        }
      }
    }
    if (opened && depth <= 0 && closedAt !== -1) {
      return { opened, depth, closedAt };
    }
  }
  return { opened, depth, closedAt };
}

function walkBackDeclStart(srcLines, startIdx) {
  const curTrim = (srcLines[startIdx] || '').trim();
  if (DECL_KEYWORD_RE.test(curTrim)) {
    // Allow walking back over `template<...>` or `[[...]]` only
    let idx = startIdx;
    for (let step = 0; step < MAX_DECL_WALKBACK_LINES && idx > 0; step++) {
      const prev = srcLines[idx - 1].trim();
      if (/^(?:template\s*<|\[\[)/.test(prev) && !/[;{}]$/.test(prev)) idx--;
      else break;
    }
    return idx;
  }

  let idx = startIdx;
  for (let step = 0; step < MAX_DECL_WALKBACK_LINES && idx > 0; step++) {
    const prev = srcLines[idx - 1].trim();
    if (!prev) break;
    if (/^(?:\/\/|\/\*|\*|#|--)/.test(prev)) break;
    if (/[;{}():=]$/.test(prev) || /[;{}()=]/.test(prev)) {
      if (!/^(?:template\s*<|\[\[)/.test(prev) || /[;{}]$/.test(prev)) break;
    }
    const firstWordM = prev.match(/^([A-Za-z_]\w*)\b/);
    if (firstWordM && CTRL_KEYWORDS.has(firstWordM[1])) break;
    if (!LEADING_DECL_LINE_RE.test(prev)) break;
    idx--;
  }
  return idx;
}

function findEnclosingBlock(srcLines, startIdx) {
  const n = srcLines.length;
  const headerScan = scanDeclHeader(srcLines, startIdx, MAX_DECL_HEADER_LINES);

  if (headerScan.kind === 'brace') {
    const declStart = walkBackDeclStart(srcLines, startIdx);
    const body = countBodyBraces(srcLines, headerScan.braceLine, headerScan.braceCol);
    if (body.opened && body.closedAt !== -1) {
      return { start: declStart + 1, end: body.closedAt + 1 };
    }
    return { start: declStart + 1, end: Math.min(n, declStart + 40) };
  }

  if (headerScan.kind === 'indent') {
    const baseIndent = (srcLines[startIdx].match(/^(\s*)/) || ['', ''])[1].length;
    let endIdx = headerScan.colonLine;
    for (let k = headerScan.colonLine + 1; k < n; k++) {
      const ln = srcLines[k];
      if (!ln.trim()) continue;
      const ind = (ln.match(/^(\s*)/) || ['', ''])[1].length;
      if (ind <= baseIndent) break;
      endIdx = k;
    }
    return { start: startIdx + 1, end: endIdx + 1 };
  }

  return { start: startIdx + 1, end: startIdx + 1 };
}

/**
 * Locate definition blocks matching `symbol` (e.g. `MyClass::step` or `step`) in `srcLines`.
 */
function findSymbolBlocks(srcLines, symbol) {
  if (!symbol) return [];
  const fullEsc = escapeRe(symbol);
  const shortSym = symbol.includes('::') ? symbol.split('::').pop() : (symbol.includes('.') ? symbol.split('.').pop() : symbol);
  const shortEsc = escapeRe(shortSym);
  const fullRe = new RegExp(`(?:^|[^\\w:])${fullEsc}(?:\\s*\\(|\\s*[:{<]|\\s+extends\\b|\\s+implements\\b|\\s*=\\s*(?:async\\s*)?(?:\\(|function\\b))`);
  const defRe = new RegExp(`(?:function|class|def|fn|struct|enum|trait|impl|func|interface|type)\\s+${shortEsc}\\b|(?:^|[^\\w.])${shortEsc}\\s*\\([^;]*\\)\\s*(?:const\\s*)?(?:noexcept\\s*)?(?:override\\s*)?\\{?\\s*$`);

  const exactHits = [];
  const shortHits = [];
  for (let i = 0; i < srcLines.length; i++) {
    const ln = srcLines[i];
    const tr = ln.trim();
    if (!tr || /^(\/\/|\/\*|\*|#|--)/.test(tr)) continue;
    if (/^(?:return|if|for|while|switch|catch|else|throw|case|delete)\b/.test(tr)) continue;
    if (fullRe.test(ln)) exactHits.push(i);
    else if (shortSym !== symbol && defRe.test(ln)) shortHits.push(i);
    else if (shortSym === symbol && defRe.test(ln)) exactHits.push(i);
  }
  const indices = exactHits.length ? exactHits : shortHits;
  const blocks = [];
  const seen = new Set();
  for (const idx of indices) {
    const blk = findEnclosingBlock(srcLines, idx);
    const key = `${blk.start}:${blk.end}`;
    if (!seen.has(key)) {
      seen.add(key);
      blocks.push(blk);
    }
  }
  return blocks;
}

function inspectDefinitionBlock(lines) {
  const emptyResult = {
    isCompleteBlock: false,
    identityEstablished: false,
    identityUncertain: false,
    name: null,
    headerNorm: null,
    canonicalLines: null
  };
  if (!Array.isArray(lines) || !lines.length) return emptyResult;

  let firstIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = normTrim(lines[i]);
    if (!t || /^(\/\/|\/\*|\*|#|--|"""|''')/.test(t)) continue;
    firstIdx = i;
    break;
  }
  if (firstIdx === -1) return emptyResult;

  const headerScan = scanDeclHeader(lines, firstIdx, MAX_DECL_HEADER_LINES);

  if (headerScan.kind === 'statement') {
    return emptyResult;
  }

  if (headerScan.kind === 'incomplete') {
    if (looksLikeIncompleteDecl(headerScan.headerRaw)) {
      return {
        isCompleteBlock: false,
        identityEstablished: false,
        identityUncertain: true,
        name: null,
        headerNorm: null,
        canonicalLines: null
      };
    }
    return emptyResult;
  }

  const headerNorm = normalizeDeclHeader(headerScan.headerRaw);
  const name = extractNameFromDeclHeader(headerNorm);
  if (headerScan.unbalanced) {
    if (name || looksLikeIncompleteDecl(headerScan.headerRaw)) {
      return {
        isCompleteBlock: false,
        identityEstablished: false,
        identityUncertain: true,
        name,
        headerNorm: null,
        canonicalLines: null
      };
    }
    return emptyResult;
  }
  if (!name) return emptyResult;

  let lastNonEmpty = -1;
  for (let k = lines.length - 1; k >= 0; k--) {
    if (lines[k].trim()) { lastNonEmpty = k; break; }
  }

  if (headerScan.kind === 'brace') {
    const body = countBodyBraces(lines, headerScan.braceLine, headerScan.braceCol);
    const isCompleteBlock = body.opened && body.depth === 0 && body.closedAt === lastNonEmpty;
    let canonicalLines = null;
    if (isCompleteBlock) {
      const afterBrace = lines[headerScan.braceLine].slice(headerScan.braceCol + 1).trim();
      const tail = lines.slice(headerScan.braceLine + 1);
      canonicalLines = afterBrace ? [headerNorm, afterBrace, ...tail] : [headerNorm, ...tail];
    }
    return {
      isCompleteBlock,
      identityEstablished: true,
      identityUncertain: false,
      name,
      headerNorm,
      canonicalLines
    };
  }

  if (headerScan.kind === 'indent') {
    const baseIndent = (lines[firstIdx].match(/^(\s*)/) || ['', ''])[1].length;
    let hasBody = false;
    let validIndent = true;
    for (let k = headerScan.colonLine + 1; k < lines.length; k++) {
      if (!lines[k].trim()) continue;
      const ind = (lines[k].match(/^(\s*)/) || ['', ''])[1].length;
      if (ind <= baseIndent) { validIndent = false; break; }
      hasBody = true;
    }
    const isCompleteBlock = hasBody && validIndent;
    const canonicalLines = isCompleteBlock ? [headerNorm, ...lines.slice(headerScan.colonLine + 1)] : null;
    return {
      isCompleteBlock,
      identityEstablished: true,
      identityUncertain: false,
      name,
      headerNorm,
      canonicalLines
    };
  }

  return emptyResult;
}

function areDefsCompatible(existingDef, candDef) {
  if (!existingDef) return true;
  if (existingDef.identityUncertain) return false;
  if (!existingDef.isCompleteBlock) return true;
  if (!candDef || !candDef.isCompleteBlock || !candDef.identityEstablished) return false;
  return candDef.name === existingDef.name && candDef.headerNorm === existingDef.headerNorm;
}

function defSimilarity(aLines, aDef, bLines, bDef) {
  const raw = lineSimilarity(aLines, bLines);
  if (aDef && bDef && aDef.canonicalLines && bDef.canonicalLines && areDefsCompatible(aDef, bDef)) {
    return Math.max(raw, lineSimilarity(aDef.canonicalLines, bDef.canonicalLines));
  }
  return raw;
}

function findBestWindow(srcLines, existingLines, origStart = 1, explicitSymbol = null) {
  const L = existingLines.length;
  if (!srcLines.length) return null;

  const existingDef = inspectDefinitionBlock(existingLines);
  if (existingDef.identityUncertain) return null;

  const candidates = [];
  const seen = new Set();
  const pushCand = (start, end, matchedBy) => {
    if (start < 1 || end < start || end > srcLines.length) return;
    const key = `${start}:${end}`;
    if (seen.has(key)) return;
    seen.add(key);
    const slice = srcLines.slice(start - 1, end);
    const candDef = existingDef.isCompleteBlock ? inspectDefinitionBlock(slice) : null;
    if (existingDef.isCompleteBlock && !areDefsCompatible(existingDef, candDef)) return;
    const sim = L > 0 ? defSimilarity(existingLines, existingDef, slice, candDef) : 1;
    candidates.push({ start, end, similarity: sim, matchedBy });
  };

  // Step A: Explicit #symbol or inferred signature header
  const sym = explicitSymbol || existingDef.name || extractSignatureHint(existingLines);
  const symList = [];
  if (sym) symList.push(sym);
  if (existingDef.name && existingDef.name !== sym) symList.push(existingDef.name);

  for (const s of symList) {
    const blocks = findSymbolBlocks(srcLines, s);
    for (const blk of blocks) {
      pushCand(blk.start, blk.end, 'symbol');
      if (!existingDef.isCompleteBlock && L > 0 && blk.start + L - 1 <= srcLines.length) {
        pushCand(blk.start, blk.start + L - 1, 'symbol');
      }
    }
  }

  // Step B: Sliding-window scan for partial (non-complete-definition) excerpts only
  if (!existingDef.isCompleteBlock && L > 0 && L <= srcLines.length) {
    const baseHits = [];
    for (let i = 0; i <= srcLines.length - L; i++) {
      const sim = lineSimilarity(existingLines, srcLines.slice(i, i + L));
      if (sim >= 0.35) {
        baseHits.push({ start: i + 1, end: i + L, sim });
        pushCand(i + 1, i + L, 'window');
      }
    }
    if (L >= 5 && baseHits.length) {
      baseHits.sort((a, b) => b.sim - a.sim);
      const minLen = Math.max(2, Math.floor(L * 0.8));
      const maxLen = Math.ceil(L * 1.2);
      for (const h of baseHits.slice(0, 5)) {
        for (let len = minLen; len <= maxLen; len++) {
          if (len === L) continue;
          pushCand(h.start, h.start + len - 1, 'window');
        }
      }
    }
  }

  if (!candidates.length) return null;
  const anchor = Number.isFinite(origStart) && origStart > 0 ? origStart : 1;
  candidates.sort((a, b) => {
    if (Math.abs(b.similarity - a.similarity) > 0.02) return b.similarity - a.similarity;
    if (a.matchedBy !== b.matchedBy) return a.matchedBy === 'symbol' ? -1 : 1;
    return Math.abs(a.start - anchor) - Math.abs(b.start - anchor);
  });

  if (existingDef.isCompleteBlock && candidates.length > 1) {
    const viable = candidates.filter(c => c.similarity >= 0.55);
    if (viable.length > 1 && Math.abs(viable[0].similarity - viable[1].similarity) <= 0.05) {
      return { ...viable[0], ambiguous: true, candidates: viable };
    }
  }
  return candidates[0];
}

function slicesEqual(aLines, bLines) {
  if (aLines.length !== bLines.length) return false;
  for (let i = 0; i < aLines.length; i++) {
    if (normLine(aLines[i]) !== normLine(bLines[i])) return false;
  }
  return true;
}

/**
 * Find all 1-based start lines where `needleLines` appears verbatim (ignoring trailing spaces) in `haystackLines`.
 */
function findSnippetMatches(haystackLines, needleLines) {
  if (!needleLines.length || needleLines.every(l => !normLine(l))) return [];
  const matches = [];
  const limit = haystackLines.length - needleLines.length;
  for (let i = 0; i <= limit; i++) {
    let ok = true;
    for (let j = 0; j < needleLines.length; j++) {
      if (normLine(haystackLines[i + j]) !== normLine(needleLines[j])) {
        ok = false;
        break;
      }
    }
    if (ok) matches.push(i + 1);
  }
  return matches;
}

function readRepoLines(repoDir, relPath, cache) {
  const abs = path.resolve(repoDir, relPath);
  if (cache.has(abs)) return cache.get(abs);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    cache.set(abs, null);
    return null;
  }
  const lines = fs.readFileSync(abs, 'utf8').replace(/\r\n/g, '\n').split('\n');
  // Trim single trailing empty element from EOF newline so line count matches editors
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  cache.set(abs, lines);
  return lines;
}

function formatCandidateSpans(blocks) {
  return blocks.map(b => `L${b.start}-${b.end}`).join(', ');
}

function resolveSymbolOnlyBlock(srcLines, blocks, existingLines) {
  if (!blocks.length) return { status: 'missing' };
  const isEmpty = !existingLines.length || existingLines.every(l => !l.trim());
  const existingDef = isEmpty ? null : inspectDefinitionBlock(existingLines);
  if (existingDef && existingDef.identityUncertain) {
    return { status: 'incomplete' };
  }

  if (blocks.length === 1) {
    const blk = blocks[0];
    if (isEmpty) return { status: 'matched', block: blk, exact: false };
    const blkLines = srcLines.slice(blk.start - 1, blk.end);
    if (slicesEqual(existingLines, blkLines)) {
      return { status: 'matched', block: blk, exact: true };
    }
    const candDef = inspectDefinitionBlock(blkLines);
    const compat = areDefsCompatible(existingDef, candDef);
    const sim = compat ? defSimilarity(existingLines, existingDef, blkLines, candDef) : 0;
    if (compat && sim >= 0.55) {
      return { status: 'matched', block: blk, exact: false, similarity: sim };
    }
    return { status: 'rewritten', block: blk, similarity: compat ? sim : 0 };
  }

  // Multiple definitions share the same symbol name (e.g. overloads): never pick blocks[0] blindly
  if (isEmpty) {
    return { status: 'ambiguous', reason: 'empty', candidates: blocks };
  }

  const exactMatches = blocks.filter(blk => slicesEqual(existingLines, srcLines.slice(blk.start - 1, blk.end)));
  if (exactMatches.length === 1) {
    return { status: 'matched', block: exactMatches[0], exact: true };
  }
  if (exactMatches.length > 1) {
    return { status: 'ambiguous', reason: 'multiple-exact', candidates: exactMatches };
  }

  const scored = blocks
    .map(blk => {
      const blkLines = srcLines.slice(blk.start - 1, blk.end);
      const candDef = inspectDefinitionBlock(blkLines);
      const compat = areDefsCompatible(existingDef, candDef);
      return { blk, compat, sim: compat ? defSimilarity(existingLines, existingDef, blkLines, candDef) : 0 };
    })
    .filter(x => x.compat && x.sim >= 0.55)
    .sort((a, b) => b.sim - a.sim);

  if (scored.length === 1) {
    return { status: 'matched', block: scored[0].blk, exact: false, similarity: scored[0].sim };
  }
  if (scored.length > 1) {
    return { status: 'ambiguous', reason: 'multiple-similar', candidates: scored.map(x => x.blk) };
  }
  return { status: 'ambiguous', reason: 'no-match', candidates: blocks };
}

/**
 * Verify all #ref-* blocks in a parsed document against `repoDir` (read-only).
 * Returns `{ warnings, findings }`.
 */
export function verifyRefsAgainstRepo(doc, repoDir) {
  const absRepo = path.resolve(repoDir);
  const cache = new Map();
  const warnings = [];
  const findings = [];

  for (const id of (doc.refOrder || [])) {
    const ref = doc.refs[id];
    if (!ref) continue;
    const docLines = ref.code ? ref.code.split('\n') : [];
    const fallbackStart = ref.hasExplicitStart === false ? null : ref.startLine;
    const loc = parseFileLoc(ref.fileLoc, fallbackStart, docLines.length);
    if (!loc) continue;

    const srcLines = readRepoLines(absRepo, loc.relPath, cache);
    if (!srcLines) {
      const msg = `ref drift (#${id}): MISSING_FILE "${loc.relPath}"`;
      warnings.push(msg);
      findings.push({ id, kind: 'MISSING_FILE', relPath: loc.relPath, message: msg });
      continue;
    }

    if (!loc.hasLineSpec) {
      if (loc.symbol) {
        const blocks = findSymbolBlocks(srcLines, loc.symbol);
        const isEmpty = !docLines.length || docLines.every(l => !l.trim());
        const resolved = resolveSymbolOnlyBlock(srcLines, blocks, docLines);
        if (resolved.status === 'missing') {
          const msg = `ref drift (#${id}): SEMANTIC_REWRITE_REQUIRED ${loc.relPath}#${loc.symbol} (symbol not found)`;
          warnings.push(msg);
          findings.push({ id, kind: 'SEMANTIC_REWRITE_REQUIRED', relPath: loc.relPath, symbol: loc.symbol, similarity: 0, message: msg });
        } else if (resolved.status === 'incomplete') {
          const msg = `ref drift (#${id}): INCOMPLETE_DECLARATION ${loc.relPath}#${loc.symbol} (declaration identity could not be established within bounded scan) — review manually`;
          warnings.push(msg);
          findings.push({ id, kind: 'INCOMPLETE_DECLARATION', relPath: loc.relPath, symbol: loc.symbol, message: msg });
        } else if (resolved.status === 'ambiguous') {
          const spans = formatCandidateSpans(resolved.candidates);
          const msg = `ref drift (#${id}): AMBIGUOUS_SYMBOL ${loc.relPath}#${loc.symbol} (${resolved.candidates.length} candidates: ${spans}) — specify line range manually`;
          warnings.push(msg);
          findings.push({ id, kind: 'AMBIGUOUS_SYMBOL', relPath: loc.relPath, symbol: loc.symbol, candidates: resolved.candidates, reason: resolved.reason, message: msg });
        } else if (resolved.status === 'rewritten') {
          const pct = Math.round(resolved.similarity * 100);
          const msg = `ref drift (#${id}): SEMANTIC_REWRITE_REQUIRED ${loc.relPath}#${loc.symbol} (similarity ${pct}% — review prose & citation manually)`;
          warnings.push(msg);
          findings.push({ id, kind: 'SEMANTIC_REWRITE_REQUIRED', relPath: loc.relPath, symbol: loc.symbol, similarity: resolved.similarity, message: msg });
        } else if (isEmpty) {
          const blk = resolved.block;
          const msg = `ref drift (#${id}): EMPTY_SNIPPET ${loc.relPath}:${blk.start}-${blk.end}#${loc.symbol} (run with --sync-refs to populate)`;
          warnings.push(msg);
          findings.push({ id, kind: 'EMPTY_SNIPPET', relPath: loc.relPath, startLine: blk.start, endLine: blk.end, symbol: loc.symbol, message: msg });
        } else if (!resolved.exact) {
          const blk = resolved.block;
          const pct = Math.round((resolved.similarity || 0) * 100);
          const msg = `ref drift (#${id}): CONTENT_DRIFT ${loc.relPath}:${blk.start}-${blk.end}#${loc.symbol} (source modified, similarity ${pct}%)`;
          warnings.push(msg);
          findings.push({ id, kind: 'CONTENT_DRIFT', relPath: loc.relPath, startLine: blk.start, endLine: blk.end, symbol: loc.symbol, similarity: resolved.similarity, message: msg });
        }
      }
      continue;
    }

    const { startLine, endLine } = loc;
    if (startLine < 1 || endLine < startLine || endLine > srcLines.length) {
      const docDef = docLines.length ? inspectDefinitionBlock(docLines) : null;
      const moved = (!docDef || !docDef.identityUncertain) && docLines.length ? findSnippetMatches(srcLines, docLines) : [];
      const bestWin = (!docDef || !docDef.identityUncertain) && !moved.length && docLines.length ? findBestWindow(srcLines, docLines, startLine, loc.symbol) : null;
      const hintStart = moved.length === 1 ? moved[0] : (bestWin && !bestWin.ambiguous && bestWin.similarity >= 0.55 ? bestWin.start : null);
      const hintEnd = moved.length === 1 ? moved[0] + docLines.length - 1 : (bestWin && !bestWin.ambiguous && bestWin.similarity >= 0.55 ? bestWin.end : null);
      const hint = hintStart ? ` (snippet found at L${hintStart}-L${hintEnd})` : '';
      const msg = `ref drift (#${id}): OUT_OF_RANGE ${loc.relPath}:${startLine}-${endLine} (file has ${srcLines.length} lines)${hint}`;
      warnings.push(msg);
      findings.push({ id, kind: 'OUT_OF_RANGE', relPath: loc.relPath, startLine, endLine, movedTo: hintStart, movedEnd: hintEnd, message: msg });
      continue;
    }

    const expectedLines = srcLines.slice(startLine - 1, endLine);
    if (!docLines.length || docLines.every(l => !l.trim())) {
      const msg = `ref drift (#${id}): EMPTY_SNIPPET ${loc.relPath}:${startLine}-${endLine} (run with --sync-refs to populate)`;
      warnings.push(msg);
      findings.push({ id, kind: 'EMPTY_SNIPPET', relPath: loc.relPath, startLine, endLine, message: msg });
      continue;
    }

    if (!slicesEqual(docLines, expectedLines)) {
      const existingDef = inspectDefinitionBlock(docLines);
      if (existingDef.identityUncertain) {
        const msg = `ref drift (#${id}): INCOMPLETE_DECLARATION ${loc.relPath}:${startLine}-${endLine} (declaration identity could not be established within bounded scan) — review manually`;
        warnings.push(msg);
        findings.push({ id, kind: 'INCOMPLETE_DECLARATION', relPath: loc.relPath, startLine, endLine, message: msg });
        continue;
      }
      const moved = findSnippetMatches(srcLines, docLines);
      if (moved.length === 1) {
        const best = moved[0];
        const movedEnd = best + docLines.length - 1;
        const msg = `ref drift (#${id}): LINE_DRIFT ${loc.relPath}:${startLine}-${endLine} (moved to L${best}-L${movedEnd})`;
        warnings.push(msg);
        findings.push({ id, kind: 'LINE_DRIFT', relPath: loc.relPath, startLine, endLine, movedTo: best, movedEnd, similarity: 1, message: msg });
      } else if (moved.length > 1) {
        const spans = moved.map(s => `L${s}-${s + docLines.length - 1}`).join(', ');
        const msg = `ref drift (#${id}): AMBIGUOUS_SYMBOL ${loc.relPath}:${startLine}-${endLine} (${moved.length} identical matches: ${spans}) — review manually`;
        warnings.push(msg);
        findings.push({ id, kind: 'AMBIGUOUS_SYMBOL', relPath: loc.relPath, startLine, endLine, message: msg });
      } else {
        const expectedDef = inspectDefinitionBlock(expectedLines);
        const curCompatible = areDefsCompatible(existingDef, expectedDef);
        const curSim = curCompatible ? defSimilarity(docLines, existingDef, expectedLines, expectedDef) : 0;
        const best = findBestWindow(srcLines, docLines, startLine, loc.symbol);
        const bestSim = best && !best.ambiguous ? best.similarity : 0;
        if (best && best.ambiguous) {
          const spans = formatCandidateSpans(best.candidates);
          const msg = `ref drift (#${id}): AMBIGUOUS_SYMBOL ${loc.relPath}:${startLine}-${endLine} (${best.candidates.length} candidates: ${spans}) — review manually`;
          warnings.push(msg);
          findings.push({ id, kind: 'AMBIGUOUS_SYMBOL', relPath: loc.relPath, startLine, endLine, candidates: best.candidates, message: msg });
        } else if (best && bestSim >= 0.55 && (best.start !== startLine || best.end !== endLine) && (bestSim > curSim + 0.05 || best.matchedBy === 'symbol' || !curCompatible)) {
          const msg = `ref drift (#${id}): LINE_DRIFT ${loc.relPath}:${startLine}-${endLine} (relocated to L${best.start}-L${best.end}, similarity ${Math.round(bestSim * 100)}%)`;
          warnings.push(msg);
          findings.push({ id, kind: 'LINE_DRIFT', relPath: loc.relPath, startLine, endLine, movedTo: best.start, movedEnd: best.end, similarity: bestSim, message: msg });
        } else if (Math.max(curSim, bestSim) < 0.55) {
          const sim = Math.max(curSim, bestSim);
          const msg = `ref drift (#${id}): SEMANTIC_REWRITE_REQUIRED ${loc.relPath}:${startLine}-${endLine} (similarity ${Math.round(sim * 100)}% — review prose & citation manually)`;
          warnings.push(msg);
          findings.push({ id, kind: 'SEMANTIC_REWRITE_REQUIRED', relPath: loc.relPath, startLine, endLine, similarity: sim, message: msg });
        } else {
          const msg = `ref drift (#${id}): CONTENT_DRIFT ${loc.relPath}:${startLine}-${endLine} (source modified, similarity ${Math.round(curSim * 100)}%)`;
          warnings.push(msg);
          findings.push({ id, kind: 'CONTENT_DRIFT', relPath: loc.relPath, startLine, endLine, similarity: curSim, message: msg });
        }
      }
    }
  }

  return { warnings, findings };
}

function shiftHighlightSpec(spec, delta) {
  if (!spec || !delta) return spec;
  return spec.split(',').map(part => {
    if (part.includes('-')) {
      const [a, b] = part.split('-').map(n => parseInt(n, 10));
      if (Number.isFinite(a) && Number.isFinite(b)) return `${a + delta}-${b + delta}`;
      return part;
    }
    const n = parseInt(part, 10);
    return Number.isFinite(n) ? String(n + delta) : part;
  }).join(',');
}

function rebuildFenceHeader(origHeader, relPath, newStartLine, delta) {
  const tokens = String(origHeader || '').trim().split(/\s+/).filter(Boolean);
  let lang = tokens[0] && !tokens[0].includes('=') ? tokens[0] : inferLangFromPath(relPath);
  if (!lang || lang === 'text') lang = inferLangFromPath(relPath);
  const rest = [];
  let sawStart = false;
  for (const tk of tokens.slice(tokens[0] && !tokens[0].includes('=') ? 1 : 0)) {
    const eq = tk.indexOf('=');
    if (eq === -1) { rest.push(tk); continue; }
    const k = tk.slice(0, eq);
    const v = tk.slice(eq + 1);
    if (k === 'start') {
      rest.push(`start=${newStartLine}`);
      sawStart = true;
    } else if (k === 'highlight' && delta) {
      rest.push(`highlight=${shiftHighlightSpec(v, delta)}`);
    } else {
      rest.push(tk);
    }
  }
  if (!sawStart) rest.unshift(`start=${newStartLine}`);
  return [lang, ...rest].join(' ');
}

/**
 * Hydrate empty #ref-* fences and sync drifted snippets in `mdPath` directly from `repoDir`.
 * Returns `{ changed, hydrated, shifted, refreshed, warnings }`.
 */
export function syncRefsInFile(mdPath, repoDir) {
  const absRepo = path.resolve(repoDir);
  const origRaw = fs.readFileSync(mdPath, 'utf8');
  const eol = origRaw.includes('\r\n') ? '\r\n' : '\n';
  const raw = origRaw.replace(/\r\n/g, '\n');
  const cache = new Map();

  let hydrated = 0;
  let shifted = 0;
  let refreshed = 0;
  let relocated = 0;
  let blocked = 0;
  const warnings = [];
  const shiftedRefs = new Map();

  const refBlockRe = /(<a\s+id="(ref-[a-zA-Z0-9_-]+)"><\/a>\s*<details>\s*<summary>)([\s\S]*?)(<\/summary>)([\s\S]*?)(<\/details>)/g;

  let updated = raw.replace(refBlockRe, (full, pOpen, id, summaryHtml, pMid, innerBody, pClose) => {
    const locMatch = summaryHtml.match(/<code>([^<]+)<\/code>/);
    if (!locMatch) return full;
    const rawFileLoc = locMatch[1];

    const fenceRe = /(```)([^\n]*)\n([\s\S]*?)(```)/;
    const fm = innerBody.match(fenceRe);
    const existingCode = fm ? fm[3].replace(/\n$/, '') : '';
    const existingLines = existingCode ? existingCode.split('\n') : [];
    const fenceStartM = fm ? fm[2].match(/\bstart=(\d+)/) : null;
    const fallbackStart = fenceStartM ? parseInt(fenceStartM[1], 10) : null;

    const loc = parseFileLoc(rawFileLoc, fallbackStart, existingLines.length);
    if (!loc || (!loc.hasLineSpec && !loc.symbol)) return full;

    const srcLines = readRepoLines(absRepo, loc.relPath, cache);
    if (!srcLines) {
      warnings.push(`sync skipped (#${id}): MISSING_FILE "${loc.relPath}"`);
      return full;
    }

    const isEmpty = !existingLines.length || existingLines.every(l => !l.trim());
    let targetStart = loc.startLine;
    let targetEnd = loc.endLine;
    let delta = 0;
    let mode = null;
    let updateSummaryLoc = false;

    // Symbol-only locator (e.g. `src/foo.cpp#MyClass::step`)
    if (!loc.hasLineSpec && loc.symbol) {
      const blocks = findSymbolBlocks(srcLines, loc.symbol);
      const resolved = resolveSymbolOnlyBlock(srcLines, blocks, existingLines);
      if (resolved.status === 'missing') {
        blocked++;
        warnings.push(`sync blocked (#${id}): source region rewritten (similarity 0% — symbol "${loc.symbol}" not found) — review prose & citation manually`);
        return full;
      }
      if (resolved.status === 'incomplete') {
        blocked++;
        warnings.push(`sync blocked (#${id}): INCOMPLETE_DECLARATION ${loc.relPath}#${loc.symbol} (declaration identity could not be established within bounded scan) — review prose & citation manually`);
        return full;
      }
      if (resolved.status === 'ambiguous') {
        blocked++;
        const spans = formatCandidateSpans(resolved.candidates);
        warnings.push(`sync blocked (#${id}): AMBIGUOUS_SYMBOL ${loc.relPath}#${loc.symbol} (${resolved.candidates.length} candidates: ${spans}) — review prose & specify line range manually`);
        return full;
      }
      if (resolved.status === 'rewritten') {
        blocked++;
        const pct = Math.round(resolved.similarity * 100);
        warnings.push(`sync blocked (#${id}): source region rewritten (similarity ${pct}%) — review prose & citation manually`);
        return full;
      }
      targetStart = resolved.block.start;
      targetEnd = resolved.block.end;
      updateSummaryLoc = true;
      mode = isEmpty ? 'hydrated' : 'relocated';
    } else if (!isEmpty) {
      const inRange = targetStart >= 1 && targetEnd >= targetStart && targetEnd <= srcLines.length;
      const curSlice = inRange ? srcLines.slice(targetStart - 1, targetEnd) : null;
      if (curSlice && slicesEqual(existingLines, curSlice)) {
        return full; // Already exact match!
      }
      const existingDef = inspectDefinitionBlock(existingLines);
      if (existingDef.identityUncertain) {
        blocked++;
        warnings.push(`sync blocked (#${id}): INCOMPLETE_DECLARATION ${loc.relPath}:${targetStart}-${targetEnd} (declaration identity could not be established within bounded scan) — review prose & citation manually`);
        return full;
      }
      // 1) Exact shifted match
      const moved = findSnippetMatches(srcLines, existingLines);
      if (moved.length === 1) {
        delta = moved[0] - targetStart;
        targetStart = moved[0];
        targetEnd = targetStart + existingLines.length - 1;
        mode = 'shifted';
        updateSummaryLoc = true;
      } else if (moved.length > 1) {
        const spans = moved.map(s => `L${s}-${s + existingLines.length - 1}`).join(', ');
        blocked++;
        warnings.push(`sync blocked (#${id}): AMBIGUOUS_SYMBOL ${loc.relPath}:${targetStart}-${targetEnd} (${moved.length} identical matches: ${spans}) — review prose & specify line range manually`);
        return full;
      } else {
        // 2) Symbol anchor + sliding-window line similarity (signature & boundary guarded for complete definitions)
        const curDef = curSlice ? inspectDefinitionBlock(curSlice) : null;
        const curCompatible = curSlice ? areDefsCompatible(existingDef, curDef) : false;
        const curSim = (curSlice && curCompatible) ? defSimilarity(existingLines, existingDef, curSlice, curDef) : 0;
        const best = findBestWindow(srcLines, existingLines, targetStart, loc.symbol);
        if (best && best.ambiguous) {
          const spans = formatCandidateSpans(best.candidates);
          blocked++;
          warnings.push(`sync blocked (#${id}): AMBIGUOUS_SYMBOL ${loc.relPath}:${targetStart}-${targetEnd} (${best.candidates.length} candidates: ${spans}) — review prose & specify line range manually`);
          return full;
        }
        const bestSim = best ? best.similarity : 0;
        if (best && bestSim >= 0.55) {
          const shouldMove = (best.start !== targetStart || best.end !== targetEnd)
            && (!curSlice || !curCompatible || bestSim > curSim + 0.05 || best.matchedBy === 'symbol');
          if (shouldMove) {
            delta = best.start - targetStart;
            targetStart = best.start;
            targetEnd = best.end;
            mode = 'relocated';
            updateSummaryLoc = true;
          } else if (curSlice && curCompatible && curSim >= 0.55) {
            mode = 'refreshed';
          } else {
            delta = best.start - targetStart;
            targetStart = best.start;
            targetEnd = best.end;
            mode = 'relocated';
            updateSummaryLoc = true;
          }
        } else if (curSlice && curCompatible && curSim >= 0.55) {
          mode = 'refreshed';
        } else if (!inRange) {
          blocked++;
          warnings.push(`sync blocked (#${id}): OUT_OF_RANGE ${loc.relPath}:${targetStart}-${targetEnd} (file has ${srcLines.length} lines; original definition not found) — review prose & citation manually`);
          return full;
        } else {
          // Safety guard: do NOT blindly overwrite heavily rewritten/disappeared/mismatched-signature region
          const pct = Math.round(Math.max(curSim, bestSim) * 100);
          blocked++;
          warnings.push(`sync blocked (#${id}): source region rewritten (similarity ${pct}%) — review prose & citation manually`);
          return full;
        }
      }
    }

    if (targetStart < 1 || targetEnd < targetStart || targetEnd > srcLines.length) {
      warnings.push(`sync skipped (#${id}): OUT_OF_RANGE ${loc.relPath}:${targetStart}-${targetEnd} (file has ${srcLines.length} lines)`);
      return full;
    }

    const newSlice = srcLines.slice(targetStart - 1, targetEnd).join('\n');
    if (!mode) mode = isEmpty ? 'hydrated' : 'refreshed';

    // Update <summary><code>file:start-end[#symbol]</code></summary> if shifted/relocated (callback avoids $ special patterns)
    let newSummary = summaryHtml;
    if (updateSummaryLoc) {
      const newLocStr = formatFileLoc(loc.relPath, targetStart, targetEnd, loc.symbol);
      newSummary = summaryHtml.replace(/<code>[^<]+<\/code>/, () => `<code>${newLocStr}</code>`);
      if (loc.hasLineSpec && delta) {
        shiftedRefs.set(id, {
          origStart: loc.startLine,
          origEnd: loc.endLine,
          delta
        });
      }
    }

    let newInner;
    if (fm) {
      const newHeader = rebuildFenceHeader(fm[2], loc.relPath, targetStart, delta);
      // Callback replacement prevents $1 / $& / $$ / $` in source code from being interpreted as regex backrefs
      newInner = innerBody.replace(fenceRe, (_, f1, _hdr, _body, f4) => `${f1}${newHeader}\n${newSlice}\n${f4}`);
    } else {
      const lang = inferLangFromPath(loc.relPath);
      newInner = `\n\n\`\`\`${lang} start=${targetStart}\n${newSlice}\n\`\`\`\n${innerBody.trim() ? `${innerBody.trim()}\n` : ''}`;
    }

    if (mode === 'hydrated') hydrated++;
    else if (mode === 'shifted') shifted++;
    else if (mode === 'relocated') { shifted++; relocated++; }
    else refreshed++;

    return `${pOpen}${newSummary}${pMid}${newInner}${pClose}`;
  });

  // Also shift inline citation line numbers in body links like [`src/foo.mjs:45`](#ref-id) or [fn (L45-L52)](#ref-id)
  if (shiftedRefs.size > 0) {
    const inOrigRange = (n, info) => n >= info.origStart && n <= info.origEnd;
    updated = updated.replace(/\[([^\]]+)\]\(#(ref-[a-zA-Z0-9_-]+)\)/g, (full, label, refId) => {
      const info = shiftedRefs.get(refId);
      if (!info || !info.delta) return full;
      let nextLabel = label.replace(/(:)(L?)(\d+)(?:(\s*[-–]\s*)(L?)(\d+))?/g, (m, colon, l1, n1, sep, l2, n2) => {
        const a = parseInt(n1, 10);
        if (!inOrigRange(a, info)) return m;
        if (n2 !== undefined) {
          const b = parseInt(n2, 10);
          if (!inOrigRange(b, info)) return m;
          return `${colon}${l1}${a + info.delta}${sep}${l2 || ''}${b + info.delta}`;
        }
        return `${colon}${l1}${a + info.delta}`;
      });
      nextLabel = nextLabel.replace(/(?<![A-Za-z0-9_:])(L)(\d+)(?:(\s*[-–]\s*)(L?)(\d+))?(?![A-Za-z0-9_])/g, (m, l1, n1, sep, l2, n2) => {
        const a = parseInt(n1, 10);
        if (!inOrigRange(a, info)) return m;
        if (n2 !== undefined) {
          const b = parseInt(n2, 10);
          if (!inOrigRange(b, info)) return m;
          return `${l1}${a + info.delta}${sep}${l2 || ''}${b + info.delta}`;
        }
        return `${l1}${a + info.delta}`;
      });
      return `[${nextLabel}](#${refId})`;
    });
  }

  const changed = updated !== raw;
  if (changed) {
    fs.writeFileSync(mdPath, eol === '\r\n' ? updated.replace(/\n/g, '\r\n') : updated, 'utf8');
  }
  return { changed, hydrated, shifted, refreshed, relocated, blocked, warnings };
}

function normRelPath(p) {
  return String(p || '').replace(/\\/g, '/').replace(/^\.\//, '');
}

/**
 * Map changed repo-relative source files to citing handbook chapters & #ref-* anchors.
 */
export function buildImpactReport(docs, changedFiles) {
  const normChanged = [...new Set((changedFiles || []).map(normRelPath).filter(Boolean))];
  const changedSet = new Set(normChanged);
  const byFile = {};
  for (const f of normChanged) byFile[f] = [];
  const docMap = new Map();

  for (const doc of (docs || [])) {
    for (const refId of (doc.refOrder || [])) {
      const ref = doc.refs && doc.refs[refId];
      if (!ref) continue;
      const loc = parseFileLoc(ref.fileLoc);
      if (!loc) continue;
      const np = normRelPath(loc.relPath);
      if (!changedSet.has(np)) continue;
      const hit = {
        relKey: doc.relKey,
        title: doc.title,
        refId,
        fileLoc: ref.fileLoc,
        relPath: np
      };
      byFile[np].push(hit);
      if (!docMap.has(doc.relKey)) {
        docMap.set(doc.relKey, { relKey: doc.relKey, title: doc.title, refs: [] });
      }
      docMap.get(doc.relKey).refs.push({ refId, fileLoc: ref.fileLoc, relPath: np });
    }
  }

  return {
    changedFiles: normChanged,
    affectedDocs: Array.from(docMap.values()),
    byFile
  };
}
