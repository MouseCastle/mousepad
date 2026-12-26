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
    assert.equal(formatLangLabel('gdscript'), 'GDScript');

    const gd = highlightLine('@export var speed: float = 240.0 # px/s', 'gdscript');
    assert.match(gd, /class="tok-dec">@export<\/span>/);
    assert.match(gd, /class="tok-kw">var<\/span>/);
    assert.match(gd, /class="tok-ty">float<\/span>/);
    assert.match(gd, /class="tok-cmt"># px\/s<\/span>/);
  });

  it('renders inline and display TeX formulas offline with binary operator spacing and SVG radical', () => {
    const inline = renderTex('P(A \\mid B) = \\frac{2}{3}', false);
    assert.match(inline, /class="math-inline"/);
    assert.match(inline, /class="m-frac"/);

    const display = renderTex('M(q)\\ddot{q} + c(q, \\dot{q}) = \\tau', true);
    assert.match(display, /class="math-block"/);
    assert.match(display, /τ/);

    const kv = renderTex('2 \\times L \\times n_{kv} \\le t \\in S \\to \\sqrt{d_k}', false);
    assert.match(kv, /<span class="m-bin">×<\/span>/);
    assert.match(kv, /<span class="m-bin">≤<\/span>/);
    assert.match(kv, /<span class="m-bin">∈<\/span>/);
    assert.match(kv, /<span class="m-bin">→<\/span>/);
    assert.match(kv, /<svg class="m-rad-svg"/);
    assert.match(kv, /<span class="m-sqrt"><var>d<\/var><sub><var>k<\/var><\/sub><\/span>/);
  });
});

