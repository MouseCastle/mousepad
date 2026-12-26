#!/usr/bin/env node
/**
 * mousepad · Zero-Dependency Markdown -> Fixed-Quality Interactive HTML Renderer
 *
 * Usage:
 *   1) Single-file mode:
 *        node tools/render/md-to-html.mjs <input.md> [output.html]
 *   2) Multi-page incremental book mode (independent .html + shared nav.js + llms.txt):
 *        node tools/render/md-to-html.mjs <docs-dir>
 */
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';
import { parseDocument } from './md-parser.mjs';
import { renderHtmlPage } from './html-template.mjs';
import { buildBookNavScript } from './book-nav-runtime.mjs';
import { getUiStrings } from './ui-locale.mjs';
import { verifyRefsAgainstRepo, syncRefsInFile, buildImpactReport, parseFileLoc } from './ref-sync.mjs';

const GROUP_ORDER = ['Overview', 'Architecture', 'Guide', 'Concepts', 'Demos'];
const GROUP_LABELS = {
  architecture: 'Architecture',
  guide: 'Guide',
  concepts: 'Concepts',
  demos: 'Demos'
};

function discoverInteractiveDemos(rootDir, existingMdKeys) {
  const demosDir = path.join(rootDir, 'demos');
  if (!fs.existsSync(demosDir) || !fs.statSync(demosDir).isDirectory()) return [];
  const mdStems = new Set(
    existingMdKeys.map(k => k.replace(/\.md$/i, '').toLowerCase())
  );
  const demos = [];
  for (const entry of fs.readdirSync(demosDir, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.html$/i.test(entry.name)) continue;
    const absPath = path.join(demosDir, entry.name);
    const relHtml = `demos/${entry.name}`;
    if (mdStems.has(relHtml.replace(/\.html$/i, '').toLowerCase())) continue;
    demos.push({ absPath, relHtml, relKey: relHtml, group: 'Demos' });
  }
  demos.sort((a, b) => a.relHtml.localeCompare(b.relHtml));
  return demos;
}

function decodeHtmlEntities(str) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return String(str || '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (m, code) => {
    const lc = code.toLowerCase();
    if (named[lc]) return named[lc];
    if (lc.startsWith('#x')) {
      const cp = parseInt(lc.slice(2), 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : m;
    }
    if (lc.startsWith('#')) {
      const cp = parseInt(lc.slice(1), 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : m;
    }
    return m;
  });
}

function auditInteractiveDemo(rawHtml) {
  const warnings = [];
  const cdnMatches = [
    ...rawHtml.matchAll(/<script\b[^>]*\bsrc=["']\s*((?:https?:)?\/\/[^"']+)["']/gi),
    ...rawHtml.matchAll(/<link\b[^>]*\bhref=["']\s*((?:https?:)?\/\/[^"']+)["']/gi),
    ...rawHtml.matchAll(/@import\s+(?:url\()?["']?\s*((?:https?:)?\/\/[^"')\s]+)["']?\)?/gi)
  ];
  for (const m of cdnMatches) {
    warnings.push(`external CDN asset forbidden in offline demo: ${m[1]}`);
  }
  if (!/(?:mousepad-theme|bindMousepadTheme|data-theme)/i.test(rawHtml)) {
    warnings.push('missing dark-mode theme sync (use bindMousepadTheme() or data-theme / mousepad-theme)');
  }
  if (/<canvas\b/i.test(rawHtml) && !/<(?:button|input|select)\b/i.test(rawHtml)) {
    warnings.push('interactive <canvas> demo missing step/play/parameter controls (<button>, <input>, or <select>)');
  }
  return warnings;
}

