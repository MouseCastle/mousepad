#!/usr/bin/env node
/**
 * mousepad · Zero-Boilerplate Interactive Demo Compiler
 *
 * Compiles thin `demos/<slug>.demo.js` (or `.demo.mjs`) authoring files into
 * 100% offline standalone `demos/<slug>.html` simulators with:
 *   - Shared Light/Dark + colorblind-safe CSS shell & mobile responsive layout
 *   - Inlined `tools/visual/canvas-primitives.js` (+ `math3d.mjs` when 3D is used)
 *   - Theme sync with localStorage (`mousepad-theme`) and parent modal `postMessage`
 *
 * Usage:
 *   node tools/render/demo-compiler.mjs demos/foo.demo.js [demos/foo.html]
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath, pathToFileURL } from 'url';
import { escHtml } from './highlight.mjs';
import { renderTex } from './tex-math.mjs';
import { resolveUiSpec, buildProjectUiSpec } from '../visual/ui-spec.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const VISUAL_DIR = path.resolve(__dirname, '..', 'visual');

let cachedMath3d = null;
let cachedCanvasPrimitives = null;

function stripEsmSyntax(source) {
  return String(source || '')
    // Strip single-line or multiline ESM imports of local visual modules or generic imports
    .replace(/^\s*import\s+[\s\S]*?\s+from\s+['"][^'"]+['"]\s*;?\s*$/gm, '')
    .replace(/^\s*import\s+['"][^'"]+['"]\s*;?\s*$/gm, '')
    // Strip `export default` or `export ` prefixes while keeping declarations intact
    .replace(/^\s*export\s+default\s+/gm, '')
    .replace(/^\s*export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm, '');
}

function loadMath3dBrowserSrc() {
  if (cachedMath3d === null) {
    const raw = fs.readFileSync(path.join(VISUAL_DIR, 'math3d.mjs'), 'utf8');
    cachedMath3d = stripEsmSyntax(raw);
  }
  return cachedMath3d;
}

function loadCanvasPrimitivesBrowserSrc() {
  if (cachedCanvasPrimitives === null) {
    const raw = fs.readFileSync(path.join(VISUAL_DIR, 'canvas-primitives.js'), 'utf8');
    cachedCanvasPrimitives = stripEsmSyntax(raw);
  }
  return cachedCanvasPrimitives;
}

function escapeInlineScript(code) {
  return String(code || '').replace(/<\/script/gi, '<\\/script');
}

function detectDemoLang(meta, body) {
  if (meta && (meta.lang === 'ko' || meta.lang === 'en')) return meta.lang;
  const sample = `${(meta && meta.title) || ''} ${(meta && meta.subtitle) || ''} ${(meta && meta.intent) || ''} ${body || ''}`;
  return /[\uAC00-\uD7A3]/.test(sample) ? 'ko' : 'en';
}

function deriveBackHref(meta) {
  if (meta && meta.backHref) return String(meta.backHref);
  if (meta && meta.parent) {
    return String(meta.parent).split('#')[0].replace(/\.md$/i, '.html');
  }
  return '';
}

function evaluateDemoExports(rawSrc, absDemoPath) {
  const stripped = stripEsmSyntax(rawSrc);
  const wrapped = `
(function() {
${stripped}
return {
  meta: typeof meta !== 'undefined' ? meta : {},
  css: typeof css !== 'undefined' ? css : '',
  body: typeof body !== 'undefined' ? body : '',
  hasMount: typeof mount === 'function'
};
})()
`;
  const ctx = vm.createContext({
    Math, Number, String, Boolean, Array, Object, JSON, Date, RegExp, Map, Set,
    parseInt, parseFloat, isNaN, isFinite,
    console
  });
  const res = vm.runInContext(wrapped, ctx, { filename: absDemoPath, timeout: 2000 });
  return {
    meta: (res && res.meta && typeof res.meta === 'object') ? res.meta : {},
    css: (res && typeof res.css === 'string') ? res.css : '',
    body: (res && typeof res.body === 'string') ? res.body : '',
    hasMount: Boolean(res && res.hasMount),
    strippedSrc: stripped
  };
}

const SHARED_DEMO_CSS = `
:root {
  --bg: #f8fafc; --bg-elevated: #f1f5f9; --card: #ffffff; --surface: #f1f5f9;
  --border: #e2e8f0; --border-strong: #cbd5e1;
  --fg: #0f172a; --fg-soft: #334155; --fg-muted: #64748b;
  --blue: #0072b2; --blue-tint: rgba(0, 114, 178, 0.12);
  --navy: #002060; --teal: #009e73; --teal-tint: rgba(0, 158, 115, 0.12);
  --orange: #e07b00; --orange-tint: rgba(224, 123, 0, 0.13);
  --amber: #e69f00; --purple: #6d28d9;
  --radius: 10px; --shadow: 0 2px 10px rgba(15, 23, 42, 0.06);
  --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "Apple SD Gothic Neo", "Noto Sans KR", Roboto, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
html[data-theme="dark"] {
  --bg: #0b1120; --bg-elevated: #0f172a; --card: #111827; --surface: #151f33;
  --border: #1e293b; --border-strong: #334155;
  --fg: #f1f5f9; --fg-soft: #cbd5e1; --fg-muted: #94a3b8;
  --blue: #56b4e9; --blue-tint: rgba(86, 180, 233, 0.16);
  --navy: #7dd3fc; --teal: #34d399; --teal-tint: rgba(52, 211, 153, 0.16);
  --orange: #f59e0b; --orange-tint: rgba(245, 158, 11, 0.18);
  --amber: #fbbf24; --purple: #c4b5fd;
  --shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: var(--bg); color: var(--fg); font-family: var(--font-sans); line-height: 1.55; }
.wrap { max-width: 1120px; margin: 0 auto; padding: 18px 20px 36px; }
.demo-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; flex-wrap: wrap; padding-bottom: 14px; margin-bottom: 16px; border-bottom: 1px solid var(--border); }
.demo-title-group { min-width: 0; flex: 1 1 280px; }
.demo-title { margin: 0; font-size: 1.38rem; font-weight: 700; letter-spacing: -0.015em; color: var(--fg); }
.demo-subtitle { margin: 4px 0 0; font-size: 0.92rem; color: var(--fg-muted); }
.demo-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.btn, button.btn, a.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 36px; padding: 6px 12px; border-radius: 8px;
  border: 1px solid var(--border-strong); background: var(--card); color: var(--fg);
  font-size: 13px; font-weight: 600; font-family: inherit; text-decoration: none; cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease;
}
.btn:hover { background: var(--surface); border-color: var(--blue); }
.btn.is-primary { background: var(--blue); border-color: var(--blue); color: #ffffff; }
.btn.is-primary:hover { filter: brightness(1.06); }
.control-bar {
  display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px;
  background: var(--card); border: 1px solid var(--border); border-radius: var(--radius);
  padding: 12px 14px; margin-bottom: 14px; box-shadow: var(--shadow);
}
.control-bar label { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; color: var(--fg-soft); }
.control-bar input[type="range"] { accent-color: var(--blue); min-width: 110px; }
.control-bar select, .control-bar input[type="number"] {
  min-height: 34px; padding: 4px 8px; border-radius: 6px;
  border: 1px solid var(--border-strong); background: var(--bg); color: var(--fg); font: inherit;
}
.grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-bottom: 14px; }
.panel {
  background: var(--card); border: 1px solid var(--border); border-radius: var(--radius);
  padding: 14px; box-shadow: var(--shadow); min-width: 0;
}
.panel h2, .panel h3 { margin: 0 0 10px; font-size: 0.98rem; font-weight: 700; color: var(--fg); }
.kpi-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin-bottom: 14px; }
.kpi-card { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; }
.kpi-label { font-size: 11.5px; color: var(--fg-muted); font-weight: 600; }
.kpi-value { font-size: 1.15rem; font-weight: 700; font-family: var(--font-mono); color: var(--fg); margin-top: 2px; }
.canvas-box { position: relative; width: 100%; overflow: hidden; border-radius: 8px; background: var(--bg-elevated); border: 1px solid var(--border); }
.canvas-box canvas { display: block; width: 100%; height: auto; }
.status-banner {
  padding: 10px 13px; border-radius: 8px; border-left: 3px solid var(--blue);
  background: var(--blue-tint); color: var(--fg); font-size: 13.5px; margin-bottom: 14px;
}
.takeaway {
  margin-top: 14px; padding: 12px 14px; border-radius: var(--radius);
  background: var(--surface); border: 1px solid var(--border); font-size: 13.5px; color: var(--fg-soft);
}
.math-inline { font-family: "STIX Two Math", "Cambria Math", Georgia, serif; font-size: 1.03em; }
.math-inline var { font-style: italic; }
.math-inline .m-op { font-style: normal; }
.math-inline .m-bin { margin: 0 0.16em; }
.math-inline .m-sp { display: inline-block; width: 0.2em; }
.math-inline .m-scripts { display: inline-flex; flex-direction: column; vertical-align: middle; line-height: 0.9; font-size: 0.72em; margin-left: 0.06em; }
.math-inline .m-frac { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; font-size: 0.86em; margin: 0 0.12em; }
.math-inline .m-num { border-bottom: 1px solid currentColor; padding: 0 0.18em 1px; line-height: 1.1; }
.math-inline .m-den { padding: 1px 0.18em 0; line-height: 1.1; }
@media (max-width: 780px) {
  .wrap { padding: 12px 12px 24px; }
  .grid-2 { grid-template-columns: 1fr; }
  .btn, button.btn, a.btn { min-height: 40px; }
}
`;

const DEMO_INLINE_MATH_RE = /(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)(?<!\\)\$/g;

function renderDemoPlainTextWithMath(text) {
  const src = String(text || '');
  let out = '';
  let pos = 0;
  let m;
  const re = new RegExp(DEMO_INLINE_MATH_RE.source, 'g');
  while ((m = re.exec(src)) !== null) {
    if (m.index > pos) out += escHtml(src.slice(pos, m.index).replace(/\\\$/g, '$'));
    out += renderTex(m[1], false);
    pos = m.index + m[0].length;
  }
  if (pos < src.length) out += escHtml(src.slice(pos).replace(/\\\$/g, '$'));
  return out;
}

function renderDemoHtmlMath(htmlFragment) {
  const src = String(htmlFragment || '');
  if (!src.includes('$')) return src;
  // Tokenize raw blocks (<script>, <style>, <code>, <pre>), HTML tags, and text nodes
  const tokenRe = /<(script|style|code|pre)\b[^>]*>[\s\S]*?<\/\1>|<[^>]+>|[^<]+/gi;
  return src.replace(tokenRe, tok => {
    if (tok.startsWith('<')) return tok;
    if (!tok.includes('$')) return tok;
    return tok.replace(new RegExp(DEMO_INLINE_MATH_RE.source, 'g'), (_, expr) => renderTex(expr, false))
      .replace(/\\\$/g, '$');
  });
}

/**
 * Compile a thin `demos/<slug>.demo.js` source into a 100% offline standalone HTML file.
 */
