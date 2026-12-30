/**
 * mousepad · Markdown Document Parser
 * Extracts fixed-header book metadata (parent, intent, kind), #ref-* code blocks,
 * #term-* glossary definitions, typed API parameter/function cards, clickable prompt
 * cards, math-safe tables, callouts, zoomable SVG stages, and collapsible deep-dives.
 */
import fs from 'fs';
import path from 'path';
import { escHtml, formatLangLabel, highlightCode, highlightLine, renderCodeBlock, slugify } from './highlight.mjs';
import { renderTex } from './tex-math.mjs';
import { detectDocLang, getUiStrings } from './ui-locale.mjs';
import { findInvalidSvgGeometry } from '../visual/svg-primitives.mjs';

export function resolveDocKind(rawKind, relKey, ui = getUiStrings('ko')) {
  const k = ui.kinds;
  const norm = String(rawKind || '').trim().toLowerCase();
  const byExplicit = [
    [/^(overview|intro|개요|입문)$/, { code: 'overview', label: k.overview }],
    [/^(concept|explanation|원리|개념|이론)$/, { code: 'concept', label: k.concept }],
    [/^(recipe|how-to|howto|tutorial|workshop|guide|레시피|실습|워크숍|가이드)$/, { code: 'recipe', label: k.recipe }],
    [/^(reference|api|ref|레퍼런스|명세)$/, { code: 'reference', label: k.reference }],
    [/^(analysis|architecture|분석|아키텍처|해부)$/, { code: 'analysis', label: k.analysis }]
  ];
  for (const [re, res] of byExplicit) {
    if (re.test(norm)) return res;
  }
  const rel = String(relKey || '').toLowerCase();
  const base = path.basename(rel, '.md');
  if (base === 'index' || base === 'overview') return { code: 'overview', label: k.overview };
  if (/(?:^|-)reference(?:$|-)|api-ref|cheatsheet/.test(base)) return { code: 'reference', label: k.reference };
  if (rel.startsWith('guide/') || /^(?:recipe|workshop)-/.test(base)) return { code: 'recipe', label: k.recipe };
  if (rel.startsWith('architecture/') || /(?:^|-)analysis(?:$|-)/.test(base)) return { code: 'analysis', label: k.analysis };
  if (rel.startsWith('concepts/')) return { code: 'concept', label: k.concept };
  return { code: 'concept', label: k.concept };
}

/**
 * Clean light presentation Markdown from extracted metadata/headings without destroying
 * semantic content (math spans `$...$` / `$$...$$`, inline code `` `...` ``, literal `*`
 * operators like `A * B`, superscripts like `$q^*$`, globs, or Markdown-escaped characters).
 */
export function cleanMetadataText(raw, { stripLinks = true } = {}) {
  const input = String(raw ?? '').trim();
  if (!input) return '';
  const protectedSpans = [];
  const stash = val => {
    const idx = protectedSpans.length;
    protectedSpans.push(val);
    return `\x00P${idx}\x00`;
  };
  let s = input;
  // 1. Protect inline code spans verbatim
  s = s.replace(/`+[^`\n]*`+/g, m => stash(m));
  // 2. Protect display & inline TeX math spans verbatim (skipping escaped \$)
  s = s.replace(/\$\$[\s\S]+?\$\$/g, m => stash(m));
  s = s.replace(/(?<!\\)\$(?!\s)(?:\\.|[^$\\])+(?<!\s)\$/g, m => stash(m));
  // 3. Preserve Markdown-escaped punctuation literals (\*, \_, \`, \$ -> literal char)
  s = s.replace(/\\([*_`$\\])/g, (_, ch) => stash(ch));
  // 4. Optionally unwrap Markdown links [label](target) -> label
  if (stripLinks) {
    s = s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  }
  // 5. Unwrap only clearly paired presentation emphasis (**bold**, *italic*) outside protected spans
  s = s.replace(/\*\*([^\s*](?:[^*]*[^\s*])?)\*\*/g, '$1');
  s = s.replace(/(^|[^\w*])\*([^\s*](?:[^*]*[^\s*])?)\*(?=$|[^\w*])/g, '$1$2');
  // 6. Restore protected spans verbatim
  s = s.replace(/\x00P(\d+)\x00/g, (_, i) => protectedSpans[Number(i)]);
  return s.trim();
}