function parseInteractiveDemo(entry, rootDir, ui) {
  const raw = fs.readFileSync(entry.absPath, 'utf8');
  const titleM = raw.match(/<title>([\s\S]*?)<\/title>/i);
  const title = titleM
    ? decodeHtmlEntities(titleM[1]).replace(/\s*[—–\-·|]\s*mousepad\s*$/i, '').replace(/\s+/g, ' ').trim()
    : path.basename(entry.relHtml, '.html');
  const metaVal = name => {
    const re1 = new RegExp(`<meta\\s+[^>]*name=["']${name}["'][^>]*content=["']([^"']+)["']`, 'i');
    const re2 = new RegExp(`<meta\\s+[^>]*content=["']([^"']+)["'][^>]*name=["']${name}["']`, 'i');
    const m = raw.match(re1) || raw.match(re2);
    return m ? decodeHtmlEntities(m[1]).trim() : '';
  };
  const intent = metaVal('mousepad-intent') || metaVal('description') || '';
  const parentAttr = metaVal('mousepad-parent');
  let parentRelHtml = null;
  if (parentAttr && !/^https?:/i.test(parentAttr)) {
    const absP = path.resolve(path.dirname(entry.absPath), parentAttr.split('#')[0]);
    parentRelHtml = path.relative(rootDir, absP).replace(/\\/g, '/').replace(/\.md$/i, '.html');
  }
  return {
    absPath: entry.absPath,
    htmlPath: entry.absPath,
    relKey: entry.relHtml,
    relHtml: entry.relHtml,
    group: 'Demos',
    title,
    parentRelHtml,
    intent,
    devLoop: '',
    contrast: '',
    kind: { code: 'interactive', label: ui.kinds.interactive },
    isStaticDemo: true,
    warnings: auditInteractiveDemo(raw)
  };
}

