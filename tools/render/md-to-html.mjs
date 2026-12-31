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
import { pathToFileURL } from 'url';
import { parseDocument, cleanMetadataText } from './md-parser.mjs';
import { renderHtmlPage, computePreloadWindow } from './html-template.mjs';
import { buildBookNavScript } from './book-nav-runtime.mjs';
import { getUiStrings } from './ui-locale.mjs';
import { findInvalidSvgGeometry } from '../visual/svg-primitives.mjs';
import { resolveUiSpec } from '../visual/ui-spec.mjs';
import { compileDemoSource, compileDemosInDir } from './demo-compiler.mjs';
import { verifyBook } from './verify-book.mjs';

export { computePreloadWindow };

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
  for (const sm of rawHtml.matchAll(/<svg\b[\s\S]*?<\/svg>/gi)) {
    for (const bad of findInvalidSvgGeometry(sm[0])) {
      warnings.push(`svg geometry lint: inline <svg> invalid non-finite SVG attribute (${bad})`);
    }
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
    if (base === 'readme.md') return 2;
    if (base === 'api-reference.md') return 3;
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
      isRoot: Boolean(d.isRoot),
      isStaticDemo: Boolean(d.isStaticDemo),
      relation: d.relation || null,
      parentId: null,
      intent: d.intent || '',
      devLoop: d.devLoop || '',
      contrast: d.contrast || '',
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

  // Root resolution priority:
  // 1) Explicit doc.isRoot === true (or indexDoc if index.md exists)
  // 2) Single parentless non-demo .md in the root directory (any topic-slug filename)
  // 3) Backward-compatible fallback: index.md -> overview.md -> readme.md -> first entry
  const explicitRoot = nodes.find(n => n.isRoot && !n.isStaticDemo) || null;
  const topLevelParentlessMds = nodes.filter(
    n => !n.isStaticDemo && !n.parentId && !n.relMd.includes('/') && /\.md$/i.test(n.relMd)
  );
  const singleTopLevelMd = topLevelParentlessMds.length === 1 ? topLevelParentlessMds[0] : null;
  const autoRoot =
    explicitRoot ||
    (indexDoc && nodeMap.get(indexDoc.relHtml)) ||
    singleTopLevelMd ||
    nodes.find(n => n.relMd.toLowerCase() === 'index.md') ||
    nodes.find(n => n.relMd.toLowerCase() === 'overview.md') ||
    nodes.find(n => n.relMd.toLowerCase() === 'readme.md') ||
    nodes.find(n => !n.isStaticDemo) ||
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
      if (r.isRoot) return 0;
      const m = r.relMd.toLowerCase();
      if (m === 'index.md') return 1;
      if (m === 'overview.md') return 2;
      if (m === 'readme.md') return 3;
      if (autoRoot && r.id === autoRoot.id) return 4;
      return 5;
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
    `Auto-generated book index (\`llms.txt\`) for this incremental book (${ordered.length} chapters). Read any full \`.md\` chapter directly whenever complete reasoning, derivations, or examples are needed.`,
    '',
    '## Book Outline',
    ''
  );
  const SKIP_SECTION_RE = /^(?:glossary|reference\s+code|open\s+questions?|next\s+steps?|follow[\s-]?up|용어\s*정리|참조\s*코드|열린\s*질문|다음\s*질문|후속\s*탐구)$/i;
  const CONCLUSION_SECTION_RE = /^(?:\d+(?:\.\d+)*\.?\s+)?(?:key\s+conclusions?|conclusions?|takeaways?|핵심\s*결론|결론)$/i;
  const branchEdges = [];
  for (const n of ordered) {
    const doc = docByRelHtml.get(n.id);
    const indent = '  '.repeat(n.depth || 0);
    const numPrefix = n.num ? `${n.num}. ` : '';
    const kindTag = n.kindLabel ? `[${n.kindLabel}] ` : '';
    const desc = n.intent ? `: ${n.intent}` : '';
    lines.push(`${indent}- ${numPrefix}${kindTag}[${n.title}](./${n.relMd})${desc}`);
    const rel = (doc && doc.relation) || n.relation || null;
    if (rel && rel.kind) {
      const parentNode = n.parentId ? nodeMap.get(n.parentId) : null;
      const parentRef = parentNode ? ` (from [${parentNode.title}](./${parentNode.relMd}))` : '';
      lines.push(`${indent}  - Relation: \`${rel.kind}\`${parentRef}${rel.note ? ` — ${rel.note}` : ''}`);
      if (parentNode) {
        branchEdges.push(
          `- [${parentNode.title}](./${parentNode.relMd}) --[${rel.kind}]--> [${n.title}](./${n.relMd})${rel.note ? `: ${rel.note}` : ''}`
        );
      } else {
        branchEdges.push(
          `- [Root] --[${rel.kind}]--> [${n.title}](./${n.relMd})${rel.note ? `: ${rel.note}` : ''}`
        );
      }
    }
    const h2Items = (doc && Array.isArray(doc.toc))
      ? doc.toc.filter(h => h.level === 2 && !SKIP_SECTION_RE.test(String(h.text || '').trim()))
      : [];
    const conclusionHeading = (!doc || !doc.conclusion)
      ? h2Items.find(h => CONCLUSION_SECTION_RE.test(String(h.text || '').trim()))
      : null;
    if (h2Items.length) {
      const h2Links = h2Items.map(h => `[${h.text}](./${n.relMd}#${h.id})`);
      lines.push(`${indent}  - Sections: ${h2Links.join(' · ')}`);
    }
    if (doc && doc.notation) {
      lines.push(`${indent}  - Notation: ${doc.notation}`);
    }
    if (doc && doc.assumptions) {
      lines.push(`${indent}  - Assumptions: ${doc.assumptions}`);
    }
    if (doc && doc.conclusion) {
      lines.push(`${indent}  - Conclusion: ${doc.conclusion}`);
    } else if (conclusionHeading) {
      lines.push(`${indent}  - Conclusion: [${conclusionHeading.text}](./${n.relMd}#${conclusionHeading.id})`);
    }
    if (doc && Array.isArray(doc.figures) && doc.figures.length) {
      lines.push(`${indent}  - Figures: ${doc.figures.map(f => `[${f.alt}](./${f.relPath})`).join(' · ')}`);
    }
    if (doc && Array.isArray(doc.relatedDocs) && doc.relatedDocs.length) {
      lines.push(`${indent}  - Related: ${doc.relatedDocs.map(r => `[${r.label}](./${r.relMd})`).join(' · ')}`);
    }
    if (n.devLoop) {
      lines.push(`${indent}  - Dev-Loop: ${n.devLoop}`);
    }
    if (n.contrast) {
      lines.push(`${indent}  - Contrast: ${n.contrast}`);
    }
    if (n.covers && n.covers.length) {
      lines.push(`${indent}  - Covers: ${n.covers.map(c => `\`${c}\``).join(', ')}`);
    }
    if (doc && doc.openQuestion) {
      lines.push(`${indent}  - Open Question: ${doc.openQuestion}`);
    }
  }

  if (branchEdges.length > 0) {
    lines.push('', '## Assumption & Learning Branches', '', ...branchEdges);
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
      const plainDef = cleanMetadataText(String(t.def || '').replace(/\s+/g, ' '));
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

const REMOVED_SYNC_OPTS = [
  ['repo', '--repo'],
  ['syncRefs', '--sync-refs'],
  ['changed', '--changed'],
  ['gitDiff', '--git-diff']
];

function removedSyncOptionError(flagName) {
  return new Error(
    `Option "${flagName}" was removed: MousePad documents are standalone authored knowledge snapshots and do not perform external source synchronization or drift checking. ` +
    'Re-run without external-sync flags, or revise affected explanations explicitly when external material changes.'
  );
}

const PEDAGOGY_ASSUMPTION_RE = /(?:assumptions?|conditions?|boundar(?:y|ies)|preconditions?|scope|가정|전제|조건|성립|경계)/i;
const PEDAGOGY_CONCLUSION_RE = /(?:conclusions?|takeaways?|key\s+summary|핵심\s*결론|결론|요약)/i;
const PEDAGOGY_CONTINUITY_RE = /(?:open\s+questions?|follow[\s-]?up|next\s+(?:steps?|questions?)|further\s+reading|열린\s*질문|다음\s*(?:질문|단계)|후속\s*탐구)/i;

/**
 * Optional pedagogical completeness audit (`--pedagogy`).
 * Exempts pure reference/recipe docs and static demos; checks 4 learning anchors on study chapters.
 */
export function auditPedagogicalCompleteness(doc) {
  if (!doc || doc.isStaticDemo) return [];
  const kindCode = doc.kind && doc.kind.code;
  if (kindCode === 'reference' || kindCode === 'recipe') return [];

  const tocTexts = (Array.isArray(doc.toc) ? doc.toc : []).map(h => String(h.text || ''));
  const warnings = [];

  const hasAssumptions = Boolean(doc.assumptions) || tocTexts.some(t => PEDAGOGY_ASSUMPTION_RE.test(t));
  if (!hasAssumptions) {
    warnings.push('pedagogy: missing explicit Assumptions / Scope (add `- **Assumptions**:` / `- **가정**:` or a boundary/condition section)');
  }

  const hasConclusion = Boolean(doc.conclusion) || tocTexts.some(t => PEDAGOGY_CONCLUSION_RE.test(t));
  if (!hasConclusion) {
    warnings.push('pedagogy: missing Conclusion / Takeaway (add `- **Conclusion**:` / `- **결론**:` or a `## Conclusion` / `## 결론` section)');
  }

  const hasPredict = Array.isArray(doc.predicts) && doc.predicts.length > 0;
  if (!hasPredict) {
    warnings.push('pedagogy: missing Active Recall card (add at least one `<details><summary>Predict: ...</summary>` or `예측:` block)');
  }

  const hasContinuity = Boolean(doc.openQuestion) ||
    (Array.isArray(doc.relatedDocs) && doc.relatedDocs.length > 0) ||
    tocTexts.some(t => PEDAGOGY_CONTINUITY_RE.test(t));
  if (!hasContinuity) {
    warnings.push('pedagogy: missing Continuity Cue (add `- **Open Question**:` / `- **열린 질문**:`, a related doc link, or a follow-up section)');
  }

  return warnings;
}

