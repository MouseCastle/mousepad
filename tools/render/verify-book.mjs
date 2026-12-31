#!/usr/bin/env node
/**
 * mousepad · 1-Command 3-Axis Deterministic Book/Document Verifier
 *
 * Verifies rendered MousePad outputs without a browser (< 1s) across 3 axes:
 *   1. graphics    — SVG geometry, text x sibling box crossing, own-box overflow,
 *                    text overlap, viewBox clipping/aspect, non-finite attrs, raw LaTeX leaks
 *   2. interactive — Headless node:vm Demo Canvas2D/DOM control sweep + HTML/Bundle wiring
 *   3. layout      — Visible HTML raw $...$/$$...$$ leaks, broken local links/assets,
 *                    nav.js & llms.txt consistency
 *
 * Usage:
 *   node tools/render/verify-book.mjs <dir|file> [--json]
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { auditSvgMarkup } from '../visual/svg-primitives.mjs';
import { resolveUiSpec } from '../visual/ui-spec.mjs';
import { verifyDemoHtml } from './verify-demo.mjs';

const RAW_HTML_BLOCK_MATH_RE = /\$\$[^$\n]+\$\$/;
const RAW_HTML_INLINE_MATH_RE = /(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)(?<!\\)\$/;

function hashNormalizedSvg(svgText) {
  const norm = String(svgText || '')
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return crypto.createHash('sha1').update(norm).digest('hex');
}

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function isDemoHtml(relPath, htmlText) {
  const norm = relPath.replace(/\\/g, '/');
  if (/(^|\/)demos\/[^/]+\.html$/i.test(norm)) return true;
  if (/id\s*=\s*["']mpDemoRoot["']/.test(htmlText)) return true;
  return false;
}

function stripNonVisibleHtmlForMathCheck(htmlText) {
  return String(htmlText || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, ' ')
    .replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/gi, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    // Strip tags (which also removes data-prompt="..." attributes intentionally holding raw LaTeX)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
}

function looksLikeCurrencyOrCodeDollar(matchStr) {
  // Pure currency like "$100" followed by another "$200" on the same line: e.g. "$100 and $200"
  // Heuristic: if inner starts with digit and contains spaces with words (not math operators)
  const inner = matchStr.slice(1, -1);
  if (/^\d+(?:[.,]\d+)?\s+[a-zA-Z\uAC00-\uD7A3]/.test(inner) && !/[=+\-*/^_\\<>]/.test(inner)) return true;
  return false;
}

/**
 * Verify rendered chapter HTML / bundle wiring and layout integrity.
 */
