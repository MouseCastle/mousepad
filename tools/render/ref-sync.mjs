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
 * Parse `path/to/file.ext:12-30`, `path/to/file.ext:L12-L30`, `path/to/file.ext:12`, or `path/to/file.ext`.
 */
export function parseFileLoc(fileLoc, fallbackStart = null, fallbackLineCount = 0) {
  const s = String(fileLoc || '').trim();
  const m = s.match(/^(.+?):L?(\d+)(?:\s*[-–]\s*L?(\d+))?$/);
  if (m) {
    const relPath = m[1].trim();
    const startLine = parseInt(m[2], 10);
    const endLine = m[3] ? parseInt(m[3], 10) : (fallbackLineCount > 1 ? startLine + fallbackLineCount - 1 : startLine);
    return { relPath, startLine, endLine, explicitEnd: Boolean(m[3]), hasLineSpec: true };
  }
  if (/[\\/.]/.test(s)) {
    const hasStart = Number.isFinite(fallbackStart) && fallbackStart > 0 && fallbackLineCount > 0;
    return {
      relPath: s,
      startLine: hasStart ? fallbackStart : null,
      endLine: hasStart ? fallbackStart + fallbackLineCount - 1 : null,
      explicitEnd: false,
      hasLineSpec: hasStart
    };
  }
  return null;
}

function normLine(ln) {
  return String(ln || '').replace(/\r$/, '').replace(/[ \t]+$/, '');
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
    const loc = parseFileLoc(ref.fileLoc, ref.startLine, docLines.length);
    if (!loc) continue;

    const srcLines = readRepoLines(absRepo, loc.relPath, cache);
    if (!srcLines) {
      const msg = `ref drift (#${id}): MISSING_FILE "${loc.relPath}"`;
      warnings.push(msg);
      findings.push({ id, kind: 'MISSING_FILE', relPath: loc.relPath, message: msg });
      continue;
    }

    if (!loc.hasLineSpec) continue;

    const { startLine, endLine } = loc;
    if (startLine < 1 || endLine < startLine || endLine > srcLines.length) {
      const moved = docLines.length ? findSnippetMatches(srcLines, docLines) : [];
      const hint = moved.length === 1 ? ` (snippet found at L${moved[0]}-L${moved[0] + docLines.length - 1})` : '';
      const msg = `ref drift (#${id}): OUT_OF_RANGE ${loc.relPath}:${startLine}-${endLine} (file has ${srcLines.length} lines)${hint}`;
      warnings.push(msg);
      findings.push({ id, kind: 'OUT_OF_RANGE', relPath: loc.relPath, startLine, endLine, movedTo: moved[0] || null, message: msg });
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
      const moved = findSnippetMatches(srcLines, docLines);
      if (moved.length >= 1) {
        const best = moved.reduce((a, b) => (Math.abs(b - startLine) < Math.abs(a - startLine) ? b : a));
        const movedEnd = best + docLines.length - 1;
        const msg = `ref drift (#${id}): LINE_DRIFT ${loc.relPath}:${startLine}-${endLine} (moved to L${best}-L${movedEnd})`;
        warnings.push(msg);
        findings.push({ id, kind: 'LINE_DRIFT', relPath: loc.relPath, startLine, endLine, movedTo: best, movedEnd, message: msg });
      } else {
        const msg = `ref drift (#${id}): CONTENT_DRIFT ${loc.relPath}:${startLine}-${endLine} (source modified)`;
        warnings.push(msg);
        findings.push({ id, kind: 'CONTENT_DRIFT', relPath: loc.relPath, startLine, endLine, message: msg });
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
  const warnings = [];
  const shiftedRefs = new Map();

  const refBlockRe = /(<a\s+id="(ref-[a-zA-Z0-9_-]+)"><\/a>\s*<details>\s*<summary>)([\s\S]*?)(<\/summary>)([\s\S]*?)(<\/details>)/g;

  let updated = raw.replace(refBlockRe, (full, pOpen, id, summaryHtml, pMid, innerBody, pClose) => {
    const locMatch = summaryHtml.match(/<code>([^<]+)<\/code>/);
    if (!locMatch) return full;
    const rawFileLoc = locMatch[1].trim();

    const fenceRe = /(```)([^\n]*)\n([\s\S]*?)(```)/;
    const fm = innerBody.match(fenceRe);
    const existingCode = fm ? fm[3].replace(/\n$/, '') : '';
    const existingLines = existingCode ? existingCode.split('\n') : [];
    const fenceStartM = fm ? fm[2].match(/\bstart=(\d+)/) : null;
    const fallbackStart = fenceStartM ? parseInt(fenceStartM[1], 10) : null;

    const loc = parseFileLoc(rawFileLoc, fallbackStart, existingLines.length);
    if (!loc || !loc.hasLineSpec) return full;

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

    if (!isEmpty) {
      const inRange = targetStart >= 1 && targetEnd >= targetStart && targetEnd <= srcLines.length;
      const curSlice = inRange ? srcLines.slice(targetStart - 1, targetEnd) : null;
      if (curSlice && slicesEqual(existingLines, curSlice)) {
        return full; // Already exact match!
      }
      // Check if the exact snippet simply shifted up/down due to edits elsewhere in the file
      const moved = findSnippetMatches(srcLines, existingLines);
      if (moved.length === 1) {
        delta = moved[0] - targetStart;
        targetStart = moved[0];
        targetEnd = targetStart + existingLines.length - 1;
        mode = 'shifted';
      }
    }

    if (targetStart < 1 || targetEnd < targetStart || targetEnd > srcLines.length) {
      warnings.push(`sync skipped (#${id}): OUT_OF_RANGE ${loc.relPath}:${targetStart}-${targetEnd} (file has ${srcLines.length} lines)`);
      return full;
    }

    const newSlice = srcLines.slice(targetStart - 1, targetEnd).join('\n');
    if (!mode) mode = isEmpty ? 'hydrated' : 'refreshed';

    // Update <summary><code>file:start-end</code></summary> if shifted (callback avoids $ special patterns)
    let newSummary = summaryHtml;
    if (mode === 'shifted') {
      const newLocStr = targetStart === targetEnd
        ? `${loc.relPath}:${targetStart}`
        : `${loc.relPath}:${targetStart}-${targetEnd}`;
      newSummary = summaryHtml.replace(/<code>[^<]+<\/code>/, () => `<code>${newLocStr}</code>`);
      shiftedRefs.set(id, {
        origStart: loc.startLine,
        origEnd: loc.endLine,
        delta
      });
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
  return { changed, hydrated, shifted, refreshed, warnings };
}