function extractReferencedDemoPaths(rawMd, docDir, rootDir) {
  const found = new Map();
  const re = /\[[^\]]*\]\(([^)#\s]+\.html)(?:#[^)]*)?\)|href=["']([^"'#\s]+\.html)(?:#[^"']*)?["']/gi;
  let m;
  while ((m = re.exec(String(rawMd || ''))) !== null) {
    const rawHref = (m[1] || m[2] || '').trim();
    if (!rawHref || /^https?:|^mailto:/i.test(rawHref)) continue;
    const abs = path.resolve(docDir, rawHref);
    const rel = path.relative(rootDir, abs).replace(/\\/g, '/');
    if (/(?:^|\/)demos\/[^/]+\.html$/i.test(rel)) {
      found.set(rel, abs);
    }
  }
  return found;
}

function compileReferencedDemosForSingleDoc(mdAbsPath, rootDir, opts = {}) {
  const rawMd = fs.readFileSync(mdAbsPath, 'utf8');
  const refs = extractReferencedDemoPaths(rawMd, path.dirname(mdAbsPath), rootDir);
  const compiled = [];
  for (const [, absHtml] of refs.entries()) {
    const jsSrc = absHtml.replace(/\.html$/i, '.demo.js');
    const mjsSrc = absHtml.replace(/\.html$/i, '.demo.mjs');
    const srcPath = fs.existsSync(jsSrc) ? jsSrc : (fs.existsSync(mjsSrc) ? mjsSrc : null);
    if (srcPath) {
      compiled.push(compileDemoSource(srcPath, absHtml, opts));
    }
  }
  return compiled;
}

function parsePreloadOption(raw) {
  if (raw === undefined || raw === null) return 1;
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 0) {
    throw new Error(`Invalid --preload value "${raw}": expected a non-negative integer (e.g. 0, 1, 2).`);
  }
  return num;
}

