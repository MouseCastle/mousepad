import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { formatLangLabel, highlightLine } from '../tools/render/highlight.mjs';
import { renderTex } from '../tools/render/tex-math.mjs';
import { renderTarget } from '../tools/render/md-to-html.mjs';
import { SvgCanvas, PALETTE } from '../tools/visual/svg-primitives.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function withTempDir(prefix, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function checkInlineScripts(html) {
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
  for (const m of scripts) {
    const code = m[1].trim();
    if (code) new vm.Script(code);
  }
  return scripts.length;
}

describe('Syntax highlighting & offline TeX math', () => {
  it('highlights Rust lifetimes, char literals, attributes, macros, and primitive types cleanly', () => {
    const attr = highlightLine('#[derive(Debug)]', 'rust');
    assert.match(attr, /class="tok-dec">#\[derive\(Debug\)\]/);

    const sig = highlightLine("fn longer<'a>(x: &'a str, ch: char, n: usize) -> &'a str {", 'rust');
    assert.equal((sig.match(/class="tok-dec">'a<\/span>/g) || []).length, 3);
    assert.match(sig, /class="tok-ty">str<\/span>/);
    assert.match(sig, /class="tok-ty">usize<\/span>/);

    const body = highlightLine("let sep = '\\n'; println!(\"{sep}\", 0usize);", 'rust');
    assert.match(body, /class="tok-str">'\\n'<\/span>/);
    assert.match(body, /class="tok-fn">println!<\/span>/);
    assert.match(body, /class="tok-num">0usize<\/span>/);

    assert.equal(formatLangLabel('rs'), 'Rust');
    assert.equal(formatLangLabel('py'), 'Python');
  });

  it('renders inline and display TeX formulas offline', () => {
    const inline = renderTex('P(A \\mid B) = \\frac{2}{3}', false);
    assert.match(inline, /class="math-inline"/);
    assert.match(inline, /class="m-frac"/);

    const display = renderTex('M(q)\\ddot{q} + c(q, \\dot{q}) = \\tau', true);
    assert.match(display, /class="math-block"/);
    assert.match(display, /τ/);
  });
});

describe('Markdown -> Offline HTML single-doc rendering', () => {
  it('renders code copy headers, Copy MD, typed function cards, math-safe tables, prompt cards, and strips numbered glossary', () => {
    withTempDir('mousepad-single-', dir => {
      const mdPath = path.join(dir, 'overview.md');
      fs.writeFileSync(mdPath, `# Sample Engineering Guide

- **Purpose**: Verify every mousepad HTML feature in one clean test.

> **관전 포인트**: Math inside tables like $P(C_2 | H_3)$ must not split columns.

| Condition | Formula |
| :--- | :--- |
| Case A | $P(C_2 | H_3) = 1$ |

See [Ownership](#term-own).

- **\`pkg.run(int a, int b, int c = 3)\`** *(\`-> Result\`)* — Multi-arg typed function card.

\`\`\`rust
fn main() { println!("hi"); }
\`\`\`

## Next Steps

| Topic | Scope | Prompt |
| :--- | :--- | :--- |
| **Deep Dive** | Internals | "Write concepts/deep.md" |

---

## 8. 용어 정리

- <a id="term-own"></a>**Ownership**: Single owner per resource.
`, 'utf8');

      const res = renderTarget(mdPath, null, { quiet: true });
      assert.equal(res.multiPage, false);

      const html = fs.readFileSync(path.join(dir, 'overview.html'), 'utf8');
      const mainHtml = html.slice(html.indexOf('<main'), html.indexOf('</main>'));

      assert.ok(checkInlineScripts(html) >= 2);
      assert.equal(html.includes('nav.js"></script>'), false);
      assert.match(mainHtml, /callout is-tip/);
      assert.match(mainHtml, /<td><span class="math-inline">/);
      assert.match(mainHtml, /data-term="term-own"/);
      assert.match(mainHtml, /class="param-ret-prefix"/);
      assert.match(mainHtml, /\+1개 인자/);
      assert.match(mainHtml, /class="code-card"/);
      assert.match(mainHtml, /class="code-copy-btn"/);
      assert.match(mainHtml, /class="prompt-card"/);
      assert.match(html, /id="copyMdBtn"/);
      assert.equal(/&lt;\/?a\b/i.test(mainHtml), false);
      assert.equal(/8\.\s*용어 정리/.test(mainHtml), false);
    });
  });
});

describe('Incremental book chain (multi-page nav.js + llms.txt + doc kinds)', () => {
  it('builds a 6-level book tree, assigns chapter numbers & doc kinds, and emits valid nav.js + llms.txt', () => {
    withTempDir('mousepad-book-', dir => {
      fs.mkdirSync(path.join(dir, 'concepts'), { recursive: true });
      fs.mkdirSync(path.join(dir, 'guide'), { recursive: true });

      fs.writeFileSync(path.join(dir, 'overview.md'), '# Root Book\n\n- **Purpose**: Starting root guide.\n\n## Intro\nHello.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'guide', 'recipe-app.md'), '# App Recipe\n\n- **Parent**: [Root Book](../overview.md)\n- **Intent**: Build a minimal service.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'concepts', 'l2.md'), '# Level 2\n\n- **Parent**: [Root Book](../overview.md)\n- **Intent**: Dive into level 2.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'concepts', 'l3.md'), '# Level 3\n\n- **Parent**: [Level 2](./l2.md)\n- **Intent**: Dive into level 3.\n- **Kind**: analysis\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'concepts', 'l4.md'), '# Level 4\n\n- **Parent**: [Level 3](./l3.md)\n- **Intent**: Dive into level 4.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'concepts', 'l5.md'), '# Level 5\n\n- **Parent**: [Level 4](./l4.md)\n- **Intent**: Dive into level 5.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'concepts', 'l6.md'), '# Level 6\n\n- **Parent**: [Level 5](./l5.md)\n- **Intent**: Dive into level 6.\n', 'utf8');

      const res = renderTarget(dir, null, { quiet: true });
      assert.equal(res.multiPage, true);
      assert.equal(res.manifest.nodes.length, 7);
      assert.equal(res.manifest.maxDepth, 5);

      const byId = new Map(res.manifest.nodes.map(n => [n.id, n]));
      assert.equal(byId.get('overview.html').kind, 'overview');
      assert.equal(byId.get('guide/recipe-app.html').kind, 'recipe');
      assert.equal(byId.get('concepts/l2.html').kind, 'concept');
      assert.equal(byId.get('concepts/l3.html').kind, 'analysis');
      assert.equal(byId.get('concepts/l6.html').depth, 5);

      const navJs = fs.readFileSync(path.join(dir, 'nav.js'), 'utf8');
      new vm.Script(navJs);
      const navCtx = { window: {}, document: undefined };
      vm.runInNewContext(navJs, navCtx);
      assert.equal(navCtx.window.__MOUSEPAD_NAV__.nodes.length, 7);

      const llmsTxt = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      assert.match(llmsTxt, /# Root Book/);
      assert.match(llmsTxt, /\[레시피\] \[App Recipe\]\(\.\/guide\/recipe-app\.md\)/);
      assert.match(llmsTxt, /\[분석\] \[Level 3\]\(\.\/concepts\/l3\.md\)/);
    });
  });
});

describe('SVG primitives & layout linter', () => {
  it('renders clean non-box primitives with zero warnings and flags border/overlap violations', () => {
    const clean = new SvgCanvas(800, 320, 'clean_test');
    clean.scatterZone(240, 170, 120, 60, 'Zone A', { fill: PALETTE.blueFill, edge: 'none', labelPos: 'above' });
    clean.dataPoint(240, 170, 'Point A', { r: 8, fill: PALETTE.blue, labelPos: 'r' });
    clean.smoothCurve([[460, 240], [580, 140], [700, 200]], { color: PALETTE.teal, areaFill: PALETTE.tealFill, areaBaseY: 260 });
    const ok = clean.render();
    assert.equal(ok.warnings.length, 0, `Expected 0 warnings, got: ${ok.warnings.join('; ')}`);

    const bad = new SvgCanvas(400, 200, 'bad_test');
    bad.text(10, 10, 'Overlap A', { size: 12 });
    bad.text(12, 11, 'Overlap B', { size: 12 });
    bad.ellipse(240, 100, 60, 40, { fill: PALETTE.orangeFill, edge: PALETTE.orangeEdge });
    bad.text(280, 96, 'Crossing ellipse edge', { size: 12 });
    const flagged = bad.render();
    assert.ok(flagged.warnings.some(w => /overlap/i.test(w)), 'Should detect text overlap');
    assert.ok(flagged.warnings.some(w => /ellipse/i.test(w)), 'Should detect stroked ellipse border crossing');
  });
});

describe('SSOT Exporters (Skill, Antigravity Plugin, Claude Plugin)', () => {
  it('exports all 3 bundles with zero link, SSOT, or syntax errors', () => {
    withTempDir('mousepad-export-', dir => {
      const skillOut = path.join(dir, 'skill');
      const agyOut = path.join(dir, 'plugin-agy');
      const claudeOut = path.join(dir, 'plugin-claude');

      const s1 = execFileSync(process.execPath, [path.join(REPO_ROOT, 'export', 'export-skill.mjs'), '--out', skillOut, '--force'], { encoding: 'utf8' });
      assert.match(s1, /Integrity check: PASS/);

      const s2 = execFileSync(process.execPath, [path.join(REPO_ROOT, 'export', 'export-plugin.mjs'), '--target', 'antigravity', '--out', agyOut, '--force'], { encoding: 'utf8' });
      assert.match(s2, /Integrity check: PASS/);

      const s3 = execFileSync(process.execPath, [path.join(REPO_ROOT, 'export', 'export-plugin.mjs'), '--target', 'claude', '--out', claudeOut, '--force'], { encoding: 'utf8' });
      assert.match(s3, /Integrity check: PASS/);
    });
  });
});