export function verifyHtmlLayoutAndWiring(htmlText, filePath, rootDir, uiSpec = null, seenSvgHashes = null) {
  const relFile = path.relative(rootDir, filePath).replace(/\\/g, '/') || path.basename(filePath);
  const interactiveErrors = [];
  const interactiveWarnings = [];
  const layoutErrors = [];
  const layoutWarnings = [];
  const graphicsErrors = [];
  const graphicsWarnings = [];

  const isBookBundle = /id\s*=\s*["']mousepad-bundle-chapters["']/i.test(htmlText) || /<template\b[^>]*data-bundle-chapter=/i.test(htmlText);
  const isPageBundle = /id\s*=\s*["']mousepad-bundled-demos["']/i.test(htmlText);

  // 1. Audit inline large <svg> blocks inside HTML (skipping exact duplicates already audited)
  const svgRe = /<svg\b[^>]*>[\s\S]*?<\/svg>/gi;
  let sm;
  let svgIdx = 0;
  while ((sm = svgRe.exec(htmlText)) !== null) {
    const svgChunk = sm[0];
    const wm = svgChunk.match(/\bwidth\s*=\s*["'](\d+(?:\.\d+)?)/i);
    const hm = svgChunk.match(/\bheight\s*=\s*["'](\d+(?:\.\d+)?)/i);
    const w = wm ? parseFloat(wm[1]) : 0;
    const h = hm ? parseFloat(hm[1]) : 0;
    // Skip tiny UI icon SVGs
    if (w > 0 && h > 0 && w < 64 && h < 64) continue;
    svgIdx++;
    if (seenSvgHashes) {
      const hash = hashNormalizedSvg(svgChunk);
      if (seenSvgHashes.has(hash)) continue;
      seenSvgHashes.add(hash);
    }
    const res = auditSvgMarkup(svgChunk, uiSpec);
    for (const e of res.errors) graphicsErrors.push({ ...e, file: `${relFile}#svg-${svgIdx}` });
    for (const wItem of res.warnings) graphicsWarnings.push({ ...wItem, file: `${relFile}#svg-${svgIdx}` });
  }

  // 2. Interactive wiring checks
  // 2a. [data-term] references must match defined terms (in #term-* or TERMS / BUNDLE_CHAPTERS JSON)
  const definedTerms = new Set();
  for (const m of htmlText.matchAll(/\bid\s*=\s*["'](term-[^"']+)["']/gi)) {
    definedTerms.add(m[1]);
  }
  const termsJsonMatch = htmlText.match(/(?:const|let|var)\s+TERMS\s*=\s*(\{[\s\S]*?\});/);
  if (termsJsonMatch) {
    try {
      const obj = JSON.parse(termsJsonMatch[1]);
      for (const k of Object.keys(obj)) definedTerms.add(k);
    } catch (_) {}
  }
  if (isBookBundle) {
    for (const m of htmlText.matchAll(/"(term-[^"]+)"\s*:/g)) {
      definedTerms.add(m[1]);
    }
  }
  const seenMissingTerms = new Set();
  for (const m of htmlText.matchAll(/data-term\s*=\s*["'](term-[^"']+)["']/gi)) {
    const tid = m[1];
    if (!definedTerms.has(tid) && !seenMissingTerms.has(tid)) {
      seenMissingTerms.add(tid);
      interactiveErrors.push({
        code: 'missing_term_definition',
        file: relFile,
        controlId: tid,
        message: `[data-term="${tid}"] has no matching #${tid} definition in ${relFile}`
      });
    }
  }

  // 2b. .prompt-copy-btn / .prompt-card[data-prompt] non-empty + .pc-prompt-text no raw $...$
  for (const m of htmlText.matchAll(/<[^>]*\bclass\s*=\s*["'][^"']*(?:prompt-copy-btn|prompt-card)[^"']*["'][^>]*>/gi)) {
    const tag = m[0];
    const dpMatch = tag.match(/\bdata-prompt\s*=\s*["']([^"']*)["']/i);
    if (dpMatch && !dpMatch[1].trim()) {
      interactiveErrors.push({
        code: 'empty_prompt_payload',
        file: relFile,
        message: `empty data-prompt attribute on prompt-copy element in ${relFile}`
      });
    }
  }
  for (const m of htmlText.matchAll(/<span\b[^>]*class\s*=\s*["'][^"']*pc-prompt-text[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi)) {
    const innerVisible = m[1].replace(/<[^>]+>/g, ' ');
    if (RAW_HTML_INLINE_MATH_RE.test(innerVisible)) {
      interactiveErrors.push({
        code: 'raw_latex_in_prompt_preview',
        file: relFile,
        message: `unrendered $...$ inside .pc-prompt-text in ${relFile}: "${innerVisible.trim().slice(0, 48)}"`
      });
    }
  }

  // 2c. --bundle=book wiring check
  if (isBookBundle) {
    if (!/<template\b[^>]*(?:data-bundle-chapter=|class\s*=\s*["'][^"']*bundle-chapter-tpl)/i.test(htmlText)) {
      interactiveErrors.push({
        code: 'missing_bundle_template',
        file: relFile,
        message: `book bundle ${relFile} is missing <template data-bundle-chapter="...">`
      });
    }
    if (!/\bhydrateChapterContent\b/.test(htmlText)) {
      interactiveErrors.push({
        code: 'missing_bundle_hydration',
        file: relFile,
        message: `book bundle ${relFile} is missing hydrateChapterContent()`
      });
    }
  }

  // 3. Layout & Integrity checks
  // 3a. Raw unrendered $...$ or $$...$$ in visible HTML text
  const visibleText = stripNonVisibleHtmlForMathCheck(htmlText);
  const blockMathMatch = visibleText.match(RAW_HTML_BLOCK_MATH_RE);
  if (blockMathMatch) {
    layoutErrors.push({
      code: 'raw_latex_in_html',
      file: relFile,
      message: `unrendered $$...$$ in visible HTML (${relFile}): "${blockMathMatch[0].slice(0, 48)}"`
    });
  } else {
    const inlineRe = new RegExp(RAW_HTML_INLINE_MATH_RE.source, 'g');
    let im;
    while ((im = inlineRe.exec(visibleText)) !== null) {
      if (looksLikeCurrencyOrCodeDollar(im[0])) continue;
      layoutErrors.push({
        code: 'raw_latex_in_html',
        file: relFile,
        message: `unrendered $...$ in visible HTML (${relFile}): "${im[0].slice(0, 48)}"`
      });
      break;
    }
  }

  // 3b. Broken local relative links & image assets
  const baseDir = path.dirname(filePath);
  const htmlWithoutScripts = htmlText
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');

  const assetRe = /<(?:img\b[^>]*\bsrc|a\b[^>]*\bhref)\s*=\s*["']([^"']+)["']/gi;
  const checkedTargets = new Set();
  let am;
  while ((am = assetRe.exec(htmlWithoutScripts)) !== null) {
    const rawTarget = am[1].trim();
    if (!rawTarget || /^(https?:|mailto:|data:|javascript:|#|tel:)/i.test(rawTarget)) continue;
    const cleanTarget = rawTarget.split('#')[0].split('?')[0];
    if (!cleanTarget) continue;
    if (checkedTargets.has(cleanTarget)) continue;
    checkedTargets.add(cleanTarget);
    // In single-file bundles, demos/* or sibling chapter links may be embedded in the bundle
    if ((isPageBundle || isBookBundle) && (/(^|\/)demos\/[^/]+\.html$/i.test(cleanTarget) || isBookBundle && /\.html$/i.test(cleanTarget))) {
      continue;
    }
    const resolved = path.resolve(baseDir, cleanTarget);
    if (!fs.existsSync(resolved)) {
      layoutErrors.push({
        code: 'broken_local_link',
        file: relFile,
        message: `broken local link/asset in ${relFile} -> ${rawTarget}`
      });
    }
  }

  return {
    graphicsErrors,
    graphicsWarnings,
    interactiveErrors,
    interactiveWarnings,
    layoutErrors,
    layoutWarnings
  };
}

/**
 * Verify a book directory or single file across all 3 deterministic axes.
 */
export function verifyBook(targetPath, opts = {}) {
  const t0 = Date.now();
  const absTarget = path.resolve(targetPath);
  if (!fs.existsSync(absTarget)) {
    throw new Error(`Target not found: ${absTarget}`);
  }

  const stat = fs.statSync(absTarget);
  const isDir = stat.isDirectory();
  const rootDir = isDir ? absTarget : path.dirname(absTarget);
  const resolvedSpec = opts.uiSpec
    ? opts.uiSpec
    : resolveUiSpec({ targetDir: rootDir, specPath: opts.uiSpecPath || null, ensureFile: false }).spec;

  const svgFiles = new Set();
  const demoFiles = new Set();
  const htmlFiles = new Set();

  if (isDir) {
    for (const f of walkFiles(absTarget)) {
      const rel = path.relative(rootDir, f).replace(/\\/g, '/');
      if (/\.svg$/i.test(f)) {
        svgFiles.add(f);
      } else if (/\.html$/i.test(f)) {
        const text = fs.readFileSync(f, 'utf8');
        if (isDemoHtml(rel, text)) demoFiles.add(f);
        else htmlFiles.add(f);
      }
    }
  } else if (/\.svg$/i.test(absTarget)) {
    svgFiles.add(absTarget);
  } else if (/\.html$/i.test(absTarget)) {
    const rel = path.basename(absTarget);
    const text = fs.readFileSync(absTarget, 'utf8');
    if (isDemoHtml(rel, text)) {
      demoFiles.add(absTarget);
    } else {
      htmlFiles.add(absTarget);
      const htmlNoScripts = text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
      for (const m of htmlNoScripts.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"'#?]+\.svg)["']/gi)) {
        const p = path.resolve(rootDir, m[1]);
        if (fs.existsSync(p)) svgFiles.add(p);
      }
      for (const m of htmlNoScripts.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"'#?]*demos\/[^"'#?]+\.html)["']/gi)) {
        const p = path.resolve(rootDir, m[1]);
        if (fs.existsSync(p)) demoFiles.add(p);
      }
    }
  } else if (/\.md$/i.test(absTarget)) {
    const siblingHtml = absTarget.replace(/\.md$/i, '.html');
    const siblingBundle = absTarget.replace(/\.md$/i, '.bundle.html');
    const targetHtml = fs.existsSync(siblingHtml) ? siblingHtml : (fs.existsSync(siblingBundle) ? siblingBundle : null);
    if (targetHtml) htmlFiles.add(targetHtml);
    // Also discover SVGs/demos referenced by this markdown file
    const mdText = fs.readFileSync(absTarget, 'utf8');
    for (const m of mdText.matchAll(/!\[[^\]]*\]\(([^)#\s]+\.svg)\)/gi)) {
      const p = path.resolve(rootDir, m[1]);
      if (fs.existsSync(p)) svgFiles.add(p);
    }
    for (const m of mdText.matchAll(/\[[^\]]*\]\(([^)#\s]*demos\/[^)#\s]+\.html)\)/gi)) {
      const p = path.resolve(rootDir, m[1]);
      if (fs.existsSync(p)) demoFiles.add(p);
    }
  }

  const axes = {
    graphics: { status: 'PASS', errors: [], warnings: [], filesChecked: 0 },
    interactive: { status: 'PASS', errors: [], warnings: [], filesChecked: 0 },
    layout: { status: 'PASS', errors: [], warnings: [], filesChecked: 0 }
  };

  const seenSvgHashes = new Set();

  // Axis 1: Standalone SVGs
  for (const svgPath of Array.from(svgFiles).sort()) {
    axes.graphics.filesChecked++;
    const rel = path.relative(rootDir, svgPath).replace(/\\/g, '/') || path.basename(svgPath);
    const text = fs.readFileSync(svgPath, 'utf8');
    const hash = hashNormalizedSvg(text);
    if (seenSvgHashes.has(hash)) continue;
    seenSvgHashes.add(hash);
    const res = auditSvgMarkup(text, resolvedSpec);
    for (const e of res.errors) axes.graphics.errors.push({ ...e, file: rel });
    for (const w of res.warnings) axes.graphics.warnings.push({ ...w, file: rel });
  }

  // Axis 2: Interactive Demos
  for (const demoPath of Array.from(demoFiles).sort()) {
    axes.interactive.filesChecked++;
    const rel = path.relative(rootDir, demoPath).replace(/\\/g, '/') || path.basename(demoPath);
    const text = fs.readFileSync(demoPath, 'utf8');
    const res = verifyDemoHtml(text, rel, resolvedSpec);
    for (const e of res.errors) axes.interactive.errors.push({ ...e, file: rel });
    for (const w of res.warnings) axes.interactive.warnings.push({ ...w, file: rel });
  }

  // Axis 2 & 3: Rendered Chapter HTMLs & Bundles
  for (const htmlPath of Array.from(htmlFiles).sort()) {
    axes.layout.filesChecked++;
    const text = fs.readFileSync(htmlPath, 'utf8');
    const res = verifyHtmlLayoutAndWiring(text, htmlPath, rootDir, resolvedSpec, seenSvgHashes);
    axes.graphics.errors.push(...res.graphicsErrors);
    axes.graphics.warnings.push(...res.graphicsWarnings);
    axes.interactive.errors.push(...res.interactiveErrors);
    axes.interactive.warnings.push(...res.interactiveWarnings);
    axes.layout.errors.push(...res.layoutErrors);
    axes.layout.warnings.push(...res.layoutWarnings);
  }

  // Axis 3: nav.js & llms.txt consistency (directory mode)
  if (isDir) {
    const navPath = path.join(rootDir, 'nav.js');
    if (fs.existsSync(navPath)) {
      const navSrc = fs.readFileSync(navPath, 'utf8');
      const m = navSrc.match(/const\s+NAV\s*=\s*(\{[\s\S]*?\});/);
      if (m) {
        try {
          const nav = JSON.parse(m[1]);
          for (const node of (nav.nodes || [])) {
            if (node.id && !fs.existsSync(path.join(rootDir, node.id))) {
              axes.layout.errors.push({
                code: 'nav_missing_target',
                file: 'nav.js',
                message: `nav.js references missing file: ${node.id}`
              });
            }
          }
        } catch (err) {
          axes.layout.errors.push({
            code: 'nav_parse_error',
            file: 'nav.js',
            message: `failed to parse nav.js manifest: ${err.message}`
          });
        }
      }
    }
    const llmsPath = path.join(rootDir, 'llms.txt');
    if (fs.existsSync(llmsPath)) {
      const llmsText = fs.readFileSync(llmsPath, 'utf8');
      for (const m of llmsText.matchAll(/\]\(\.\/([^)#\s]+)\)/g)) {
        const target = m[1];
        if (!fs.existsSync(path.join(rootDir, target))) {
          axes.layout.errors.push({
            code: 'llms_missing_target',
            file: 'llms.txt',
            message: `llms.txt links to missing file: ./${target}`
          });
        }
      }
    }
  }

  for (const key of ['graphics', 'interactive', 'layout']) {
    const ax = axes[key];
    ax.status = ax.errors.length > 0 ? 'FAIL' : (ax.warnings.length > 0 ? 'WARN' : 'PASS');
  }

  const errors = [...axes.graphics.errors, ...axes.interactive.errors, ...axes.layout.errors];
  const warnings = [...axes.graphics.warnings, ...axes.interactive.warnings, ...axes.layout.warnings];
  const durationMs = Date.now() - t0;

  return {
    ok: errors.length === 0,
    target: absTarget,
    durationMs,
    summary: {
      graphics: axes.graphics.status,
      interactive: axes.interactive.status,
      layout: axes.layout.status
    },
    axes,
    errors,
    warnings
  };
}

export function formatVerifyReport(report) {
  const lines = [];
  lines.push(`mousepad verify-book (${report.durationMs}ms) -> ${report.ok ? 'PASS' : 'FAIL'}`);
  for (const key of ['graphics', 'interactive', 'layout']) {
    const ax = report.axes[key];
    lines.push(`  [${ax.status}] ${key}: ${ax.errors.length} error(s), ${ax.warnings.length} warning(s) (${ax.filesChecked} file(s))`);
    for (const e of ax.errors) {
      const loc = [e.file, e.controlId ? `#${e.controlId}` : '', (e.x !== undefined && e.y !== undefined) ? `(${e.x},${e.y})` : ''].filter(Boolean).join(' ');
      lines.push(`    ERROR [${e.code}] ${loc}: ${e.message}`);
    }
    for (const w of ax.warnings) {
      const loc = [w.file, (w.x !== undefined && w.y !== undefined) ? `(${w.x},${w.y})` : ''].filter(Boolean).join(' ');
      lines.push(`    WARN  [${w.code}] ${loc}: ${w.message}`);
    }
  }
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  let jsonOut = false;
  let uiSpecPath = null;
  let target = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--json') jsonOut = true;
    else if (a === '--ui-spec' && args[i + 1]) uiSpecPath = args[++i];
    else if (a.startsWith('--ui-spec=')) uiSpecPath = a.slice('--ui-spec='.length);
    else if (!target) target = a;
  }
  if (!target) {
    console.error('Usage: node tools/render/verify-book.mjs <dir|file> [--json] [--ui-spec <path>]');
    process.exit(1);
  }
  try {
    const report = verifyBook(target, { uiSpecPath });
    if (jsonOut) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(formatVerifyReport(report));
    }
    if (!report.ok) process.exit(1);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