function normalizeBundleMode(rawBundle, isDirMode) {
  if (!rawBundle) return null;
  if (rawBundle === true || rawBundle === 'auto') return isDirMode ? 'book' : 'page';
  const mode = String(rawBundle).trim().toLowerCase();
  if (mode === 'page' || mode === 'book') return mode;
  throw new Error(`Invalid --bundle mode "${rawBundle}": expected "page" or "book".`);
}

export function renderTarget(targetPath, outHtmlPath = null, options = {}) {
  const {
    quiet = false,
    lang = null,
    strict = false,
    pedagogy = false,
    bundle = null,
    preload = 1,
    uiSpecPath = null
  } = options || {};
  for (const [key, flag] of REMOVED_SYNC_OPTS) {
    if (options && options[key] !== undefined && options[key] !== null && options[key] !== false) {
      throw removedSyncOptionError(flag);
    }
  }

  const absTarget = path.resolve(targetPath);
  if (!fs.existsSync(absTarget)) {
    throw new Error(`Input path not found: ${absTarget}`);
  }
  const isDirMode = fs.statSync(absTarget).isDirectory();
  const bundleMode = normalizeBundleMode(bundle, isDirMode);
  const preloadK = parsePreloadOption(preload);

  const { rootDir, entries } = discoverDocs(absTarget, outHtmlPath);
  if (!entries.length) {
    throw new Error(`No .md files found in ${absTarget}`);
  }

  const { spec: uiSpec, specPath: resolvedUiSpecPath } = resolveUiSpec({
    targetDir: rootDir,
    specPath: uiSpecPath,
    ensureFile: true
  });

  // Compile thin demos/*.demo.js sources before parsing/auditing demos/*.html
  const compiledDemos = isDirMode
    ? compileDemosInDir(rootDir, { uiSpec })
    : compileReferencedDemosForSingleDoc(absTarget, rootDir, { uiSpec });
  if (!quiet && compiledDemos.length) {
    for (const cd of compiledDemos) {
      console.log(`Compiled demo ${cd.outHtmlPath} (${(cd.html.length / 1024).toFixed(1)} KB${cd.use3d ? ', 3D' : ''})`);
    }
  }

  const docs = entries.map(e => parseDocument(e, rootDir, lang)).map(d => {
    const relHtml = d.relKey.replace(/\.md$/i, '.html');
    const depth = relHtml.split('/').length - 1;
    const rootPrefix = depth === 0 ? './' : '../'.repeat(depth);
    const warnings = d.warnings ? d.warnings.slice() : [];
    if (pedagogy) {
      warnings.push(...auditPedagogicalCompleteness(d));
    }
    return { ...d, relHtml, rootPrefix, warnings };
  });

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

  // Portable single-file bundle modes (--bundle=page | --bundle=book)
  if (bundleMode === 'page') {
    const doc = docs[0];
    const refDemos = extractReferencedDemoPaths(doc.rawMd, path.dirname(doc.absPath), rootDir);
    const bundledDemos = {};
    const pageDemoWarnings = [];
    for (const [relDemo, absDemo] of refDemos.entries()) {
      if (fs.existsSync(absDemo)) {
        const rawDemoHtml = fs.readFileSync(absDemo, 'utf8');
        bundledDemos[relDemo] = rawDemoHtml;
        for (const w of auditInteractiveDemo(rawDemoHtml)) {
          pageDemoWarnings.push(`[${relDemo}] ${w}`);
        }
      }
    }
    const bundlePath = outHtmlPath
      ? path.resolve(outHtmlPath)
      : doc.absPath.replace(/\.md$/i, '.bundle.html');
    const html = renderHtmlPage(doc, { multiPage: false, isIndexPage: false, bundledDemos, uiSpec });
    fs.writeFileSync(bundlePath, html, 'utf8');
    const allWarnings = [
      ...(doc.warnings || []).map(w => `[${doc.relKey}] ${w}`),
      ...pageDemoWarnings
    ];
    if (strict) {
      const vRep = verifyBook(bundlePath, { uiSpec });
      for (const e of vRep.errors) allWarnings.push(`[verify:${e.code}] ${e.message}`);
    }
    if (!quiet) {
      console.log(`Bundled page ${bundlePath} (${(html.length / 1024).toFixed(1)} KB, ${Object.keys(bundledDemos).length} demo(s))`);
      for (const w of allWarnings) console.warn(`  [WARN] ${w}`);
    }
    if (strict && allWarnings.length > 0) {
      throw new Error(`Strict quality gate failed with ${allWarnings.length} warning(s):\n${allWarnings.map(w => `  - ${w}`).join('\n')}`);
    }
    return { rootDir, docs, demos: demoNodes, multiPage: false, manifest: null, bundleMode, bundlePath, preloadK, uiSpecPath: resolvedUiSpecPath, warnings: allWarnings };
  }

  if (bundleMode === 'book') {
    manifest = buildNavManifest(allBookNodes, rootDir, indexDoc, bookLang);
    const navSource = buildBookNavScript(manifest);
    const searchSrc = buildSearchIndexScript(docs, manifest);
    const docByRelHtml = new Map(docs.map(d => [d.relHtml, d]));
    const orderedDocs = [];
    const seen = new Set();
    for (const id of manifest.linearOrder) {
      const d = docByRelHtml.get(id);
      if (d) {
        orderedDocs.push(d);
        seen.add(id);
      }
    }
    for (const d of docs) {
      if (!seen.has(d.relHtml)) orderedDocs.push(d);
    }
    const rootDoc = orderedDocs[0];
    const bundledDemos = {};
    for (const demo of demoNodes) {
      if (fs.existsSync(demo.absPath)) {
        bundledDemos[demo.relHtml] = fs.readFileSync(demo.absPath, 'utf8');
      }
    }
    const rootSlug = path.basename(rootDoc.relKey, path.extname(rootDoc.relKey));
    const bundlePath = outHtmlPath
      ? path.resolve(outHtmlPath)
      : path.join(rootDir, `${rootSlug}.bundle.html`);
    const html = renderHtmlPage(rootDoc, {
      multiPage: true,
      isIndexPage: true,
      bundledDemos,
      uiSpec,
      bookBundle: {
        docs: orderedDocs,
        manifest,
        searchIndexSrc: searchSrc,
        navScriptSrc: navSource,
        preloadK
      }
    });
    fs.writeFileSync(bundlePath, html, 'utf8');
    const allWarnings = [];
    for (const doc of docs) {
      for (const w of (doc.warnings || [])) allWarnings.push(`[${doc.relKey}] ${w}`);
    }
    for (const demo of demoNodes) {
      for (const w of (demo.warnings || [])) allWarnings.push(`[${demo.relHtml}] ${w}`);
    }
    if (strict) {
      const vRep = verifyBook(bundlePath, { uiSpec });
      for (const e of vRep.errors) allWarnings.push(`[verify:${e.code}] ${e.message}`);
    }
    if (!quiet) {
      console.log(`Bundled book ${bundlePath} (${(html.length / 1024).toFixed(1)} KB, ${orderedDocs.length} chapter(s), ${Object.keys(bundledDemos).length} demo(s), preload=${preloadK})`);
      for (const w of allWarnings) console.warn(`  [WARN] ${w}`);
    }
    if (strict && allWarnings.length > 0) {
      throw new Error(`Strict quality gate failed with ${allWarnings.length} warning(s):\n${allWarnings.map(w => `  - ${w}`).join('\n')}`);
    }
    return { rootDir, docs: orderedDocs, demos: demoNodes, multiPage: true, manifest, bundleMode, bundlePath, preloadK, uiSpecPath: resolvedUiSpecPath, warnings: allWarnings };
  }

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

  const allWarnings = [];
  for (const doc of docs) {
    const isIndexPage = Boolean(indexDoc && doc.relKey === indexDoc.relKey);
    const html = renderHtmlPage(doc, { multiPage, isIndexPage, uiSpec });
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

  if (strict) {
    const verifyTarget = isDirMode ? rootDir : docs[0].htmlPath;
    const vRep = verifyBook(verifyTarget, { uiSpec });
    for (const e of vRep.errors) allWarnings.push(`[verify:${e.code}] ${e.message}`);
  }

  if (strict && allWarnings.length > 0) {
    throw new Error(`Strict quality gate failed with ${allWarnings.length} warning(s):\n${allWarnings.map(w => `  - ${w}`).join('\n')}`);
  }

  return { rootDir, docs, demos: demoNodes, multiPage, manifest, uiSpecPath: resolvedUiSpecPath, warnings: allWarnings };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  let explicitLang = null;
  let strict = false;
  let pedagogy = false;
  let bundle = null;
  let preload = 1;
  let uiSpecPath = null;
  const positional = [];
  try {
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === '--lang' && args[i + 1]) {
        explicitLang = args[++i];
      } else if (arg.startsWith('--lang=')) {
        explicitLang = arg.slice('--lang='.length);
      } else if (arg === '--ui-spec' && args[i + 1]) {
        uiSpecPath = args[++i];
      } else if (arg.startsWith('--ui-spec=')) {
        uiSpecPath = arg.slice('--ui-spec='.length);
      } else if (arg === '--strict') {
        strict = true;
      } else if (arg === '--pedagogy') {
        pedagogy = true;
      } else if (arg === '--bundle') {
        bundle = true;
      } else if (arg.startsWith('--bundle=')) {
        bundle = arg.slice('--bundle='.length);
      } else if (arg === '--preload') {
        if (i + 1 >= args.length) throw new Error('Missing value for --preload');
        preload = args[++i];
      } else if (arg.startsWith('--preload=')) {
        preload = arg.slice('--preload='.length);
      } else if (/^--(?:repo|sync-refs|changed|git-diff)(?:=|$)/.test(arg)) {
        const flagName = arg.split('=')[0];
        throw removedSyncOptionError(flagName);
      } else if (arg.startsWith('--')) {
        throw new Error(`Unknown option: ${arg}`);
      } else {
        positional.push(arg);
      }
    }
    if (!positional[0]) {
      console.error('Usage: node tools/render/md-to-html.mjs <input.md | docs-dir> [output.html] [--lang en|ko] [--strict] [--pedagogy] [--bundle[=page|book]] [--preload <k>] [--ui-spec <path>]');
      process.exit(1);
    }
    renderTarget(positional[0], positional[1] || null, { lang: explicitLang, strict, pedagogy, bundle, preload, uiSpecPath });
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
