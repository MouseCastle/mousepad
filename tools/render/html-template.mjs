/**
 * mousepad · Offline Interactive HTML Page Template (Light/Dark + Print Appendix)
 */
import { escHtml } from './highlight.mjs';
import { getUiStrings } from './ui-locale.mjs';
import { buildProjectUiSpec } from '../visual/generate-ui-spec.mjs';

const safeJson = obj => JSON.stringify(obj).replace(/</g, '\\u003c').replace(/-->/g, '--\\u003e');

/**
 * Pure deterministic sliding-window helper for `--bundle=book --preload <k>`.
 * Returns sorted chapter indices in `[max(0, activeIdx - k), min(totalCount - 1, activeIdx + k)]`.
 */
export function computePreloadWindow(activeIdx, totalCount, k = 1) {
  const n = Math.max(0, Math.floor(Number(totalCount) || 0));
  if (n === 0) return [];
  const radius = Math.max(0, Math.floor(Number.isFinite(Number(k)) ? Number(k) : 1));
  const cur = Math.max(0, Math.min(n - 1, Math.floor(Number(activeIdx) || 0)));
  const start = Math.max(0, cur - radius);
  const end = Math.min(n - 1, cur + radius);
  const out = [];
  for (let i = start; i <= end; i++) out.push(i);
  return out;
}

/**
 * Build a deterministic `mousepad-handoff/1` Markdown continuation prompt
 * from document metadata and localStorage review state.
 */
export function buildLearnerHandoffPrompt(meta, reviewStore = {}) {
  const m = meta || {};
  const store = (reviewStore && typeof reviewStore === 'object') ? reviewStore : {};
  const docKey = m.relHtml || 'doc';
  const relMd = m.relMd || String(docKey).replace(/\.html$/i, '.md');
  const title = m.title || relMd;
  const pageStore = store[docKey] || {};
  const predicts = Array.isArray(m.predicts) ? m.predicts : [];

  const gotit = [];
  const fuzzy = [];
  const unanswered = [];
  const seenIds = new Set();

  for (const p of predicts) {
    if (!p || !p.id) continue;
    seenIds.add(p.id);
    const entry = pageStore[p.id];
    const q = (entry && entry.q) || p.question || p.id;
    if (entry && entry.status === 'gotit') gotit.push(`"${q}"`);
    else if (entry && entry.status === 'fuzzy') fuzzy.push(`"${q}"`);
    else unanswered.push(`"${q}"`);
  }
  for (const [pid, entry] of Object.entries(pageStore)) {
    if (seenIds.has(pid) || !entry) continue;
    const q = entry.q || pid;
    if (entry.status === 'gotit') gotit.push(`"${q}"`);
    else if (entry.status === 'fuzzy') fuzzy.push(`"${q}"`);
  }
  if (m.multiPage) {
    for (const [otherDocId, entries] of Object.entries(store)) {
      if (otherDocId === docKey || !entries || typeof entries !== 'object') continue;
      const otherMd = otherDocId.replace(/\.html$/i, '.md');
      for (const [pid, entry] of Object.entries(entries)) {
        if (entry && entry.status === 'fuzzy') {
          fuzzy.push(`\`${otherMd}\`: "${entry.q || pid}"`);
        }
      }
    }
  }

  const lines = [
    '<!-- mousepad-handoff/1 -->',
    `- **Chapter**: \`${relMd}\` (${title})`
  ];
  if (m.multiPage) lines.push('- **Book Index**: `llms.txt`');
  if (m.assumptions) lines.push(`- **Assumptions**: ${m.assumptions}`);
  if (m.conclusion) lines.push(`- **Conclusion**: ${m.conclusion}`);
  lines.push(`- **Mastered (Got it — skip re-explaining)**: ${gotit.length ? gotit.join('; ') : 'none'}`);
  lines.push(`- **Needs Clarity (Fuzzy — resolve first)**: ${fuzzy.length ? fuzzy.join('; ') : 'none'}`);
  if (unanswered.length) lines.push(`- **Unanswered Predicts**: ${unanswered.join('; ')}`);
  if (m.openQuestion) lines.push(`- **Open Question**: ${m.openQuestion}`);
  lines.push(`- **Next Step**: Continue from here with a new child chapter (\`parent: ./${relMd}\`, \`relation: breaks | generalizes | deepens | applies\`): `);
  return lines.join('\n');
}

function buildTocHtml(toc) {
  return (Array.isArray(toc) && toc.length)
    ? toc.map(it => `<a class="toc-link${it.level === 3 ? ' is-sub' : ''}" href="#${escHtml(it.id)}">${escHtml(it.text)}</a>`).join('\n')
    : '';
}

function buildDocMetaObj(doc, { multiPage = false, isIndexPage = false, lang = 'ko' } = {}) {
  return {
    relHtml: doc.relHtml,
    relMd: doc.relKey || String(doc.relHtml || '').replace(/\.html$/i, '.md'),
    title: doc.title || '',
    assumptions: doc.assumptions || '',
    conclusion: doc.conclusion || '',
    openQuestion: doc.openQuestion || '',
    predicts: (doc.predicts || []).map(p => ({ id: p.id, question: p.question })),
    group: doc.group,
    isIndex: isIndexPage,
    rootPrefix: doc.rootPrefix || './',
    multiPage,
    lang
  };
}