export function compileDemoSource(demoJsPath, outHtmlPath = null, opts = {}) {
  const absDemoPath = path.resolve(demoJsPath);
  if (!fs.existsSync(absDemoPath)) {
    throw new Error(`Demo source not found: ${absDemoPath}`);
  }
  const rawSrc = fs.readFileSync(absDemoPath, 'utf8').replace(/\r\n/g, '\n');
  const { meta, css, body, hasMount, strippedSrc } = evaluateDemoExports(rawSrc, absDemoPath);

  const resolvedSpec = opts.uiSpec
    ? opts.uiSpec
    : resolveUiSpec({ targetDir: path.dirname(absDemoPath), specPath: opts.uiSpecPath || null, ensureFile: false }).spec;
  const palLight = (resolvedSpec && resolvedSpec.palette && resolvedSpec.palette.light) || {};
  const palDark = (resolvedSpec && resolvedSpec.palette && resolvedSpec.palette.dark) || {};
  const paletteOverrideCss = `
:root {
  --bg: ${palLight.bg || '#FFFFFF'};
  --border: ${palLight.hair || '#E2E8F0'};
  --border-strong: ${palLight.border || '#CBD5E1'};
  --fg: ${palLight.ink || '#0F172A'};
  --fg-soft: ${palLight.sub || '#475569'};
  --fg-muted: ${palLight.muted || '#64748B'};
  --blue: ${palLight.blue || '#0B6E99'};
  --navy: ${palLight.navy || '#13294B'};
  --teal: ${palLight.teal || '#0F766E'};
  --purple: ${palLight.plum || '#5B4B8A'};
  --orange: ${palLight.orange || '#C2590A'};
}
html[data-theme="dark"] {
  --bg: ${palDark.bg || '#0B1120'};
  --border: ${palDark.hair || '#1E293B'};
  --border-strong: ${palDark.border || '#334155'};
  --fg: ${palDark.ink || '#F1F5F9'};
  --fg-soft: ${palDark.sub || '#CBD5E1'};
  --fg-muted: ${palDark.muted || '#94A3B8'};
  --blue: ${palDark.blue || '#56B4E9'};
  --navy: ${palDark.navy || '#7DD3FC'};
  --teal: ${palDark.teal || '#34D399'};
  --purple: ${palDark.plum || '#C4B5FD'};
  --orange: ${palDark.orange || '#F59E0B'};
}
`;

  const defaultOut = absDemoPath.replace(/\.demo\.m?js$/i, '.html');
  const resolvedOut = outHtmlPath ? path.resolve(outHtmlPath) : (defaultOut === absDemoPath ? `${absDemoPath}.html` : defaultOut);

  const lang = detectDemoLang(meta, body);
  const title = String(meta.title || path.basename(resolvedOut, '.html'));
  const subtitle = meta.subtitle ? String(meta.subtitle) : '';
  const intent = meta.intent ? String(meta.intent) : '';
  const parent = meta.parent ? String(meta.parent) : '';
  const backHref = deriveBackHref(meta);
  const use3d = Boolean(
    meta.use3d ||
    /\b(?:createScene3D|bindOrbitDrag|createCamera3D|sampleSurfaceQuads|sortPainterItems|math3d)\b/.test(rawSrc)
  );

  const backLabel = lang === 'ko' ? '← 본문으로' : '← Back to Chapter';
  const themeLabel = lang === 'ko' ? '테마 전환' : 'Toggle Theme';

  const math3dSrc = use3d ? loadMath3dBrowserSrc() : '';
  const canvasPrimSrc = loadCanvasPrimitivesBrowserSrc();

  const mpExportLines = [
    'cssVar', 'isDarkTheme', 'readPalette', 'Box', 'prepHiDPI',
    'drawPolylineArrow', 'drawArrow', 'drawOrthogonalArrow', 'drawRoundedBox', 'drawMatrixGrid',
    'createActiveLoop', 'bindThemeToggle', 'bindMousepadTheme',
    'drawProbabilityBars', 'drawVectorStrip', 'bindTermPopover',
    'createPlotFrame', 'bindControls', 'createPlayback',
    'createScene3D', 'bindOrbitDrag',
    'formatMathUnicode', 'drawMathText'
  ];
  if (use3d) {
    mpExportLines.push('isFinitePt3', 'createCamera3D', 'sampleSurfaceQuads', 'sortPainterItems');
  }

  const runtimeScript = `
(function() {
  'use strict';
${math3dSrc ? `${math3dSrc}\n` : ''}
${canvasPrimSrc}

  const MP = {
    ${mpExportLines.map(name => `${name}: typeof ${name} !== 'undefined' ? ${name} : undefined`).join(',\n    ')}
  };

  const themeBtn = document.getElementById('mpDemoThemeBtn');
  const redrawCallbacks = [];
  MP.onThemeChange = function(fn) {
    if (typeof fn === 'function') redrawCallbacks.push(fn);
  };
  function notifyThemeRedraw() {
    for (let i = 0; i < redrawCallbacks.length; i++) {
      try { redrawCallbacks[i](isDarkTheme()); } catch (_) {}
    }
  }
  const themeApi = bindMousepadTheme(themeBtn, notifyThemeRedraw);
  window.addEventListener('message', function(ev) {
    const data = ev && ev.data;
    if (!data || data.type !== 'mousepad-theme') return;
    if (data.theme === 'dark' || data.theme === 'light') {
      if (themeApi && typeof themeApi.apply === 'function') themeApi.apply(data.theme);
      else document.documentElement.setAttribute('data-theme', data.theme);
      notifyThemeRedraw();
    }
  });
  if (window.parent && window.parent !== window) {
    const backLink = document.getElementById('mpDemoBackLink');
    if (backLink) backLink.style.display = 'none';
  }

  const root = document.getElementById('mpDemoRoot');
  (function(root, MP) {
${strippedSrc}
${hasMount ? '    if (typeof mount === "function") mount(root, MP);' : ''}
  })(root, MP);
})();
`;

  const metaTags = [
    `<meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<title>${escHtml(title)} — mousepad</title>`
  ];
  if (intent) metaTags.push(`<meta name="mousepad-intent" content="${escHtml(intent)}">`);
  if (parent) metaTags.push(`<meta name="mousepad-parent" content="${escHtml(parent)}">`);

  const renderedSubtitle = subtitle ? renderDemoPlainTextWithMath(subtitle) : '';
  const renderedBody = renderDemoHtmlMath(body);

  const html = `<!doctype html>
<html lang="${lang}" data-theme="light">
<head>
  ${metaTags.join('\n  ')}
  <style>
${SHARED_DEMO_CSS}
${paletteOverrideCss}
${css ? `\n/* Demo-specific styles */\n${css}\n` : ''}
  </style>
</head>
<body>
  <div class="wrap" id="mpDemoRoot">
    <header class="demo-header">
      <div class="demo-title-group">
        <h1 class="demo-title">${escHtml(title)}</h1>
        ${renderedSubtitle ? `<p class="demo-subtitle">${renderedSubtitle}</p>` : ''}
      </div>
      <div class="demo-actions">
        ${backHref ? `<a class="btn" id="mpDemoBackLink" href="${escHtml(backHref)}">${escHtml(backLabel)}</a>` : ''}
        <button type="button" class="btn" id="mpDemoThemeBtn">${escHtml(themeLabel)}</button>
      </div>
    </header>
    <main class="demo-body">
${renderedBody}
    </main>
  </div>
  <script>
${escapeInlineScript(runtimeScript)}
  </script>
</body>
</html>
`;

  if (!opts.dryRun) {
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    fs.writeFileSync(resolvedOut, html, 'utf8');
  }
  return { outHtmlPath: resolvedOut, html, meta, use3d, lang, uiSpec: resolvedSpec };
}