describe('Markdown -> Offline HTML single-doc rendering', () => {
  it('renders Korean docs with Korean UI chrome, code copy headers, Copy MD, typed function cards, math-safe tables, prompt cards, and strips numbered glossary', () => {
    withTempDir('mousepad-single-ko-', dir => {
      const mdPath = path.join(dir, 'overview.md');
      fs.writeFileSync(mdPath, `# 실전 엔지니어링 가이드

- **문서 목적**: 모든 핵심 HTML 렌더링 기능을 한 번에 검증하는 한국어 문서입니다.

> **관전 포인트**: 표 안의 수식 $P(C_2 | H_3)$ 는 열을 쪼개지 않아야 합니다.

| 조건 | 수식 |
| :--- | :--- |
| 사례 A | $P(C_2 | H_3) = 1$ |

[소유권](#term-own)을 참고하세요.

- **\`pkg.run(int a, int b, int c = 3)\`** *(\`-> Result\`)* — 다인자 타입 함수 카드입니다.

\`\`\`rust
fn main() { println!("hi"); }
\`\`\`

## 다음 단계

| 주제 | 범위 | 프롬프트 |
| :--- | :--- | :--- |
| **내부 원리** | 심화 분석 | "concepts/deep.md 를 작성해 줘" |

---

## 8. 용어 정리

- <a id="term-own"></a>**소유권**: 자원당 단일 소유자를 보장하는 규칙입니다.
`, 'utf8');

      const res = renderTarget(mdPath, null, { quiet: true });
      assert.equal(res.multiPage, false);
      assert.equal(res.docs[0].lang, 'ko');

      const html = fs.readFileSync(path.join(dir, 'overview.html'), 'utf8');
      const mainHtml = html.slice(html.indexOf('<main'), html.indexOf('</main>'));

      assert.ok(checkInlineScripts(html) >= 2);
      assert.match(html, /<html lang="ko"/);
      assert.match(html, /이 문서 목차/);
      assert.match(html, /원문 MD 복사/);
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

  it('auto-detects English docs and renders 100% English UI chrome with zero Korean leakage', () => {
    withTempDir('mousepad-single-en-', dir => {
      const mdPath = path.join(dir, 'overview.md');
      fs.writeFileSync(mdPath, `# Godot Engine Architecture Guide

- **Purpose**: Understand Godot's Scene Tree and Signals for practical game development.

> **Key**: Keep dependencies flowing downward and events flowing upward.

See [Scene Tree](#term-tree).

- **\`move_and_slide(Vector2 vel, Vector2 up, bool stop_on_slope = true)\`** *(\`-> bool\`)* — Slides a kinematic body along collisions.

\`\`\`gdscript
extends CharacterBody2D
@export var speed: float = 240.0
\`\`\`

<details>
<summary>Internal dispatch details</summary>
Physics runs on a fixed timestep.
</details>

## Next Steps

| Topic | Scope | Prompt |
| :--- | :--- | :--- |
| **Signals** | Architecture | "Write concepts/signals.md" |

---

## Glossary

- <a id="term-tree"></a>**Scene Tree**: The active hierarchy of nodes running inside the main loop.
`, 'utf8');

      const res = renderTarget(mdPath, null, { quiet: true });
      assert.equal(res.docs[0].lang, 'en');

      const html = fs.readFileSync(path.join(dir, 'overview.html'), 'utf8');
      assert.ok(checkInlineScripts(html) >= 2);
      assert.match(html, /<html lang="en"/);
      assert.match(html, /On This Page/);
      assert.match(html, /Copy Markdown/);
      assert.match(html, /Print \/ PDF/);
      assert.match(html, /Copy Prompt/);
      assert.match(html, /\+1 more/);
      assert.match(html, /<h2>Glossary<\/h2>/);
      assert.equal(/[\uAC00-\uD7A3]/.test(html), false, 'English rendered HTML must contain zero Korean UI characters');
    });
  });
});

describe('Incremental book chain (multi-page nav.js + llms.txt + doc kinds)', () => {
  it('builds a 6-level English book tree with English nav UI and llms.txt kinds', () => {
    withTempDir('mousepad-book-en-', dir => {
      fs.mkdirSync(path.join(dir, 'concepts'), { recursive: true });
      fs.mkdirSync(path.join(dir, 'guide'), { recursive: true });

      fs.writeFileSync(path.join(dir, 'overview.md'), '# Root Book\n\n- **Purpose**: Starting root guide for systems architecture.\n\n## Intro\nHello world in English.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'guide', 'recipe-app.md'), '# App Recipe\n\n- **Parent**: [Root Book](../overview.md)\n- **Intent**: Build a minimal service step by step.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'concepts', 'l2.md'), '# Level 2\n\n- **Parent**: [Root Book](../overview.md)\n- **Intent**: Dive into level 2 internals.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'concepts', 'l3.md'), '# Level 3\n\n- **Parent**: [Level 2](./l2.md)\n- **Intent**: Analyze level 3 trade-offs.\n- **Kind**: analysis\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'concepts', 'l4.md'), '# Level 4\n\n- **Parent**: [Level 3](./l3.md)\n- **Intent**: Dive into level 4.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'concepts', 'l5.md'), '# Level 5\n\n- **Parent**: [Level 4](./l4.md)\n- **Intent**: Dive into level 5.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'concepts', 'l6.md'), '# Level 6\n\n- **Parent**: [Level 5](./l5.md)\n- **Intent**: Dive into level 6.\n', 'utf8');

      const res = renderTarget(dir, null, { quiet: true });
      assert.equal(res.multiPage, true);
      assert.equal(res.manifest.lang, 'en');
      assert.equal(res.manifest.nodes.length, 7);
      assert.equal(res.manifest.maxDepth, 5);

      const byId = new Map(res.manifest.nodes.map(n => [n.id, n]));
      assert.equal(byId.get('overview.html').kind, 'overview');
      assert.equal(byId.get('overview.html').kindLabel, 'Overview');
      assert.equal(byId.get('guide/recipe-app.html').kind, 'recipe');
      assert.equal(byId.get('guide/recipe-app.html').kindLabel, 'Recipe');
      assert.equal(byId.get('concepts/l2.html').kind, 'concept');
      assert.equal(byId.get('concepts/l3.html').kind, 'analysis');
      assert.equal(byId.get('concepts/l3.html').kindLabel, 'Analysis');
      assert.equal(byId.get('concepts/l6.html').depth, 5);

      const navJs = fs.readFileSync(path.join(dir, 'nav.js'), 'utf8');
      new vm.Script(navJs);
      const navCtx = { window: {}, document: undefined };
      vm.runInNewContext(navJs, navCtx);
      assert.equal(navCtx.window.__MOUSEPAD_NAV__.nodes.length, 7);
      assert.equal(navCtx.window.__MOUSEPAD_NAV__.ui.bookNavBtn, 'Book Tree');

      const llmsTxt = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      assert.match(llmsTxt, /# Root Book/);
      assert.match(llmsTxt, /\[Recipe\] \[App Recipe\]\(\.\/guide\/recipe-app\.md\)/);
      assert.match(llmsTxt, /\[Analysis\] \[Level 3\]\(\.\/concepts\/l3\.md\)/);
    });
  });

  it('preserves Korean doc kinds and Korean nav UI for Korean multi-page books', () => {
    withTempDir('mousepad-book-ko-', dir => {
      fs.mkdirSync(path.join(dir, 'guide'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'overview.md'), '# 루트 서적\n\n- **문서 목적**: 한국어 증분 서적 시작 문서입니다.\n\n## 개요\n본문입니다.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'guide', 'recipe-app.md'), '# 실전 레시피\n\n- **상위 문서**: [루트 서적](../overview.md)\n- **탐구 의도**: 실전 적용 절차를 정리합니다.\n', 'utf8');

      const res = renderTarget(dir, null, { quiet: true });
      assert.equal(res.manifest.lang, 'ko');
      assert.equal(res.manifest.ui.bookNavBtn, '서적 탐색');
      const llmsTxt = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      assert.match(llmsTxt, /\[개요\] \[루트 서적\]\(\.\/overview\.md\)/);
      assert.match(llmsTxt, /\[레시피\] \[실전 레시피\]\(\.\/guide\/recipe-app\.md\)/);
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
    assert.match(ok.svg, /fill="var\(--bg, #FFFFFF\)"/, 'SVG background should use CSS var with light fallback');
    assert.match(ok.svg, /var\(--blue, #0B6E99\)/, 'SVG palette colors should emit CSS vars with light fallback');
  });

  it('detects arrow and callout leader segments crossing unrelated text without false-positiving own labels', () => {
    const clean = new SvgCanvas(600, 240, 'seg_clean');
    clean.arrow([[40, 120], [260, 120]], { label: 'Flow label', lside: 'above' });
    clean.calloutNote(340, 40, 300, 120, 'Clean note');
    const cRes = clean.render();
    assert.equal(cRes.warnings.length, 0, `Own arrow/callout labels must not trigger warnings: ${cRes.warnings.join('; ')}`);

    const bad = new SvgCanvas(600, 240, 'seg_bad');
    bad.text(120, 112, 'Innocent bystander', { size: 12 });
    bad.arrow([[40, 120], [320, 120]]);
    bad.text(420, 92, 'Blocked note target', { size: 12 });
    bad.calloutNote(520, 30, 380, 140, 'Far callout');
    const bRes = bad.render();
    assert.ok(bRes.warnings.some(w => /arrow line crosses text: "Innocent bystander"/.test(w)), `Expected arrow-text warning, got: ${bRes.warnings.join('; ')}`);
    assert.ok(bRes.warnings.some(w => /leader line crosses text: "Blocked note target"/.test(w)), `Expected leader-text warning, got: ${bRes.warnings.join('; ')}`);

    // Also catches line() and diagonal polyline() (e.g. Roofline slope) crossing text
    const roofBad = new SvgCanvas(500, 220, 'roof_bad');
    roofBad.text(180, 96, 'Roofline label', { size: 12 });
    roofBad.polyline([[40, 180], [220, 90], [440, 90]]);
    roofBad.text(320, 142, 'Axis note', { size: 12 });
    roofBad.line(260, 150, 420, 150);
    const rRes = roofBad.render();
    assert.ok(rRes.warnings.some(w => /polyline line crosses text: "Roofline label"/.test(w)), `Expected polyline-text warning, got: ${rRes.warnings.join('; ')}`);
    assert.ok(rRes.warnings.some(w => /line crosses text: "Axis note"/.test(w)), `Expected line-text warning, got: ${rRes.warnings.join('; ')}`);
  });

  it('renders architecture primitives (stageFrame, tensorSlab, tensorGrid, opNode, curvedFlow, flowPulse) with 0 warnings', () => {
    const c = new SvgCanvas(860, 320, 'arch_primitives');
    c.stageFrame(24, 34, 812, 252, 'Attention Block');
    const emb = c.tensorSlab(56, 86, 54, 150, { label: 'X', sublabel: '[T, d]' });
    const qkv = c.tensorSlab(168, 66, 62, 190, { segments: ['Q', 'K', 'V'], sublabel: '[T, 3d_k]' });
    c.projectionRibbon(emb.r, emb.t, emb.b, qkv.l, qkv.t, qkv.b);
    const mat = c.tensorGrid(310, 88, 4, 4, {
      cell: 28,
      causalMask: true,
      intensities: [[0.9, 0, 0, 0], [0.4, 0.8, 0, 0], [0.2, 0.3, 0.7, 0], [0.1, 0.2, 0.4, 0.9]],
      title: 'QK^T / sqrt(d)'
    });
    const soft = c.opNode(486, 144, 'σ', { label: 'Softmax' });
    const add = c.opNode(640, 144, '+', { label: 'Residual' });
    const f1 = c.curvedFlow([qkv.pt('r', 0.5), mat.pt('l', 0.5)], { mode: 'smooth', color: PALETTE.blue });
    c.curvedFlow([mat.pt('r', 0.5), soft.pt('l', 0.5)], { mode: 'smooth' });
    c.curvedFlow([soft.pt('r', 0.5), add.pt('l', 0.5)], { mode: 'smooth' });
    c.curvedFlow([emb.pt('t', 0.5), [emb.cx, 54], [add.cx, 54], add.pt('t', 0.5)], { mode: 'ortho', dash: true, label: 'skip', lside: 'above' });
    c.flowPulse(f1.d, { dur: 2.0, begin: 0.6, color: PALETTE.orange });

    const { svg, warnings } = c.render();
    assert.equal(warnings.length, 0, `Expected 0 warnings on architecture diagram, got: ${warnings.join('; ')}`);
    assert.match(svg, /Attention Block/);
    assert.match(svg, /-∞/);
    assert.match(svg, /visibility="hidden"/, 'flowPulse with begin > 0 must start hidden to avoid (0,0) ghost dot');
    assert.match(svg, /<set attributeName="visibility" to="visible" begin="0\.6s"\/>/);
    assert.match(svg, /<animateMotion /);
    assert.match(svg, /<pattern id="mp-arch_primitives-hatch-/, 'Causal mask should lazily emit scoped diagonal hatch pattern');
  });

  it('renders timelineTrack, braceSpan, dotGridBg, and focusGroup Live SVG with 0 warnings and clean HTML runtime', () => {
    const c = new SvgCanvas(820, 260, 'live_timeline');
    c.dotGridBg(12, 12, 796, 236);
    c.focusGroup('step-cap', { step: 1, label: '1. Capture', tip: 'T1 waits on FramePool backpressure.' }, () => {
      const tl = c.timelineTrack(24, 30, 760, [
        { label: 'T1 · Capture', events: [{ start: 0, end: 18, label: 'copy' }, { start: 18, end: 50, label: 'wait', kind: 'stall' }] },
        { label: 'T2 · Calib', events: [{ start: 18, end: 52, label: 'AVX2 8/8', kind: 'warn' }] }
      ], { total: 60, unit: 'us', syncs: [{ from: 0, to: 1, t: 18 }] });
      c.focusGroup('step-save', { step: 2, label: '2. Savings', tip: 'Stall window shows unused T1 headroom.' }, () => {
        c.braceSpan(tl.mapX(18), tl.box.b + 10, tl.mapX(50), tl.box.b + 10, '32 us slack', { side: 'below', style: 'curly' });
        c.braceSpan(tl.mapX(0), tl.box.b + 46, tl.mapX(52), tl.box.b + 46, '52 us wall', { side: 'below', style: 'dim' });
      });
    });
    const { svg, warnings } = c.render();
    assert.equal(warnings.length, 0, `Expected 0 warnings on timeline+brace+focus, got: ${warnings.join('; ')}`);
    assert.match(svg, /id="mp-live_timeline-dotgrid-/);
    assert.match(svg, /id="mp-live_timeline-hatch-/);
    assert.match(svg, /data-focus-step="1"/);
    assert.match(svg, /data-focus-tip="T1 waits on FramePool backpressure\."/);
    // Edge ticks must align flush to plotX (24 + 112 = 136.0) and plotX + plotW (784.0)
    assert.match(svg, /<text x="136\.0"[^>]*text-anchor="start"[^>]*>(?:<tspan[^>]*>)?0(?:<\/tspan>)?<\/text>/);
    assert.match(svg, /<text x="784\.0"[^>]*text-anchor="end"[^>]*>(?:<tspan[^>]*>)?60 us(?:<\/tspan>)?<\/text>/);

    withTempDir('mousepad-live-svg-', dir => {
      fs.mkdirSync(path.join(dir, 'figs'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'figs', 'tl.svg'), svg, 'utf8');
      const mdPath = path.join(dir, 'overview.md');
      fs.writeFileSync(mdPath, '# Live SVG Test\n\n> **Watch Point**: Click steps 1 and 2.\n\n![Pipeline timeline](./figs/tl.svg)\n', 'utf8');
      const res = renderTarget(mdPath, null, { quiet: true, strict: true });
      assert.equal(res.warnings.length, 0);
      const html = fs.readFileSync(path.join(dir, 'overview.html'), 'utf8');
      assert.ok(checkInlineScripts(html) >= 2);
      assert.match(html, /stage-focus-steps/);
      assert.match(html, /\.stage-bar\s*\{[^}]*flex-wrap:\s*wrap/);
      assert.match(html, /\.stage-tools\s*\{[^}]*flex-wrap:\s*wrap/);
      assert.match(html, /\.math-inline var,\s*\.math-block var\s*\{[^}]*padding-right:\s*0\.08em/);
      assert.match(html, /data-focus-step="2"/);
      assert.equal(/[\uAC00-\uD7A3]/.test(html), false, 'English HTML with Live SVG must contain zero Korean characters');
    });
  });

  it('renders memoryStrip (offsets, hatched padding, cache-line boundary, pointer arc) and log-log axisFrame with 0 warnings', () => {
    const mc = new SvgCanvas(780, 180, 'mem_strip');
    const ms = mc.memoryStrip(24, 34, 732, 46, [
      { label: 'head', bytes: 4, sub: 'atomic' },
      { label: 'pad', bytes: 60, pad: true },
      { label: 'tail', bytes: 4, sub: 'atomic', fill: PALETTE.tealFill, edge: PALETTE.tealEdge, color: PALETTE.teal },
      { label: 'buf[]', bytes: 60, fill: PALETTE.plumFill, edge: PALETTE.plumEdge, color: PALETTE.plum }
    ], { lineSize: 64, pointers: [{ from: 0, to: 3, label: 'writes', side: 'below', arcH: 34 }] });
    assert.equal(ms.fields.length, 4);
    assert.equal(ms.fields[2].startByte, 64);
    const mRes = mc.render();
    assert.equal(mRes.warnings.length, 0, `Expected 0 warnings on memoryStrip, got: ${mRes.warnings.join('; ')}`);
    assert.match(mRes.svg, /64B/);
    assert.match(mRes.svg, /id="mp-mem_strip-hatch-/);

    // Multi-pointer dispersion, tangent arrowheads, true Bezier apex labels, and tracked cache-line boundary labels
    const paged = new SvgCanvas(780, 210, 'mem_paged');
    paged.memoryStrip(24, 34, 732, 46, [
      { label: 'Block Table', bytes: 32, sub: 'ptr map' },
      { label: 'Phys #0', bytes: 32, sub: '32B' },
      { label: 'Phys #1', bytes: 32, sub: '32B' },
      { label: 'Phys #2', bytes: 32, sub: '32B' }
    ], {
      pointers: [
        { from: 0, to: 1, label: 'A[0]', side: 'below', arcH: 26, color: PALETTE.blue },
        { from: 0, to: 3, label: 'A[1]', side: 'below', arcH: 60, color: PALETTE.plum }
      ]
    });
    const pRes = paged.render();
    assert.equal(pRes.warnings.length, 0, `Expected 0 warnings on multi-pointer memoryStrip, got: ${pRes.warnings.join('; ')}`);
    const pathMatches = [...pRes.svg.matchAll(/<path d="M ([\d.]+),80\.0 Q ([\d.]+),([\d.]+) ([\d.]+),([\d.]+)"/g)];
    assert.equal(pathMatches.length, 2);
    const sx0 = Number(pathMatches[0][1]);
    const sx1 = Number(pathMatches[1][1]);
    assert.notEqual(sx0, sx1, 'Multiple pointers leaving the same block must disperse start X');
    assert.ok(sx1 < sx0, 'Farther right-going pointer A[1] must start left of nearer A[0] to avoid crossing');
    // Arrowhead polygons must be tangent-rotated (two base corners have distinct Y coordinates)
    const polyMatches = [...pRes.svg.matchAll(/<polygon points="[\d.]+,[\d.]+ [\d.]+,([\d.]+) [\d.]+,([\d.]+)"/g)];
    assert.equal(polyMatches.length, 2);
    assert.notEqual(polyMatches[0][1], polyMatches[0][2], 'Arrowhead base must rotate with curve tangent');
    // A[1] label must sit near true Bezier apex (80 + 0.5*60 + 5 = 115 -> baseline ~123.6), NOT control point cy (140)
    const a1Text = pRes.svg.match(/<text x="[\d.]+" y="([\d.]+)"[^>]*>A\[1\]<\/text>/);
    assert.ok(a1Text && Number(a1Text[1]) < 130, `Expected A[1] label near apex (~123.6), got y=${a1Text?.[1]}`);

    // Sector boundary label must be tracked by layout linter
    const clash = new SvgCanvas(780, 180, 'mem_clash');
    clash.memoryStrip(24, 34, 732, 46, [
      { label: 'A', bytes: 64 },
      { label: 'B', bytes: 64 }
    ], { lineSize: 64 });
    clash.ctext(24 + 732 / 2, 90, 'Overlaps 64B', { size: 11 });
    assert.ok(clash.render().warnings.some(w => /overlap/i.test(w)), 'Sector boundary label 64B must be tracked by overlap linter');

    const ac = new SvgCanvas(760, 320, 'roofline_ax');
    const ax = ac.axisFrame(24, 18, 700, 280, {
      xDomain: [0.25, 64], yDomain: [1, 1000], logX: true, logY: true,
      xTicks: [0.25, 1, 4, 16, 64], yTicks: [1, 10, 100, 1000],
      xLabel: 'Arithmetic Intensity', xUnit: 'FLOP/B',
      yLabel: 'Throughput', yUnit: 'GFLOP/s',
      hLines: [{ value: 500, label: 'Peak 500 GFLOP/s' }],
      vLines: [{ value: 10, label: 'Ridge' }]
    });
    const [p1x, p1y] = ax.map(0.25, 12);
    const [p2x, p2y] = ax.map(10, 500);
    const [p3x, p3y] = ax.map(64, 500);
    assert.ok(p1x < p2x && p2x < p3x && p1y > p2y && Math.abs(p2y - p3y) < 0.5);
    ac.polyline([[p1x, p1y], [p2x, p2y], [p3x, p3y]], { color: PALETTE.navy, w: 2.2 });
    ac.dataPoint(ax.mapX(0.5), ax.mapY(20), 'CalibOnly', { r: 7, fill: PALETTE.blue, labelPos: 'br' });
    const aRes = ac.render();
    assert.equal(aRes.warnings.length, 0, `Expected 0 warnings on log-log axisFrame, got: ${aRes.warnings.join('; ')}`);
    assert.match(aRes.svg, /Arithmetic Intensity \(FLOP\/B\)/);
  });

  it('renders treeDiagram (top-down & left-right auto-layout with highlighted critical path) with 0 warnings', () => {
    const tree = {
      label: 'cli.mjs', sub: 'entry', highlight: true,
      children: [
        {
          label: 'adapters/', highlight: true,
          children: [
            { label: 'msvc.mjs', highlight: true },
            { label: 'clang.mjs' },
            { label: 'gcc.mjs' }
          ]
        },
        {
          label: 'analyzer/',
          children: [
            { label: 'roofline.mjs' },
            { label: 'critical-path.mjs' }
          ]
        }
      ]
    };

    const td = new SvgCanvas(760, 260, 'tree_td');
    const tdRes = td.treeDiagram(24, 24, 712, 212, tree, { direction: 'td' });
    assert.equal(tdRes.nodes.length, 8);
    const tdOut = td.render();
    assert.equal(tdOut.warnings.length, 0, `Expected 0 warnings on TD treeDiagram, got: ${tdOut.warnings.join('; ')}`);
    assert.match(tdOut.svg, /cli\.mjs/);
    assert.match(tdOut.svg, /msvc\.mjs/);

    const lr = new SvgCanvas(760, 300, 'tree_lr');
    const lrRes = lr.treeDiagram(24, 24, 712, 252, tree, { direction: 'lr' });
    assert.equal(lrRes.nodes.length, 8);
    const lrOut = lr.render();
    assert.equal(lrOut.warnings.length, 0, `Expected 0 warnings on LR treeDiagram, got: ${lrOut.warnings.join('; ')}`);
  });

  it('schedules causal Fork/Join SMIL flowWave with strict monotonic keyTimes, deduped pings, focusGroup steps, and DAG lint', () => {
    const c = new SvgCanvas(820, 280, 'wave_dag');
    const mulNode = c.opNode(460, 150, '×');
    const addNode = c.opNode(640, 150, '+');
    const fIn = c.curvedFlow([[40, 150], [120, 150]]);
    const fRes1 = c.curvedFlow([[120, 150], [160, 60], [600, 60], [640, 134]], { mode: 'ortho', dash: true });
    const fQkv = c.curvedFlow([[120, 150], [210, 150]]);
    const fQ = c.curvedFlow([[210, 150], [320, 110]]);
    const fK = c.curvedFlow([[210, 150], [320, 150]]);
    const fV = c.curvedFlow([[210, 150], [444, 150]]);
    const fAttn = c.curvedFlow([[320, 130], [444, 150]]);
    const fOut = c.curvedFlow([[476, 150], [624, 150]]);

    // Intentionally pass out-of-order edges & duplicate ping on res1 + out to test topo sort + dedupe + Box ping
    const sched = c.flowWave([
      { id: 'out',  d: fOut,      color: PALETTE.teal, after: ['attn', 'v'], join: 'add1', ping: addNode, step: 2 },
      { id: 'res1', d: fRes1.d,   color: PALETTE.blue, after: ['in'],        join: 'add1', ping: [addNode.cx, addNode.cy], step: 2 },
      { id: 'attn', d: fAttn.d,   color: PALETTE.teal, after: ['q', 'k'],    join: 'mul',  ping: mulNode, step: 1 },
      { id: 'v',    d: fV.d,      color: PALETTE.plum, after: ['qkv'],       join: 'mul',  step: 1 },
      { id: 'q',    d: fQ.d,      color: PALETTE.blue, after: ['qkv'],       step: 1 },
      { id: 'k',    d: fK.d,      color: PALETTE.teal, after: ['qkv'],       step: 1 },
      { id: 'qkv',  d: fQkv.d,    color: PALETTE.teal, after: ['in'],        step: 1 },
      { id: 'in',   d: fIn.d,     color: PALETTE.blue, step: 1 }
    ], { cycleDur: 4.2, pauseEnd: 0.12 });

    const byId = new Map(sched.edges.map(e => [e.id, e]));
    // Fork: q, k, v launch at exact same tStart after qkv
    assert.equal(byId.get('q').tStart, byId.get('qkv').tEnd);
    assert.equal(byId.get('k').tStart, byId.get('q').tStart);
    assert.equal(byId.get('v').tStart, byId.get('q').tStart);
    // Multi-hop join 1 (mul): v stretches to arrive with attn
    assert.equal(byId.get('v').tEnd, byId.get('attn').tEnd);
    assert.equal(byId.get('v').u1, byId.get('attn').u1);
    // Multi-hop join 2 (add1): long Residual Highway res1 stretches to arrive with out
    assert.equal(byId.get('res1').tStart, byId.get('in').tEnd);
    assert.equal(byId.get('res1').tEnd, byId.get('out').tEnd);
    assert.equal(byId.get('res1').u1, byId.get('out').u1);

    const { svg, warnings } = c.render();
    assert.equal(warnings.length, 0, `Expected 0 warnings on flowWave DAG, got: ${warnings.join('; ')}`);
    assert.match(svg, /<g class="mp-wave" pointer-events="none">/);
    assert.match(svg, /<g class="mp-focus" data-focus-step="2" pointer-events="none">/);

    // Every SMIL keyTimes attribute must start at 0, end at 1, and be strictly increasing
    const ktMatches = [...svg.matchAll(/keyTimes="([^"]+)"/g)];
    assert.ok(ktMatches.length >= 16, `Expected >=16 keyTimes attrs, got ${ktMatches.length}`);
    for (const m of ktMatches) {
      const nums = m[1].split(';').map(Number);
      assert.equal(nums[0], 0, `keyTimes must start at 0: ${m[1]}`);
      assert.equal(nums[nums.length - 1], 1, `keyTimes must end at 1: ${m[1]}`);
      for (let i = 1; i < nums.length; i++) {
        assert.ok(nums[i] > nums[i - 1], `keyTimes must be strictly increasing: ${m[1]}`);
      }
    }

    // Duplicate ping on addNode (res1 + out at identical cx,cy,u1,step) must emit only 1 ring for addNode (2 pings total: mul + add)
    const pingRings = svg.match(/<circle cx="[\d.]+" cy="[\d.]+" r="10" fill="none"/g) || [];
    assert.equal(pingRings.length, 2, `Expected 2 deduplicated ping rings (mul + add), got ${pingRings.length}`);

    // Unknown after ID & cycle must emit linter warnings without hanging
    const bad = new SvgCanvas(400, 160, 'wave_bad');
    bad.flowWave([
      { id: 'a', d: 'M 20,80 L 160,80', after: ['b', 'ghost'] },
      { id: 'b', d: 'M 160,80 L 320,80', after: ['a'] }
    ]);
    const badRes = bad.render();
    assert.ok(badRes.warnings.some(w => /unknown after id: "ghost"/.test(w)), `Expected unknown after warning, got: ${badRes.warnings.join('; ')}`);
    assert.ok(badRes.warnings.some(w => /cycle detected/i.test(w)), `Expected cycle warning, got: ${badRes.warnings.join('; ')}`);
  });
});

describe('Tier 1 & 2 renderer hardening (safe appendix strip, nested lists, quality gate, Dev-Loop)', () => {
  it('preserves sections after mid-document Glossary/Reference Code and renders nested lists with * bullets', () => {
    withTempDir('mousepad-tier1-', dir => {
      const mdPath = path.join(dir, 'mid.md');
      fs.writeFileSync(mdPath, `# Mid Appendix Test

## Overview

See [Term A](#term-a) and nested items:

* Top item one
  - Child bullet A
  * Child bullet B
* Top item two

---

## Glossary

- <a id="term-a"></a>**Term A**: Definition A.

## Follow-Up Section

This section after Glossary must NOT be truncated!
`, 'utf8');
      const res = renderTarget(mdPath, null, { quiet: true, strict: true });
      assert.equal(res.warnings.length, 0);
      const html = fs.readFileSync(path.join(dir, 'mid.html'), 'utf8');
      assert.match(html, /Follow-Up Section/, 'Section after mid-document Glossary must be preserved');
      assert.match(html, /must NOT be truncated/);
      assert.match(html, /<ul><li>Top item one<ul><li>Child bullet A<\/li><li>Child bullet B<\/li><\/ul><\/li><li>Top item two<\/li><\/ul>/);
      assert.match(html, /\.stage-viewport\s*\{[^}]*background:\s*var\(--bg\)/, 'Stage viewport should use var(--bg) for dark mode');
    });
  });

  it('reports broken #ref/#term/.md links, unused definitions, forbidden markers, and fails under --strict', () => {
    withTempDir('mousepad-gate-', dir => {
      const mdPath = path.join(dir, 'broken.md');
      fs.writeFileSync(mdPath, `# Broken Doc

## 1단계 문서 개요

See [Missing Ref](#ref-missing), [Missing Term](#term-missing), and [Ghost](./does-not-exist.md).
Also leave a [TBD] placeholder and 확인 필요 note.

## Reference Code

<a id="ref-unused"></a>
<details><summary><code>src/a.mjs:1-2</code> — Unused</summary>

\`\`\`js start=1
const x = 1;
\`\`\`
</details>

## Glossary

- <a id="term-unused"></a>**Unused**: Never cited.
`, 'utf8');
      const res = renderTarget(mdPath, null, { quiet: true });
      const d = res.docs[0].diagnostics;
      assert.deepEqual(d.unresolvedRefs, ['ref-missing']);
      assert.deepEqual(d.unresolvedTerms, ['term-missing']);
      assert.deepEqual(d.unusedRefs, ['ref-unused']);
      assert.deepEqual(d.unusedTerms, ['term-unused']);
      assert.deepEqual(d.brokenDocLinks, ['./does-not-exist.md']);
      assert.ok(d.forbiddenMarkers.length >= 3, `Expected >=3 forbidden markers, got ${d.forbiddenMarkers.length}`);
      assert.throws(() => renderTarget(mdPath, null, { quiet: true, strict: true }), /Strict quality gate failed/);
    });
  });

  it('indexes C6 Dev-Loop header metadata into llms.txt for multi-page books', () => {
    withTempDir('mousepad-devloop-', dir => {
      fs.mkdirSync(path.join(dir, 'architecture'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'overview.md'), '# Engine Overview\n\n- **Purpose**: Core engine spine.\n- **Dev-Loop**: `npm test` · single case: `node --test test/core.test.mjs`\n\n## Spine\nBody.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'architecture', 'parser.md'), '# Parser Deep Dive\n\n- **Parent**: [Engine Overview](../overview.md)\n- **Intent**: Trace parser edge cases.\n\n## Flow\nBody.\n', 'utf8');
      const res = renderTarget(dir, null, { quiet: true, strict: true });
      assert.equal(res.warnings.length, 0);
      const llmsTxt = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      assert.match(llmsTxt, /Dev-Loop: `npm test`/);
    });
  });
});

describe('Tier 3 #ref-* repo drift verifier & --sync-refs auto-hydration', () => {
  it('detects MISSING_FILE, OUT_OF_RANGE, EMPTY_SNIPPET, LINE_DRIFT, and CONTENT_DRIFT without mutating markdown', () => {
    withTempDir('mousepad-ref-drift-', dir => {
      const repoDir = path.join(dir, 'repo');
      const docsDir = path.join(dir, 'docs');
      fs.mkdirSync(path.join(repoDir, 'src'), { recursive: true });
      fs.mkdirSync(docsDir, { recursive: true });

      fs.writeFileSync(path.join(repoDir, 'src', 'engine.mjs'), [
        '// banner 1',
        '// banner 2',
        '// banner 3',
        '// banner 4',
        'export function run(x) {',
        '  return x * 2;',
        '}',
        'export function stop() {',
        '  return false;',
        '}'
      ].join('\n') + '\n', 'utf8');

      const mdPath = path.join(docsDir, 'overview.md');
      const origMd = `# Engine Drift Test

See [Empty](#ref-empty), [Moved](#ref-moved), [Changed](#ref-changed), [Missing](#ref-missing), and [OOR](#ref-oor).

## Reference Code

<a id="ref-empty"></a>
<details><summary><code>src/engine.mjs:5-7</code> — Empty fence</summary>

\`\`\`js start=5
\`\`\`
</details>

<a id="ref-moved"></a>
<details><summary><code>src/engine.mjs:1-3</code> — Shifted function</summary>

\`\`\`js start=1 highlight=2
export function run(x) {
  return x * 2;
}
\`\`\`
</details>

<a id="ref-changed"></a>
<details><summary><code>src/engine.mjs:8-10</code> — Edited function</summary>

\`\`\`js start=8
export function stop() {
  return true;
}
\`\`\`
</details>

<a id="ref-missing"></a>
<details><summary><code>src/ghost.mjs:1-2</code> — Deleted file</summary>

\`\`\`js start=1
const gone = 1;
\`\`\`
</details>

<a id="ref-oor"></a>
<details><summary><code>src/engine.mjs:90-95</code> — Out of range</summary>

\`\`\`js start=90
const far = 1;
\`\`\`
</details>
`;
      fs.writeFileSync(mdPath, origMd, 'utf8');

      const res = renderTarget(mdPath, null, { quiet: true, repo: repoDir });
      const kinds = new Map(res.docs[0].refDrift.map(f => [f.id, f]));
      assert.equal(kinds.get('ref-empty').kind, 'EMPTY_SNIPPET');
      assert.equal(kinds.get('ref-moved').kind, 'LINE_DRIFT');
      assert.equal(kinds.get('ref-moved').movedTo, 5);
      assert.equal(kinds.get('ref-changed').kind, 'CONTENT_DRIFT');
      assert.equal(kinds.get('ref-missing').kind, 'MISSING_FILE');
      assert.equal(kinds.get('ref-oor').kind, 'OUT_OF_RANGE');
      assert.equal(fs.readFileSync(mdPath, 'utf8'), origMd, 'Read-only --repo check must not modify markdown');
      assert.throws(() => renderTarget(mdPath, null, { quiet: true, repo: repoDir, strict: true }), /Strict quality gate failed/);
    });
  });

  it('hydrates empty fences, tracks shifted lines + highlights, refreshes edited snippets, and passes --strict after --sync-refs', () => {
    withTempDir('mousepad-ref-sync-', dir => {
      const repoDir = path.join(dir, 'repo');
      const docsDir = path.join(dir, 'docs');
      fs.mkdirSync(path.join(repoDir, 'src'), { recursive: true });
      fs.mkdirSync(docsDir, { recursive: true });

      const dollarLine = '  return String(x).replace(/(a)/g, "$1-$&-$$-$`-$\\x27");';
      fs.writeFileSync(path.join(repoDir, 'src', 'engine.mjs'), [
        '// inserted line 1',
        '// inserted line 2',
        '// inserted line 3',
        '// inserted line 4',
        'export function run(x) {',
        dollarLine,
        '}',
        'export function stop() {',
        '  return false;',
        '}'
      ].join('\n') + '\n', 'utf8');

      const mdPath = path.join(docsDir, 'overview.md');
      fs.writeFileSync(mdPath, `# Engine Sync Test

See [Empty](#ref-empty), [\`src/engine.mjs:1-3\`](#ref-moved), [\`src/engine.mjs:2\`](#ref-moved), [Phase 2 (L1-L3)](#ref-moved), and [Changed](#ref-changed).

## Reference Code

<a id="ref-empty"></a>
<details><summary><code>src/engine.mjs:5-7</code> — Empty fence</summary>

\`\`\`
\`\`\`
</details>

<a id="ref-moved"></a>
<details><summary><code>src/engine.mjs:1-3</code> — Shifted function</summary>

\`\`\`js start=1 highlight=2
export function run(x) {
${dollarLine}
}
\`\`\`
</details>

<a id="ref-changed"></a>
<details><summary><code>src/engine.mjs:8-10</code> — Edited function</summary>

\`\`\`js start=8
export function stop() {
  return true;
}
\`\`\`
</details>
`, 'utf8');

      const res = renderTarget(mdPath, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true });
      assert.equal(res.warnings.length, 0, `Expected 0 warnings after --sync-refs, got: ${res.warnings.join('; ')}`);
      assert.equal(res.syncSummary[0].hydrated, 1);
      assert.equal(res.syncSummary[0].shifted, 1);
      assert.equal(res.syncSummary[0].refreshed, 1);

      const syncedMd = fs.readFileSync(mdPath, 'utf8');
      const expectedRunCode = `export function run(x) {\n${dollarLine}\n}`;
      assert.ok(syncedMd.includes(expectedRunCode), 'Hydrated snippet must preserve $1/$&/$$/$` literally without regex replacement corruption');
      assert.match(syncedMd, /\[`src\/engine\.mjs:5-7`\]\(#ref-moved\)/, 'Inline range label must shift with ref');
      assert.match(syncedMd, /\[`src\/engine\.mjs:6`\]\(#ref-moved\)/, 'Inline single-line label must shift with ref');
      assert.match(syncedMd, /\[Phase 2 \(L5-L7\)\]\(#ref-moved\)/, 'Inline L-range must shift while leaving Phase 2 untouched');
      assert.match(syncedMd, /<code>src\/engine\.mjs:5-7<\/code> — Shifted function/);
      assert.match(syncedMd, /```js start=5 highlight=6\nexport function run\(x\) \{/);
      assert.match(syncedMd, /return false;/);

      // Rendered HTML popups also contain freshly synced code verbatim
      assert.equal(res.docs[0].refs['ref-empty'].code, expectedRunCode);
      assert.deepEqual(res.docs[0].refs['ref-moved'].highlights, [6]);
      assert.equal(res.docs[0].refs['ref-changed'].code, 'export function stop() {\n  return false;\n}');
    });
  });
});

describe('Active retention layer (Predict cards, 3-track prompts, Contrast meta, Review handoff)', () => {
  it('promotes Predict <details>, distinguishes Track 3 verify cards, indexes Contrast in llms.txt, and stays 100% English on English docs', () => {
    withTempDir('mousepad-retain-en-', dir => {
      fs.mkdirSync(path.join(dir, 'concepts'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'overview.md'), `# GPU Occupancy Guide

- **Purpose**: Understand warp scheduling and register limits.
- **Contrast**: GPU SM Register File vs CPU Out-of-Order Rename Pool

## Register Pressure

<details>
<summary>Predict: Does raising blockDim from 256 to 512 always raise occupancy?</summary>

No. If per-thread register usage exceeds the per-SM budget at 512 threads, active blocks per SM drop from 3 to 1.
</details>

## Next Steps

| Topic | Track | Prompt |
| :--- | :--- | :--- |
| **Shared Bank Conflicts** | Deep Dive | "Write concepts/banks.md" |
| **3-Line Recall Check** | Retrieval / Break-It | "I will explain occupancy in 3 lines; give me 2 edge counterexamples." |
`, 'utf8');
      fs.writeFileSync(path.join(dir, 'concepts', 'banks.md'), `# Shared Bank Conflicts

- **Parent**: [GPU Occupancy Guide](../overview.md)
- **Intent**: Trace 32-way bank conflicts.
- **Contrast**: GPU Shared Memory Banks vs CPU Cache Sets

## Mechanics
Body text.
`, 'utf8');

      const res = renderTarget(dir, null, { quiet: true, strict: true });
      assert.equal(res.warnings.length, 0);

      const html = fs.readFileSync(path.join(dir, 'overview.html'), 'utf8');
      assert.ok(checkInlineScripts(html) >= 2);
      assert.match(html, /class="deep-dive predict-card" data-predict-id="p-1"/);
      assert.match(html, /class="predict-pill">Predict</);
      assert.match(html, /data-predict-mark="gotit">✓ Got it</);
      assert.match(html, /data-predict-mark="fuzzy">\? Fuzzy</);
      assert.match(html, /id="copyReviewBtn"[^>]*hidden/);
      assert.match(html, /class="prompt-card is-verify"/);
      assert.equal(/[\uAC00-\uD7A3]/.test(html), false, 'English rendered HTML must have zero Korean characters');

      const navJs = fs.readFileSync(path.join(dir, 'nav.js'), 'utf8');
      new vm.Script(navJs);
      assert.match(navJs, /bnFuzzyFilter/);
      assert.match(navJs, /mousepad_review_/);

      const llmsTxt = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      assert.match(llmsTxt, /Contrast: GPU SM Register File vs CPU Out-of-Order Rename Pool/);
      assert.match(llmsTxt, /Contrast: GPU Shared Memory Banks vs CPU Cache Sets/);
    });
  });

  it('promotes Korean 예측: <details> with Korean UI labels and keeps regular <details> untouched', () => {
    withTempDir('mousepad-retain-ko-', dir => {
      const mdPath = path.join(dir, 'overview.md');
      fs.writeFileSync(mdPath, `# 캐시 일관성 가이드

- **대조 개념**: CPU MESI 캐시 라인 vs 분산 합의 프로토콜

## 예측 체크

<details>
<summary>예측: 인접한 두 atomic 변수를 alignas(64)로 떼어놓으면 어떤 변화가 생길까?</summary>

서로 다른 64B 캐시 라인에 배치되어 False Sharing에 의한 코어 간 무효화 핑퐁이 사라집니다.
</details>

<details>
<summary>심화 유도 과정</summary>

일반 접기 블록은 predict-card로 승격되지 않아야 합니다.
</details>
`, 'utf8');

      const res = renderTarget(mdPath, null, { quiet: true, strict: true });
      assert.equal(res.warnings.length, 0);
      assert.equal(res.docs[0].contrast, 'CPU MESI 캐시 라인 vs 분산 합의 프로토콜');

      const html = fs.readFileSync(path.join(dir, 'overview.html'), 'utf8');
      assert.ok(checkInlineScripts(html) >= 2);
      assert.match(html, /class="predict-pill">예측</);
      assert.match(html, /✓ 이해함/);
      assert.match(html, /\? 헷갈림/);
      assert.match(html, /학습 메모 복사/);
      const predictMatches = html.match(/class="deep-dive predict-card"/g) || [];
      assert.equal(predictMatches.length, 1, 'Only 예측: details should upgrade to predict-card');
    });
  });
});

describe('Canvas primitives & demos/*.html book-tree auto-indexing', () => {
  it('exports bindMousepadTheme, drawProbabilityBars, and drawVectorStrip and renders cleanly on mock 2D context', async () => {
    const cp = await import('../tools/visual/canvas-primitives.js');
    assert.equal(typeof cp.bindMousepadTheme, 'function');
    assert.equal(typeof cp.drawProbabilityBars, 'function');
    assert.equal(typeof cp.drawVectorStrip, 'function');

    const calls = [];
    const mockCtx = {
      save() {}, restore() {}, beginPath() {}, clip() {}, stroke() {}, fill() {},
      roundRect(...a) { calls.push(['roundRect', ...a]); },
      fillRect(...a) { calls.push(['fillRect', ...a]); },
      fillText(...a) { calls.push(['fillText', ...a]); },
      fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left', globalAlpha: 1
    };
    const mockPal = {
      surface: '#F1F5F9', hair: '#E2E8F0', border: '#CBD5E1',
      fg: '#0F172A', soft: '#334155', muted: '#64748B',
      primary: '#0B6E99', warn: '#C2590A', err: '#C2590A'
    };
    const pb = cp.drawProbabilityBars(mockCtx, 10, 20, 300, [
      { label: 'Stay', value: 0.333 },
      { label: 'Switch', value: 0.667, highlight: true }
    ], { palette: mockPal });
    assert.equal(pb.w, 300);
    assert.ok(calls.some(c => c[0] === 'fillText' && c[1] === '66.7%'));

    const vs = cp.drawVectorStrip(mockCtx, 10, 120, 240, 22, [-0.8, 0.2, 0.9, -0.4], { palette: mockPal, label: 'q_0' });
    assert.equal(vs.w, 240);
    assert.ok(calls.some(c => c[0] === 'fillText' && c[1] === 'q_0'));
  });

  it('auto-indexes standalone demos/*.html into nav.js and llms.txt with [Interactive] badge without overwriting demo files', () => {
    withTempDir('mousepad-demos-', dir => {
      fs.mkdirSync(path.join(dir, 'concepts'), { recursive: true });
      fs.mkdirSync(path.join(dir, 'demos'), { recursive: true });

      fs.writeFileSync(path.join(dir, 'overview.md'), '# Transformer Guide\n\n- **Purpose**: Core Transformer mechanics.\n\n## Intro\nOverview.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'concepts', 'attention.md'), '# Attention\n\n- **Parent**: [Transformer Guide](../overview.md)\n- **Intent**: Scaled dot-product attention.\n', 'utf8');

      const demo1Path = path.join(dir, 'demos', 'attention-sim.html');
      const demo1Orig = `<!DOCTYPE html><html data-theme="light"><head>
<title>Attention &amp; SwiGLU · mousepad</title>
<meta name="mousepad-parent" content="../concepts/attention.md"/>
<meta name="mousepad-intent" content="QKV &amp; &quot;causal&quot; mask playground"/>
</head><body><button id="stepBtn">Next</button><canvas id="c"></canvas></body></html>`;
      fs.writeFileSync(demo1Path, demo1Orig, 'utf8');

      const demo2Path = path.join(dir, 'demos', 'overview-sim.html');
      const demo2Orig = `<!DOCTYPE html><html data-theme="light"><head><title>Token Flow Demo — mousepad</title></head><body><button>Play</button></body></html>`;
      fs.writeFileSync(demo2Path, demo2Orig, 'utf8');

      const res = renderTarget(dir, null, { quiet: true, strict: true });
      assert.equal(res.multiPage, true);
      assert.equal(res.manifest.nodes.length, 4);

      const byId = new Map(res.manifest.nodes.map(n => [n.id, n]));
      assert.equal(byId.get('demos/attention-sim.html').kind, 'interactive');
      assert.equal(byId.get('demos/attention-sim.html').kindLabel, 'Interactive');
      assert.equal(byId.get('demos/attention-sim.html').parentId, 'concepts/attention.html');
      assert.equal(byId.get('demos/attention-sim.html').title, 'Attention & SwiGLU');
      assert.equal(byId.get('demos/attention-sim.html').intent, 'QKV & "causal" mask playground');
      assert.equal(byId.get('demos/overview-sim.html').title, 'Token Flow Demo');
      assert.equal(byId.get('demos/overview-sim.html').parentId, 'overview.html');

      // Never overwrite standalone demos/*.html
      assert.equal(fs.readFileSync(demo1Path, 'utf8'), demo1Orig);
      assert.equal(fs.readFileSync(demo2Path, 'utf8'), demo2Orig);

      const llmsTxt = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      assert.match(llmsTxt, /\[Interactive\] \[Attention & SwiGLU\]\(\.\/demos\/attention-sim\.html\): QKV & "causal" mask playground/);
      assert.equal(llmsTxt.includes('&amp;'), false, 'llms.txt must not contain raw &amp; HTML entities');
      assert.match(llmsTxt, /\[Interactive\] \[Token Flow Demo\]\(\.\/demos\/overview-sim\.html\)/);

      const navJs = fs.readFileSync(path.join(dir, 'nav.js'), 'utf8');
      new vm.Script(navJs);
      assert.match(navJs, /is-interactive/);
    });
  });

  it('audits demos/*.html (CDN ban, theme sync, controls) and flags >=3 loose flowPulse animations under --strict', () => {
    // 1) Programmatic SvgCanvas warns on >= 3 independent flowPulse() calls
    const scattered = new SvgCanvas(460, 180, 'scattered_pulses');
    const p1 = scattered.curvedFlow([[20, 40], [420, 40]]);
    const p2 = scattered.curvedFlow([[20, 90], [420, 90]]);
    const p3 = scattered.curvedFlow([[20, 140], [420, 140]]);
    scattered.flowPulse(p1.d, { dur: 1.5 });
    scattered.flowPulse(p2.d, { dur: 2.1 });
    scattered.flowPulse(p3.d, { dur: 2.8 });
    const sOut = scattered.render();
    assert.ok(sOut.warnings.some(w => /prefer flowWave\(\)/i.test(w)), `Expected flowWave warning, got: ${sOut.warnings.join('; ')}`);

    // 2) Clean flowWave() SVG passes --strict with 0 warnings even with nested focusGroup steps,
    //    while scattered SVG + broken demo fail --strict with all 4 specific warnings
    const cleanWave = new SvgCanvas(460, 160, 'clean_wave_strict');
    const wf1 = cleanWave.curvedFlow([[20, 80], [160, 80]]);
    const wf2 = cleanWave.curvedFlow([[160, 80], [300, 50]]);
    const wf3 = cleanWave.curvedFlow([[160, 80], [300, 110]]);
    const wf4 = cleanWave.curvedFlow([[300, 80], [420, 80]]);
    cleanWave.flowWave([
      { id: 'a', d: wf1.d, step: 1 },
      { id: 'b', d: wf2.d, after: ['a'], join: 'j', step: 2 },
      { id: 'c', d: wf3.d, after: ['a'], join: 'j', step: 2 },
      { id: 'd', d: wf4.d, after: ['b', 'c'], step: 3 }
    ]);
    const cleanWaveOut = cleanWave.render();
    assert.equal(cleanWaveOut.warnings.length, 0);

    withTempDir('mousepad-strict-ext-', dir => {
      fs.mkdirSync(path.join(dir, 'figs'), { recursive: true });
      fs.mkdirSync(path.join(dir, 'demos'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'figs', 'clean-wave.svg'), cleanWaveOut.svg, 'utf8');
      fs.writeFileSync(path.join(dir, 'figs', 'scattered.svg'), sOut.svg, 'utf8');

      // Clean doc + clean demo passes --strict
      fs.writeFileSync(path.join(dir, 'overview.md'), '# Wave Check\n\n![Causal wave](./figs/clean-wave.svg)\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'demos', 'good.html'), '<!DOCTYPE html><html data-theme="light"><head><title>Good</title></head><body><button>Step</button><canvas></canvas></body></html>', 'utf8');
      const okRes = renderTarget(dir, null, { quiet: true, strict: true });
      assert.equal(okRes.warnings.length, 0);

      // Now embed scattered SVG + add broken demo (CDN + missing theme + static canvas)
      fs.writeFileSync(path.join(dir, 'overview.md'), '# Wave Check\n\n![Scattered](./figs/scattered.svg)\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'demos', 'bad.html'), '<!DOCTYPE html><html><head><title>Bad</title><script src="https://cdn.example.com/lib.js"></script></head><body><canvas id="c"></canvas></body></html>', 'utf8');
      const badRes = renderTarget(dir, null, { quiet: true, strict: false });
      assert.ok(badRes.warnings.some(w => /prefer flowWave\(\)/i.test(w)), `Missing scattered SVG warning: ${badRes.warnings.join('; ')}`);
      assert.ok(badRes.warnings.some(w => /external CDN asset forbidden/i.test(w)), `Missing CDN warning: ${badRes.warnings.join('; ')}`);
      assert.ok(badRes.warnings.some(w => /missing dark-mode theme sync/i.test(w)), `Missing theme sync warning: ${badRes.warnings.join('; ')}`);
      assert.ok(badRes.warnings.some(w => /missing step\/play\/parameter controls/i.test(w)), `Missing canvas controls warning: ${badRes.warnings.join('; ')}`);
      assert.throws(() => renderTarget(dir, null, { quiet: true, strict: true }), /Strict quality gate failed/);
    });
  });
});

describe('Suite 10: ref-sync v2 (symbol/similarity relocation, rewrite guard, --changed impact, driftCount)', () => {
  it('relocates simultaneously shifted + edited functions, blocks blind overwrite on rewrites, and reports --changed impact + nav driftCount', () => {
    withTempDir('mousepad-refsync-v2-', dir => {
      const repoDir = path.join(dir, 'repo');
      const docsDir = path.join(dir, 'docs');
      fs.mkdirSync(path.join(repoDir, 'src'), { recursive: true });
      fs.mkdirSync(path.join(docsDir, 'arch'), { recursive: true });

      // 10-line function originally at L10-L19, now shifted +8 lines to L18-L27 AND 1 internal line edited,
      // plus a completely rewritten function at L30-L35
      const repoLines = [
        '// banner 1', '// banner 2', '// banner 3', '// banner 4', '// banner 5',
        '// banner 6', '// banner 7', '// banner 8', '// banner 9', '// banner 10',
        '// banner 11', '// banner 12', '// banner 13', '// banner 14', '// banner 15',
        '// banner 16', '// banner 17',
        'export function step(batch, scale) {',
        '  const n = batch.length;',
        '  let acc = 0;',
        '  for (let i = 0; i < n; i++) {',
        '    const v = batch[i] * scale;',
        '    acc += v * 2;',
        '  }',
        '  const mean = acc / Math.max(1, n);',
        '  return mean;',
        '}',
        '',
        '',
        'export function rewrittenPipeline(cfg) {',
        '  const planner = createPlanner(cfg.graph);',
        '  const plan = planner.compile(cfg.budget);',
        '  return plan.dispatchAll();',
        '}'
      ];
      fs.writeFileSync(path.join(repoDir, 'src', 'engine.mjs'), repoLines.join('\n') + '\n', 'utf8');

      const origStepSnippet = [
        'export function step(batch, scale) {',
        '  const n = batch.length;',
        '  let acc = 0;',
        '  for (let i = 0; i < n; i++) {',
        '    const v = batch[i] * scale;',
        '    acc += v;',
        '  }',
        '  const mean = acc / Math.max(1, n);',
        '  return mean;',
        '}'
      ].join('\n');

      const origLegacySnippet = [
        'export function oldLegacy(x) {',
        '  if (x < 0) return 0;',
        '  const y = x + 42;',
        '  return y * y;',
        '}'
      ].join('\n');

      fs.writeFileSync(path.join(docsDir, 'overview.md'), '# Engine Handbook\n\n- **Purpose**: Core runtime overview.\n\n## Intro\nOverview.\n', 'utf8');
      const archMd = path.join(docsDir, 'arch', 'step.md');
      fs.writeFileSync(archMd, `# Step Execution

- **Parent**: [Engine Handbook](../overview.md)
- **Intent**: Trace step kernel and legacy path.

See [\`src/engine.mjs:10-19\`](#ref-step) and [Legacy](#ref-legacy).

## Reference Code

<a id="ref-step"></a>
<details><summary><code>src/engine.mjs:10-19#step</code> — Main step loop</summary>

\`\`\`js start=10 highlight=15
${origStepSnippet}
\`\`\`
</details>

<a id="ref-legacy"></a>
<details><summary><code>src/engine.mjs:30-34</code> — Legacy helper</summary>

\`\`\`js start=30
${origLegacySnippet}
\`\`\`
</details>
`, 'utf8');

      // 1) Read-only check + --changed impact + nav.js driftCount
      const checkRes = renderTarget(docsDir, null, { quiet: true, repo: repoDir, changed: 'src/engine.mjs' });
      const archDoc = checkRes.docs.find(d => d.relKey === 'arch/step.md');
      const byId = new Map(archDoc.refDrift.map(f => [f.id, f]));
      assert.equal(byId.get('ref-step').kind, 'LINE_DRIFT');
      assert.equal(byId.get('ref-step').movedTo, 18);
      assert.equal(byId.get('ref-step').movedEnd, 27);
      assert.equal(byId.get('ref-legacy').kind, 'SEMANTIC_REWRITE_REQUIRED');

      assert.ok(checkRes.impact, 'Impact report should be returned when --changed is passed');
      assert.equal(checkRes.impact.affectedDocs.length, 1);
      assert.equal(checkRes.impact.affectedDocs[0].relKey, 'arch/step.md');
      assert.ok(checkRes.impact.affectedDocs[0].refs.some(r => r.refId === 'ref-step'));

      const archNode = checkRes.manifest.nodes.find(n => n.id === 'arch/step.html');
      assert.equal(archNode.driftCount, 2, 'Manifest node should surface driftCount for Book Navigator');
      const navJs = fs.readFileSync(path.join(docsDir, 'nav.js'), 'utf8');
      new vm.Script(navJs);
      assert.match(navJs, /bn-drift-pill/);

      // 2) --sync-refs relocates #ref-step cleanly (preserving #step & shifting highlight + inline citation)
      //    while blocking blind overwrite on #ref-legacy
      const syncRes = renderTarget(docsDir, null, { quiet: true, repo: repoDir, syncRefs: true });
      const archSync = syncRes.syncSummary.find(s => s.relKey === 'arch/step.md');
      assert.equal(archSync.relocated, 1);
      assert.equal(archSync.blocked, 1);
      assert.ok(archSync.warnings.some(w => /sync blocked \(#ref-legacy\): source region rewritten/.test(w)));

      const syncedMd = fs.readFileSync(archMd, 'utf8');
      assert.match(syncedMd, /<code>src\/engine\.mjs:18-27#step<\/code>/, 'Relocated summary must update range and preserve #symbol');
      assert.match(syncedMd, /```js start=18 highlight=23/, 'Relocated fence must shift start= and highlight=');
      assert.match(syncedMd, /\[`src\/engine\.mjs:18-27`\]\(#ref-step\)/, 'Inline citation must shift with relocated ref');
      assert.ok(syncedMd.includes('acc += v * 2;'), 'Relocated fence must refresh updated internal line');
      assert.ok(syncedMd.includes(origLegacySnippet), 'Blocked rewrite must keep original fence intact without blind overwrite');
      assert.equal(syncedMd.includes('rewrittenPipeline'), false, 'Blocked rewrite must not overwrite with unrelated rewritten code');
    });
  });

  it('MD-2: matches --git-diff and --changed identically on Korean and leading/trailing-space paths under core.quotePath=true', () => {
    withTempDir('mousepad-md2-gitz-', dir => {
      const repoDir = path.join(dir, 'repo');
      const docsDir = path.join(dir, 'docs');
      fs.mkdirSync(repoDir, { recursive: true });
      fs.mkdirSync(docsDir, { recursive: true });

      const git = (...args) => execFileSync('git', ['-C', repoDir, ...args], { encoding: 'utf8' });
      git('init', '-q');
      git('config', 'user.email', 'test@example.com');
      git('config', 'user.name', 'Test');
      git('config', 'core.quotePath', 'true');

      const unicodeRel = '비동기.py';
      const leadSpaceRel = ' leading.py';
      fs.writeFileSync(path.join(repoDir, unicodeRel), 'def run():\n    return 1\n', 'utf8');
      fs.writeFileSync(path.join(repoDir, leadSpaceRel), 'def helper():\n    return 2\n', 'utf8');
      git('add', '.');
      git('commit', '-q', '-m', 'init');

      // Modify both files in working tree
      fs.writeFileSync(path.join(repoDir, unicodeRel), 'def run():\n    return 42\n', 'utf8');
      fs.writeFileSync(path.join(repoDir, leadSpaceRel), 'def helper():\n    return 99\n', 'utf8');

      fs.writeFileSync(path.join(docsDir, 'overview.md'), '# Index\n\n- **Purpose**: Test.\n\n## Intro\nSee [Async](./async.md) and [Space](./space.md).\n', 'utf8');
      fs.writeFileSync(path.join(docsDir, 'async.md'), `# Async Chapter

- **Parent**: [Index](./overview.md)

See [run](#ref-run).

## Reference Code

<a id="ref-run"></a>
<details><summary><code>${unicodeRel}:1-2</code> — Korean path ref</summary>

\`\`\`python start=1
def run():
    return 42
\`\`\`
</details>
`, 'utf8');
      fs.writeFileSync(path.join(docsDir, 'space.md'), `# Leading Space Chapter

- **Parent**: [Index](./overview.md)

See [helper](#ref-helper).

## Reference Code

<a id="ref-helper"></a>
<details><summary><code>${leadSpaceRel}:1-2</code> — Leading space ref</summary>

\`\`\`python start=1
def helper():
    return 99
\`\`\`
</details>
`, 'utf8');

      const diffRes = renderTarget(docsDir, null, { quiet: true, repo: repoDir, gitDiff: 'HEAD' });
      const changedRes = renderTarget(docsDir, null, { quiet: true, repo: repoDir, changed: [unicodeRel, leadSpaceRel] });
      const singleUnicodeRes = renderTarget(docsDir, null, { quiet: true, repo: repoDir, changed: unicodeRel });
      const singleSpaceRes = renderTarget(docsDir, null, { quiet: true, repo: repoDir, changed: leadSpaceRel });

      const diffDocs = diffRes.impact.affectedDocs.map(d => d.relKey).sort();
      const changedDocs = changedRes.impact.affectedDocs.map(d => d.relKey).sort();
      assert.deepEqual(diffDocs, ['async.md', 'space.md']);
      assert.deepEqual(diffDocs, changedDocs);
      assert.deepEqual(singleUnicodeRes.impact.affectedDocs.map(d => d.relKey), ['async.md']);
      assert.deepEqual(singleSpaceRes.impact.affectedDocs.map(d => d.relKey), ['space.md']);
    });
  });

  it('MD-1: prefers unique overload match, blocks empty or multi-match ambiguous symbol refs, and stays idempotent across two runs', () => {
    withTempDir('mousepad-md1-overload-', dir => {
      const repoDir = path.join(dir, 'repo');
      const docsDir = path.join(dir, 'docs');
      fs.mkdirSync(repoDir, { recursive: true });
      fs.mkdirSync(docsDir, { recursive: true });

      fs.writeFileSync(path.join(repoDir, 'main.cpp'), [
        'int step(int x) {',
        '  return x + 1;',
        '}',
        '',
        'double step(double x) {',
        '  return x * 2.5;',
        '}',
        '',
        'void dup() {',
        '  return;',
        '}',
        '',
        'void dup() {',
        '  return;',
        '}'
      ].join('\n') + '\n', 'utf8');

      // Case 1: Unique match on the second (double) overload must NOT be overwritten by int step
      const uniqueMd = path.join(docsDir, 'unique.md');
      fs.writeFileSync(uniqueMd, `# Double Step

Uses [double step](#ref-step).

## Reference Code

<a id="ref-step"></a>
<details><summary><code>main.cpp#step</code> — double overload</summary>

\`\`\`cpp
double step(double x) {
  return x * 2.5;
}
\`\`\`
</details>
`, 'utf8');

      const r1 = renderTarget(uniqueMd, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true });
      assert.equal(r1.warnings.length, 0);
      const afterRun1 = fs.readFileSync(uniqueMd, 'utf8');
      assert.match(afterRun1, /<code>main\.cpp:5-7#step<\/code>/);
      assert.match(afterRun1, /double step\(double x\)/);
      assert.doesNotMatch(afterRun1, /int step\(int x\)/);

      // Second run must be 100% idempotent
      const r2 = renderTarget(uniqueMd, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true });
      assert.equal(r2.warnings.length, 0);
      assert.equal(r2.syncSummary[0].changed, false);
      assert.equal(fs.readFileSync(uniqueMd, 'utf8'), afterRun1);

      // Case 2: Empty symbol-only ref with multiple overloads must preserve original markdown and fail --strict
      const emptyAmbigMd = path.join(docsDir, 'empty-ambig.md');
      const origEmptyAmbig = `# Empty Ambiguous

See [step](#ref-empty-step).

## Reference Code

<a id="ref-empty-step"></a>
<details><summary><code>main.cpp#step</code> — unspecified overload</summary>

\`\`\`cpp
\`\`\`
</details>
`;
      fs.writeFileSync(emptyAmbigMd, origEmptyAmbig, 'utf8');
      const e1 = renderTarget(emptyAmbigMd, null, { quiet: true, repo: repoDir, syncRefs: true, strict: false });
      assert.equal(e1.syncSummary[0].blocked, 1);
      assert.equal(e1.syncSummary[0].changed, false);
      assert.equal(fs.readFileSync(emptyAmbigMd, 'utf8'), origEmptyAmbig);
      assert.ok(e1.warnings.some(w => /AMBIGUOUS_SYMBOL/.test(w)));
      assert.throws(() => renderTarget(emptyAmbigMd, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true }), /Strict quality gate failed/);
      assert.equal(fs.readFileSync(emptyAmbigMd, 'utf8'), origEmptyAmbig, 'Second run must leave ambiguous markdown untouched');

      // Case 3: Duplicate identical definitions matching existing snippet must preserve original and block
      const multiExactMd = path.join(docsDir, 'multi-exact.md');
      const origMultiExact = `# Duplicate Exact

See [dup](#ref-dup).

## Reference Code

<a id="ref-dup"></a>
<details><summary><code>main.cpp#dup</code> — duplicate symbol</summary>

\`\`\`cpp
void dup() {
  return;
}
\`\`\`
</details>
`;
      fs.writeFileSync(multiExactMd, origMultiExact, 'utf8');
      const m1 = renderTarget(multiExactMd, null, { quiet: true, repo: repoDir, syncRefs: true, strict: false });
      assert.equal(m1.syncSummary[0].blocked, 1);
      assert.equal(m1.syncSummary[0].changed, false);
      assert.equal(fs.readFileSync(multiExactMd, 'utf8'), origMultiExact);
      assert.ok(m1.warnings.some(w => /AMBIGUOUS_SYMBOL/.test(w)));
      assert.throws(() => renderTarget(multiExactMd, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true }), /Strict quality gate failed/);
      assert.equal(fs.readFileSync(multiExactMd, 'utf8'), origMultiExact);
    });
  });

  it('MD-03: blocks cross-overload relocation when cited overload is deleted despite shared body lines, while still syncing legitimate moves/body edits and partial excerpts', () => {
    withTempDir('mousepad-md03-overload-del-', dir => {
      const repoDir = path.join(dir, 'repo');
      const docsDir = path.join(dir, 'docs');
      fs.mkdirSync(repoDir, { recursive: true });
      fs.mkdirSync(docsDir, { recursive: true });

      const sharedBody = '    int y = 1;\n    y += 3;\n    y *= 2;\n';
      const intOverload = `int step(int x) {\n${sharedBody}    return x + 1;\n}\n`;
      const doubleOverload = `double step(double x) {\n${sharedBody}    return x + 2.0;\n}\n`;

      const cppPath = path.join(repoDir, 'main.cpp');
      fs.writeFileSync(cppPath, `${intOverload}\n${doubleOverload}`, 'utf8');

      const docPath = path.join(docsDir, 'doc.md');
      fs.writeFileSync(docPath, `# Example

See [step](#ref-step).

## Reference Code

<a id="ref-step"></a>
<details><summary><code>main.cpp#step</code> — double step</summary>

\`\`\`cpp
double step(double x) {
    int y = 1;
    y += 3;
    y *= 2;
    return x + 2.0;
}
\`\`\`
</details>
`, 'utf8');

      // Step 1: First sync anchors cleanly to main.cpp:8-13#step
      const run1 = renderTarget(docPath, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true });
      assert.equal(run1.warnings.length, 0);
      const anchoredMd = fs.readFileSync(docPath, 'utf8');
      assert.match(anchoredMd, /<code>main\.cpp:8-13#step<\/code>/);
      assert.match(anchoredMd, /double step\(double x\)/);

      // Step 2: Delete double overload (leaving only int step with 3 shared body lines!)
      fs.writeFileSync(cppPath, intOverload, 'utf8');
      const run2NonStrict = renderTarget(docPath, null, { quiet: true, repo: repoDir, syncRefs: true, strict: false });
      assert.equal(run2NonStrict.syncSummary[0].blocked, 1);
      assert.equal(run2NonStrict.syncSummary[0].changed, false);
      assert.equal(fs.readFileSync(docPath, 'utf8'), anchoredMd, 'Deleted overload must preserve original markdown untouched');
      assert.doesNotMatch(fs.readFileSync(docPath, 'utf8'), /int step\(int x\)/);
      assert.throws(() => renderTarget(docPath, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true }), /Strict quality gate failed/);
      assert.equal(fs.readFileSync(docPath, 'utf8'), anchoredMd, 'Repeated sync must remain idempotent with zero corruption');

      // Step 3: Even if file has >=13 lines (in-range) with int overload replaced at 8-13, incompatible signature is STILL blocked
      fs.writeFileSync(cppPath, `// filler 1\n// filler 2\n// filler 3\n// filler 4\n// filler 5\n// filler 6\n// filler 7\n${intOverload}`, 'utf8');
      assert.throws(() => renderTarget(docPath, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true }), /Strict quality gate failed/);
      assert.equal(fs.readFileSync(docPath, 'utf8'), anchoredMd);

      // Step 4: Legitimate move + body edit of the SAME double step signature MUST sync cleanly and stay idempotent
      const movedEditedDouble = `double step(double x) {\n    int y = 1;\n    y += 3;\n    y *= 4;\n    return x + 2.0;\n}\n`;
      fs.writeFileSync(cppPath, `// moved down 1\n// moved down 2\n${intOverload}\n${movedEditedDouble}`, 'utf8');
      const run4 = renderTarget(docPath, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true });
      assert.equal(run4.warnings.length, 0);
      const afterMoveMd = fs.readFileSync(docPath, 'utf8');
      assert.match(afterMoveMd, /<code>main\.cpp:10-15#step<\/code>/);
      assert.match(afterMoveMd, /y \*= 4;/);
      const run4Repeat = renderTarget(docPath, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true });
      assert.equal(run4Repeat.syncSummary[0].changed, false);
      assert.equal(fs.readFileSync(docPath, 'utf8'), afterMoveMd);

      // Step 5: Partial code excerpt (non-complete definition) keeps sliding-window relocation intact
      const partialMd = path.join(docsDir, 'partial.md');
      fs.writeFileSync(partialMd, `# Partial

See [loop body](#ref-part).

## Reference Code

<a id="ref-part"></a>
<details><summary><code>main.cpp:2-4</code> — arithmetic core</summary>

\`\`\`cpp start=2
    int y = 1;
    y += 3;
    y *= 2;
\`\`\`
</details>
`, 'utf8');
      const pRes = renderTarget(partialMd, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true });
      assert.equal(pRes.warnings.length, 0);
      assert.match(fs.readFileSync(partialMd, 'utf8'), /<code>main\.cpp:4-6<\/code>/);
    });
  });

  it('MD-04: establishes bounded multiline declaration identity across overloads, qualifiers, formatting, moves/edits, and incomplete/ambiguous cases', () => {
    withTempDir('mousepad-md04-multiline-', dir => {
      const repoDir = path.join(dir, 'repo');
      const docsDir = path.join(dir, 'docs');
      fs.mkdirSync(repoDir, { recursive: true });
      fs.mkdirSync(docsDir, { recursive: true });

      const mkDoc = (loc, code, label = 'double step') => `# Example

See [step](#ref-step).

## Reference Code

<a id="ref-step"></a>
<details><summary><code>${loc}</code> — ${label}</summary>

\`\`\`cpp
${code.trimEnd()}
\`\`\`
</details>
`;

      // 1) Deleted multiline overload with a highly similar remaining body (+ 6) Repeated sync after block)
      const intMulti = [
        'double step(',
        '    int x) {',
        '    int y = 1;',
        '    y += 3;',
        '    y *= 2;',
        '    return x + y;',
        '}'
      ].join('\n');
      const dblMulti = [
        'double step(',
        '    double x) {',
        '    int y = 1;',
        '    y += 3;',
        '    y *= 2;',
        '    return x + y;',
        '}'
      ].join('\n');
      const cpp1 = path.join(repoDir, 'main.cpp');
      const doc1 = path.join(docsDir, 'case1.md');
      fs.writeFileSync(cpp1, `${intMulti}\n\n${dblMulti}\n`, 'utf8');
      fs.writeFileSync(doc1, mkDoc('main.cpp#step', dblMulti), 'utf8');

      const r1 = renderTarget(doc1, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true });
      assert.equal(r1.warnings.length, 0);
      const anchored1 = fs.readFileSync(doc1, 'utf8');
      assert.match(anchored1, /<code>main\.cpp:9-15#step<\/code>/);
      assert.match(anchored1, /double x\) \{/);

      // Delete second overload -> must block, preserve markdown, and fail --strict
      fs.writeFileSync(cpp1, `${intMulti}\n`, 'utf8');
      const r1Blocked = renderTarget(doc1, null, { quiet: true, repo: repoDir, syncRefs: true, strict: false });
      assert.equal(r1Blocked.syncSummary[0].blocked, 1);
      assert.equal(r1Blocked.syncSummary[0].changed, false);
      assert.equal(fs.readFileSync(doc1, 'utf8'), anchored1);
      assert.doesNotMatch(fs.readFileSync(doc1, 'utf8'), /int x\) \{/);
      assert.throws(() => renderTarget(doc1, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true }), /Strict quality gate failed/);

      // 6) Repeated synchronization after a blocked relocation must stay idempotent and keep failing --strict
      for (let repeat = 0; repeat < 2; repeat++) {
        const rep = renderTarget(doc1, null, { quiet: true, repo: repoDir, syncRefs: true, strict: false });
        assert.equal(rep.syncSummary[0].blocked, 1);
        assert.equal(rep.syncSummary[0].changed, false);
        assert.equal(fs.readFileSync(doc1, 'utf8'), anchored1);
        assert.throws(() => renderTarget(doc1, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true }), /Strict quality gate failed/);
      }

      // Also verify in-range replacement with incompatible multiline overload is blocked
      fs.writeFileSync(cpp1, `${'// pad\n'.repeat(8)}${intMulti}\n`, 'utf8');
      assert.throws(() => renderTarget(doc1, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true }), /Strict quality gate failed/);
      assert.equal(fs.readFileSync(doc1, 'utf8'), anchored1);

      // 2) Equivalent single-line and multiline declarations (including nested default-arg `{1, 2}` and short body)
      const cpp2 = path.join(repoDir, 'equiv.cpp');
      const doc2 = path.join(docsDir, 'case2.md');
      const singleLineFn = [
        'double scale(std::vector<int> cfg = {1, 2}, double x = 0.0) const {',
        '    return x + cfg.size();',
        '}'
      ].join('\n');
      const multiLineFn = [
        'double scale(',
        '    std::vector<int> cfg = {',
        '        1,',
        '        2',
        '    },',
        '    double x = 0.0',
        ') const {',
        '    return x + cfg.size();',
        '}'
      ].join('\n');
      fs.writeFileSync(cpp2, `// header\n\n${multiLineFn}\n`, 'utf8');
      fs.writeFileSync(doc2, mkDoc('equiv.cpp:1-3#scale', singleLineFn, 'scale'), 'utf8');
      const r2 = renderTarget(doc2, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true });
      assert.equal(r2.warnings.length, 0);
      assert.match(fs.readFileSync(doc2, 'utf8'), /<code>equiv\.cpp:3-11#scale<\/code>/);
      assert.match(fs.readFileSync(doc2, 'utf8'), /double x = 0\.0/);

      // Reverse direction: multiline doc -> reformatted single-line source
      fs.writeFileSync(cpp2, `${singleLineFn}\n`, 'utf8');
      const r2Rev = renderTarget(doc2, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true });
      assert.equal(r2Rev.warnings.length, 0);
      assert.match(fs.readFileSync(doc2, 'utf8'), /<code>equiv\.cpp:1-3#scale<\/code>/);

      // 3) Declaration with qualifiers split across lines (compatible sync + incompatible qualifier rejection)
      const cpp3 = path.join(repoDir, 'qual.cpp');
      const doc3 = path.join(docsDir, 'case3.md');
      const qualSingle = [
        'static inline double eval(const double& x) const noexcept {',
        '    int y = 1;',
        '    y += 3;',
        '    y *= 2;',
        '    return x + y;',
        '}'
      ].join('\n');
      const qualSplit = [
        'static inline',
        'double',
        'eval(',
        '    const double& x',
        ')',
        '    const',
        '    noexcept',
        '{',
        '    int y = 1;',
        '    y += 3;',
        '    y *= 2;',
        '    return x + y;',
        '}'
      ].join('\n');
      const qualMissingConst = [
        'static inline',
        'double',
        'eval(',
        '    const double& x',
        ')',
        '    noexcept',
        '{',
        '    int y = 1;',
        '    y += 3;',
        '    y *= 2;',
        '    return x + y;',
        '}'
      ].join('\n');
      fs.writeFileSync(cpp3, `${qualSplit}\n`, 'utf8');
      fs.writeFileSync(doc3, mkDoc('qual.cpp:1-6#eval', qualSingle, 'eval'), 'utf8');
      const r3Match = renderTarget(doc3, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true });
      assert.equal(r3Match.warnings.length, 0);
      const anchored3 = fs.readFileSync(doc3, 'utf8');
      assert.match(anchored3, /<code>qual\.cpp:1-13#eval<\/code>/);

      // Dropping `const` qualifier makes the surviving overload incompatible -> must block & fail --strict
      fs.writeFileSync(cpp3, `${qualMissingConst}\n`, 'utf8');
      const r3Block = renderTarget(doc3, null, { quiet: true, repo: repoDir, syncRefs: true, strict: false });
      assert.equal(r3Block.syncSummary[0].blocked, 1);
      assert.equal(fs.readFileSync(doc3, 'utf8'), anchored3);
      assert.throws(() => renderTarget(doc3, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true }), /Strict quality gate failed/);

      // 4) Legitimate relocation of an unchanged multiline function
      const cpp4 = path.join(repoDir, 'reloc.cpp');
      const doc4 = path.join(docsDir, 'case4.md');
      fs.writeFileSync(cpp4, `${intMulti}\n\n${dblMulti}\n`, 'utf8');
      fs.writeFileSync(doc4, mkDoc('reloc.cpp:9-15#step', dblMulti), 'utf8');
      fs.writeFileSync(cpp4, `// added 1\n// added 2\n// added 3\n\n${intMulti}\n\n${dblMulti}\n`, 'utf8');
      const r4 = renderTarget(doc4, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true });
      assert.equal(r4.warnings.length, 0);
      assert.match(fs.readFileSync(doc4, 'utf8'), /<code>reloc\.cpp:13-19#step<\/code>/);

      // 5) Legitimate body modification with unchanged multiline declaration (both in-place and shifted)
      const dblMultiEdited = dblMulti.replace('y *= 2;', 'y *= 5;');
      fs.writeFileSync(cpp4, `// added 1\n// added 2\n// added 3\n// added 4\n\n${intMulti}\n\n${dblMultiEdited}\n`, 'utf8');
      const r5 = renderTarget(doc4, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true });
      assert.equal(r5.warnings.length, 0);
      const after5 = fs.readFileSync(doc4, 'utf8');
      assert.match(after5, /<code>reloc\.cpp:14-20#step<\/code>/);
      assert.match(after5, /y \*= 5;/);

      // 7a) Incomplete declaration (unclosed parameter list) must abstain from unsafe relocation and fail --strict
      const cpp7 = path.join(repoDir, 'inc.cpp');
      const doc7Inc = path.join(docsDir, 'case7-inc.md');
      const dblTwoArg = [
        'double step(',
        '    double x,',
        '    int mode) {',
        '    return x + mode;',
        '}'
      ].join('\n');
      fs.writeFileSync(cpp7, `${dblTwoArg}\n`, 'utf8');
      const incompleteSnippet = 'double step(\n    double x,';
      const orig7Inc = mkDoc('inc.cpp:10-11#step', incompleteSnippet, 'incomplete decl');
      fs.writeFileSync(doc7Inc, orig7Inc, 'utf8');
      const r7Inc = renderTarget(doc7Inc, null, { quiet: true, repo: repoDir, syncRefs: true, strict: false });
      assert.equal(r7Inc.syncSummary[0].blocked, 1);
      assert.equal(r7Inc.syncSummary[0].changed, false);
      assert.equal(fs.readFileSync(doc7Inc, 'utf8'), orig7Inc);
      assert.ok(r7Inc.syncSummary[0].warnings.some(w => /INCOMPLETE_DECLARATION/.test(w)));
      assert.ok(r7Inc.warnings.every(w => !/snippet found at/.test(w)), 'Incomplete decl must not emit misleading relocation hint');
      assert.throws(() => renderTarget(doc7Inc, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true }), /Strict quality gate failed/);

      // Symbol-only incomplete declaration must surface INCOMPLETE_DECLARATION in both sync and verify passes
      const doc7IncSym = path.join(docsDir, 'case7-inc-sym.md');
      const orig7IncSym = mkDoc('inc.cpp#step', incompleteSnippet, 'incomplete sym decl');
      fs.writeFileSync(doc7IncSym, orig7IncSym, 'utf8');
      const r7IncSym = renderTarget(doc7IncSym, null, { quiet: true, repo: repoDir, syncRefs: true, strict: false });
      assert.equal(r7IncSym.syncSummary[0].blocked, 1);
      assert.equal(fs.readFileSync(doc7IncSym, 'utf8'), orig7IncSym);
      assert.ok(r7IncSym.warnings.some(w => /INCOMPLETE_DECLARATION/.test(w)));
      assert.throws(() => renderTarget(doc7IncSym, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true }), /Strict quality gate failed/);

      // 7b) Unbounded declaration exceeding MAX_DECL_HEADER_LINES (>16 lines before `{`) abstains safely
      const longParams = Array.from({ length: 18 }, (_, i) => `    double p${i}${i < 17 ? ',' : ''}`).join('\n');
      const longDeclA = `double big(\n${longParams}\n) {\n    int y = 1;\n    y += 3;\n    return y + p0;\n}`;
      const longDeclB = `double big(\n${longParams.replace('double p17', 'int p17')}\n) {\n    int y = 1;\n    y += 3;\n    return y + p0;\n}`;
      const cpp7Long = path.join(repoDir, 'long.cpp');
      const doc7Long = path.join(docsDir, 'case7-long.md');
      fs.writeFileSync(cpp7Long, `${longDeclB}\n`, 'utf8');
      const orig7Long = mkDoc('long.cpp:30-54#big', longDeclA, 'long decl');
      fs.writeFileSync(doc7Long, orig7Long, 'utf8');
      const r7Long = renderTarget(doc7Long, null, { quiet: true, repo: repoDir, syncRefs: true, strict: false });
      assert.equal(r7Long.syncSummary[0].blocked, 1);
      assert.equal(r7Long.syncSummary[0].changed, false);
      assert.equal(fs.readFileSync(doc7Long, 'utf8'), orig7Long);
      assert.ok(r7Long.syncSummary[0].warnings.some(w => /INCOMPLETE_DECLARATION/.test(w)));
      assert.throws(() => renderTarget(doc7Long, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true }), /Strict quality gate failed/);

      // 7c) Ambiguous multiline declarations (two identical-signature multiline candidates) must block with AMBIGUOUS_SYMBOL
      const cpp7Amb = path.join(repoDir, 'ambig.cpp');
      const doc7Amb = path.join(docsDir, 'case7-ambig.md');
      const dupMulti = dblMulti.replace('y *= 2;', 'y *= 9;');
      fs.writeFileSync(cpp7Amb, `namespace a {\n${dupMulti}\n}\n\nnamespace b {\n${dupMulti}\n}\n`, 'utf8');
      const orig7Amb = mkDoc('ambig.cpp:30-36#step', dblMulti, 'ambiguous multiline');
      fs.writeFileSync(doc7Amb, orig7Amb, 'utf8');
      const r7Amb = renderTarget(doc7Amb, null, { quiet: true, repo: repoDir, syncRefs: true, strict: false });
      assert.equal(r7Amb.syncSummary[0].blocked, 1);
      assert.equal(r7Amb.syncSummary[0].changed, false);
      assert.equal(fs.readFileSync(doc7Amb, 'utf8'), orig7Amb);
      assert.ok(r7Amb.syncSummary[0].warnings.some(w => /AMBIGUOUS_SYMBOL/.test(w)));
      assert.throws(() => renderTarget(doc7Amb, null, { quiet: true, repo: repoDir, syncRefs: true, strict: true }), /Strict quality gate failed/);
    });
  });
});

describe('Suite 11: Inherited Book-Wide #term-* Glossary & llms.txt v2', () => {
  it('inherits ancestor #term-* definitions cleanly under --strict, flags conflicting duplicates, and emits llms.txt v2 reverse index & glossary', () => {
    withTempDir('mousepad-glossary-inherit-', dir => {
      fs.mkdirSync(path.join(dir, 'concepts'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'overview.md'), `# Inference Engine Guide

- **Purpose**: Architecture of paged attention and KV cache management.

## Spine

See [Scheduler](#ref-sched).

## Reference Code

<a id="ref-sched"></a>
<details><summary><code>src/sched.cpp:10-25</code> — Batch scheduler</summary>

\`\`\`cpp start=10
void schedule_batch() {}
\`\`\`
</details>

## Glossary

- <a id="term-kv-cache"></a>**KV Cache**: Key/Value activation blocks stored per layer to avoid recomputing past tokens.
`, 'utf8');

      fs.writeFileSync(path.join(dir, 'concepts', 'attention.md'), `# Attention Decoding

- **Parent**: [Inference Engine Guide](../overview.md)
- **Intent**: Trace decode-time memory reads from KV Cache.

## Decode Loop

During decode, each token reads the [KV Cache](#term-kv-cache) via [Attention Kernel](#ref-attn).

## Reference Code

<a id="ref-attn"></a>
<details><summary><code>src/attn.cu:40-62</code> — Paged attention kernel</summary>

\`\`\`cuda start=40
__global__ void paged_attn() {}
\`\`\`
</details>
`, 'utf8');

      // 1) Ancestor term inheritance passes --strict with zero warnings (neither unresolved on child nor unused on parent)
      const res = renderTarget(dir, null, { quiet: true, strict: true });
      assert.equal(res.warnings.length, 0, `Expected 0 warnings with inherited term, got: ${res.warnings.join('; ')}`);

      const childHtml = fs.readFileSync(path.join(dir, 'concepts', 'attention.html'), 'utf8');
      assert.ok(checkInlineScripts(childHtml) >= 2);
      assert.match(childHtml, /class="term-btn" data-term="term-kv-cache"/, 'Inherited term link must upgrade to interactive .term-btn');
      assert.match(childHtml, /"inheritedFrom":\{"relHtml":"overview\.html","href":"\.\.\/overview\.html","title":"Inference Engine Guide"\}/);
      assert.match(childHtml, /Defined in: /);
      assert.equal(/[\uAC00-\uD7A3]/.test(childHtml), false, 'English HTML with inherited glossary must contain zero Korean characters');

      // 2) llms.txt v2 includes Covers:, Source-to-Chapter Reverse Index, and Canonical Glossary
      const llmsTxt = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      assert.match(llmsTxt, /Covers: `src\/sched\.cpp:10-25`/);
      assert.match(llmsTxt, /Covers: `src\/attn\.cu:40-62`/);
      assert.match(llmsTxt, /## Source-to-Chapter Reverse Index/);
      assert.match(llmsTxt, /- `src\/attn\.cu` -> \[Attention Decoding\]\(\.\/concepts\/attention\.md#ref-attn\)/);
      assert.match(llmsTxt, /- `src\/sched\.cpp` -> \[Inference Engine Guide\]\(\.\/overview\.md#ref-sched\)/);
      assert.match(llmsTxt, /## Canonical Glossary/);
      assert.match(llmsTxt, /- \*\*KV Cache\*\* \(\[Inference Engine Guide\]\(\.\/overview\.md#term-kv-cache\)\): Key\/Value activation blocks/);

      // 3) Conflicting duplicate definition in another chapter triggers a warning
      fs.writeFileSync(path.join(dir, 'concepts', 'conflict.md'), `# Conflicting Chapter

- **Parent**: [Inference Engine Guide](../overview.md)
- **Intent**: Test duplicate glossary conflict detection.

See [KV Cache](#term-kv-cache).

## Glossary

- <a id="term-kv-cache"></a>**KV Cache**: A completely different conflicting definition.
`, 'utf8');
      const confRes = renderTarget(dir, null, { quiet: true, strict: false });
      assert.ok(
        confRes.warnings.some(w => /duplicate conflicting #term-kv-cache/.test(w)),
        `Expected duplicate conflicting #term-kv-cache warning, got: ${confRes.warnings.join('; ')}`
      );
    });
  });
});

describe('Suite 12: file:///-Safe search-index.js & Ctrl/Cmd+K Book Omnibox', () => {
  it('emits vm.Script-valid search-index.js (zero fetch) indexing chapters, headings, terms, refs, and predicts with clean ko/en locale', () => {
    withTempDir('mousepad-search-en-', dir => {
      fs.mkdirSync(path.join(dir, 'arch'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'overview.md'), `# GPU Memory Handbook

- **Purpose**: HBM bandwidth and coalescing guide.
- **Contrast**: GPU Warp Coalescing vs CPU Cache Line Prefetch

## Memory Hierarchy

See [Coalescing](#term-coalesce) and [Loader](#ref-load).

<details>
<summary>Predict: Does stride-2 float4 access waste half the 128B sector?</summary>

Yes, non-contiguous strides leave unused lanes per memory transaction.
</details>

## Reference Code

<a id="ref-load"></a>
<details><summary><code>src/mem.cu:12-20</code> — Coalesced load</summary>

\`\`\`cuda start=12
float4 v = ptr[tid];
\`\`\`
</details>

## Glossary

- <a id="term-coalesce"></a>**Coalescing**: Merging adjacent warp thread loads into minimum 32B/128B transactions.
`, 'utf8');
      fs.writeFileSync(path.join(dir, 'arch', 'banks.md'), `# Shared Memory Banks

- **Parent**: [GPU Memory Handbook](../overview.md)
- **Intent**: Analyze 32-way bank conflicts.

## Padding Fix

Use [Coalescing](#term-coalesce) alongside +1 padding.
`, 'utf8');

      const res = renderTarget(dir, null, { quiet: true, strict: true });
      assert.equal(res.warnings.length, 0);

      const searchJs = fs.readFileSync(path.join(dir, 'search-index.js'), 'utf8');
      new vm.Script(searchJs);
      const sCtx = { window: {} };
      vm.runInNewContext(searchJs, sCtx);
      const idx = sCtx.window.__MOUSEPAD_SEARCH__;
      assert.ok(Array.isArray(idx) && idx.length >= 7);
      assert.ok(idx.some(it => it.kind === 'chapter' && it.title === 'GPU Memory Handbook'));
      assert.ok(idx.some(it => it.kind === 'heading' && it.title === 'Memory Hierarchy' && it.anchor));
      assert.ok(idx.some(it => it.kind === 'term' && it.title === 'Coalescing' && it.anchor === 'term-coalesce'));
      assert.ok(idx.some(it => it.kind === 'ref' && it.title === 'src/mem.cu:12-20' && it.anchor === 'ref-load'));
      assert.ok(idx.some(it => it.kind === 'predict' && it.anchor === 'p-1'));

      const navJs = fs.readFileSync(path.join(dir, 'nav.js'), 'utf8');
      new vm.Script(navJs);
      assert.equal(/\bfetch\s*\(/.test(navJs), false, 'nav.js must never use fetch() for file:/// safety');
      assert.equal(/\bfetch\s*\(/.test(searchJs), false, 'search-index.js must never use fetch()');
      assert.match(navJs, /bnOpenSearch/);
      assert.match(navJs, /bnRecallToggle/);
      assert.match(navJs, /bnCopyAllFuzzy/);
      assert.match(navJs, /bnExportJson/);
      assert.match(navJs, /bnImportJson/);
      assert.match(navJs, /"searchSources":\s*"Source Files"/);
      assert.match(navJs, /"recallDue":\s*"7d\+ review"/);

      // Verify Book-Wide Recall Queue ordering & 7d+ time-decay logic directly in VM
      const navCtx = { window: {}, document: undefined };
      vm.runInNewContext(navJs, navCtx);
      const computeRecall = navCtx.window.__MOUSEPAD_COMPUTE_RECALL__;
      assert.equal(typeof computeRecall, 'function');
      const now = 1_800_000_000_000;
      const eightDaysAgo = now - 8 * 86400 * 1000;
      const twoDaysAgo = now - 2 * 86400 * 1000;
      const nodes = [
        { id: 'overview.html', relHtml: 'overview.html', relMd: 'overview.md', title: 'Overview', predicts: [{ id: 'p-1', question: 'Q1 due' }, { id: 'p-2', question: 'Q2 recent' }] },
        { id: 'arch/banks.html', relHtml: 'arch/banks.html', relMd: 'arch/banks.md', title: 'Banks', predicts: [{ id: 'p-1', question: 'Q3 fuzzy' }, { id: 'p-2', question: 'Q4 unanswered' }] },
        { id: 'unread.html', relHtml: 'unread.html', relMd: 'unread.md', title: 'Unread', predicts: [{ id: 'p-1', question: 'Q5 unread' }] }
      ];
      const readMap = { 'overview.html': true, 'arch/banks.html': true };
      const reviewStore = {
        'overview.html': { 'p-1': { status: 'gotit', ts: eightDaysAgo }, 'p-2': { status: 'gotit', ts: twoDaysAgo } },
        'arch/banks.html': { 'p-1': { status: 'fuzzy', q: 'Q3 fuzzy' } } // backward-compatible record without ts
      };
      const rq = computeRecall(nodes, readMap, reviewStore, now);
      assert.deepEqual(Array.from(rq.items, x => `${x.bucket}:${x.question}`), [
        'fuzzy:Q3 fuzzy',
        'unanswered:Q4 unanswered',
        'due:Q1 due'
      ]);

      const html = fs.readFileSync(path.join(dir, 'overview.html'), 'utf8');
      assert.match(html, /<script src="\.\/search-index\.js"><\/script>/);
      assert.match(html, /id="p-1"/, 'Predict card must expose #p-1 anchor for Omnibox jump');
      assert.equal(/[\uAC00-\uD7A3]/.test(html), false, 'English HTML with Omnibox must contain zero Korean characters');
      assert.equal(/[\uAC00-\uD7A3]/.test(searchJs), false, 'English search-index.js must contain zero Korean characters');
    });

    withTempDir('mousepad-search-ko-', dir => {
      fs.writeFileSync(path.join(dir, 'overview.md'), '# 메모리 구조\n\n- **문서 목적**: 캐시 라인 분석.\n\n## 핵심 개념\n설명.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'child.md'), '# 세부 분석\n\n- **상위 문서**: [메모리 구조](./overview.md)\n- **탐구 의도**: 상세 구조.\n', 'utf8');
      const res = renderTarget(dir, null, { quiet: true, strict: true });
      assert.equal(res.warnings.length, 0);
      const navJs = fs.readFileSync(path.join(dir, 'nav.js'), 'utf8');
      new vm.Script(navJs);
      assert.match(navJs, /"searchBtn":\s*"검색"/);
      assert.match(navJs, /"searchSources":\s*"소스 파일"/);
    });
  });
});

describe('Suite 13: Bidirectional SVG focusGroup <-> #ref-* Coupling & --strict Validation', () => {
  it('emits data-ref & data-ref-highlight on focusGroup, wires stage source viewer, and flags dead data-ref under --strict', () => {
    const c = new SvgCanvas(720, 220, 'svg_ref_couple');
    c.focusGroup('step1', { step: 1, title: 'Load', tip: 'Fetch indices' }, () => {
      c.tensorSlab(40, 60, 120, 90, { label: 'Idx', sublabel: '[B, T]' });
    });
    c.focusGroup('step2', { step: 2, title: 'Gather', tip: 'Gather KV rows', ref: '#ref-gather', highlight: '6-7' }, () => {
      c.tensorSlab(260, 60, 140, 90, { label: 'KV Gather', sublabel: '[B, H, d]' });
    });
    const okOut = c.render();
    assert.equal(okOut.warnings.length, 0, `Expected 0 SVG warnings, got: ${okOut.warnings.join('; ')}`);
    assert.match(okOut.svg, /data-ref="ref-gather"/);
    assert.match(okOut.svg, /data-ref-highlight="6-7"/);
    assert.match(okOut.svg, /data-focus-label="Gather"/);

    withTempDir('mousepad-svg-ref-', dir => {
      fs.mkdirSync(path.join(dir, 'figs'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'figs', 'gather.svg'), okOut.svg, 'utf8');

      const mdPath = path.join(dir, 'overview.md');
      fs.writeFileSync(mdPath, `# KV Gather Pipeline

> **Watch Point**: Click Gather to inspect the exact kernel lines.

![KV Gather flow](./figs/gather.svg)

## Reference Code

<a id="ref-gather"></a>
<details><summary><code>src/kv.cu:5-9</code> — Gather kernel</summary>

\`\`\`cuda start=5
__global__ void gather_kv() {
  int row = table[idx];
  out[tid] = cache[row];
}
\`\`\`
</details>
`, 'utf8');

      // Cited exclusively through SVG data-ref -> must pass --strict with 0 warnings (no false unused #ref-gather)
      const res = renderTarget(mdPath, null, { quiet: true, strict: true });
      assert.equal(res.warnings.length, 0, `Expected 0 warnings when SVG cites #ref-gather, got: ${res.warnings.join('; ')}`);
      const html = fs.readFileSync(path.join(dir, 'overview.html'), 'utf8');
      assert.ok(checkInlineScripts(html) >= 2);
      assert.match(html, /class="mp-focus"[^>]*data-ref="ref-gather"[^>]*data-ref-highlight="6-7"/);
      assert.match(html, /stage-src-btn/);
      assert.match(html, /parseHighlightSpec/);
      assert.equal(/[\uAC00-\uD7A3]/.test(html), false, 'English HTML with SVG-ref coupling must contain zero Korean characters');

      // Dead data-ref="ref-typo" must fail --strict
      const badSvg = new SvgCanvas(400, 140, 'svg_ref_bad');
      badSvg.focusGroup('bad', { step: 1, title: 'Bad', ref: 'ref-typo' }, () => {
        badSvg.tensorSlab(40, 30, 100, 70, { label: 'Oops' });
      });
      fs.writeFileSync(path.join(dir, 'figs', 'bad.svg'), badSvg.render().svg, 'utf8');
      fs.writeFileSync(mdPath, '# Bad SVG Ref\n\n![Broken](./figs/bad.svg)\n', 'utf8');
      const badRes = renderTarget(mdPath, null, { quiet: true, strict: false });
      assert.ok(
        badRes.warnings.some(w => /unresolved data-ref="ref-typo"/.test(w)),
        `Expected unresolved data-ref="ref-typo" warning, got: ${badRes.warnings.join('; ')}`
      );
      assert.throws(() => renderTarget(mdPath, null, { quiet: true, strict: true }), /Strict quality gate failed/);
    });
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

      const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
      const agyManifest = JSON.parse(fs.readFileSync(path.join(agyOut, 'mousepad', 'plugin.json'), 'utf8'));
      const claudeManifest = JSON.parse(fs.readFileSync(path.join(claudeOut, 'mousepad', '.claude-plugin', 'plugin.json'), 'utf8'));
      assert.equal(agyManifest.version, pkg.version, 'Antigravity plugin.json version must stay synced with package.json');
      assert.equal(claudeManifest.version, pkg.version, 'Claude plugin.json version must stay synced with package.json');
    });
  });
});