export function renderHtmlPage(doc, { multiPage = false, isIndexPage = false, bundledDemos = null, bookBundle = null, uiSpec = null } = {}) {
  const spec = uiSpec || buildProjectUiSpec();
  const bookSpec = spec.book || {};
  const palLight = (spec.palette && spec.palette.light) || {};
  const palDark = (spec.palette && spec.palette.dark) || {};
  const proseMaxWidthPx = Number.isFinite(Number(bookSpec.proseMaxWidthPx)) ? Number(bookSpec.proseMaxWidthPx) : 980;
  const proseMeasureCh = Number.isFinite(Number(bookSpec.proseMeasureCh)) ? Number(bookSpec.proseMeasureCh) : 74;
  const figureVerticalMarginPx = Number.isFinite(Number(bookSpec.figureVerticalMarginPx)) ? Number(bookSpec.figureVerticalMarginPx) : 28;
  const ui = getUiStrings(doc.lang);
  const tocHtml = buildTocHtml(doc.toc);
  const hasRefs = doc.refOrder.length > 0;
  const isBookBundle = Boolean(bookBundle && Array.isArray(bookBundle.docs) && bookBundle.docs.length > 0);
  const hasBundledDemos = Boolean(bundledDemos && Object.keys(bundledDemos).length > 0);
  const docMeta = buildDocMetaObj(doc, { multiPage: multiPage || isBookBundle, isIndexPage, lang: ui.lang });
  if (isBookBundle) docMeta.rootPrefix = './';
  const clientUi = {
    detachedTitlePrefix: ui.detachedTitlePrefix,
    detachedTitleSuffix: ui.detachedTitleSuffix,
    detachedToastPrefix: ui.detachedToastPrefix,
    detachedToastSuffix: ui.detachedToastSuffix,
    demoModalTitle: ui.demoModalTitle,
    floatOpen: ui.floatOpen,
    floatPinned: ui.floatPinned,
    floatPin: ui.floatPin,
    floatUnpin: ui.floatUnpin,
    floatCopyDone: ui.floatCopyDone,
    floatCopyFail: ui.floatCopyFail,
    codeCopy: ui.codeCopy,
    copied: ui.copied,
    copyPrompt: ui.copyPrompt,
    reviewPromptHeader: ui.reviewPromptHeader,
    reviewPromptLinePrefix: ui.reviewPromptLinePrefix,
    reviewPromptAsk: ui.reviewPromptAsk,
    stageAll: ui.stageAll,
    stageHoverHint: ui.stageHoverHint
  };
  const fontSans = ui.lang === 'en'
    ? "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Pretendard, sans-serif"
    : "Pretendard, 'Malgun Gothic', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif";

  const escInlineScript = s => String(s || '').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  let bundleTemplatesHtml = '';
  let bundleMetaPayload = null;
  let inlineBookScriptsHtml = '';
  if (isBookBundle) {
    const orderedDocs = bookBundle.docs;
    const initialIdx = Math.max(0, orderedDocs.findIndex(d => d.relHtml === doc.relHtml));
    bundleTemplatesHtml = orderedDocs.map(d =>
      `<template data-bundle-chapter="${escHtml(d.relHtml)}">${d.mainHtml}${d.appendixHtml || ''}</template>`
    ).join('\n');
    bundleMetaPayload = {
      preloadK: Number.isFinite(Number(bookBundle.preloadK)) ? Math.max(0, Math.floor(Number(bookBundle.preloadK))) : 1,
      initialIdx,
      order: orderedDocs.map(d => d.relHtml),
      chapters: Object.fromEntries(orderedDocs.map(d => [d.relHtml, {
        meta: { ...buildDocMetaObj(d, { multiPage: true, isIndexPage: d.relHtml === doc.relHtml, lang: ui.lang }), rootPrefix: './' },
        tocHtml: buildTocHtml(d.toc),
        refs: d.refs || {},
        refOrder: d.refOrder || [],
        terms: d.terms || {},
        rawMd: d.rawMd || ''
      }]))
    };
    const parts = [];
    if (bookBundle.searchIndexSrc) parts.push(`<script>${escInlineScript(bookBundle.searchIndexSrc)}</script>`);
    if (bookBundle.navScriptSrc) parts.push(`<script>${escInlineScript(bookBundle.navScriptSrc)}</script>`);
    inlineBookScriptsHtml = parts.join('\n');
  }

  return `<!DOCTYPE html>
<html lang="${ui.lang}" data-theme="light">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>${escHtml(doc.title)} — mousepad</title>
<style>
  :root {
    --prose-max-width: ${proseMaxWidthPx}px;
    --prose-measure: ${proseMeasureCh}ch;
    --figure-margin-y: ${figureVerticalMarginPx}px;
    --bg: ${palLight.bg || '#FFFFFF'};
    --bg-soft: #F8FAFC;
    --bg-panel: ${palLight.bg || '#FFFFFF'};
    --ink: ${palLight.ink || '#0F172A'};
    --sub: ${palLight.sub || '#475569'};
    --muted: ${palLight.muted || '#64748B'};
    --slate: #334155;
    --hair: ${palLight.hair || '#E2E8F0'};
    --border: ${palLight.border || '#CBD5E1'};
    --gray-edge: #94A3B8;
    --navy: ${palLight.navy || '#13294B'};
    --blue: ${palLight.blue || '#0B6E99'};
    --blue-fill: #EDF6FB;
    --sky: #56B4E9;
    --iso-side: #CBE4F2;
    --teal: ${palLight.teal || '#0F766E'};
    --teal-fill: #ECF7F5;
    --plum: ${palLight.plum || '#5B4B8A'};
    --plum-fill: #F3F1FA;
    --orange: ${palLight.orange || '#C2590A'};
    --amber: #D97706;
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
    --font-sans: ${fontSans};
    --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  [data-theme="dark"] {
    --bg: ${palDark.bg || '#0B1120'};
    --bg-soft: #111827;
    --bg-panel: #0F172A;
    --ink: ${palDark.ink || '#F1F5F9'};
    --sub: ${palDark.sub || '#CBD5E1'};
    --muted: ${palDark.muted || '#94A3B8'};
    --slate: ${palDark.sub || '#CBD5E1'};
    --hair: ${palDark.hair || '#1E293B'};
    --border: ${palDark.border || '#334155'};
    --gray-edge: #64748B;
    --navy: ${palDark.navy || '#7DD3FC'};
    --blue: ${palDark.blue || '#56B4E9'};
    --blue-fill: rgba(96, 183, 229, 0.14);
    --sky: #38BDF8;
    --iso-side: rgba(96, 183, 229, 0.24);
    --teal: ${palDark.teal || '#34D399'};
    --teal-fill: rgba(94, 234, 212, 0.11);
    --plum: ${palDark.plum || '#C4B5FD'};
    --plum-fill: rgba(196, 181, 253, 0.12);
    --orange: ${palDark.orange || '#F59E0B'};
    --amber: #FBBF24;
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
    display: block;
    width: 100%;
    min-height: 100vh;
  }
  .sidebar {
    position: fixed;
    left: 0;
    top: 0;
    bottom: 0;
    z-index: 120;
    width: min(300px, 86vw);
    height: 100vh;
    padding: 20px 15px 18px 16px;
    border-right: 1px solid var(--hair);
    display: flex;
    flex-direction: column;
    gap: 14px;
    overflow-y: auto;
    background: var(--bg);
    box-shadow: 8px 0 28px rgba(15, 23, 42, 0.24);
    transform: translateX(-104%);
    visibility: hidden;
    pointer-events: none;
    transition: transform 0.2s ease, visibility 0.2s ease;
  }
  .sidebar.is-drawer-open {
    transform: translateX(0);
    visibility: visible;
    pointer-events: auto;
  }
  .brand { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
  #breadcrumbSlot:empty, #bookFooterSlot:empty { display: none; }
  .toc-label {
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
    padding: 0 4px 2px;
  }
  .toc-wrap {
    display: flex;
    flex-direction: column;
    gap: 4px;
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
    padding: 44px clamp(24px, 4vw, 56px) 104px;
    width: 100%;
    max-width: var(--prose-max-width, 980px);
    margin: 0 auto;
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
  .prose > p, .prose > ul, .prose > ol, .bundle-chapter > p, .bundle-chapter > ul, .bundle-chapter > ol { max-width: ${proseMeasureCh}ch; max-width: var(--prose-measure, ${proseMeasureCh}ch); }
  .prose .svg-stage, .bundle-chapter .svg-stage { margin-top: var(--figure-margin-y, 28px); margin-bottom: var(--figure-margin-y, 28px); }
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
  .math-inline var, .math-block var { font-style: italic; padding-right: 0.08em; }
  .math-inline sub, .math-block sub,
  .math-inline sup, .math-block sup {
    font-size: 0.72em;
    line-height: 0;
    position: relative;
    vertical-align: baseline;
    margin-left: 0.05em;
  }
  .math-inline sub, .math-block sub { bottom: -0.24em; }
  .math-inline sup, .math-block sup { top: -0.44em; }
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
  .m-binom {
    display: inline-flex;
    align-items: center;
    vertical-align: middle;
    margin: 0 0.14em;
    gap: 1px;
  }
  .m-binom > .m-delim { font-size: 1.65em; line-height: 1; font-weight: 300; }
  .m-binom-stack {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    line-height: 1.12;
    font-size: 0.88em;
    padding: 0 2px;
  }
  .m-binom-top { padding-bottom: 1px; }
  .m-binom-bot { padding-top: 1px; }
  .m-sqrt-wrap {
    position: relative;
    display: inline-block;
    padding-left: 0.64em;
    margin: 0 0.06em;
    line-height: 1.18;
  }
  .m-rad {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 0.66em;
    pointer-events: none;
  }
  .m-rad-svg {
    width: 100%;
    height: 100%;
    display: block;
  }
  .m-sqrt {
    display: inline-block;
    border-top: 1.25px solid currentColor;
    padding: 0.06em 0.16em 0 0.1em;
  }
  .m-scripts {
    display: inline-flex;
    flex-direction: column;
    vertical-align: middle;
    line-height: 1;
    margin: 0 0.08em;
    text-align: left;
  }
  .m-scripts sup, .m-scripts sub { position: static; top: auto; bottom: auto; margin-left: 0; font-size: 0.7em; line-height: 1.08; }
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
  .open-q-item {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }
  .open-q-text { flex: 1 1 240px; min-width: 0; }
  .prompt-copy-btn {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    margin-left: 6px;
    padding: 3px 9px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--bg-soft);
    color: var(--blue);
    font: 600 11.2px/1.3 var(--font-sans);
    cursor: pointer;
    vertical-align: middle;
    transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
  }
  .prompt-copy-btn:hover, .prompt-copy-btn:focus-visible {
    border-color: var(--blue);
    background: var(--blue-fill);
    outline: none;
  }
  .prompt-copy-btn.is-copied {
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
  /* Calm Predict-Before-Reveal Card & Track 3 Verify Prompt Accent */
  .deep-dive.predict-card {
    border-left: 3px solid var(--plum);
  }
  .deep-dive.predict-card[data-status="gotit"] {
    border-left-color: var(--teal);
  }
  .deep-dive.predict-card[data-status="fuzzy"] {
    border-left-color: var(--orange);
  }
  .predict-pill {
    display: inline-block;
    padding: 1px 7px;
    border-radius: 999px;
    font: 700 10.5px/1.4 var(--font-sans);
    background: var(--plum-fill);
    color: var(--plum);
    flex-shrink: 0;
  }
  .predict-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px dashed var(--hair);
  }
  .predict-btn {
    appearance: none;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    color: var(--sub);
    font: 600 12px/1.2 var(--font-sans);
    padding: 4px 10px;
    border-radius: 999px;
    cursor: pointer;
    transition: border-color 0.14s, background 0.14s, color 0.14s;
  }
  .predict-btn:hover { border-color: var(--teal); color: var(--teal); }
  .predict-btn.is-fuzzy:hover { border-color: var(--orange); color: var(--orange); }
  .predict-btn.is-active { background: var(--teal-fill); border-color: var(--teal); color: var(--teal); }
  .predict-btn.is-fuzzy.is-active { background: var(--orange-fill); border-color: var(--orange); color: var(--orange); }
  .prompt-card.is-verify { border-left: 3px solid var(--plum); }
  .prompt-card.is-verify:hover { border-color: var(--plum); }
  .tool-btn[hidden] { display: none; }
  .review-count-badge {
    padding: 1px 6px;
    border-radius: 999px;
    background: var(--orange-fill);
    color: var(--orange);
    font-weight: 700;
    font-size: 11px;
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
  .stage-bar { padding: 8px 12px 8px 14px; border-bottom: 1px solid var(--hair); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; row-gap: 6px; background: var(--bg-soft); }
  .stage-caption { font-size: 12.5px; font-weight: 600; color: var(--sub); }
  .stage-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; row-gap: 6px; }
  .zoom-readout { min-width: 42px; text-align: center; font: 600 11.5px/1 var(--font-mono); color: var(--navy); }
  .stage-viewport { position: relative; overflow: hidden; background: var(--bg); padding: 12px; user-select: none; touch-action: none; }
  .stage-viewport.is-zoomed { cursor: grab; }
  .stage-viewport.is-panning { cursor: grabbing; }
  .stage-canvas { transform-origin: center center; transition: transform 0.12s ease-out; will-change: transform; }
  .stage-viewport.is-panning .stage-canvas { transition: none; }
  .stage-canvas svg, .stage-canvas img { display: block; width: 100%; height: auto; border-radius: 6px; }
  .stage-focus-steps { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-right: 6px; padding-right: 8px; border-right: 1px solid var(--hair); }
  .stage-step-btn {
    appearance: none; background: var(--bg-panel); border: 1px solid var(--border); color: var(--sub);
    font: 600 11px/1.2 var(--font-sans); padding: 3px 8px; border-radius: 999px; cursor: pointer;
    transition: background 0.14s, border-color 0.14s, color 0.14s;
  }
  .stage-step-btn:hover { border-color: var(--blue); color: var(--blue); }
  .stage-step-btn.is-active { background: var(--blue-fill); border-color: var(--blue); color: var(--navy); }
  .stage-src-btn {
    appearance: none; display: inline-flex; align-items: center; gap: 4px;
    background: var(--blue-fill); border: 1px solid var(--blue); color: var(--navy);
    font: 600 11px/1.2 var(--font-mono); padding: 3px 8px; border-radius: 6px; cursor: pointer;
    transition: background 0.14s, color 0.14s;
  }
  .stage-src-btn:hover { background: var(--blue); color: #FFFFFF; }
  .stage-src-btn[hidden] { display: none; }
  .stage-tip {
    padding: 7px 14px; border-top: 1px solid var(--hair); background: var(--bg-soft);
    font-size: 12.6px; line-height: 1.45; color: var(--sub); min-height: 32px;
  }
  .stage-tip.is-active { color: var(--navy); font-weight: 500; }
  .stage-canvas svg.has-focus .mp-focus { transition: opacity 0.16s ease; cursor: pointer; }
  .stage-canvas svg.has-focus .mp-focus.is-dim { opacity: 0.2; }
  .stage-canvas svg.has-focus .mp-focus.is-hl { opacity: 1; }

  .lightbox { position: fixed; inset: 0; z-index: 120; background: rgba(15, 23, 42, 0.78); backdrop-filter: blur(4px); display: none; flex-direction: column; padding: 20px; }
  .lightbox.open { display: flex; }
  .lightbox-inner { flex: 1 1 auto; display: flex; flex-direction: column; background: var(--bg-panel); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; box-shadow: var(--shadow); }
  .lightbox-vp { flex: 1 1 auto; overflow: hidden; background: var(--bg); display: flex; align-items: center; justify-content: center; padding: 20px; user-select: none; }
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
  .tp-origin { margin-top: 7px; padding-top: 6px; border-top: 1px solid var(--hair); font-size: 11.5px; }
  .tp-origin a { color: var(--teal); text-decoration: none; font-weight: 600; }
  .tp-origin a:hover { text-decoration: underline; }

  .print-appendix { display: none; }

  /* Mobile topbar + slide-over drawer + responsive touch polish */
  /* Floating desktop contents/tools toggle (default-collapsed book layout) */
  .desktop-menu-btn {
    position: fixed;
    top: 18px;
    left: 18px;
    z-index: 95;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    border-radius: 9px;
    border: 1px solid var(--border);
    background: var(--bg-panel);
    color: var(--ink);
    font-size: 16px;
    line-height: 1;
    cursor: pointer;
    opacity: 0.55;
    box-shadow: 0 4px 14px rgba(15, 23, 42, 0.08);
    transition: opacity 0.16s ease, border-color 0.16s ease, color 0.16s ease;
  }
  .desktop-menu-btn:hover, .desktop-menu-btn:focus-visible {
    opacity: 1;
    border-color: var(--blue);
    color: var(--blue);
    outline: none;
  }
  .mobile-topbar {
    display: none;
    position: sticky; top: 0; z-index: 90;
    align-items: center; gap: 10px;
    padding: 10px 14px;
    background: var(--bg-panel); border-bottom: 1px solid var(--hair);
    box-shadow: var(--shadow);
  }
  .mobile-menu-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    min-width: 40px; min-height: 38px; padding: 6px 11px;
    border-radius: 8px; border: 1px solid var(--border);
    background: var(--bg-soft); color: var(--ink); font-size: 14px; font-weight: 700;
    cursor: pointer; font-family: inherit;
  }
  .mobile-topbar-title {
    flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: 14px; font-weight: 700; color: var(--navy);
  }
  .drawer-backdrop {
    display: none; position: fixed; inset: 0; z-index: 115;
    background: rgba(15, 23, 42, 0.42); backdrop-filter: blur(2px);
  }
  .drawer-backdrop.open { display: block; }
  .drawer-head-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
  .drawer-close-btn {
    min-width: 34px; min-height: 34px; border-radius: 8px;
    border: 1px solid var(--border); background: var(--bg-panel); color: var(--ink);
    font-size: 14px; cursor: pointer;
  }
  .drawer-close-btn:hover { border-color: var(--blue); color: var(--blue); }

  /* On-demand interactive demo modal (--bundle=page & --bundle=book) */
  .demo-modal {
    display: none; position: fixed; inset: 0; z-index: 160;
    background: rgba(15, 23, 42, 0.62); backdrop-filter: blur(3px);
    align-items: center; justify-content: center; padding: 14px;
  }
  .demo-modal.open { display: flex; }
  .demo-modal-inner {
    width: min(1160px, 94vw); height: 88vh;
    display: flex; flex-direction: column;
    background: var(--bg-panel); border: 1px solid var(--border);
    border-radius: 12px; box-shadow: 0 20px 56px rgba(15, 23, 42, 0.38);
    overflow: hidden;
  }
  .demo-modal-head {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 10px 14px; background: var(--bg-soft); border-bottom: 1px solid var(--hair);
  }
  .demo-modal-title { font-size: 14px; font-weight: 700; color: var(--navy); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .demo-modal-body { flex: 1 1 auto; position: relative; background: var(--bg); }
  .demo-modal-body iframe { width: 100%; height: 100%; border: 0; display: block; background: var(--bg); }
  .bundle-chapter[hidden] { display: none !important; }

  @media (max-width: 960px) {
    .desktop-menu-btn { display: none; }
    .mobile-topbar { display: flex; }
    .prose { padding: 20px 16px 68px; max-width: 100%; overflow-x: hidden; }
  }
  @media (max-width: 780px) {
    .tool-btn, .mini-btn, .predict-btn { min-height: 38px; }
    .prose table { display: block; overflow-x: auto; max-width: 100%; -webkit-overflow-scrolling: touch; }
    .math-block { overflow-x: auto; max-width: 100%; -webkit-overflow-scrolling: touch; }
    .demo-modal { padding: 6px; }
    .demo-modal-inner { width: 96vw; height: 88vh; border-radius: 10px; }
  }
  @media print {
    body { background: #FFFFFF; color: #0F172A; font-size: 11pt; }
    .shell { display: block; }
    .desktop-menu-btn, .mobile-topbar, .drawer-backdrop, .demo-modal, .sidebar, .float-win, .term-popover, .decl-popover, .stage-tools, .lightbox, .detached-toast, .pa-more-wrap, .pc-copy-pill, .prompt-copy-btn, .code-copy-btn { display: none !important; }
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
<button type="button" class="desktop-menu-btn" id="desktopMenuBtn" aria-label="${escHtml(ui.desktopMenuAria)}" title="${escHtml(ui.desktopMenuTitle)}" aria-expanded="false">☰</button>
<header class="mobile-topbar" id="mobileTopbar">
  <button type="button" class="mobile-menu-btn" id="mobileMenuBtn" aria-label="${escHtml(ui.mobileMenu)}" aria-expanded="false">☰ <span>${escHtml(ui.mobileMenu)}</span></button>
  <span class="mobile-topbar-title" id="mobileTitle">${escHtml(doc.title)}</span>
</header>
<div class="drawer-backdrop" id="drawerBackdrop"></div>
<div class="shell">
  <aside class="sidebar" id="sidebarDrawer">
    <div class="drawer-head-row">
      <div class="brand" style="margin:0;">mousepad</div>
      <button type="button" class="drawer-close-btn" id="drawerCloseBtn" aria-label="${escHtml(ui.mobileMenuClose)}">✕</button>
    </div>
    <div class="toc-wrap" id="tocWrap"${tocHtml ? '' : ' hidden'}><div class="toc-label">${escHtml(ui.tocLabel)}</div><nav class="toc-nav" id="tocNav" aria-label="${escHtml(ui.tocAria)}">${tocHtml}</nav></div>
    ${hasRefs ? `<div class="sidebar-hint">${ui.refHint}</div>` : ''}
    <div class="sidebar-actions">
      <button type="button" class="tool-btn" id="themeToggle"><span>${escHtml(ui.themeToggle)}</span><span id="themeBadge">Light</span></button>
      <button type="button" class="tool-btn" id="copyMdBtn" title="${escHtml(ui.copyMdTitle)}"><span>${escHtml(ui.copyMd)}</span><span id="copyMdBadge">MD</span></button>
      <button type="button" class="tool-btn" id="copyHandoffBtn" title="${escHtml(ui.copyHandoffTitle)}"><span>${escHtml(ui.copyHandoff)}</span><span id="copyHandoffBadge">→</span></button>
      <button type="button" class="tool-btn" id="copyReviewBtn" title="${escHtml(ui.copyReviewTitle)}" hidden><span>${escHtml(ui.copyReview)}</span><span class="review-count-badge" id="copyReviewBadge">0</span></button>
      <button type="button" class="tool-btn" id="printBtn"><span>${escHtml(ui.printPdf)}</span><span>Ctrl+P</span></button>
    </div>
  </aside>

  <main class="prose">
    <div id="breadcrumbSlot"></div>
    ${isBookBundle ? '<div id="bundleChapterHost"></div>' : `${doc.mainHtml}`}
    <div id="bookFooterSlot"></div>
    ${isBookBundle ? '' : doc.appendixHtml}
  </main>
</div>
${bundleTemplatesHtml}

<div class="demo-modal" id="demoModal" role="dialog" aria-modal="true" aria-label="${escHtml(ui.demoModalTitle)}">
  <div class="demo-modal-inner">
    <div class="demo-modal-head">
      <span class="demo-modal-title" id="demoModalTitle">${escHtml(ui.demoModalTitle)}</span>
      <button type="button" class="mini-btn icon-btn" id="demoModalClose" title="${escHtml(ui.demoModalClose)}">✕</button>
    </div>
    <div class="demo-modal-body" id="demoModalBody"></div>
  </div>
</div>

<div class="float-win" id="floatWin" role="dialog" aria-label="${escHtml(ui.floatAria)}">
  <div class="float-head" id="floatHead" title="${escHtml(ui.floatDragTitle)}">
    <div class="float-head-left">
      <span class="float-loc" id="fwLoc"></span>
      <span class="float-status" id="fwStatus">${escHtml(ui.floatOpen)}</span>
    </div>
    <div class="float-actions">
      <button type="button" class="mini-btn icon-btn" id="fwPrevBtn" title="${escHtml(ui.floatPrev)}">◀</button>
      <button type="button" class="mini-btn icon-btn" id="fwNextBtn" title="${escHtml(ui.floatNext)}">▶</button>
      <button type="button" class="mini-btn" id="fwPinBtn">${escHtml(ui.floatPin)}</button>
      <button type="button" class="mini-btn" id="fwCopyBtn">${escHtml(ui.codeCopy)}</button>
      <button type="button" class="mini-btn icon-btn" id="fwCloseBtn" title="${escHtml(ui.floatClose)}">✕</button>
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
  <div class="decl-pop-label">${escHtml(ui.declLabel)}</div>
  <div class="decl-pop-code" id="dpCode"></div>
</div>

<div class="lightbox" id="diagramLightbox" role="dialog" aria-label="${escHtml(ui.lightboxAria)}">
  <div class="lightbox-inner">
    <div class="stage-bar">
      <span class="stage-caption" id="lbCaption"></span>
      <div class="stage-tools">
        <button type="button" class="mini-btn icon-btn" id="lbOut">−</button>
        <span class="zoom-readout" id="lbLabel">100%</span>
        <button type="button" class="mini-btn icon-btn" id="lbIn">+</button>
        <button type="button" class="mini-btn" id="lbReset">${escHtml(ui.zoomReset)}</button>
        <button type="button" class="mini-btn icon-btn" id="lbClose" title="${escHtml(ui.floatClose)}">✕</button>
      </div>
    </div>
    <div class="lightbox-vp" id="lbVp">
      <div class="lightbox-canvas" id="lbCanvas"></div>
    </div>
  </div>
</div>

<div class="detached-toast" id="detachedToast" role="status" aria-live="polite"></div>

${hasBundledDemos ? `<script type="application/json" id="mousepad-bundled-demos">${safeJson(bundledDemos)}</script>` : ''}
${bundleMetaPayload ? `<script type="application/json" id="mousepad-bundle-chapters">${safeJson(bundleMetaPayload)}</script>` : ''}
<script>window.__MOUSEPAD_DOC_META__ = ${safeJson(docMeta)};</script>
${isBookBundle ? inlineBookScriptsHtml : (multiPage ? `<script src="${escHtml(doc.rootPrefix)}search-index.js"></script>\n<script src="${escHtml(doc.rootPrefix)}nav.js"></script>` : '')}
<script>
(() => {
  let DOC_META = window.__MOUSEPAD_DOC_META__;
  const NAV = window.__MOUSEPAD_NAV__ || null;
  const UI = ${safeJson(clientUi)};
  let REFS = ${safeJson(doc.refs)};
  let REF_ORDER = ${safeJson(doc.refOrder)};
  let TERMS = ${safeJson(doc.terms)};
  let RAW_MD = ${safeJson(doc.rawMd)};

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // If this multi-page HTML file is opened standalone outside its folder (nav.js missing),
  // keep pure single-doc mode with zero broken links and show a gentle toast on cross-doc clicks.
  const detachedToastEl = document.getElementById('detachedToast');
  let detachedToastTimer = null;
  function showDetachedToast(msg) {
    if (!detachedToastEl) return;
    detachedToastEl.textContent = msg;
    detachedToastEl.classList.add('open');
    clearTimeout(detachedToastTimer);
    detachedToastTimer = setTimeout(() => detachedToastEl.classList.remove('open'), 2800);
  }
  function bindDetachedLinksIn(scopeEl) {
    if (!scopeEl || NAV || !DOC_META || !DOC_META.multiPage) return;
    scopeEl.querySelectorAll('a.cross-doc-link').forEach(a => {
      if (a.dataset.mpDetachedBound === '1') return;
      a.dataset.mpDetachedBound = '1';
      const target = a.dataset.docHref || a.getAttribute('href') || '';
      a.classList.add('is-detached');
      a.setAttribute('title', UI.detachedTitlePrefix + '(' + target + ') ' + UI.detachedTitleSuffix);
      a.addEventListener('click', e => {
        e.preventDefault();
        showDetachedToast(UI.detachedToastPrefix + target + UI.detachedToastSuffix);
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

  function parseHighlightSpec(spec) {
    const out = new Set();
    if (!spec) return out;
    String(spec).split(',').forEach(part => {
      const p = part.trim();
      if (!p) return;
      if (p.includes('-')) {
        const [a, b] = p.split('-').map(n => parseInt(n, 10));
        if (Number.isFinite(a) && Number.isFinite(b)) {
          for (let k = Math.min(a, b); k <= Math.max(a, b); k++) out.add(k);
        }
      } else {
        const n = parseInt(p, 10);
        if (Number.isFinite(n)) out.add(n);
      }
    });
    return out;
  }

  function openFloat(refId, anchorEl, { pinned = false, highlightSpec = null } = {}) {
    const r = REFS[refId];
    if (!r) return;
    clearTimeout(hideTimer);
    activeRef = refId;
    if (pinned) pinnedRef = refId;

    fwLoc.textContent = r.fileLoc;
    fwTitle.textContent = r.title || r.fileLoc;
    fwNote.textContent = r.note || '';

    const subHi = parseHighlightSpec(highlightSpec);
    const hi = subHi.size ? subHi : new Set(r.highlights || []);
    const lines = r.htmlLines || (r.code || '').split('\\n').map(esc);
    const rows = lines.map((htmlLn, idx) => {
      const n = (r.startLine || 1) + idx;
      return '<div class="code-line' + (hi.has(n) ? ' is-hi' : '') + '"><span class="ln">' + n + '</span><span class="lc">' + (htmlLn || ' ') + '</span></div>';
    }).join('');
    fwCode.innerHTML = '<div class="code-inner">' + rows + '</div>';
    const firstHi = fwCode.querySelector('.code-line.is-hi');
    if (firstHi && typeof firstHi.scrollIntoView === 'function') {
      try { firstHi.scrollIntoView({ block: 'center' }); } catch (_) {}
    }

    const idealW = computeIdealWidth(r);
    if (!userDragged || !pinnedRef) {
      fw.style.width = idealW + 'px';
      fw.style.height = '';
    }

    const isPinned = pinnedRef === refId;
    fw.classList.add('open');
    fw.classList.toggle('is-pinned', isPinned);
    fwStatus.textContent = isPinned ? UI.floatPinned : UI.floatOpen;
    fwStatus.classList.toggle('pinned', isPinned);
    fwPinBtn.textContent = isPinned ? UI.floatUnpin : UI.floatPin;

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

  function bindRefChipsIn(scopeEl) {
    if (!scopeEl) return;
    scopeEl.querySelectorAll('.ref-chip').forEach(chip => {
      if (chip.dataset.mpRefBound === '1') return;
      chip.dataset.mpRefBound = '1';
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
  }

  fw.addEventListener('mouseenter', () => { pointerInside = true; clearTimeout(hideTimer); });
  fw.addEventListener('mouseleave', () => { pointerInside = false; scheduleHide(); });
  document.addEventListener('click', e => {
    if (!fw.classList.contains('open') || pinnedRef) return;
    if (!fw.contains(e.target) && !e.target.closest('.ref-chip, .stage-src-btn, .mp-focus[data-ref]')) closeFloat();
  });

  fwPinBtn.addEventListener('click', () => {
    if (!activeRef) return;
    if (pinnedRef === activeRef) {
      pinnedRef = null;
      fw.classList.remove('is-pinned');
      fwStatus.textContent = UI.floatOpen;
      fwStatus.classList.remove('pinned');
      fwPinBtn.textContent = UI.floatPin;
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
      fwCopyBtn.textContent = UI.floatCopyDone;
      setTimeout(() => { fwCopyBtn.textContent = UI.codeCopy; }, 1200);
    } catch (_) {
      fwCopyBtn.textContent = UI.floatCopyFail;
      setTimeout(() => { fwCopyBtn.textContent = UI.codeCopy; }, 1200);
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

  function bindZoomStagesIn(scopeEl) {
    if (!scopeEl) return;
    scopeEl.querySelectorAll('[data-zoom-stage]').forEach(stage => {
      if (stage.dataset.mpZoomBound === '1') return;
      stage.dataset.mpZoomBound = '1';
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

    // Live Inline SVG Focus & Step Highlight Controller (only activates if focusGroup() was used)
    const svg = canvas.querySelector('svg');
    if (svg) {
      const fGroups = Array.from(svg.querySelectorAll('.mp-focus, [data-focus-step], [data-focus-tip], [data-ref]'));
      if (fGroups.length > 0) {
        svg.classList.add('has-focus');
        const stepMap = new Map();
        const stepRefMap = new Map();
        fGroups.forEach(g => {
          const st = g.getAttribute('data-focus-step');
          const rId = g.getAttribute('data-ref');
          const rHl = g.getAttribute('data-ref-highlight') || '';
          if (st) {
            if (!stepMap.has(st)) stepMap.set(st, g.getAttribute('data-focus-label') || st);
            if (rId && !stepRefMap.has(st)) stepRefMap.set(st, { refId: rId, highlight: rHl });
          }
        });
        const steps = Array.from(stepMap.keys()).sort((a, b) => {
          const na = Number(a), nb = Number(b);
          return (!Number.isNaN(na) && !Number.isNaN(nb)) ? na - nb : a.localeCompare(b);
        });
        const tipBar = document.createElement('div');
        tipBar.className = 'stage-tip';
        tipBar.textContent = UI.stageHoverHint;
        stage.appendChild(tipBar);

        const toolsEl = stage.querySelector('.stage-tools');
        const srcBtn = document.createElement('button');
        srcBtn.type = 'button';
        srcBtn.className = 'stage-src-btn';
        srcBtn.hidden = true;
        if (toolsEl) toolsEl.prepend(srcBtn);
        srcBtn.addEventListener('click', e => {
          e.stopPropagation();
          const refId = srcBtn.dataset.ref;
          if (!refId || !REFS[refId]) return;
          openFloat(refId, srcBtn, { pinned: Boolean(pinnedRef), highlightSpec: srcBtn.dataset.refHighlight || null });
        });

        let activeStep = null;
        const stepBtns = [];
        function syncStageSource(refId, hlSpec) {
          if (refId && REFS[refId]) {
            srcBtn.dataset.ref = refId;
            srcBtn.dataset.refHighlight = hlSpec || '';
            srcBtn.textContent = (UI.stageViewSource || 'View Source: ') + REFS[refId].fileLoc + ' ↗';
            srcBtn.hidden = false;
          } else {
            srcBtn.hidden = true;
            delete srcBtn.dataset.ref;
            delete srcBtn.dataset.refHighlight;
          }
        }
        function applyFocus(stepVal, hoverGroup) {
          const targetStep = stepVal !== null ? String(stepVal) : null;
          fGroups.forEach(g => {
            let hl = false, dim = false;
            if (targetStep !== null) {
              hl = g.getAttribute('data-focus-step') === targetStep;
              dim = !hl;
            } else if (hoverGroup) {
              hl = g === hoverGroup;
              dim = !hl;
            }
            g.classList.toggle('is-hl', hl);
            g.classList.toggle('is-dim', dim);
          });
          stepBtns.forEach(b => b.classList.toggle('is-active', (b.dataset.stepVal || null) === targetStep));
          let tipText = '';
          let refId = '';
          let hlSpec = '';
          if (hoverGroup) {
            tipText = hoverGroup.getAttribute('data-focus-tip') || '';
            refId = hoverGroup.getAttribute('data-ref') || '';
            hlSpec = hoverGroup.getAttribute('data-ref-highlight') || '';
          }
          if (targetStep !== null) {
            if (!tipText) {
              const hit = fGroups.find(g => g.getAttribute('data-focus-step') === targetStep && g.getAttribute('data-focus-tip'));
              tipText = hit ? hit.getAttribute('data-focus-tip') : '';
            }
            if (!refId && stepRefMap.has(targetStep)) {
              const sr = stepRefMap.get(targetStep);
              refId = sr.refId;
              hlSpec = sr.highlight;
            }
          }
          tipBar.textContent = tipText || UI.stageHoverHint;
          tipBar.classList.toggle('is-active', Boolean(tipText));
          syncStageSource(refId, hlSpec);
        }

        if (steps.length > 0) {
          const wrap = document.createElement('div');
          wrap.className = 'stage-focus-steps';
          const allBtn = document.createElement('button');
          allBtn.type = 'button';
          allBtn.className = 'stage-step-btn is-active';
          allBtn.textContent = UI.stageAll;
          allBtn.addEventListener('click', () => { activeStep = null; applyFocus(null, null); });
          wrap.appendChild(allBtn);
          stepBtns.push(allBtn);
          steps.forEach(st => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'stage-step-btn';
            btn.dataset.stepVal = st;
            if (stepRefMap.has(st)) {
              btn.dataset.ref = stepRefMap.get(st).refId;
              if (stepRefMap.get(st).highlight) btn.dataset.refHighlight = stepRefMap.get(st).highlight;
            }
            btn.textContent = stepMap.get(st);
            btn.addEventListener('click', () => {
              activeStep = activeStep === st ? null : st;
              applyFocus(activeStep, null);
            });
            wrap.appendChild(btn);
            stepBtns.push(btn);
          });
          if (toolsEl) toolsEl.prepend(wrap);
        }

        fGroups.forEach(g => {
          g.addEventListener('mouseenter', () => applyFocus(activeStep, g));
          g.addEventListener('mouseleave', () => applyFocus(activeStep, null));
          g.addEventListener('click', e => {
            const st = g.getAttribute('data-focus-step');
            const rId = g.getAttribute('data-ref');
            const rHl = g.getAttribute('data-ref-highlight') || null;
            if (!st && !rId) return;
            e.stopPropagation();
            if (st) {
              const wasActive = activeStep === st;
              activeStep = wasActive ? null : st;
              applyFocus(activeStep, null);
              if (rId && REFS[rId] && !wasActive) {
                openFloat(rId, srcBtn.hidden ? g : srcBtn, { pinned: Boolean(pinnedRef), highlightSpec: rHl });
              }
            } else if (rId && REFS[rId]) {
              syncStageSource(rId, rHl);
              openFloat(rId, srcBtn.hidden ? g : srcBtn, { pinned: Boolean(pinnedRef), highlightSpec: rHl });
            }
          });
        });
      }
    }
    });
  }

  const pop = document.getElementById('termPopover');
  const tpTitle = document.getElementById('tpTitle');
  const tpBody = document.getElementById('tpBody');
  let popHideTimer = null;
  function showTerm(btn) {
    const t = TERMS[btn.dataset.term];
    if (!t) return;
    if (popHideTimer) { clearTimeout(popHideTimer); popHideTimer = null; }
    tpTitle.textContent = t.term;
    const originHtml = t.inheritedFrom && t.inheritedFrom.href
      ? '<div class="tp-origin"><a href="' + esc(t.inheritedFrom.href) + '">↗ ' + esc(UI.termDefinedIn || 'Defined in: ') + esc(t.inheritedFrom.title || '') + '</a></div>'
      : '';
    tpBody.innerHTML = (t.defHtml || esc(t.def)) + originHtml;
    pop.classList.add('open');
    const rect = btn.getBoundingClientRect();
    pop.style.top = Math.min(window.innerHeight - pop.offsetHeight - 12, rect.bottom + 8) + 'px';
    pop.style.left = Math.min(window.innerWidth - pop.offsetWidth - 12, Math.max(12, rect.left)) + 'px';
  }
  function scheduleHideTerm() {
    if (popHideTimer) clearTimeout(popHideTimer);
    popHideTimer = setTimeout(() => { pop.classList.remove('open'); popHideTimer = null; }, 140);
  }
  function hideTerm() {
    if (popHideTimer) { clearTimeout(popHideTimer); popHideTimer = null; }
    pop.classList.remove('open');
  }
  pop.addEventListener('mouseenter', () => { if (popHideTimer) { clearTimeout(popHideTimer); popHideTimer = null; } });
  pop.addEventListener('mouseleave', scheduleHideTerm);
  function bindTermButtonsIn(scopeEl) {
    if (!scopeEl) return;
    scopeEl.querySelectorAll('.term-btn').forEach(btn => {
      if (btn.dataset.mpTermBound === '1') return;
      btn.dataset.mpTermBound = '1';
      btn.addEventListener('mouseenter', () => showTerm(btn));
      btn.addEventListener('mouseleave', scheduleHideTerm);
      btn.addEventListener('click', e => { e.stopPropagation(); showTerm(btn); });
    });
  }
  document.addEventListener('click', e => { if (!e.target.closest('#termPopover')) hideTerm(); });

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
  function bindParamDeclsIn(scopeEl) {
    if (!scopeEl) return;
    scopeEl.querySelectorAll('.param-item.is-fn[data-decl]').forEach(card => {
      if (card.dataset.mpDeclBound === '1') return;
      card.dataset.mpDeclBound = '1';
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
  }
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
  function bindCodeCardsIn(scopeEl) {
    if (!scopeEl) return;
    scopeEl.querySelectorAll('.code-card').forEach(box => {
      if (box.dataset.mpCodeBound === '1') return;
      box.dataset.mpCodeBound = '1';
      const btn = box.querySelector('.code-copy-btn');
      const codeEl = box.querySelector('pre.prose-code code');
      if (!btn || !codeEl) return;
      let timer = null;
      btn.addEventListener('click', () => {
        const text = codeEl.textContent || '';
        if (!text) return;
        copyPlainText(text).then(() => {
          btn.classList.add('is-copied');
          btn.textContent = UI.copied;
          clearTimeout(timer);
          timer = setTimeout(() => {
            btn.classList.remove('is-copied');
            btn.textContent = UI.codeCopy;
          }, 1600);
        });
      });
    });
  }

  const promptCopyTimers = new WeakMap();
  function triggerPromptCopy(el) {
    const sel = window.getSelection();
    if (sel && sel.toString().trim().length > 0) return;
    const text = el.dataset.prompt || '';
    if (!text) return;
    const pill = el.classList.contains('prompt-card') ? el.querySelector('.pc-copy-pill') : el;
    copyPlainText(text).then(() => {
      el.classList.add('is-copied');
      if (pill) pill.textContent = UI.copied;
      const prevTimer = promptCopyTimers.get(el);
      if (prevTimer) clearTimeout(prevTimer);
      promptCopyTimers.set(el, setTimeout(() => {
        el.classList.remove('is-copied');
        if (pill) pill.textContent = UI.copyPrompt;
      }, 1800));
    });
  }
  document.addEventListener('click', e => {
    const btn = e.target && e.target.closest ? e.target.closest('.prompt-copy-btn[data-prompt]') : null;
    if (btn) {
      e.preventDefault();
      e.stopPropagation();
      triggerPromptCopy(btn);
      return;
    }
    const card = e.target && e.target.closest ? e.target.closest('.prompt-card[data-prompt]') : null;
    if (card) triggerPromptCopy(card);
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target && e.target.closest ? e.target.closest('.prompt-card[data-prompt]') : null;
    if (card) {
      e.preventDefault();
      triggerPromptCopy(card);
    }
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
        if (copyMdBadge) copyMdBadge.textContent = UI.copied;
        clearTimeout(mdTimer);
        mdTimer = setTimeout(() => {
          copyMdBtn.classList.remove('is-copied');
          if (copyMdBadge) copyMdBadge.textContent = 'MD';
        }, 1800);
      });
    });
  }

  // Predict-Before-Reveal state (shared localStorage per book/doc) + Copy Review Note handoff
  const REVIEW_KEY = 'mousepad_review_' + ((NAV && NAV.bookId) || DOC_META.relHtml || 'doc');
  const DOC_KEY = DOC_META.relHtml || 'doc';
  function loadReview() {
    try {
      const raw = localStorage.getItem(REVIEW_KEY);
      const p = raw ? JSON.parse(raw) : {};
      return p && typeof p === 'object' ? p : {};
    } catch (_) { return {}; }
  }
  function saveReview(obj) {
    try { localStorage.setItem(REVIEW_KEY, JSON.stringify(obj)); } catch (_) {}
    try { window.dispatchEvent(new CustomEvent('mousepad:review-change')); } catch (_) {}
  }
  function collectFuzzyItems(store) {
    const items = [];
    Object.keys(store).forEach(docId => {
      const docMap = store[docId];
      if (!docMap || typeof docMap !== 'object') return;
      Object.keys(docMap).forEach(pid => {
        const entry = docMap[pid];
        if (entry && entry.status === 'fuzzy') {
          items.push({ docId, pid, q: entry.q || pid });
        }
      });
    });
    return items;
  }
  const copyReviewBtn = document.getElementById('copyReviewBtn');
  const copyReviewBadge = document.getElementById('copyReviewBadge');
  function syncReviewUi() {
    const store = loadReview();
    const curKey = (DOC_META && DOC_META.relHtml) || DOC_KEY;
    const curMap = store[curKey] || {};
    document.querySelectorAll('.predict-card[data-predict-id]').forEach(card => {
      const pid = card.dataset.predictId;
      const st = curMap[pid] && curMap[pid].status ? curMap[pid].status : '';
      if (st) card.setAttribute('data-status', st);
      else card.removeAttribute('data-status');
      card.querySelectorAll('.predict-btn[data-predict-mark]').forEach(btn => {
        btn.classList.toggle('is-active', btn.dataset.predictMark === st);
      });
    });
    const fuzzy = collectFuzzyItems(store);
    if (copyReviewBtn) {
      copyReviewBtn.hidden = fuzzy.length === 0;
      if (copyReviewBadge) copyReviewBadge.textContent = String(fuzzy.length);
    }
  }
  if (copyReviewBtn) {
    let rvTimer = null;
    copyReviewBtn.addEventListener('click', () => {
      const fuzzy = collectFuzzyItems(loadReview());
      if (!fuzzy.length) return;
      const lines = [
        UI.reviewPromptHeader,
        ...fuzzy.map(it => UI.reviewPromptLinePrefix + '\`' + it.docId.replace(/\\.html$/i, '.md') + '\` — "' + it.q + '"'),
        UI.reviewPromptAsk
      ];
      copyPlainText(lines.join('\\n')).then(() => {
        copyReviewBtn.classList.add('is-copied');
        if (copyReviewBadge) copyReviewBadge.textContent = UI.copied;
        clearTimeout(rvTimer);
        rvTimer = setTimeout(() => {
          copyReviewBtn.classList.remove('is-copied');
          syncReviewUi();
        }, 1800);
      });
    });
  }
  ${buildLearnerHandoffPrompt.toString().replace(/^export\s+/, '')}
  const copyHandoffBtn = document.getElementById('copyHandoffBtn');
  const copyHandoffBadge = document.getElementById('copyHandoffBadge');
  if (copyHandoffBtn) {
    let hoTimer = null;
    copyHandoffBtn.addEventListener('click', () => {
      const promptText = buildLearnerHandoffPrompt(DOC_META, loadReview());
      copyPlainText(promptText).then(() => {
        copyHandoffBtn.classList.add('is-copied');
        if (copyHandoffBadge) copyHandoffBadge.textContent = UI.copied;
        clearTimeout(hoTimer);
        hoTimer = setTimeout(() => {
          copyHandoffBtn.classList.remove('is-copied');
          if (copyHandoffBadge) copyHandoffBadge.textContent = '→';
        }, 1800);
      });
    });
  }
  syncReviewUi();
  document.getElementById('printBtn').addEventListener('click', () => window.print());

  // Unified slide-over sidebar drawer (default collapsed on all viewports)
  const sidebarDrawer = document.getElementById('sidebarDrawer');
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const desktopMenuBtn = document.getElementById('desktopMenuBtn');
  const drawerCloseBtn = document.getElementById('drawerCloseBtn');
  const drawerBackdrop = document.getElementById('drawerBackdrop');
  function openMobileDrawer() {
    if (!sidebarDrawer) return;
    sidebarDrawer.classList.add('is-drawer-open');
    if (drawerBackdrop) drawerBackdrop.classList.add('open');
    if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'true');
    if (desktopMenuBtn) desktopMenuBtn.setAttribute('aria-expanded', 'true');
  }
  function closeMobileDrawer() {
    if (!sidebarDrawer) return;
    sidebarDrawer.classList.remove('is-drawer-open');
    if (drawerBackdrop) drawerBackdrop.classList.remove('open');
    if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'false');
    if (desktopMenuBtn) desktopMenuBtn.setAttribute('aria-expanded', 'false');
  }
  function toggleSidebarDrawer() {
    if (sidebarDrawer && sidebarDrawer.classList.contains('is-drawer-open')) closeMobileDrawer();
    else openMobileDrawer();
  }
  if (mobileMenuBtn) mobileMenuBtn.addEventListener('click', toggleSidebarDrawer);
  if (desktopMenuBtn) desktopMenuBtn.addEventListener('click', toggleSidebarDrawer);
  if (drawerCloseBtn) drawerCloseBtn.addEventListener('click', closeMobileDrawer);
  if (drawerBackdrop) drawerBackdrop.addEventListener('click', closeMobileDrawer);
  if (sidebarDrawer) {
    sidebarDrawer.addEventListener('click', e => {
      if (e.target.closest('a.toc-link')) closeMobileDrawer();
    });
  }
  document.addEventListener('keydown', e => {
    const t = e.target;
    const isEditable = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    if (isEditable) return;
    if ((e.key === '[' && !e.ctrlKey && !e.metaKey && !e.altKey) || ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'b' || e.key === 'B'))) {
      e.preventDefault();
      toggleSidebarDrawer();
    }
  });

  // On-demand interactive demo modal (--bundle=page & --bundle=book)
  const demoModal = document.getElementById('demoModal');
  const demoModalTitle = document.getElementById('demoModalTitle');
  const demoModalBody = document.getElementById('demoModalBody');
  const demoModalClose = document.getElementById('demoModalClose');
  const bundledDemosEl = document.getElementById('mousepad-bundled-demos');
  const BUNDLED_DEMOS = bundledDemosEl ? JSON.parse(bundledDemosEl.textContent || '{}') : null;
  let activeDemoFrame = null;

  function currentThemeName() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }
  function syncActiveDemoTheme() {
    if (!activeDemoFrame || !activeDemoFrame.contentWindow) return;
    try { activeDemoFrame.contentWindow.postMessage({ type: 'mousepad-theme', theme: currentThemeName() }, '*'); } catch (_) {}
  }
  function resolveBundledDemoKey(rawHref) {
    if (!BUNDLED_DEMOS || !rawHref) return null;
    const clean = String(rawHref).split('#')[0].split('?')[0].replace(/^\\.\\//, '');
    if (BUNDLED_DEMOS[clean]) return clean;
    const norm = clean.replace(/^(?:\\.\\.\\/)+/, '');
    if (BUNDLED_DEMOS[norm]) return norm;
    const base = 'demos/' + clean.split('/').pop();
    if (BUNDLED_DEMOS[base]) return base;
    return null;
  }
  function closeDemoModal() {
    if (!demoModal) return;
    demoModal.classList.remove('open');
    if (activeDemoFrame) {
      activeDemoFrame.remove();
      activeDemoFrame = null;
    }
    if (demoModalBody) demoModalBody.innerHTML = '';
  }
  function openBundledDemo(demoKey, label) {
    if (!BUNDLED_DEMOS || !BUNDLED_DEMOS[demoKey] || !demoModal || !demoModalBody) return false;
    closeDemoModal();
    if (demoModalTitle) demoModalTitle.textContent = label || demoKey;
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    iframe.setAttribute('title', label || demoKey);
    iframe.addEventListener('load', syncActiveDemoTheme);
    iframe.srcdoc = BUNDLED_DEMOS[demoKey];
    demoModalBody.appendChild(iframe);
    activeDemoFrame = iframe;
    demoModal.classList.add('open');
    return true;
  }
  if (demoModalClose) demoModalClose.addEventListener('click', closeDemoModal);
  if (demoModal) {
    demoModal.addEventListener('click', e => {
      if (e.target === demoModal) closeDemoModal();
    });
  }
  const themeToggleBtnRef = document.getElementById('themeToggle');
  if (themeToggleBtnRef) {
    themeToggleBtnRef.addEventListener('click', () => setTimeout(syncActiveDemoTheme, 20));
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (demoModal && demoModal.classList.contains('open')) closeDemoModal();
      else closeMobileDrawer();
    }
  });

  // Single-file book bundle (--bundle=book) O(1) adj-k sliding-window chapter manager
  ${computePreloadWindow.toString().replace(/^export\s+/, '')}
  const bundleChaptersEl = document.getElementById('mousepad-bundle-chapters');
  const bundleHost = document.getElementById('bundleChapterHost');
  const BUNDLE_BOOK = (bundleChaptersEl && bundleHost) ? JSON.parse(bundleChaptersEl.textContent || 'null') : null;
  const mountedChapters = new Map();
  let activeBundleIdx = -1;

  function bindPredictCardsIn(scopeEl) {
    if (!scopeEl) return;
    scopeEl.querySelectorAll('.predict-card[data-predict-id]').forEach(card => {
      if (card.dataset.mpPredictBound === '1') return;
      card.dataset.mpPredictBound = '1';
      const pid = card.dataset.predictId;
      const q = card.dataset.predictQ || pid;
      card.querySelectorAll('.predict-btn[data-predict-mark]').forEach(btn => {
        btn.addEventListener('click', e => {
          e.stopPropagation();
          const mark = btn.dataset.predictMark;
          const docKeyNow = (DOC_META && DOC_META.relHtml) || 'doc';
          const store = loadReview();
          if (!store[docKeyNow]) store[docKeyNow] = {};
          if (store[docKeyNow][pid] && store[docKeyNow][pid].status === mark) {
            delete store[docKeyNow][pid];
            if (!Object.keys(store[docKeyNow]).length) delete store[docKeyNow];
          } else {
            store[docKeyNow][pid] = { status: mark, q, ts: Date.now() };
          }
          saveReview(store);
          syncReviewUi();
        });
      });
    });
  }

  function hydrateChapterContent(scopeEl) {
    if (!scopeEl) return;
    bindDetachedLinksIn(scopeEl);
    bindRefChipsIn(scopeEl);
    bindZoomStagesIn(scopeEl);
    bindTermButtonsIn(scopeEl);
    bindParamDeclsIn(scopeEl);
    bindCodeCardsIn(scopeEl);
    bindPredictCardsIn(scopeEl);
  }

  let tocObserver = null;
  function rebuildTocScrollSpy(activeRootEl) {
    if (tocObserver) {
      tocObserver.disconnect();
      tocObserver = null;
    }
    if (typeof IntersectionObserver !== 'function') return;
    const root = activeRootEl || document;
    const headings = Array.from(root.querySelectorAll('h2[id], h3[id]'));
    const tocLinks = new Map(
      Array.from(document.querySelectorAll('#tocNav .toc-link, .toc-link'))
        .map(a => {
          const href = a.getAttribute('href') || '';
          return [href.startsWith('#') ? href.slice(1) : href, a];
        })
        .filter(([id]) => Boolean(id))
    );
    if (!headings.length || !tocLinks.size) return;
    tocObserver = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting) {
          tocLinks.forEach(a => a.classList.remove('active'));
          const link = tocLinks.get(en.target.id);
          if (link) link.classList.add('active');
        }
      });
    }, { rootMargin: '-12% 0px -72% 0px' });
    headings.forEach(h => tocObserver.observe(h));
  }

  function resolveBundleChapterKey(rawHref) {
    if (!BUNDLE_BOOK || !rawHref) return null;
    const clean = String(rawHref).split('#')[0].split('?')[0].replace(/^\\.\\//, '');
    const htmlKey = clean.replace(/\\.md$/i, '.html');
    if (BUNDLE_BOOK.chapters[htmlKey]) return htmlKey;
    const stripped = htmlKey.replace(/^(?:\\.\\.\\/)+/, '');
    if (BUNDLE_BOOK.chapters[stripped]) return stripped;
    return null;
  }

  function activateBundleChapter(relHtml, secId, pushHash) {
    if (!BUNDLE_BOOK || !bundleHost) return false;
    const idx = BUNDLE_BOOK.order.indexOf(relHtml);
    if (idx === -1) return false;
    hideTerm();
    hideDecl();
    if (fw && fw.classList.contains('open')) closeFloat();
    const keepSet = new Set(computePreloadWindow(idx, BUNDLE_BOOK.order.length, BUNDLE_BOOK.preloadK));

    // Unmount chapters outside [idx - k, idx + k] to keep DOM/memory O(1)
    for (const [key, el] of Array.from(mountedChapters.entries())) {
      const kIdx = BUNDLE_BOOK.order.indexOf(key);
      if (!keepSet.has(kIdx)) {
        el.remove();
        mountedChapters.delete(key);
      }
    }

    // Mount missing chapters within preload window (demos are never preloaded)
    let activeChapterEl = null;
    for (const wIdx of keepSet) {
      const key = BUNDLE_BOOK.order[wIdx];
      let el = mountedChapters.get(key);
      if (!el) {
        const tpl = document.querySelector('template[data-bundle-chapter="' + key + '"]');
        el = document.createElement('div');
        el.className = 'bundle-chapter';
        el.dataset.chapterId = key;
        if (tpl && tpl.content) el.appendChild(tpl.content.cloneNode(true));
        bundleHost.appendChild(el);
        mountedChapters.set(key, el);
        hydrateChapterContent(el);
      }
      el.hidden = wIdx !== idx;
      if (wIdx === idx) activeChapterEl = el;
    }

    activeBundleIdx = idx;
    const ch = BUNDLE_BOOK.chapters[relHtml];
    if (ch) {
      DOC_META = ch.meta;
      window.__MOUSEPAD_DOC_META__ = ch.meta;
      REFS = ch.refs || {};
      REF_ORDER = ch.refOrder || [];
      TERMS = ch.terms || {};
      RAW_MD = ch.rawMd || '';
      document.title = (ch.meta.title || relHtml) + ' — mousepad';
      const mobTitle = document.getElementById('mobileTitle');
      if (mobTitle) mobTitle.textContent = ch.meta.title || relHtml;
      const tocWrap = document.getElementById('tocWrap');
      const tocNav = document.getElementById('tocNav');
      if (tocNav) tocNav.innerHTML = ch.tocHtml || '';
      if (tocWrap) tocWrap.hidden = !ch.tocHtml;
    }
    rebuildTocScrollSpy(activeChapterEl);
    syncReviewUi();
    try { window.dispatchEvent(new CustomEvent('mousepad:chapter-change', { detail: { relHtml } })); } catch (_) {}

    if (pushHash !== false) {
      const nextHash = '#doc=' + encodeURIComponent(relHtml) + (secId ? '&sec=' + encodeURIComponent(secId) : '');
      if (window.location.hash !== nextHash) {
        try { window.location.hash = nextHash; } catch (_) {}
      }
    }
    if (secId) {
      const target = document.getElementById(secId);
      if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    closeMobileDrawer();
    return true;
  }

  function handleBundleHash() {
    if (!BUNDLE_BOOK) return;
    const raw = (window.location.hash || '').replace(/^#/, '');
    if (raw.startsWith('doc=')) {
      const params = new URLSearchParams(raw);
      const docKey = params.get('doc');
      const secId = params.get('sec') || '';
      if (docKey && BUNDLE_BOOK.chapters[docKey]) {
        activateBundleChapter(docKey, secId, false);
        return;
      }
    }
    if (activeBundleIdx === -1) {
      const initialKey = BUNDLE_BOOK.order[BUNDLE_BOOK.initialIdx || 0];
      if (initialKey) activateBundleChapter(initialKey, '', false);
    }
  }

  window.__MOUSEPAD_NAVIGATE__ = function(rawHref, label) {
    if (!rawHref) return false;
    const demoKey = resolveBundledDemoKey(rawHref);
    if (demoKey) return openBundledDemo(demoKey, label || demoKey);
    if (BUNDLE_BOOK) {
      const hashIdx = String(rawHref).indexOf('#');
      const secId = hashIdx !== -1 ? String(rawHref).slice(hashIdx + 1) : '';
      const chKey = resolveBundleChapterKey(rawHref);
      if (chKey) return activateBundleChapter(chKey, secId, true);
    }
    return false;
  };

  if (BUNDLED_DEMOS || BUNDLE_BOOK) {
    document.addEventListener('click', e => {
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      const href = a.getAttribute('href') || '';
      if (!href || href.startsWith('#') || /^https?:|^mailto:/i.test(href)) return;
      if (window.__MOUSEPAD_NAVIGATE__(href, (a.textContent || '').trim())) {
        e.preventDefault();
      }
    });
  }
  if (BUNDLE_BOOK) {
    window.addEventListener('hashchange', handleBundleHash);
    handleBundleHash();
  } else {
    hydrateChapterContent(document);
    rebuildTocScrollSpy(document.querySelector('.prose') || document);
  }
})();
</script>
</body>
</html>
`;
}