/**
 * Discover and compile all `demos/*.demo.js` / `demos/*.demo.mjs` files under `rootDir`.
 */
export function compileDemosInDir(rootDir, opts = {}) {
  const demosDir = path.join(rootDir, 'demos');
  if (!fs.existsSync(demosDir) || !fs.statSync(demosDir).isDirectory()) return [];
  const results = [];
  const entries = fs.readdirSync(demosDir, { withFileTypes: true })
    .filter(e => e.isFile() && /\.demo\.m?js$/i.test(e.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const srcPath = path.join(demosDir, entry.name);
    const outPath = path.join(demosDir, entry.name.replace(/\.demo\.m?js$/i, '.html'));
    results.push(compileDemoSource(srcPath, outPath, opts));
  }
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  let verify = false;
  let uiSpecPath = null;
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--verify') verify = true;
    else if (a === '--ui-spec' && args[i + 1]) uiSpecPath = args[++i];
    else if (a.startsWith('--ui-spec=')) uiSpecPath = a.slice('--ui-spec='.length);
    else positional.push(a);
  }
  if (!positional[0]) {
    console.error('Usage: node tools/render/demo-compiler.mjs <demos/slug.demo.js> [demos/slug.html] [--verify] [--ui-spec <path>]');
    process.exit(1);
  }
  try {
    const res = compileDemoSource(positional[0], positional[1] || null, { uiSpecPath });
    console.log(`Compiled demo ${positional[0]} -> ${res.outHtmlPath} (${(res.html.length / 1024).toFixed(1)} KB${res.use3d ? ', 3D' : ''})`);
    if (verify) {
      const { verifyDemoHtml } = await import('./verify-demo.mjs');
      const v = verifyDemoHtml(res.html, path.basename(res.outHtmlPath), res.uiSpec);
      if (!v.ok) {
        console.error(`Demo verification FAILED (${v.errors.length} error(s)):`);
        for (const e of v.errors) console.error(`  - [${e.code}] ${e.message}`);
        process.exit(1);
      }
      console.log(`Verified demo ${path.basename(res.outHtmlPath)}: PASS (${v.stats.drawCalls} draw calls, ${v.stats.controlsTested} control(s))`);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