function extractHeaderMeta(rawMdOrig, docDir, rootDir, relKey, explicitLang = null) {
  let rawMd = rawMdOrig;
  let parentRelHtml = null;
  let intent = '';
  let rawKind = '';
  let fmLang = null;
  let devLoop = '';
  let contrast = '';
  let notation = '';
  let assumptions = '';
  let conclusion = '';
  let openQuestion = '';
  let isRoot = false;
  let relation = null;

  const parseLearningRelation = (rawVal) => {
    if (!rawVal) return null;
    const cleaned = cleanMetadataText(String(rawVal)).trim();
    if (!cleaned) return null;
    let head = cleaned;
    let note = '';
    const sepM = cleaned.match(/^([^—–:\-(]+?)\s*(?:[—–:]|\s-\s|\()\s*(.+)$/);
    if (sepM) {
      head = sepM[1].trim();
      note = sepM[2].trim();
      if (cleaned.includes('(') && note.endsWith(')')) note = note.slice(0, -1).trim();
    }
    const norm = head.toLowerCase().replace(/`/g, '').replace(/\s+/g, ' ').trim();
    const compact = norm.replace(/[\s_-]+/g, '');
    let kind = null;
    if (/^(?:breaks|breaksassumption|counterexample|가정깨기|반례)$/.test(compact)) kind = 'breaks';
    else if (/^(?:generalizes|generalize|extends|일반화|확장)$/.test(compact)) kind = 'generalizes';
    else if (/^(?:deepens|deepen|derivation|심화|유도)$/.test(compact)) kind = 'deepens';
    else if (/^(?:applies|apply|application|적용|응용)$/.test(compact)) kind = 'applies';
    if (!kind) return null;
    return { kind, note };
  };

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
    const rm = fm.match(/^root\s*:\s*['"]?(true|yes|1)['"]?\s*$/mi);
    if (rm) isRoot = true;
    const relm = fm.match(/^(?:relation|branch)\s*:\s*['"]?(.+?)['"]?\s*$/mi);
    if (relm) relation = parseLearningRelation(relm[1]);
    const im = fm.match(/^(?:intent|question|purpose)\s*:\s*['"]?(.+?)['"]?\s*$/mi);
    if (im) intent = im[1].trim();
    const km = fm.match(/^(?:kind|type)\s*:\s*['"]?(.+?)['"]?\s*$/mi);
    if (km) rawKind = km[1].trim();
    const lm = fm.match(/^lang(?:uage)?\s*:\s*['"]?([a-zA-Z_-]+)['"]?\s*$/mi);
    if (lm) fmLang = lm[1].trim();
    const dm = fm.match(/^(?:dev_loop|devLoop|dev-loop)\s*:\s*['"]?(.+?)['"]?\s*$/mi);
    if (dm) devLoop = dm[1].trim();
    const cm = fm.match(/^contrast\s*:\s*['"]?(.+?)['"]?\s*$/mi);
    if (cm) contrast = cm[1].trim();
    const nm = fm.match(/^notation\s*:\s*['"]?(.+?)['"]?\s*$/mi);
    if (nm) notation = nm[1].trim();
    const am = fm.match(/^assumptions?\s*:\s*['"]?(.+?)['"]?\s*$/mi);
    if (am) assumptions = am[1].trim();
    const clm = fm.match(/^(?:conclusion|takeaway)\s*:\s*['"]?(.+?)['"]?\s*$/mi);
    if (clm) conclusion = clm[1].trim();
    const qm = fm.match(/^(?:open_question|openQuestion|open-question)\s*:\s*['"]?(.+?)['"]?\s*$/mi);
    if (qm) openQuestion = qm[1].trim();
    rawMd = rawMd.slice(fmMatch[0].length);
  }

  const firstH2Idx = rawMd.search(/\n##\s+/);
  const headerSlice = firstH2Idx !== -1 ? rawMd.slice(0, firstH2Idx) : rawMd.slice(0, 1200);

  if (!isRoot) {
    const rootBullet = headerSlice.match(/^[-*]\s*\*\*(?:루트\s*문서|Root)\*\*\s*:\s*`?(true|yes|1)`?\s*$/mi);
    if (rootBullet) isRoot = true;
  }
  if (!relation) {
    const relBullet = headerSlice.match(/^[-*]\s*\*\*(?:연결\s*성격|분기\s*성격|학습\s*관계|Relation|Branch)\*\*\s*:\s*(.+)$/mi);
    if (relBullet) relation = parseLearningRelation(relBullet[1]);
  }
  if (!parentRelHtml) {
    const parentBullet = headerSlice.match(/^[-*]\s*\*\*(?:상위\s*문서|상위\s*장|부모\s*문서|Parent)\*\*\s*:\s*\[[^\]]+\]\(([^)#]+)(?:#[^)]*)?\)/mi);
    if (parentBullet) {
      const target = parentBullet[1].trim();
      if (target && !/^https?:/i.test(target)) {
        const absP = path.resolve(docDir, target);
        parentRelHtml = path.relative(rootDir, absP).replace(/\\/g, '/').replace(/\.md$/i, '.html');
      }
    }
  }
  if (!intent) {
    const intentBullet = headerSlice.match(/^[-*]\s*\*\*(?:탐구\s*의도|탐구\s*질문|탐구\s*분기|목적|문서\s*목적|대상\s*독자|Intent|Purpose|Question)\*\*\s*:\s*(.+)$/mi);
    if (intentBullet) intent = cleanMetadataText(intentBullet[1]);
  }
  if (!intent) {
    const keyQuestion = rawMd.match(/^>\s*\*\*(?:핵심\s*질문|Core\s*Question)\*\*\s*:\s*(.+)$/mi);
    if (keyQuestion) intent = cleanMetadataText(keyQuestion[1]);
  }
  if (!rawKind) {
    const kindBullet = headerSlice.match(/^[-*]\s*\*\*(?:문서\s*성격|문서\s*유형|유형|Kind|Type)\*\*\s*:\s*(.+)$/mi);
    if (kindBullet) rawKind = kindBullet[1].replace(/`|\*\*|\*/g, '').trim();
  }
  if (!devLoop) {
    const devBullet = headerSlice.match(/^[-*]\s*\*\*(?:Dev-Loop|Dev\s*Loop|최소\s*실행|실행·검증|빌드·테스트|Minimal\s*Repro)\*\*\s*:\s*(.+)$/mi);
    if (devBullet) devLoop = cleanMetadataText(devBullet[1], { stripLinks: false });
  }
  if (!contrast) {
    const contrastBullet = headerSlice.match(/^[-*]\s*\*\*(?:대조\s*개념|대조\s*연결|대조|Contrast(?:\s*Link)?)\*\*\s*:\s*(.+)$/mi);
    if (contrastBullet) contrast = cleanMetadataText(contrastBullet[1]);
  }
  if (!notation) {
    const notBullet = headerSlice.match(/^[-*]\s*\*\*(?:표기법|기호|Notation|Symbols?)\*\*\s*:\s*(.+)$/mi);
    if (notBullet) notation = cleanMetadataText(notBullet[1], { stripLinks: false });
  }
  if (!assumptions) {
    const asmBullet = headerSlice.match(/^[-*]\s*\*\*(?:가정|전제|Assumptions?|Preconditions?)\*\*\s*:\s*(.+)$/mi);
    if (asmBullet) assumptions = cleanMetadataText(asmBullet[1]);
  }
  if (!conclusion) {
    const clBullet = headerSlice.match(/^[-*]\s*\*\*(?:핵심\s*결론|결론|요약|Conclusion|Takeaway)\*\*\s*:\s*(.+)$/mi);
    if (clBullet) conclusion = cleanMetadataText(clBullet[1]);
  }
  if (!openQuestion) {
    const oqBullet = rawMd.match(/^[-*]\s*\*\*(?:열린\s*질문|다음\s*질문|Open\s*Question)\*\*\s*:\s*(.+)$/mi);
    if (oqBullet) {
      openQuestion = cleanMetadataText(oqBullet[1]);
    } else {
      const oqSec = rawMd.match(/^##\s+(?:Open\s+Questions?|열린\s*질문|다음\s*질문)\s*\n+((?:[-*]\s+.+|[^\n#]+))/mi);
      if (oqSec) openQuestion = cleanMetadataText(oqSec[1].replace(/^[-*]\s+/, ''));
    }
  }

  const lang = detectDocLang(rawMd, explicitLang || fmLang);
  const ui = getUiStrings(lang);
  return { rawMd, parentRelHtml, isRoot, relation, intent, devLoop, contrast, notation, assumptions, conclusion, openQuestion, kind: resolveDocKind(rawKind, relKey, ui), lang, ui };
}

function parseTableRow(r) {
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
}

function splitMetaParts(raw) {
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
}

function splitFnArgs(rawArgs) {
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
}

function renderOneFnArg(arg) {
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

  const fp = lhs.match(/^([\s\S]*?\(\*)([A-Za-z_]\w*)(\)[\s\S]*)$/);
  if (fp) {
    return `<span class="pa-pair${longCls}"><span class="pa-type">${escHtml(fp[1])}</span><span class="pa-var">${escHtml(fp[2])}</span><span class="pa-type">${escHtml(fp[3])}</span></span>${defHtml}`;
  }
  const tp = lhs.match(/^([\s\S]+?[\s*&>])([A-Za-z_]\w*)$/);
  if (tp) {
    return `<span class="pa-pair${longCls}"><span class="pa-type">${escHtml(tp[1])}</span><span class="pa-var">${escHtml(tp[2])}</span></span>${defHtml}`;
  }
  return `<span class="pa-pair${longCls}"><span class="pa-var">${escHtml(lhs)}</span></span>${defHtml}`;
}

function renderParamStack(parsedParams, renderInline, ui) {
  const singleCls = parsedParams.length < 3 ? ' is-single' : '';
  const rows = parsedParams.map(m => {
    const rawNames = [...m[1].matchAll(/`([^`]+)`/g)].map(x => x[1]);
    const fnMatch = rawNames.length === 1
      ? rawNames[0].match(/^([A-Za-z_][\w:<>~]*(?:\.[A-Za-z_][\w:<>~]*)*)\(([\s\S]*)\)$/)
      : null;
    const metaParts = splitMetaParts(m[2].trim());

    let retPrefixHtml = '';
    let cleanRetStr = '';
    const otherBadges = [];
    for (const part of metaParts) {
      const plainPart = part.replace(/`/g, '').trim();
      if (/^(->|→)/.test(plainPart)) {
        cleanRetStr = plainPart.replace(/^(->|→)\s*/, '');
        if (fnMatch) {
          retPrefixHtml = `<code class="param-ret-prefix" title="${escHtml(ui.retTypeTitle)}">${escHtml(cleanRetStr)}</code>`;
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
      let argsBlock = '';
      if (argParts.length) {
        const collapse = argParts.length >= 3;
        const visibleCount = collapse ? 2 : argParts.length;
        const chunks = argParts.map((arg, idx) => {
          const openP = idx === 0 ? '<span class="pa-punct">(</span>' : '';
          const comma = idx < argParts.length - 1 ? '<span class="pa-punct">,</span>' : '';
          const closeP = idx === argParts.length - 1 ? '<span class="pa-punct">)</span>' : '';
          const extraCls = idx >= visibleCount ? ' is-extra' : '';
          return `<span class="pa-arg${extraCls}">${openP}${renderOneFnArg(arg)}${comma}${closeP}</span>`;
        });
        if (collapse) {
          const hidden = argParts.length - visibleCount;
          chunks.splice(
            visibleCount,
            0,
            `<span class="pa-more-wrap"><button type="button" class="pa-more" title="${escHtml(ui.moreArgsTitle)}">+${hidden}${escHtml(ui.moreArgsSuffix)}</button><span class="pa-punct">)</span></span>`
          );
        }
        argsBlock = `<div class="param-args${collapse ? ' is-collapsible' : ''}">${chunks.join(' ')}</div>`;
      }
      const fnMetaRow = otherBadges.length ? `<div class="param-submeta">${otherBadges.join('')}</div>` : '';
      const prefix = (cleanRetStr ? `${cleanRetStr} ` : '') + fnName;
      const single = `${prefix}(${fnArgs})`;
      const fullDecl = (argParts.length >= 3 || (argParts.length >= 2 && single.length > 68))
        ? `${prefix}(\n${argParts.map(p => `    ${p}`).join(',\n')}\n)`
        : single;
      const declAttr = escHtml(fullDecl).replace(/\n/g, '&#10;');
      return `<div class="param-item is-fn" data-decl="${declAttr}"><div class="param-head">${retPrefixHtml}<code class="param-name">${escHtml(fnName)}${emptyParens}</code></div>${argsBlock}${fnMetaRow}<div class="param-desc">${descHtml}</div></div>`;
    }
    const namesHtml = rawNames.map(n => `<code class="param-name">${escHtml(n)}</code>`).join('<span class="param-sep">·</span>');
    return `<div class="param-item"><div class="param-head">${namesHtml}${otherBadges.join('')}</div><div class="param-desc">${descHtml}</div></div>`;
  }).join('\n');
  return `<div class="param-list${singleCls}">${rows}</div>`;
}

export function parseDocument(entry, rootDir, explicitLang = null) {
  const { absPath, htmlPath, relKey, group } = entry;
  const docDir = path.dirname(absPath);
  const rawMdOrig = fs.readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n');
  const {
    rawMd, parentRelHtml, isRoot, relation, intent, devLoop, contrast,
    notation, assumptions, conclusion, openQuestion, kind: docKind, lang: docLang, ui
  } = extractHeaderMeta(rawMdOrig, docDir, rootDir, relKey, explicitLang);

  const refs = {};
  const refOrder = [];
  const terms = {};
  const figures = [];
  const relatedDocs = [];
  const seenRelated = new Set();

  const refRegex = /<a\s+id="(ref-[a-zA-Z0-9_-]+)"><\/a>\s*<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g;
  let rm;
  while ((rm = refRegex.exec(rawMd)) !== null) {
    const [, id, summaryHtml, innerBody] = rm;
    const locMatch = summaryHtml.match(/<code>([^<]+)<\/code>/);
    const fileLoc = locMatch && locMatch[1].trim() ? locMatch[1] : id;
    const title = summaryHtml.replace(/<[^>]+>/g, '').replace(fileLoc, '').replace(/^\s*[—–-]\s*/, '').trim();

    const fenceMatch = innerBody.match(/```([^\n]*)\n([\s\S]*?)```/);
    let lang = 'text', startLine = 1, highlights = [], code = '';
    if (fenceMatch) {
      const tokens = fenceMatch[1].trim().split(/\s+/);
      lang = tokens[0] || 'text';
      for (const tk of tokens.slice(1)) {
        const [k, v] = tk.split('=');
        if (k === 'start' && v) {
          const parsedStart = parseInt(v, 10);
          if (Number.isFinite(parsedStart) && parsedStart > 0) {
            startLine = parsedStart;
          }
        }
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

  const termRegex = /^[-*]\s*<a\s+id="(term-[a-zA-Z0-9_-]+)"><\/a>\s*\*\*([^*]+)\*\*\s*:\s*(.+)/gm;
  let tm;
  while ((tm = termRegex.exec(rawMd)) !== null) {
    const [, id, term, def] = tm;
    terms[id] = { id, term: term.trim(), def: def.trim() };
  }

  function stripAppendixSections(md) {
    const lines = md.split('\n');
    const kept = [];
    let inFence = false;
    let skipping = false;
    const appendixRe = /^##\s+(?:\d+\.\s*)?(?:참조 코드|용어 정리|Glossary|Reference Code)(?:\s|$|[(:—–-])/i;

    for (let idx = 0; idx < lines.length; idx++) {
      const ln = lines[idx];
      const tr = ln.trim();
      if (tr.startsWith('```')) {
        inFence = !inFence;
        if (!skipping) kept.push(ln);
        continue;
      }
      if (!inFence && /^##\s+/.test(ln)) {
        if (appendixRe.test(ln)) {
          // Drop an immediately preceding standalone divider `---` so no orphan rule remains
          let k = kept.length - 1;
          while (k >= 0 && kept[k].trim() === '') k--;
          if (k >= 0 && kept[k].trim() === '---') {
            kept.splice(k);
          }
          skipping = true;
          continue;
        }
        skipping = false;
      }
      if (!skipping) kept.push(ln);
    }
    return kept.join('\n').trim();
  }

  const mainMd = (refOrder.length > 0 || Object.keys(terms).length > 0)
    ? stripAppendixSections(rawMd)
    : rawMd;

  const toc = [];
  const predicts = [];
  let docTitle = path.basename(relKey, '.md');
  let hasDocTitle = false;
  let predictSeq = 0;

  const usedRefs = new Set();
  const usedTerms = new Set();
  const unresolvedRefs = [];
  const unresolvedTerms = [];
  const brokenDocLinks = [];
  const forbiddenMarkers = [];
  const svgWarnings = [];
  const svgGeometryWarnings = [];
  const unknownTexCmds = new Set();
  const texOpts = { onUnknownCmd: (cmd) => unknownTexCmds.add(cmd) };

  function countLooseAnimateMotions(svgText) {
    const tokenRe = /<g\b[^>]*>|<\/g>|<animateMotion\b/gi;
    let waveDepth = 0;
    let loose = 0;
    let m;
    while ((m = tokenRe.exec(svgText)) !== null) {
      const tok = m[0];
      if (/^<g\b/i.test(tok)) {
        if (waveDepth > 0 || /\bclass=["'][^"']*\bmp-wave\b/.test(tok)) waveDepth++;
      } else if (/^<\/g>/i.test(tok)) {
        if (waveDepth > 0) waveDepth--;
      } else if (waveDepth === 0) {
        loose++;
      }
    }
    return loose;
  }

  function renderInline(str) {
    const codeSpans = [];
    const mathSpans = [];
    let s = str.replace(/`([^`]+)`/g, (_, c) => `\x00CODE${codeSpans.push(c) - 1}\x00`);
    s = s.replace(/\\\$/g, '\x00DOLLAR\x00');
    s = s.replace(/\$\$([^$\n]+?)\$\$/g, (_, tex) => `\x00MATH${mathSpans.push(renderTex(tex, true, texOpts)) - 1}\x00`);
    s = s.replace(/\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d)/g, (_, tex) => `\x00MATH${mathSpans.push(renderTex(tex, false, texOpts)) - 1}\x00`);
    s = escHtml(s);

    s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, rawLabel, target) => {
      const label = rawLabel
        .replace(/\x00CODE(\d+)\x00/g, (__, i) => `<code>${escHtml(codeSpans[Number(i)])}</code>`)
        .replace(/\x00MATH(\d+)\x00/g, (__, i) => mathSpans[Number(i)])
        .replace(/\x00DOLLAR\x00/g, '$');
      if (target.startsWith('#ref-')) {
        const refId = target.slice(1);
        if (refs[refId]) {
          usedRefs.add(refId);
          return `<button type="button" class="ref-chip" data-ref="${escHtml(refId)}" aria-label="${escHtml(ui.refChipAriaPrefix)}${escHtml(refs[refId].fileLoc)}"><span class="ref-dot" aria-hidden="true"></span>${label}</button>`;
        }
        unresolvedRefs.push(refId);
      }
      if (target.startsWith('#term-')) {
        const termId = target.slice(1);
        if (terms[termId]) {
          usedTerms.add(termId);
          return `<button type="button" class="term-btn" data-term="${escHtml(termId)}">${label}</button>`;
        }
        unresolvedTerms.push(termId);
        return `<a href="#${escHtml(termId)}" data-pending-term="${escHtml(termId)}">${label}</a>`;
      }
      const isExternal = /^https?:\/\//.test(target);
      let href = target;
      let isCrossDoc = false;
      if (!isExternal && !target.startsWith('#')) {
        const [tPath, tHash = ''] = target.split('#');
        const absTarget = path.resolve(docDir, tPath);
        if (/\.md$/i.test(tPath)) {
          if (fs.existsSync(absTarget)) {
            href = tPath.replace(/\.md$/i, '.html') + (tHash ? `#${tHash}` : '');
            isCrossDoc = true;
            const relMdTarget = path.relative(rootDir, absTarget).replace(/\\/g, '/');
            const relHtmlTarget = relMdTarget.replace(/\.md$/i, '.html');
            if (relMdTarget !== relKey && relHtmlTarget !== parentRelHtml && !seenRelated.has(relMdTarget)) {
              seenRelated.add(relMdTarget);
              relatedDocs.push({ relMd: relMdTarget, label: cleanMetadataText(label) });
            }
          } else {
            brokenDocLinks.push(tPath);
          }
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
    let inOpenQuestionSec = false;
    const OPEN_Q_HEADING_RE = /^(?:\d+(?:\.\d+)*\.?\s+)?(?:열린\s*질문|다음\s*질문|Open\s+Questions?)(?:$|[\s:：(\-—])/i;
    const OPEN_Q_META_RE = /^\*\*(?:열린\s*질문|다음\s*질문|Open\s+Question)\*\*\s*:\s*(.+)$/i;
    const buildOpenQuestionPrompt = (rawQuestion) => {
      const q = cleanMetadataText(rawQuestion).trim();
      if (!q) return '';
      const docLabel = path.basename(relKey || 'doc.md');
      return docLang === 'ko'
        ? `이전 문서(${docLabel})의 열린 질문 이어서 설명해줘: ${q}`
        : `Follow up on the open question from ${docLabel}: ${q}`;
    };
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim() || /^<a\s+id="[^"]+"><\/a>\s*$/.test(line.trim())) { i++; continue; }
      if (/^---+\s*$/.test(line.trim())) { out.push('<hr class="section-rule"/>'); i++; continue; }

      const detailsOpenM = line.trim().match(/^<details(?:\s+open)?>([\s\S]*)$/i);
      if (detailsOpenM) {
        const openTag = line.trim().slice(0, line.trim().indexOf('>') + 1);
        const isOpen = /\bopen\b/i.test(openTag);
        const restAfterOpen = detailsOpenM[1];
        const buf = [];
        const inlineCloseIdx = restAfterOpen.search(/<\/details>\s*$/i);
        if (inlineCloseIdx !== -1) {
          buf.push(restAfterOpen.slice(0, inlineCloseIdx));
          i++;
        } else {
          if (restAfterOpen.trim()) buf.push(restAfterOpen);
          i++;
          while (i < lines.length && !/<\/details>\s*$/i.test(lines[i].trim())) { buf.push(lines[i]); i++; }
          if (i < lines.length) {
            const beforeClose = lines[i].replace(/<\/details>\s*$/i, '');
            if (beforeClose.trim()) buf.push(beforeClose);
            i++;
          }
        }
        const rawInner = buf.join('\n').trim();
        let summaryText = ui.deepDiveDefault;
        let bodyText = rawInner;
        const sm = rawInner.match(/^<summary>([\s\S]*?)<\/summary>([\s\S]*)$/i);
        if (sm) {
          summaryText = sm[1].replace(/<\/?strong>/gi, '').trim();
          bodyText = sm[2].trim();
        }
        const predictRe = /^(?:예측(?:\s*해보기)?|먼저\s*생각\s*해보기|Predict(?:\s*First)?|Check)\s*[:：]\s*/i;
        if (predictRe.test(summaryText)) {
          const questionText = summaryText.replace(predictRe, '').trim();
          const plainQ = cleanMetadataText(questionText);
          const pid = `p-${++predictSeq}`;
          predicts.push({ id: pid, question: plainQ });
          out.push(
            `<details class="deep-dive predict-card"${isOpen ? ' open' : ''} data-predict-id="${escHtml(pid)}" id="${escHtml(pid)}" data-predict-q="${escHtml(plainQ)}">` +
              `<summary class="deep-dive-sum"><span class="dd-caret" aria-hidden="true"></span><span class="predict-pill">${escHtml(ui.predictBadge)}</span><span>${renderInline(questionText)}</span></summary>` +
              `<div class="deep-dive-body">${parseBody(bodyText)}` +
                `<div class="predict-bar">` +
                  `<button type="button" class="predict-btn" data-predict-mark="gotit">✓ ${escHtml(ui.predictGotIt)}</button>` +
                  `<button type="button" class="predict-btn is-fuzzy" data-predict-mark="fuzzy">? ${escHtml(ui.predictFuzzy)}</button>` +
                `</div>` +
              `</div>` +
            `</details>`
          );
        } else {
          out.push(
            `<details class="deep-dive"${isOpen ? ' open' : ''}>` +
              `<summary class="deep-dive-sum"><span class="dd-caret" aria-hidden="true"></span><span>${renderInline(summaryText)}</span></summary>` +
              `<div class="deep-dive-body">${parseBody(bodyText)}</div>` +
            `</details>`
          );
        }
        continue;
      }

      if (line.trim().startsWith('$$')) {
        const trimmed = line.trim();
        if (trimmed.length > 4 && trimmed.endsWith('$$')) {
          out.push(renderTex(trimmed.slice(2, -2), true, texOpts));
          i++;
          continue;
        }
        const buf = [];
        const firstRest = trimmed.slice(2).trim();
        if (firstRest) buf.push(firstRest);
        i++;
        while (i < lines.length && !lines[i].trim().endsWith('$$')) { buf.push(lines[i]); i++; }
        if (i < lines.length) {
          const endRest = lines[i].trim().slice(0, -2).trim();
          if (endRest) buf.push(endRest);
          i++;
        }
        out.push(renderTex(buf.join('\n'), true, texOpts));
        continue;
      }

      if (line.trim().startsWith('```')) {
        const lang = line.trim().slice(3).trim().split(/\s+/)[0] || 'text';
        const buf = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) { buf.push(lines[i]); i++; }
        i++;
        const rawCode = buf.join('\n');
        out.push(
          `<div class="code-card" data-lang="${escHtml(lang)}">` +
            `<div class="code-card-head">` +
              `<span class="code-lang">${escHtml(formatLangLabel(lang))}</span>` +
              `<button type="button" class="code-copy-btn" aria-label="${escHtml(ui.codeCopyAria)}">${escHtml(ui.codeCopy)}</button>` +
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
        const plain = cleanMetadataText(rawText);
        const secId = slugify(plain);
        if (level === 1) {
          inOpenQuestionSec = false;
          if (!hasDocTitle) { docTitle = plain; hasDocTitle = true; }
          out.push(`<h1 id="${escHtml(secId)}">${renderInline(rawText)}</h1>`);
        } else {
          if (level === 2 || level === 3) {
            toc.push({ id: secId, text: plain, level });
            inOpenQuestionSec = OPEN_Q_HEADING_RE.test(plain);
          }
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
        if (/^\[!(WARNING|CAUTION)\]/i.test(qText) || /^\*\*(주의|경고|함정|위험|Warning|Caution)/.test(qText)) {
          calloutCls = 'callout is-warn';
          qText = qText.replace(/^\[!(WARNING|CAUTION)\]\s*/i, '');
        } else if (/^\[!(TIP|IMPORTANT)\]/i.test(qText) || /^\*\*(팁|핵심|원칙|요약|포인트|관전\s*포인트|Tip|Key|Summary)/.test(qText)) {
          calloutCls = 'callout is-tip';
          qText = qText.replace(/^\[!(TIP|IMPORTANT)\]\s*/i, '');
        } else if (/^\[!NOTE\]/i.test(qText) || /^\*\*(참고|사례|워크숍|관점|배경|Note)/.test(qText)) {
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
        const relImg = /^https?:/i.test(src) ? src : path.relative(rootDir, absImg).replace(/\\/g, '/');
        figures.push({ alt: cleanMetadataText(alt) || path.basename(src), relPath: relImg });
        let mediaHtml = `<img src="${escHtml(src)}" alt="${escHtml(alt)}"/>`;
        if (src.endsWith('.svg') && fs.existsSync(absImg)) {
          mediaHtml = fs.readFileSync(absImg, 'utf8');
          const loosePulses = countLooseAnimateMotions(mediaHtml);
          if (loosePulses >= 3) {
            svgWarnings.push(`${src}: ${loosePulses} independent <animateMotion> pulses detected; prefer flowWave() for multi-edge causal flow`);
          }
          for (const bad of findInvalidSvgGeometry(mediaHtml)) {
            svgGeometryWarnings.push(`${src}: invalid non-finite SVG attribute (${bad})`);
          }
          for (const rm of mediaHtml.matchAll(/\bdata-ref=["']([^"']+)["']/g)) {
            const refId = rm[1].trim().replace(/^#/, '');
            if (!refId) continue;
            if (refs[refId]) usedRefs.add(refId);
            else svgWarnings.push(`${src}: unresolved data-ref="${refId}" (missing definition under Reference Code)`);
          }
        }
        out.push(
          `<figure class="svg-stage" data-zoom-stage>` +
            `<div class="stage-bar">` +
              `<span class="stage-caption">${escHtml(alt)}</span>` +
              `<div class="stage-tools">` +
                `<button type="button" class="mini-btn icon-btn" data-zoom="out" title="${escHtml(ui.zoomOutTitle)}">−</button>` +
                `<span class="zoom-readout" data-zoom-label>100%</span>` +
                `<button type="button" class="mini-btn icon-btn" data-zoom="in" title="${escHtml(ui.zoomInTitle)}">+</button>` +
                `<button type="button" class="mini-btn" data-zoom="reset" title="${escHtml(ui.zoomResetTitle)}">${escHtml(ui.zoomReset)}</button>` +
                `<button type="button" class="mini-btn" data-zoom="full" title="${escHtml(ui.zoomFullTitle)}">${escHtml(ui.zoomFull)}</button>` +
              `</div>` +
            `</div>` +
            `<div class="stage-viewport" data-zoom-vp><div class="stage-canvas" data-zoom-canvas>${mediaHtml}</div></div>` +
          `</figure>`
        );
        i++;
        continue;
      }

      if (line.trim().startsWith('|') && i + 1 < lines.length && /^\|\s*:?-+:?\s*\|/.test(lines[i + 1].trim())) {
        const headers = parseTableRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) { rows.push(parseTableRow(lines[i])); i++; }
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
            const trackMeta = `${rawTitle} ${(r[1] || '')} ${cleanPrompt}`;
            const isVerifyTrack = /(?:인출|검증|구술|의도적\s*파괴|파괴\s*실습|회상|반례|retrieval|verify|socratic|break-?it|recall|counterexample)/i.test(trackMeta);
            const promptPreviewHtml = renderInline(cleanPrompt).replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, '$1');
            return (
              `<div class="prompt-card${isVerifyTrack ? ' is-verify' : ''}" role="button" tabindex="0" data-prompt="${escHtml(cleanPrompt)}" title="${escHtml(ui.copyPromptTitle)}">` +
                `<div class="pc-head"><div class="pc-title">${renderInline(rawTitle)}</div><span class="pc-copy-pill">${escHtml(ui.copyPrompt)}</span></div>` +
                (fieldsHtml ? `<div class="pc-fields">${fieldsHtml}</div>` : '') +
                `<div class="pc-prompt"><span class="pc-prompt-mark" aria-hidden="true">›</span><span class="pc-prompt-text">${promptPreviewHtml}</span></div>` +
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

      const listLineRe = /^([ \t]*)([-*]|\d+\.)\s+(.*)$/;
      if (listLineRe.test(line)) {
        const rawItems = [];
        while (i < lines.length && listLineRe.test(lines[i])) {
          const lm = lines[i].match(listLineRe);
          const indent = lm[1].replace(/\t/g, '  ').length;
          const ordered = /^\d+\.$/.test(lm[2]);
          rawItems.push({ indent, ordered, text: lm[3] });
          i++;
        }
        const baseIndent = rawItems[0].indent;
        const hasNesting = rawItems.some(it => it.indent > baseIndent);
        const paramRe = /^\*\*(`[^`]+`(?:\s*[·,]\s*`[^`]+`)*)\*\*\s+\*\((.+?)\)\*\s*(?:—|--|–|:)\s+([\s\S]+)$/;
        const parsedParams = !rawItems[0].ordered && !hasNesting
          ? rawItems.map(it => it.text.match(paramRe))
          : null;
        if (parsedParams && parsedParams.every(Boolean)) {
          out.push(renderParamStack(parsedParams, renderInline, ui));
        } else {
          const renderListSlice = (items, startIdx, minIndent) => {
            const tag = items[startIdx].ordered ? 'ol' : 'ul';
            let html = `<${tag}>`;
            let k = startIdx;
            while (k < items.length) {
              const cur = items[k];
              if (cur.indent < minIndent) break;
              if (cur.indent > minIndent) {
                k++;
                continue;
              }
              const metaOqMatch = minIndent === baseIndent ? cur.text.match(OPEN_Q_META_RE) : null;
              if (metaOqMatch) {
                const promptText = buildOpenQuestionPrompt(metaOqMatch[1]);
                const copyBtn = promptText
                  ? ` <button type="button" class="prompt-copy-btn" data-prompt="${escHtml(promptText)}" title="${escHtml(ui.copyPromptTitle)}">${escHtml(ui.copyPrompt)}</button>`
                  : '';
                html += `<li class="open-q-meta">${renderInline(cur.text)}${copyBtn}`;
              } else if (inOpenQuestionSec && minIndent === baseIndent) {
                const promptText = buildOpenQuestionPrompt(cur.text);
                const copyBtn = promptText
                  ? `<button type="button" class="prompt-copy-btn" data-prompt="${escHtml(promptText)}" title="${escHtml(ui.copyPromptTitle)}">${escHtml(ui.copyPrompt)}</button>`
                  : '';
                html += `<li class="open-q-item"><span class="open-q-text">${renderInline(cur.text)}</span>${copyBtn}`;
              } else {
                html += `<li>${renderInline(cur.text)}`;
              }
              k++;
              if (k < items.length && items[k].indent > minIndent) {
                const sub = renderListSlice(items, k, items[k].indent);
                html += sub.html;
                k = sub.nextIdx;
              }
              html += '</li>';
            }
            html += `</${tag}>`;
            return { html, nextIdx: k };
          };
          out.push(renderListSlice(rawItems, 0, baseIndent).html);
        }
        continue;
      }

      const p = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|>|---|```|\$\$|\||[-*]\s|\d+\.\s|!\[|<a\s|<details\b|<\/details>)/i.test(lines[i].trim())) {
        p.push(lines[i].trim());
        i++;
      }
      if (p.length) out.push(`<p>${renderInline(p.join(' '))}</p>`);
      else i++;
    }
    return out.join('\n');
  }

  const mainHtml = parseBody(mainMd);

  // Scan mainMd (outside code fences and inline code spans) for forbidden placeholders & meta-labels
  {
    let inFence = false;
    const mdLines = mainMd.split('\n');
    for (let li = 0; li < mdLines.length; li++) {
      const ln = mdLines[li];
      if (ln.trim().startsWith('```')) { inFence = !inFence; continue; }
      if (inFence) continue;
      const scrubbed = ln.replace(/`[^`]*`/g, '');
      if (/\[\s*TBD\s*\]|\bTODO\s*:/i.test(scrubbed)) {
        forbiddenMarkers.push(`L${li + 1}: placeholder "${scrubbed.match(/\[\s*TBD\s*\]|\bTODO\s*:/i)[0]}"`);
      }
      if (/(?:확인\s*필요|추후\s*작성|작성\s*예정)/.test(scrubbed)) {
        forbiddenMarkers.push(`L${li + 1}: unfinished note "${scrubbed.match(/(?:확인\s*필요|추후\s*작성|작성\s*예정)/)[0]}"`);
      }
      if (/^#{1,6}\s+/.test(ln) && /(?:SVG\s*도식|1단계\s*문서|2단계\s*문서|top-down\s*analysis|Step\s*1\s*doc)/i.test(scrubbed)) {
        forbiddenMarkers.push(`L${li + 1}: forbidden meta-label in heading "${ln.trim()}"`);
      }
    }
  }

  // Audit inline <svg> blocks written directly in Markdown (outside fenced code blocks)
  const mainNoCode = mainMd.replace(/```[\s\S]*?```/g, '');
  for (const sm of mainNoCode.matchAll(/<svg\b[\s\S]*?<\/svg>/gi)) {
    for (const bad of findInvalidSvgGeometry(sm[0])) {
      svgGeometryWarnings.push(`inline <svg>: invalid non-finite SVG attribute (${bad})`);
    }
  }

  const unusedRefs = refOrder.filter(id => !usedRefs.has(id));
  const unusedTerms = Object.keys(terms).filter(id => !usedTerms.has(id));
  const diagnostics = {
    unresolvedRefs: [...new Set(unresolvedRefs)],
    unresolvedTerms: [...new Set(unresolvedTerms)],
    unusedRefs,
    unusedTerms,
    brokenDocLinks: [...new Set(brokenDocLinks)],
    forbiddenMarkers,
    svgWarnings,
    svgGeometryWarnings: [...new Set(svgGeometryWarnings)],
    unknownTexCommands: []
  };
  const warnings = [];
  for (const id of diagnostics.unresolvedRefs) warnings.push(`unresolved #${id} (missing definition under Reference Code)`);
  for (const id of diagnostics.unresolvedTerms) warnings.push(`unresolved #${id} (missing definition under Glossary)`);
  for (const id of diagnostics.unusedRefs) warnings.push(`unused #${id} (defined but never cited in body)`);
  for (const id of diagnostics.unusedTerms) warnings.push(`unused #${id} (defined but never cited in body)`);
  for (const p of diagnostics.brokenDocLinks) warnings.push(`broken relative .md link: ${p}`);
  for (const m of diagnostics.forbiddenMarkers) warnings.push(`quality gate marker: ${m}`);
  for (const sw of diagnostics.svgWarnings) warnings.push(`svg animation lint: ${sw}`);
  for (const sg of diagnostics.svgGeometryWarnings) warnings.push(`svg geometry lint: ${sg}`);

  const printRefsHtml = Object.values(refs).map(r =>
    `<section class="print-ref-item">
      <h4><code>${escHtml(r.fileLoc)}</code> — ${escHtml(r.title)}</h4>
      ${renderCodeBlock(r.code, r.lang, r.startLine, r.highlights)}
      ${r.note ? `<p class="ref-note">${renderInline(r.note)}</p>` : ''}
    </section>`
  ).join('\n');

  // Pre-render inline HTML for glossary definitions (used in popovers & inherited terms)
  for (const t of Object.values(terms)) {
    t.defHtml = renderInline(t.def);
  }

  const printTermsHtml = Object.values(terms)
    .map(t => `<li><strong>${escHtml(t.term)}</strong>: ${t.defHtml}</li>`)
    .join('\n');

  diagnostics.unknownTexCommands = [...unknownTexCmds];
  for (const cmd of diagnostics.unknownTexCommands) warnings.push(`unknown TeX command: \\${cmd}`);

  const appendixHtml = (printRefsHtml || printTermsHtml)
    ? `<section class="print-appendix">
        ${printRefsHtml ? `<h2>${escHtml(ui.appendixRefs)}</h2>${printRefsHtml}` : ''}
        ${printTermsHtml ? `<h2>${escHtml(ui.appendixGlossary)}</h2><ul>${printTermsHtml}</ul>` : ''}
      </section>`
    : '';

  return {
    absPath, htmlPath, relKey, group, title: docTitle,
    parentRelHtml, isRoot, relation, intent, devLoop, contrast, notation, assumptions, conclusion, openQuestion, kind: docKind, lang: docLang, rawMd: rawMdOrig,
    toc, predicts, figures, relatedDocs, mainHtml, appendixHtml, refs, refOrder, terms, diagnostics, warnings
  };
}