function discoverDocs(inputTarget, outHtmlArg) {
  const isDirMode = fs.statSync(inputTarget).isDirectory();
  const rootDir = isDirMode ? inputTarget : path.dirname(inputTarget);

  if (!isDirMode) {
    const htmlPath = path.resolve(outHtmlArg || inputTarget.replace(/\.md$/i, '.html'));
    return {
      rootDir,
      entries: [{
        absPath: inputTarget,
        htmlPath,
        relKey: path.basename(inputTarget),
        group: 'Overview'
      }]
    };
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

  return { rootDir, entries: found };
}

function hashBookId(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function buildNavManifest(docs, rootDir, indexDoc = null, bookLang = null) {
  const lang = bookLang || (docs[0] && docs[0].lang) || 'ko';
  const ui = getUiStrings(lang);
  const nodeMap = new Map();
  const nodes = docs.map(d => {
    const n = {
      id: d.relHtml,
      relHtml: d.relHtml,
      relMd: d.relKey,
      title: d.title,
      group: d.group,
      kind: d.kind ? d.kind.code : 'concept',
      kindLabel: d.kind ? d.kind.label : ui.kinds.concept,
      parentId: null,
      intent: d.intent || '',
      devLoop: d.devLoop || '',
      contrast: d.contrast || '',
      driftCount: (d.refDrift || []).length,
      covers: (d.refOrder || []).map(id => d.refs && d.refs[id] && d.refs[id].fileLoc).filter(Boolean).slice(0, 6),
      predicts: (d.predicts || []).map(p => ({ id: p.id, question: p.question })),
      children: [],
      num: '',
      depth: 0,
      descendantCount: 0
    };
    nodeMap.set(n.id, n);
    return n;
  });

  let explicitLinks = 0;
  for (const d of docs) {
    if (!d.parentRelHtml) continue;
    const child = nodeMap.get(d.relHtml);
    const parent = nodeMap.get(d.parentRelHtml);
    if (!child || !parent || child.id === parent.id) continue;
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

  const autoRoot =
    (indexDoc && nodeMap.get(indexDoc.relHtml)) ||
    nodes.find(n => n.relMd.toLowerCase() === 'overview.md') ||
    nodes[0];

  if (explicitLinks === 0 && nodes.length > 1 && autoRoot) {
    for (const n of nodes) {
      if (n.id !== autoRoot.id) n.parentId = autoRoot.id;
    }
  } else if (autoRoot) {
    // Attach standalone demos/*.html without explicit mousepad-parent under root
    for (const d of docs) {
      if (!d.isStaticDemo) continue;
      const child = nodeMap.get(d.relHtml);
      if (child && !child.parentId && child.id !== autoRoot.id) {
        child.parentId = autoRoot.id;
      }
    }
  }

  for (const n of nodes) {
    if (n.parentId && nodeMap.has(n.parentId)) {
      nodeMap.get(n.parentId).children.push(n.id);
    }
  }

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
    lang,
    ui: ui.nav,
    maxDepth,
    linearOrder,
    nodes
  };
}

function resolveBookGlossaryInheritance(docs) {
  const normDef = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const docByRelHtml = new Map(docs.map(d => [d.relHtml, d]));
  const termRegistry = new Map();

  for (const doc of docs) {
    for (const [termId, entry] of Object.entries(doc.terms || {})) {
      if (entry.inheritedFrom) continue;
      if (!termRegistry.has(termId)) termRegistry.set(termId, []);
      termRegistry.get(termId).push({ doc, entry });
    }
  }

  // Flag conflicting duplicate definitions across chapters
  for (const [termId, defs] of termRegistry.entries()) {
    if (defs.length < 2) continue;
    const canonical = defs[0];
    const baseNorm = normDef(canonical.entry.def);
    for (let k = 1; k < defs.length; k++) {
      const other = defs[k];
      if (normDef(other.entry.def) !== baseNorm) {
        other.doc.warnings.push(`duplicate conflicting #${termId} (already defined in ${canonical.doc.relKey}); inherit from parent instead`);
      }
    }
  }

  const inheritedUsedOnDoc = new Map();
  const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  for (const doc of docs) {
    const pending = (doc.diagnostics && doc.diagnostics.unresolvedTerms) ? doc.diagnostics.unresolvedTerms.slice() : [];
    if (!pending.length) continue;

    // Build ancestor doc chain via parentRelHtml
    const ancestors = [];
    const seenAnc = new Set([doc.relHtml]);
    let curParent = doc.parentRelHtml;
    while (curParent && !seenAnc.has(curParent)) {
      seenAnc.add(curParent);
      const pDoc = docByRelHtml.get(curParent);
      if (!pDoc) break;
      ancestors.push(pDoc);
      curParent = pDoc.parentRelHtml;
    }

    const resolvedIds = new Set();
    for (const termId of pending) {
      let sourceDoc = null;
      for (const anc of ancestors) {
        if (anc.terms && anc.terms[termId] && !anc.terms[termId].inheritedFrom) {
          sourceDoc = anc;
          break;
        }
      }
      if (!sourceDoc) {
        const reg = termRegistry.get(termId) || [];
        if (reg.length === 1 && reg[0].doc !== doc) {
          sourceDoc = reg[0].doc;
        }
      }
      if (!sourceDoc) continue;

      const srcEntry = sourceDoc.terms[termId];
      doc.terms[termId] = {
        id: termId,
        term: srcEntry.term,
        def: srcEntry.def,
        defHtml: srcEntry.defHtml,
        inheritedFrom: {
          relHtml: sourceDoc.relHtml,
          href: `${doc.rootPrefix}${sourceDoc.relHtml}`,
          title: sourceDoc.title
        }
      };

      const linkRe = new RegExp(`<a href="#${escRe(termId)}" data-pending-term="${escRe(termId)}">([\\s\\S]*?)<\\/a>`, 'g');
      doc.mainHtml = doc.mainHtml.replace(linkRe, (_, inner) => `<button type="button" class="term-btn" data-term="${termId}">${inner}</button>`);

      resolvedIds.add(termId);
      if (!inheritedUsedOnDoc.has(sourceDoc)) inheritedUsedOnDoc.set(sourceDoc, new Set());
      inheritedUsedOnDoc.get(sourceDoc).add(termId);
    }

    if (resolvedIds.size > 0) {
      doc.diagnostics.unresolvedTerms = doc.diagnostics.unresolvedTerms.filter(id => !resolvedIds.has(id));
      doc.warnings = doc.warnings.filter(w => {
        for (const id of resolvedIds) {
          if (w.startsWith(`unresolved #${id} `)) return false;
        }
        return true;
      });
    }
  }

  // Clear unused #term-* warnings on source chapters when inherited by child chapters
  for (const [srcDoc, usedSet] of inheritedUsedOnDoc.entries()) {
    if (srcDoc.diagnostics && srcDoc.diagnostics.unusedTerms) {
      srcDoc.diagnostics.unusedTerms = srcDoc.diagnostics.unusedTerms.filter(id => !usedSet.has(id));
    }
    srcDoc.warnings = (srcDoc.warnings || []).filter(w => {
      for (const id of usedSet) {
        if (w.startsWith(`unused #${id} `)) return false;
      }
      return true;
    });
  }
}

export function buildLlmsTxt(manifest, rootDir, docs = []) {
  const nodeMap = new Map(manifest.nodes.map(n => [n.id, n]));
  const docByRelHtml = new Map((docs || []).map(d => [d.relHtml, d]));
  const ordered = (manifest.linearOrder || manifest.nodes.map(n => n.id))
    .map(id => nodeMap.get(id))
    .filter(Boolean);
  const root = ordered[0];
  const bookTitle = root ? root.title : path.basename(rootDir);
  const lines = [`# ${bookTitle}`, ''];
  if (root && root.intent) lines.push(`> ${root.intent}`, '');
  lines.push(
    `Auto-generated agent index (\`llms.txt\`) for this incremental book (${ordered.length} chapters).`,
    '',
    '## Book Outline',
    ''
  );
  for (const n of ordered) {
    const indent = '  '.repeat(n.depth || 0);
    const numPrefix = n.num ? `${n.num}. ` : '';
    const kindTag = n.kindLabel ? `[${n.kindLabel}] ` : '';
    const desc = n.intent ? `: ${n.intent}` : '';
    lines.push(`${indent}- ${numPrefix}${kindTag}[${n.title}](./${n.relMd})${desc}`);
    if (n.devLoop) {
      lines.push(`${indent}  - Dev-Loop: ${n.devLoop}`);
    }
    if (n.contrast) {
      lines.push(`${indent}  - Contrast: ${n.contrast}`);
    }
    if (n.covers && n.covers.length) {
      lines.push(`${indent}  - Covers: ${n.covers.map(c => `\`${c}\``).join(', ')}`);
    }
  }

  // Source-to-Chapter Reverse Index
  const revIndex = new Map();
  for (const n of ordered) {
    const doc = docByRelHtml.get(n.id);
    if (!doc || !doc.refOrder || !doc.refOrder.length) continue;
    for (const refId of doc.refOrder) {
      const ref = doc.refs && doc.refs[refId];
      if (!ref) continue;
      const loc = parseFileLoc(ref.fileLoc);
      if (!loc) continue;
      const fileKey = loc.relPath.replace(/\\/g, '/').replace(/^\.\//, '');
      if (!revIndex.has(fileKey)) revIndex.set(fileKey, []);
      const target = `[${doc.title}](./${doc.relKey}#${refId})`;
      if (!revIndex.get(fileKey).includes(target)) revIndex.get(fileKey).push(target);
    }
  }
  if (revIndex.size > 0) {
    lines.push('', '## Source-to-Chapter Reverse Index', '');
    for (const fileKey of [...revIndex.keys()].sort()) {
      lines.push(`- \`${fileKey}\` -> ${revIndex.get(fileKey).join(', ')}`);
    }
  }

  // Canonical Glossary (non-inherited book-wide terms)
  const glossaryRows = [];
  const seenTerms = new Set();
  for (const n of ordered) {
    const doc = docByRelHtml.get(n.id);
    if (!doc || !doc.terms) continue;
    for (const [termId, t] of Object.entries(doc.terms)) {
      if (t.inheritedFrom || seenTerms.has(termId)) continue;
      seenTerms.add(termId);
      const oneLine = String(t.def || '').replace(/\s+/g, ' ').trim();
      glossaryRows.push(`- **${t.term}** ([${doc.title}](./${doc.relKey}#${termId})): ${oneLine}`);
    }
  }
  if (glossaryRows.length > 0) {
    lines.push('', '## Canonical Glossary', '', ...glossaryRows);
  }

  lines.push('');
  return lines.join('\n');
}

export function buildSearchIndexScript(docs, manifest) {
  const nodeMap = new Map(manifest.nodes.map(n => [n.id, n]));
  const docByRelHtml = new Map((docs || []).map(d => [d.relHtml, d]));
  const ordered = (manifest.linearOrder || manifest.nodes.map(n => n.id))
    .map(id => nodeMap.get(id))
    .filter(Boolean);
  const items = [];
  const seenTerms = new Set();

  for (const n of ordered) {
    items.push({
      kind: 'chapter',
      title: n.title,
      relHtml: n.relHtml,
      anchor: '',
      sub: n.intent || n.contrast || n.kindLabel || '',
      chapter: n.num ? `${n.num}. ${n.title}` : n.title,
      extra: [n.kindLabel, n.intent, n.contrast].filter(Boolean).join(' ')
    });

    const doc = docByRelHtml.get(n.id);
    if (!doc) continue;

    for (const h of (doc.toc || [])) {
      if (h.level !== 2 && h.level !== 3) continue;
      items.push({
        kind: 'heading',
        title: h.text,
        relHtml: doc.relHtml,
        anchor: h.id,
        sub: doc.title,
        chapter: doc.title
      });
    }

    for (const [termId, t] of Object.entries(doc.terms || {})) {
      if (t.inheritedFrom || seenTerms.has(termId)) continue;
      seenTerms.add(termId);
      const plainDef = String(t.def || '').replace(/`|\*\*|\*/g, '').replace(/\s+/g, ' ').trim();
      items.push({
        kind: 'term',
        title: t.term,
        relHtml: doc.relHtml,
        anchor: termId,
        sub: plainDef,
        chapter: doc.title
      });
    }

    for (const refId of (doc.refOrder || [])) {
      const r = doc.refs && doc.refs[refId];
      if (!r) continue;
      items.push({
        kind: 'ref',
        title: r.fileLoc,
        relHtml: doc.relHtml,
        anchor: refId,
        sub: r.title || doc.title,
        chapter: doc.title
      });
    }

    for (const p of (doc.predicts || [])) {
      items.push({
        kind: 'predict',
        title: p.question,
        relHtml: doc.relHtml,
        anchor: p.id,
        sub: doc.title,
        chapter: doc.title
      });
    }
  }

  const safeJson = JSON.stringify(items).replace(/</g, '\\u003c');
  return `/* mousepad · offline file:///-safe book search index (auto-generated by md-to-html.mjs) */\nwindow.__MOUSEPAD_SEARCH__ = ${safeJson};\n`;
}

export function renderTarget(targetPath, outHtmlPath = null, { quiet = false, lang = null, strict = false, repo = null, syncRefs = false, changed = null, gitDiff = null } = {}) {
  const absTarget = path.resolve(targetPath);
  if (!fs.existsSync(absTarget)) {
    throw new Error(`Input path not found: ${absTarget}`);
  }
  if (syncRefs && !repo) {
    throw new Error('--sync-refs requires --repo <path>');
  }
  const absRepo = repo ? path.resolve(repo) : null;
  if (absRepo && !fs.existsSync(absRepo)) {
    throw new Error(`Repository path not found: ${absRepo}`);
  }
  const { rootDir, entries } = discoverDocs(absTarget, outHtmlPath);
  if (!entries.length) {
    throw new Error(`No .md files found in ${absTarget}`);
  }

  const syncSummary = [];
  if (syncRefs && absRepo) {
    for (const e of entries) {
      const sr = syncRefsInFile(e.absPath, absRepo);
      syncSummary.push({ relKey: e.relKey, ...sr });
      if (!quiet && sr.changed) {
        console.log(`Synced refs in ${e.relKey} (hydrated: ${sr.hydrated}, shifted: ${sr.shifted}, refreshed: ${sr.refreshed})`);
      }
      if (!quiet) {
        for (const w of sr.warnings) console.warn(`  [WARN] ${e.relKey}: ${w}`);
      }
    }
  }

  const docs = entries.map(e => parseDocument(e, rootDir, lang)).map(d => {
    const relHtml = d.relKey.replace(/\.md$/i, '.html');
    const depth = relHtml.split('/').length - 1;
    const rootPrefix = depth === 0 ? './' : '../'.repeat(depth);
    let warnings = d.warnings ? d.warnings.slice() : [];
    let refDrift = [];
    if (absRepo) {
      const v = verifyRefsAgainstRepo(d, absRepo);
      refDrift = v.findings;
      warnings = warnings.concat(v.warnings);
    }
    return { ...d, relHtml, rootPrefix, warnings, refDrift };
  });

  const isDirMode = fs.statSync(absTarget).isDirectory();
  const bookLang = lang || (docs[0] && docs[0].lang) || 'ko';
  const bookUi = getUiStrings(bookLang);
  const demoNodes = isDirMode
    ? discoverInteractiveDemos(rootDir, docs.map(d => d.relKey)).map(de => parseInteractiveDemo(de, rootDir, bookUi))
    : [];
  const allBookNodes = [...docs, ...demoNodes];

  const multiPage = allBookNodes.length > 1;
  if (multiPage && docs.length > 1) {
    resolveBookGlossaryInheritance(docs);
  }
  const indexDoc = multiPage ? (docs.find(d => d.relKey.toLowerCase() === 'index.md') || null) : null;
  let manifest = null;

  if (multiPage) {
    manifest = buildNavManifest(allBookNodes, rootDir, indexDoc, bookLang);
    const navPath = path.join(rootDir, 'nav.js');
    const navSource = buildBookNavScript(manifest);
    fs.writeFileSync(navPath, navSource, 'utf8');
    if (!quiet) console.log(`Generated shared navigator ${navPath} (${(navSource.length / 1024).toFixed(2)} KB)`);

    const llmsPath = path.join(rootDir, 'llms.txt');
    const llmsTxt = buildLlmsTxt(manifest, rootDir, docs);
    fs.writeFileSync(llmsPath, llmsTxt, 'utf8');
    if (!quiet) console.log(`Generated agent index ${llmsPath} (${(llmsTxt.length / 1024).toFixed(2)} KB)`);

    const searchPath = path.join(rootDir, 'search-index.js');
    const searchSrc = buildSearchIndexScript(docs, manifest);
    fs.writeFileSync(searchPath, searchSrc, 'utf8');
    if (!quiet) console.log(`Generated offline search index ${searchPath} (${(searchSrc.length / 1024).toFixed(2)} KB)`);
  }

  // Optional Code-Change Impact Report (--changed <csv> / --git-diff [rev])
  const changedList = [];
  if (changed) {
    if (Array.isArray(changed)) {
      for (const p of changed) {
        const s = String(p ?? '');
        if (s) changedList.push(s);
      }
    } else {
      const rawChanged = String(changed);
      if (!rawChanged.includes(',')) {
        if (rawChanged) changedList.push(rawChanged);
      } else {
        for (const p of rawChanged.split(',')) {
          if (!p) continue;
          const trimmed = p.trim();
          if (!trimmed) continue;
          if (p !== trimmed && absRepo && fs.existsSync(path.resolve(absRepo, p))) {
            changedList.push(p);
          } else {
            changedList.push(p === trimmed || !absRepo ? (p !== trimmed && !fs.existsSync(path.resolve(rootDir, trimmed)) ? trimmed : p) : trimmed);
          }
        }
      }
    }
  }
  if (gitDiff) {
    if (!absRepo) {
      throw new Error('--git-diff requires --repo <path>');
    }
    const rev = typeof gitDiff === 'string' && gitDiff !== 'true' ? gitDiff : 'HEAD~1';
    const out = execFileSync('git', ['-C', absRepo, 'diff', '--name-only', '-z', rev], { encoding: 'utf8' });
    if (out.length > 0) {
      if (!out.endsWith('\0')) {
        throw new Error(`git diff --name-only -z ${rev} returned malformed output (missing NUL terminator)`);
      }
      for (const entry of out.slice(0, -1).split('\0')) {
        if (entry) changedList.push(entry);
      }
    }
  }
  const impact = changedList.length ? buildImpactReport(docs, changedList) : null;
  if (impact && !quiet) {
    console.log(`Handbook Impact Report (${impact.changedFiles.length} changed file(s) -> ${impact.affectedDocs.length} affected chapter(s)):`);
    for (const d of impact.affectedDocs) {
      console.log(`  - ${d.relKey} (${d.title}): ${d.refs.map(r => `#${r.refId} (${r.fileLoc})`).join(', ')}`);
    }
  }

  const allWarnings = [];
  for (const doc of docs) {
    const isIndexPage = Boolean(indexDoc && doc.relKey === indexDoc.relKey);
    const html = renderHtmlPage(doc, { multiPage, isIndexPage });
    fs.writeFileSync(doc.htmlPath, html, 'utf8');
    const warnList = doc.warnings || [];
    for (const w of warnList) allWarnings.push(`[${doc.relKey}] ${w}`);
    if (!quiet) {
      const warnSuffix = warnList.length ? `, ${warnList.length} warning(s)` : '';
      console.log(`Rendered [${doc.group}/${doc.lang}] ${doc.htmlPath} (${(html.length / 1024).toFixed(1)} KB, ${doc.refOrder.length} refs, ${Object.keys(doc.terms).length} terms${warnSuffix})`);
      for (const w of warnList) console.warn(`  [WARN] ${doc.relKey}: ${w}`);
    }
  }

  for (const demo of demoNodes) {
    const warnList = demo.warnings || [];
    for (const w of warnList) allWarnings.push(`[${demo.relHtml}] ${w}`);
    if (!quiet && warnList.length) {
      for (const w of warnList) console.warn(`  [WARN] ${demo.relHtml}: ${w}`);
    }
  }

  if (strict && allWarnings.length > 0) {
    throw new Error(`Strict quality gate failed with ${allWarnings.length} warning(s):\n${allWarnings.map(w => `  - ${w}`).join('\n')}`);
  }

  return { rootDir, docs, demos: demoNodes, multiPage, manifest, warnings: allWarnings, syncSummary, impact };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  let explicitLang = null;
  let strict = false;
  let repo = null;
  let syncRefs = false;
  let changed = null;
  let gitDiff = null;
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--lang' && args[i + 1]) {
      explicitLang = args[++i];
    } else if (args[i].startsWith('--lang=')) {
      explicitLang = args[i].slice('--lang='.length);
    } else if (args[i] === '--repo' && args[i + 1]) {
      repo = args[++i];
    } else if (args[i].startsWith('--repo=')) {
      repo = args[i].slice('--repo='.length);
    } else if (args[i] === '--changed' && args[i + 1]) {
      const val = args[++i];
      changed = changed === null ? val : (Array.isArray(changed) ? [...changed, val] : [changed, val]);
    } else if (args[i].startsWith('--changed=')) {
      const val = args[i].slice('--changed='.length);
      changed = changed === null ? val : (Array.isArray(changed) ? [...changed, val] : [changed, val]);
    } else if (args[i] === '--git-diff') {
      const nxt = args[i + 1];
      if (nxt && !nxt.startsWith('--')) gitDiff = args[++i];
      else gitDiff = true;
    } else if (args[i].startsWith('--git-diff=')) {
      gitDiff = args[i].slice('--git-diff='.length) || true;
    } else if (args[i] === '--sync-refs') {
      syncRefs = true;
    } else if (args[i] === '--strict') {
      strict = true;
    } else {
      positional.push(args[i]);
    }
  }
  if (!positional[0]) {
    console.error('Usage: node tools/render/md-to-html.mjs <input.md | docs-dir> [output.html] [--lang en|ko] [--strict] [--repo <path>] [--sync-refs] [--changed <csv>] [--git-diff [rev]]');
    process.exit(1);
  }
  try {
    renderTarget(positional[0], positional[1] || null, { lang: explicitLang, strict, repo, syncRefs, changed, gitDiff });
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
