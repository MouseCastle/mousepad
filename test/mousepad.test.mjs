import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { formatLangLabel, highlightLine } from '../tools/render/highlight.mjs';
import { renderTex, findUnknownTexCommands } from '../tools/render/tex-math.mjs';
import { renderTarget, auditPedagogicalCompleteness, computePreloadWindow } from '../tools/render/md-to-html.mjs';
import { buildLearnerHandoffPrompt } from '../tools/render/html-template.mjs';
import { compileDemoSource } from '../tools/render/demo-compiler.mjs';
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
</head><body><button id="stepBtn">Next</button><canvas id="c" width="200" height="100"></canvas><script>const c=document.getElementById('c').getContext('2d');let n=1;function d(){c.clearRect(0,0,200,100);c.fillRect(10,10,20*n,20);}document.getElementById('stepBtn').addEventListener('click',()=>{n++;d();});d();</script></body></html>`;
      fs.writeFileSync(demo1Path, demo1Orig, 'utf8');

      const demo2Path = path.join(dir, 'demos', 'overview-sim.html');
      const demo2Orig = `<!DOCTYPE html><html data-theme="light"><head><title>Token Flow Demo — mousepad</title></head><body><button id="playBtn">Play</button><span id="st">0</span><script>document.getElementById('playBtn').addEventListener('click',()=>{document.getElementById('st').textContent='1';});</script></body></html>`;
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
      fs.writeFileSync(path.join(dir, 'demos', 'good.html'), '<!DOCTYPE html><html data-theme="light"><head><title>Good</title></head><body><button id="stepBtn">Step</button><canvas id="cv" width="200" height="100"></canvas><script>const ctx=document.getElementById("cv").getContext("2d");let s=1;function d(){ctx.clearRect(0,0,200,100);ctx.fillRect(10,10,s*15,20);}document.getElementById("stepBtn").addEventListener("click",()=>{s++;d();});d();</script></body></html>', 'utf8');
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

describe('Suite 10: Authored Knowledge Snapshot Preservation, Incremental Learning & General-Purpose Coverage', () => {
  it('preserves authored snapshots across source mutation/move/rename/deletion/repo removal while keeping internal strict validation and rejecting removed sync options', () => {
    withTempDir('mousepad-snapshot-', dir => {
      const repoDir = path.join(dir, 'external-repo');
      const docsDir = path.join(dir, 'docs');
      fs.mkdirSync(path.join(repoDir, 'src'), { recursive: true });
      fs.mkdirSync(docsDir, { recursive: true });

      const srcFile = path.join(repoDir, 'src', 'queue.cpp');
      fs.writeFileSync(srcFile, [
        'int dequeue(Ring& q) {',
        '    if (q.empty()) return -1;',
        '    int val = q.buf[q.head];',
        '    q.head = (q.head + 1) % q.cap;',
        '    return val;',
        '}'
      ].join('\n') + '\n', 'utf8');

      const docPath = path.join(docsDir, 'overview.md');
      const origMd = `# Bounded Ring Queue Snapshot

- **Purpose**: Explain the head/tail wrap-around invariant of a bounded queue (captured snapshot from v1.0).

## Core Invariant

The consumer advances \`head\` modulo capacity only after reading the slot; see [\`src/queue.cpp:1-6\`](#ref-dequeue) for the captured historical excerpt and [Wrap-Around](#term-wrap) for the modular arithmetic rule.

## Reference Code

<a id="ref-dequeue"></a>
<details><summary><code>src/queue.cpp:1-6</code> — Historical dequeue snapshot (v1.0)</summary>

\`\`\`cpp start=1 highlight=4
int dequeue(Ring& q) {
    if (q.empty()) return -1;
    int val = q.buf[q.head];
    q.head = (q.head + 1) % q.cap;
    return val;
}
\`\`\`
</details>

## Glossary

- <a id="term-wrap"></a>**Wrap-Around**: Returning an index to 0 when it reaches the buffer capacity \`cap\`.
`;
      fs.writeFileSync(docPath, origMd, 'utf8');

      const assertSnapshotIntact = (stage) => {
        const res = renderTarget(docPath, null, { quiet: true, strict: true });
        assert.equal(res.warnings.length, 0, `${stage}: expected 0 internal warnings`);
        assert.equal(fs.readFileSync(docPath, 'utf8'), origMd, `${stage}: authored markdown and excerpt must remain unchanged`);
        const html = fs.readFileSync(path.join(docsDir, 'overview.html'), 'utf8');
        assert.ok(checkInlineScripts(html) >= 2);
        assert.ok(html.includes('q.head = (q.head + 1) % q.cap;'), `${stage}: rendered HTML must preserve captured excerpt`);
        assert.ok(html.includes('src/queue.cpp:1-6'), `${stage}: rendered HTML must preserve historical citation label`);
      };

      // 1) Initial render with external repo present
      assertSnapshotIntact('initial');

      // 2) Modify the original source file
      fs.writeFileSync(srcFile, 'int dequeue(Ring& q) {\n    return q.pop_front();\n}\n', 'utf8');
      assertSnapshotIntact('after source edit');

      // 3) Move and rename the original function
      fs.writeFileSync(srcFile, '// header\n// moved\nint pop_item(Ring& q) {\n    return q.pop_front();\n}\n', 'utf8');
      assertSnapshotIntact('after move and rename');

      // 4) Delete the original source file
      fs.rmSync(srcFile, { force: true });
      assertSnapshotIntact('after source file deletion');

      // 5) Remove access to the entire external repository
      fs.rmSync(repoDir, { recursive: true, force: true });
      assertSnapshotIntact('after entire repo removal');

      // 6) Obsolete external-sync options must be rejected explicitly (programmatic & CLI), never silently ignored
      for (const [optName, optVal] of [['repo', '.'], ['syncRefs', true], ['changed', 'src/queue.cpp'], ['gitDiff', 'HEAD']]) {
        assert.throws(
          () => renderTarget(docPath, null, { quiet: true, [optName]: optVal }),
          /was removed: MousePad documents are standalone authored knowledge snapshots/
        );
      }
      const cli = path.join(REPO_ROOT, 'tools', 'render', 'md-to-html.mjs');
      for (const badArgs of [['--repo', '.'], ['--sync-refs'], ['--changed', 'a.cpp'], ['--git-diff', 'HEAD'], ['--unknown-flag']]) {
        const proc = spawnSync(process.execPath, [cli, docPath, ...badArgs], { encoding: 'utf8' });
        assert.notEqual(proc.status, 0, `CLI must reject ${badArgs.join(' ')}`);
        assert.match(proc.stderr, /was removed|Unknown option/);
      }

      // 7) Internal document integrity validation remains active under --strict
      const brokenMd = path.join(docsDir, 'broken.md');
      fs.writeFileSync(brokenMd, '# Broken Internal Links\n\nSee [Missing Ref](#ref-missing) and [Dead Doc](./missing.md).\n', 'utf8');
      assert.throws(() => renderTarget(brokenMd, null, { quiet: true, strict: true }), /Strict quality gate failed/);
    });
  });

  it('supports incremental learning by appending a new chapter without mutating existing chapters while updating navigation and glossary inheritance', () => {
    withTempDir('mousepad-incremental-', dir => {
      fs.mkdirSync(path.join(dir, 'concepts'), { recursive: true });

      const overviewPath = path.join(dir, 'overview.md');
      const ch1Path = path.join(dir, 'concepts', 'bayes-rule.md');
      const overviewOrig = `# Probability & Belief Updating

- **Purpose**: Build intuition for updating beliefs when new evidence arrives.

## Starting Point

Whenever new evidence arrives, we update our [Prior](#term-prior) into a [Posterior](#term-posterior).

## Glossary

- <a id="term-prior"></a>**Prior**: Initial probability assigned to a hypothesis before observing new evidence.
- <a id="term-posterior"></a>**Posterior**: Revised probability of a hypothesis after conditioning on observed evidence.
`;
      const ch1Orig = `# Bayes' Rule Derivation

- **Parent**: [Probability & Belief Updating](../overview.md)
- **Intent**: Derive how likelihood ratios transform a prior into a posterior.

## Conditional Form

$$P(H \\mid E) = \\frac{P(E \\mid H) P(H)}{P(E)}$$

Notice how the [Prior](#term-prior) scales by the likelihood to yield the [Posterior](#term-posterior).
`;
      fs.writeFileSync(overviewPath, overviewOrig, 'utf8');
      fs.writeFileSync(ch1Path, ch1Orig, 'utf8');

      const r1 = renderTarget(dir, null, { quiet: true, strict: true });
      assert.equal(r1.warnings.length, 0);
      assert.equal(r1.manifest.nodes.length, 2);

      // Append a new chapter building on previously established glossary concepts
      const ch2Path = path.join(dir, 'concepts', 'monty-hall.md');
      fs.writeFileSync(ch2Path, `# Monty Hall Through Bayes' Rule

- **Parent**: [Bayes' Rule Derivation](./bayes-rule.md)
- **Intent**: Apply belief updating to explain why switching doors doubles the win probability.
- **Contrast**: Equal Door Intuition (1/2) vs Constrained Host Reveal (2/3)

## Why Switching Wins

Starting from a uniform [Prior](#term-prior) of $1/3$, the host's constrained reveal shifts the [Posterior](#term-posterior) onto the remaining unopened door ($2/3$). See [Bayes' Rule](./bayes-rule.md) for the exact ratio.
`, 'utf8');

      const r2 = renderTarget(dir, null, { quiet: true, strict: true });
      assert.equal(r2.warnings.length, 0);
      assert.equal(r2.manifest.nodes.length, 3);

      // Existing chapters must remain untouched byte-for-byte
      assert.equal(fs.readFileSync(overviewPath, 'utf8'), overviewOrig);
      assert.equal(fs.readFileSync(ch1Path, 'utf8'), ch1Orig);

      // Navigation, llms.txt, search-index.js, and inherited terms stay consistent
      const navJs = fs.readFileSync(path.join(dir, 'nav.js'), 'utf8');
      new vm.Script(navJs);
      assert.match(navJs, /concepts\/monty-hall\.html/);

      const llmsTxt = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      assert.match(llmsTxt, /Monty Hall Through Bayes' Rule/);
      assert.match(llmsTxt, /## Canonical Glossary/);

      const ch2Html = fs.readFileSync(path.join(dir, 'concepts', 'monty-hall.html'), 'utf8');
      assert.ok(checkInlineScripts(ch2Html) >= 2);
      assert.match(ch2Html, /class="term-btn" data-term="term-posterior"/);
      assert.match(ch2Html, /href="\.\/bayes-rule\.html"/);
    });
  });

  it('renders and strictly validates general-purpose subjects (education, math, science, history, procedures, conceptual, software) with zero source repository', () => {
    withTempDir('mousepad-general-domains-', dir => {
      fs.mkdirSync(path.join(dir, 'concepts'), { recursive: true });
      fs.mkdirSync(path.join(dir, 'guide'), { recursive: true });
      fs.mkdirSync(path.join(dir, 'architecture'), { recursive: true });
      fs.mkdirSync(path.join(dir, 'figs'), { recursive: true });

      // Generate valid SVGs for math & history chapters
      const mathSvg = new SvgCanvas(460, 220, 'ftc_area');
      const ax = mathSvg.axisFrame(60, 24, 360, 150, {
        xLabel: 'x', yLabel: 'f(x)', xDomain: [0, 4], yDomain: [0, 4],
        xTicks: [0, 1, 2, 3, 4], yTicks: [0, 2, 4]
      });
      mathSvg.polyline([ax.map(0, 0.5), ax.map(2, 2.0), ax.map(4, 3.5)], { stroke: PALETTE.blue, strokeWidth: 2.5 });
      const mathSvgOut = mathSvg.render();
      assert.equal(mathSvgOut.warnings.length, 0);
      fs.writeFileSync(path.join(dir, 'figs', 'ftc.svg'), mathSvgOut.svg, 'utf8');

      const histSvg = new SvgCanvas(640, 150, 'press_timeline');
      histSvg.timelineTrack(24, 24, 590, [
        { label: 'Mainz', events: [{ start: 0, end: 15, label: 'Movable type' }, { start: 15, end: 30, label: '42-line Bible' }] },
        { label: 'Europe', events: [{ start: 20, end: 60, label: '250+ cities' }] }
      ], { total: 60, unit: 'yr' });
      const histSvgOut = histSvg.render();
      assert.equal(histSvgOut.warnings.length, 0, `Unexpected history SVG warnings: ${histSvgOut.warnings.join('; ')}`);
      fs.writeFileSync(path.join(dir, 'figs', 'press.svg'), histSvgOut.svg, 'utf8');

      // 1) General education (root)
      fs.writeFileSync(path.join(dir, 'overview.md'), `# Learning & Reasoning Handbook

- **Purpose**: General-purpose knowledge snapshots across education, mathematics, science, history, craft, and systems.

## How Retrieval Strengthens Memory

Testing yourself via [Active Recall](#term-recall) strengthens retention more reliably than passive rereading.

## Glossary

- <a id="term-recall"></a>**Active Recall**: Retrieving an explanation or derivation from memory before checking reference notes.
`, 'utf8');

      // 2) Mathematics
      fs.writeFileSync(path.join(dir, 'concepts', 'calculus-ftc.md'), `# Fundamental Theorem of Calculus

- **Parent**: [Learning & Reasoning Handbook](../overview.md)
- **Intent**: Connect accumulated area under a curve to antiderivatives.

## Area and Rate of Change

> **Watch Point**: Observe how the shaded area grows at a rate equal to the curve height $f(x)$.

![Area accumulation curve](../figs/ftc.svg)

$$\\frac{d}{dx} \\int_a^x f(t)\\,dt = f(x)$$

<details>
<summary>Derivation via Mean Value Theorem</summary>

For small $h > 0$, the strip area between $x$ and $x+h$ lies between $h \\min f$ and $h \\max f$, so dividing by $h$ approaches $f(x)$ as $h \\to 0$.
</details>
`, 'utf8');

      // 3) Science
      fs.writeFileSync(path.join(dir, 'concepts', 'photosynthesis.md'), `# Light Reactions vs Calvin Cycle

- **Parent**: [Learning & Reasoning Handbook](../overview.md)
- **Intent**: Separate energy capture from carbon fixation in chloroplasts.

## Two Coupled Stages

Light-dependent reactions split water and generate ATP/NADPH in the thylakoid membrane, while [Carbon Fixation](#term-fixation) uses that chemical energy in the stroma.

## Glossary

- <a id="term-fixation"></a>**Carbon Fixation**: Incorporating atmospheric $\\text{CO}_2$ into organic triose sugars during the Calvin cycle.
`, 'utf8');

      // 4) History
      fs.writeFileSync(path.join(dir, 'concepts', 'printing-press.md'), `# Diffusion of Movable-Type Printing

- **Parent**: [Learning & Reasoning Handbook](../overview.md)
- **Intent**: Trace how falling book reproduction costs reshaped European literacy between 1440 and 1500.

## Rapid Urban Spread

> **Watch Point**: Notice how printing shops spread across hundreds of cities within five decades.

![Printing press diffusion timeline](../figs/press.svg)

Historical assumption: survival counts of incunabula provide a lower bound on total print runs.
`, 'utf8');

      // 5) Practical procedures
      fs.writeFileSync(path.join(dir, 'guide', 'sourdough-fermentation.md'), `# Sourdough Bulk Fermentation Guide

- **Parent**: [Learning & Reasoning Handbook](../overview.md)
- **Intent**: Provide a repeatable temperature-aware fermentation workflow.

## Step-by-Step Procedure

1. Mix flour and water ($70\\%$ hydration) and rest 30 minutes for autolyse.
2. Fold in active starter ($20\\%$) and salt ($2\\%$).
3. Perform 4 coil folds at 30-minute intervals until dough rises $50\\%$ at $24^\\circ\\text{C}$.
`, 'utf8');

      // 6) Conceptual reasoning
      fs.writeFileSync(path.join(dir, 'concepts', 'opportunity-cost.md'), `# Opportunity Cost and Trade-Offs

- **Parent**: [Learning & Reasoning Handbook](../overview.md)
- **Intent**: Contrast explicit accounting costs against foregone next-best alternatives.

## Hidden Trade-Offs

<details>
<summary>Predict: If you already bought a non-refundable ticket, should its price influence whether you attend?</summary>

No—the ticket price is a sunk cost; only the opportunity cost of your remaining time matters going forward.
</details>

Use [Active Recall](#term-recall) to test this distinction on a real scheduling decision.
`, 'utf8');

      // 7) Software engineering (conceptual + illustrative pseudocode, no external repo)
      fs.writeFileSync(path.join(dir, 'architecture', 'producer-consumer.md'), `# Producer-Consumer Backpressure

- **Parent**: [Learning & Reasoning Handbook](../overview.md)
- **Intent**: Explain bounded queues and backpressure using conceptual pseudocode.

## Illustrative Pseudocode (Not Verbatim Production Code)

\`\`\`text
while producer has item:
  wait until queue.size < capacity
  queue.push(item)
  signal consumer
\`\`\`

Bounded capacity prevents unbounded memory growth when producers outpace consumers.
`, 'utf8');

      const res = renderTarget(dir, null, { quiet: true, strict: true });
      assert.equal(res.warnings.length, 0, `Expected 0 warnings across 7 general-purpose domains, got: ${res.warnings.join('; ')}`);
      assert.equal(res.docs.length, 7);
      assert.equal(res.manifest.nodes.length, 7);

      for (const doc of res.docs) {
        const html = fs.readFileSync(doc.htmlPath, 'utf8');
        assert.ok(checkInlineScripts(html) >= 2, `Invalid inline script in ${doc.relKey}`);
      }
      const mathHtml = fs.readFileSync(path.join(dir, 'concepts', 'calculus-ftc.html'), 'utf8');
      assert.match(mathHtml, /<svg\b/);
      assert.match(mathHtml, /math-block/);

      const navJs = fs.readFileSync(path.join(dir, 'nav.js'), 'utf8');
      const searchJs = fs.readFileSync(path.join(dir, 'search-index.js'), 'utf8');
      new vm.Script(navJs);
      new vm.Script(searchJs);
      assert.equal(navJs.includes('bn-drift-pill'), false, 'nav.js must not include obsolete external-drift UI');
    });
  });
});

describe('Suite 11: Inherited Book-Wide #term-* Glossary & llms.txt', () => {
  it('inherits ancestor #term-* definitions cleanly under --strict, flags conflicting duplicates, and emits llms.txt Covers & Canonical Glossary', () => {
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

      // 2) llms.txt includes Covers: and Canonical Glossary (without external Source-to-Chapter Reverse Index)
      const llmsTxt = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      assert.match(llmsTxt, /Covers: `src\/sched\.cpp:10-25`/);
      assert.match(llmsTxt, /Covers: `src\/attn\.cu:40-62`/);
      assert.doesNotMatch(llmsTxt, /## Source-to-Chapter Reverse Index/);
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
      assert.match(navJs, /"searchSources":\s*"References"/);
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
      assert.match(navJs, /"searchSources":\s*"참조"/);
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

describe('Suite 14: Progressive Visual Primitives, Interactive Helpers & Knowledge Chaining', () => {
  it('renders Phase 1 mathematical/geometric/timeline primitives (Catmull-Rom smoothCurve, vector, angleMark, layoutRow, axisFrame helpers, domain timelineTrack) with 0 warnings', () => {
    const c = new SvgCanvas(840, 380, 'phase1_math_geo');
    const panels = c.layoutRow(24, 40, 792, 300, 2, { gap: 72 });
    assert.equal(panels.length, 2);
    const gap = panels.gapBetween(0);
    assert.ok(gap && gap.x2 > gap.x1);

    const left = c.axisFrame(panels[0].x, panels[0].y, panels[0].w, panels[0].h, {
      xDomain: [-1, 4], yDomain: [-1, 4], xTicks: 5, yTicks: 5, xLabel: 'x', yLabel: 'y'
    });
    left.plotFn(x => 0.5 * x + 1, { xMin: 0, xMax: 3, color: PALETTE.blue });
    left.shadeBetween(x => 0.5 * x + 1, 0, { xMin: 0, xMax: 2, fill: PALETTE.blueFill });
    left.dropGuides(2, 2, { color: PALETTE.teal });
    left.vector(0, 0, 2, 2, { color: PALETTE.navy, label: 'v', labelPos: 'end' });
    const [ox, oy] = left.map(0, 0);
    c.angleMark(ox, oy, 28, 0, 45, { label: 'θ' });
    c.angleMark(ox, oy, 10, 0, 90, { rightAngle: true });

    const right = c.axisFrame(panels[1].x, panels[1].y, panels[1].w, panels[1].h, {
      xDomain: [-1, 4], yDomain: [-1, 4], xTicks: 5, yTicks: 5, xLabel: "x'", yLabel: "y'"
    });
    right.transformedGrid((x, y) => [2 * x + y, 1.5 * y], { xRange: [-1, 2], yRange: [-1, 2] });
    right.plotParametric(t => [t, t * 0.5], { tMin: 0, tMax: 3 });

    c.vector(gap.x1, gap.cy, gap.x2, gap.cy, { label: 'T', labelSide: 'above' });

    // Straight line passed to smoothCurve must stay collinear (every Bezier control point lies on y = x, zero horizontal-tangent wiggle)
    const straightD = c.smoothCurve([[10, 10], [20, 20], [30, 30]]);
    assert.match(straightD, /C 11\.7,11\.7 16\.7,16\.7 20\.0,20\.0/);

    const out = c.render();
    assert.equal(out.warnings.length, 0, `Expected 0 warnings on Phase 1 SVG primitives, got: ${out.warnings.join('; ')}`);
    assert.match(out.svg, /<clipPath id="mp-phase1_math_geo-clip-/);

    // Generalized timelineTrack with arbitrary calendar domain [1540, 1690] & cross-time causal sync
    const tc = new SvgCanvas(840, 240, 'phase1_hist_timeline');
    tc.timelineTrack(24, 30, 792, [
      { label: 'Astronomy', events: [{ start: 1543, end: 1575, label: 'Copernicus' }, { start: 1682, end: 1690, label: 'Principia' }] },
      { label: 'Math', events: [{ start: 1665, end: 1687, label: 'Calculus (1665-87)' }] }
    ], {
      domain: [1540, 1690], unit: '', ticks: 5, rowH: 32, rowGap: 26,
      syncs: [{ from: 1, to: 0, fromT: 1675, toT: 1685, label: 'Methods', lside: 'left' }]
    });
    const tOut = tc.render();
    assert.equal(tOut.warnings.length, 0, `Expected 0 warnings on generalized timelineTrack, got: ${tOut.warnings.join('; ')}`);
    assert.match(tOut.svg, /1540/);
    assert.match(tOut.svg, /1690/);
    assert.match(tOut.svg, /Principia/, 'Narrow bar label must be placed cleanly rather than dropped');
  });

  it('provides createPlotFrame, bindControls, and createPlayback interactive helpers in canvas-primitives.js', async () => {
    const mod = await import('../tools/visual/canvas-primitives.js');
    assert.equal(typeof mod.createPlotFrame, 'function');
    assert.equal(typeof mod.bindControls, 'function');
    assert.equal(typeof mod.createPlayback, 'function');

    const calls = [];
    const mockCtx = {
      save() { calls.push('save'); }, restore() { calls.push('restore'); },
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
      rect() {}, clip() {}, fill() {}, stroke() {}, fillRect() {}, fillText() {},
      setLineDash() {}, translate() {}, rotate() {}
    };
    const pal = { bg: '#fff', surface: '#f1f5f9', hair: '#e2e8f0', border: '#cbd5e1', soft: '#334155', muted: '#64748b', fg: '#0f172a', primary: '#0072b2', warn: '#e07b00', navy: '#002060' };
    const ax = mod.createPlotFrame(mockCtx, 0, 0, 400, 260, {
      xDomain: [-5, 5], yDomain: [-2, 8], xLabel: 'x', yLabel: 'y', palette: pal
    });
    const [sx, sy] = ax.map(2, 3);
    const [ux, uy] = ax.unmap(sx, sy);
    assert.ok(Math.abs(ux - 2) < 1e-6 && Math.abs(uy - 3) < 1e-6, 'unmap(map(x, y)) must round-trip');
    ax.drawCurve([[0, 0], [2, 4]], { color: pal.primary });
    ax.drawVector(0, 0, 1, 2, { label: 'v', labelDx: 4, labelDy: -6 });
    ax.drawPoint(2, 4, { label: 'P' });
    assert.ok(calls.length > 0);

    // Test bindControls with minimal mock elements
    const listeners = {};
    const mkInput = (type, value) => ({
      type, tagName: 'INPUT', value: String(value),
      addEventListener(ev, fn) { listeners[ev] = fn; }
    });
    const outEl = { textContent: '' };
    const inp = mkInput('range', 45);
    let lastChanged = null;
    const ctrls = mod.bindControls({
      angle: { el: inp, out: outEl, format: v => `${v}deg` }
    }, (st, k) => { lastChanged = [k, st[k]]; });
    assert.equal(ctrls.state.angle, 45);
    assert.equal(outEl.textContent, '45deg');
    ctrls.set('angle', 60);
    assert.equal(ctrls.state.angle, 60);
    assert.equal(outEl.textContent, '60deg');
    assert.deepEqual(lastChanged, ['angle', 60]);

    // Test createPlayback step/reset/setTime without rAF dependency
    const frames = [];
    const pb = mod.createPlayback({ getDuration: () => 2.0, stepSize: 0.5, onFrame: t => frames.push(t) });
    pb.step();
    assert.equal(pb.t, 0.5);
    pb.step();
    assert.equal(pb.t, 1.0);
    pb.reset();
    assert.equal(pb.t, 0);
    assert.deepEqual(frames, [0.5, 1.0, 0]);
  });

  it('indexes chapter Sections and optional Notation, Assumptions, and Open Question cues into llms.txt without sidecars', () => {
    withTempDir('mousepad-chaining-', dir => {
      fs.mkdirSync(path.join(dir, 'concepts'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'overview.md'), `# Mechanics Overview

- **Intent**: Introduce classical mechanics from motion to conservation.
- **Notation**: $x(t)$ position, $v(t)$ velocity.
- **Assumptions**: Non-relativistic speeds ($v \\ll c$).

## Roadmap

Start with [kinematics](#term-kin).

## Glossary

- <a id="term-kin"></a>**Kinematics**: Geometric description of motion.
`, 'utf8');

      fs.writeFileSync(path.join(dir, 'concepts', '01-motion.md'), `# 1D Motion

- **Parent**: [Overview](../overview.md)
- **Intent**: Derive constant-acceleration equations from [kinematics](#term-kin).
- **Notation**: $v(t) = v_0 + at$.

## Constant Acceleration

Position evolves quadratically in time.

## Open Question

- How does motion generalize to two dimensions with independent axes?
`, 'utf8');

      const res = renderTarget(dir, null, { quiet: true, strict: true, lang: 'en' });
      assert.equal(res.warnings.length, 0);
      const llms = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      assert.match(llms, /Sections: \[Roadmap\]\(\.\/overview\.md#roadmap\)/);
      assert.match(llms, /Notation: \$x\(t\)\$ position, \$v\(t\)\$ velocity\./);
      assert.match(llms, /Assumptions: Non-relativistic speeds/);
      assert.match(llms, /Sections: \[Constant Acceleration\]\(\.\/concepts\/01-motion\.md#constant-acceleration\)/);
      assert.match(llms, /Open Question: How does motion generalize to two dimensions/);
    });
  });

  it('surfaces clickable section anchors, embedded figures, optional conclusions, and cross-document related links in llms.txt', () => {
    withTempDir('mousepad-chaining-rich-', dir => {
      fs.mkdirSync(path.join(dir, 'figs'), { recursive: true });
      const fig = new SvgCanvas(420, 220, 'braking_fig');
      const cols = fig.layoutCol(16, 16, 388, 188, 2, { gap: 14 });
      assert.equal(cols.length, 2);
      const top = fig.axisFrame(cols[0].x, cols[0].y, cols[0].w, cols[0].h, {
        xDomain: [0, 10], yDomain: [0, 10], showXTicks: false, pad: { l: 44, r: 10, t: 6, b: 8 }
      });
      const bot = fig.axisFrame(cols[1].x, cols[1].y, cols[1].w, cols[1].h, {
        xDomain: [0, 10], yDomain: [0, 100], pad: { l: 44, r: 10, t: 6, b: 28 }
      });
      fig.linkValue(top, bot, 5, { axis: 'x', label: 'x=5' });
      const figOut = fig.render();
      assert.equal(figOut.warnings.length, 0, `Unexpected layoutCol/linkValue warnings: ${figOut.warnings.join('; ')}`);
      fs.writeFileSync(path.join(dir, 'figs', 'braking.svg'), figOut.svg, 'utf8');

      // Test linkZoom (macro -> zoomed inset) with 0 warnings
      const zc = new SvgCanvas(780, 320, 'zoom_test');
      const [zL, zR] = zc.layoutRow(20, 20, 740, 280, 2, { gap: 48 });
      const macro = zc.axisFrame(zL.x, zL.y, zL.w, zL.h, { xDomain: [0, 4], yDomain: [0, 6] });
      const detail = zc.axisFrame(zR.x, zR.y, zR.w, zR.h, { xDomain: [1.5, 2.5], yDomain: [0.6, 2.3] });
      const zBox = zc.linkZoom(macro, detail);
      assert.ok(zBox.w > 0 && zBox.h > 0);
      assert.equal(zc.render().warnings.length, 0);

      fs.writeFileSync(path.join(dir, 'overview.md'), `# Braking Distance

- **Intent**: Derive quadratic braking distance $d = v_0^2 / (2a)$.

![Braking Geometry](./figs/braking.svg)

## Geometric Proof

Area of the velocity triangle equals $d = v_{avg} * T$.

## Key Conclusion

Doubling initial speed $v_0$ quadruples braking distance under uniform deceleration.
`, 'utf8');
      fs.writeFileSync(path.join(dir, 'reaction.md'), `# Reaction Time

- **Parent**: [Braking Distance](./overview.md)
- **Intent**: Add reaction distance $d_r = v_0 * t_r$.
- **Conclusion**: Linear reaction distance dominates at low speeds while quadratic braking dominates at high speeds.

## Combined Stopping Curve

See also [Extension Notes](./extra.md).
`, 'utf8');
      fs.writeFileSync(path.join(dir, 'extra.md'), `# Extension Notes

- **Parent**: [Braking Distance](./overview.md)
- **Intent**: Wet-road friction sensitivity.

## Friction Bounds

Reduced friction scales braking distance inversely with $\\mu$.
`, 'utf8');

      const res = renderTarget(dir, null, { quiet: true, strict: true, lang: 'en' });
      assert.equal(res.warnings.length, 0);
      const llms = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      assert.match(llms, /Read any full `\.md` chapter directly/);
      assert.match(llms, /Figures: \[Braking Geometry\]\(\.\/figs\/braking\.svg\)/);
      assert.match(llms, /Conclusion: \[Key Conclusion\]\(\.\/overview\.md#key-conclusion\)/);
      assert.equal(llms.includes('Conclusion: Doubling initial speed'), false, 'Must not truncate section-based conclusion to its first line');
      assert.match(llms, /Conclusion: Linear reaction distance dominates at low speeds/);
      assert.match(llms, /Related: \[Extension Notes\]\(\.\/extra\.md\)/);
    });
  });

  it('MPAD-01: preserves explicit single-line conclusion metadata and links section-based conclusions (ko/en, multi-line, math, both, absent) without first-line truncation', () => {
    withTempDir('mousepad-mpad01-', dir => {
      fs.mkdirSync(path.join(dir, 'concepts'), { recursive: true });
      const files = {
        'overview.md': `# Braking Overview

- **Intent**: Compare braking distance models across assumptions.

## Roadmap

Core chapters follow below.
`,
        'concepts/en-explicit.md': `# Explicit English Metadata

- **Parent**: [Overview](../overview.md)
- **Conclusion**: Braking distance scales as $d = v_{avg} * T = v_0^2 / (2a)$ for $a > 0$.

## Model

Body text.
`,
        'concepts/ko-explicit.md': `# 한국어 명시 결론

- **상위 문서**: [개요](../overview.md)
- **핵심 결론**: 감속도가 일정할 때 제동 거리는 $d = v_{avg} * T$로 속력의 제곱에 비례한다.

## 유도

본문입니다.
`,
        'concepts/en-section.md': `# Multi-Line English Conclusion

- **Parent**: [Overview](../overview.md)

## Derivation

Base equation.

## Conclusion

Doubling the initial velocity quadruples the braking distance.
This relationship assumes constant deceleration and excludes
reaction time ($t_r = 0$).
`,
        'concepts/ko-section.md': `# 한국어 다중 행 결론

- **상위 문서**: [개요](../overview.md)

## 유도 과정

기본 수식.

## 결론

속력이 두 배이면 제동 거리는 네 배다.
단, 감속도가 같고 반응 시간은 제외한 경우에만 성립한다.
`,
        'concepts/both-forms.md': `# Both Metadata and Section

- **Parent**: [Overview](../overview.md)
- **Takeaway**: Optimal quantity $q^*$ balances price and volume effects under $A * B > 0$.

## Analysis

Detail.

## Conclusion

Full multi-paragraph conclusion with edge cases and exceptions.
Second line qualification must remain in the document.
`,
        'concepts/no-conclusion.md': `# No Conclusion Chapter

- **Parent**: [Overview](../overview.md)

## Notes

Ordinary exploration without a formal conclusion.
`
      };

      for (const [rel, content] of Object.entries(files)) {
        fs.writeFileSync(path.join(dir, rel), content, 'utf8');
      }

      const res = renderTarget(dir, null, { quiet: true, strict: true, lang: 'en' });
      assert.equal(res.warnings.length, 0);

      // Original Markdown files must remain byte-for-byte unchanged
      for (const [rel, content] of Object.entries(files)) {
        assert.equal(fs.readFileSync(path.join(dir, rel), 'utf8'), content, `${rel} must remain unchanged`);
      }

      const llms = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      const enSecHtml = fs.readFileSync(path.join(dir, 'concepts/en-section.html'), 'utf8');
      const koSecHtml = fs.readFileSync(path.join(dir, 'concepts/ko-section.html'), 'utf8');
      const bothHtml = fs.readFileSync(path.join(dir, 'concepts/both-forms.html'), 'utf8');

      // 1 & 5. Explicit English single-line metadata with math preserved
      assert.ok(llms.includes('Conclusion: Braking distance scales as $d = v_{avg} * T = v_0^2 / (2a)$ for $a > 0$.'));
      // 2 & 5. Explicit Korean single-line metadata with math preserved
      assert.ok(llms.includes('Conclusion: 감속도가 일정할 때 제동 거리는 $d = v_{avg} * T$로 속력의 제곱에 비례한다.'));
      // 3. Multi-line English conclusion section -> direct anchor link matching HTML <h2 id="conclusion">
      assert.ok(llms.includes('Conclusion: [Conclusion](./concepts/en-section.md#conclusion)'));
      assert.equal(llms.includes('Doubling the initial velocity quadruples'), false);
      assert.match(enSecHtml, /<h2 id="conclusion">/);
      // 4. Multi-line Korean conclusion section -> direct anchor link matching HTML <h2 id="결론">
      assert.ok(llms.includes('Conclusion: [결론](./concepts/ko-section.md#결론)'));
      assert.equal(llms.includes('속력이 두 배이면 제동 거리는 네 배다.'), false);
      assert.match(koSecHtml, /<h2 id="결론">/);
      // 6. Both explicit metadata and conclusion section -> single Conclusion metadata line + section discoverable in Sections
      assert.ok(llms.includes('Conclusion: Optimal quantity $q^*$ balances price and volume effects under $A * B > 0$.'));
      assert.ok(llms.includes('[Conclusion](./concepts/both-forms.md#conclusion)'));
      assert.equal(llms.includes('Conclusion: [Conclusion](./concepts/both-forms.md#conclusion)'), false, 'Must not emit duplicate Conclusion line when explicit metadata exists');
      assert.match(bothHtml, /<h2 id="conclusion">/);
      // 7. Document without conclusion -> no Conclusion line emitted under its block
      const noConclIdx = llms.indexOf('[No Conclusion Chapter](./concepts/no-conclusion.md)');
      assert.ok(noConclIdx !== -1);
      const afterNoConcl = llms.slice(noConclIdx, llms.indexOf('\n- ', noConclIdx + 1) === -1 ? llms.length : llms.indexOf('\n- ', noConclIdx + 1));
      assert.equal(afterNoConcl.includes('- Conclusion:'), false, 'Chapter without conclusion must not emit Conclusion line');
    });
  });

  it('preserves semantic content (math asterisks, superscripts, inline code, escapes, Unicode math) across metadata, headings, Predict cards, llms.txt, and search-index.js', async () => {
    const { cleanMetadataText } = await import('../tools/render/md-parser.mjs');
    const canvasMod = await import('../tools/visual/canvas-primitives.js');
    // Verify Canvas createPlotFrame.shadeBetween runs cleanly
    let shaded = false;
    const mockCtx = {
      save() {}, restore() {}, beginPath() {}, closePath() { shaded = true; },
      moveTo() {}, lineTo() {}, arc() {}, rect() {}, clip() {}, fill() {}, stroke() {},
      fillRect() {}, fillText() {}, setLineDash() {}, translate() {}, rotate() {}
    };
    const pal = { bg: '#fff', surface: '#f1f5f9', hair: '#e2e8f0', border: '#cbd5e1', soft: '#334155', muted: '#64748b', fg: '#0f172a', primary: '#0072b2', warn: '#e07b00', navy: '#002060', tintPrimary: 'rgba(0,114,178,0.1)' };
    const cAx = canvasMod.createPlotFrame(mockCtx, 0, 0, 320, 200, { xDomain: [0, 4], yDomain: [0, 4], palette: pal });
    cAx.shadeBetween([[0, 0], [2, 2], [4, 4]], [[0, 0], [2, 1], [4, 2]]);
    assert.ok(shaded, 'createPlotFrame().shadeBetween must close and fill shaded polygon');
    assert.equal(cleanMetadataText('$d = v_{avg} * T$'), '$d = v_{avg} * T$');
    assert.equal(cleanMetadataText('$q^*$'), '$q^*$');
    assert.equal(cleanMetadataText('$A * B > 0$'), '$A * B > 0$');
    assert.equal(cleanMetadataText('Unfenced A * B > 0 and x * y'), 'Unfenced A * B > 0 and x * y');
    assert.equal(cleanMetadataText('Pointer `int *p` and glob `test_*.mjs`'), 'Pointer `int *p` and glob `test_*.mjs`');
    assert.equal(cleanMetadataText('Escaped \\*literal\\* and **bold** and *italic*'), 'Escaped *literal* and bold and italic');
    assert.equal(cleanMetadataText('Unicode: $v_0 × Δt$, ∂f/∂x, ∇·E = ρ/ε₀'), 'Unicode: $v_0 × Δt$, ∂f/∂x, ∇·E = ρ/ε₀');

    withTempDir('mousepad-semantic-meta-', dir => {
      const mdA = `# Braking Distance

- **Intent**: Show why stopping distance scales as $d = v_{avg} * T$ for **constant** deceleration.
- **Notation**: $d = v_{avg} * T$, optimal quantity $q^*$, positivity $A * B > 0$, pointer \`int *p\`.
- **Assumptions**: Dry road with $A * B > 0$ and \\*fixed\\* tire friction $\\mu$.
- **Contrast**: Linear reaction distance $v_0 * t_r$ vs quadratic braking $v_0^2 / (2a)$
- **Dev-Loop**: \`node --test test/test_*.mjs\`

## Optimal Control $q^*$ and $d = v_{avg} * T$

When $A * B > 0$, see [Braking Law](#term-braking).

<details>
<summary>Predict: What happens to $d = v_{avg} * T$ when $v_0$ doubles?</summary>
Both $v_{avg}$ and $T$ double, so $d$ quadruples.
</details>

## Open Question

- How does $d = v_{avg} * T$ change when $q^*$ includes reaction delay?

## Glossary

- <a id="term-braking"></a>**Braking Law**: Stopping distance $d = v_{avg} * T$ with $q^*$ bound under $A * B > 0$.
`;
      const mdPathA = path.join(dir, 'overview.md');
      fs.writeFileSync(mdPathA, mdA, 'utf8');
      fs.writeFileSync(path.join(dir, 'child.md'), `# Reaction Delay\n\n- **Parent**: [Overview](./overview.md)\n- **Intent**: Extend $d = v_{avg} * T$ with reaction time.\n\n## Total Stopping Distance\n\nUses [Braking Law](#term-braking).\n`, 'utf8');

      const res = renderTarget(dir, null, { quiet: true, strict: true, lang: 'en' });
      assert.equal(res.warnings.length, 0);
      // Original Markdown file must remain byte-identical
      assert.equal(fs.readFileSync(mdPathA, 'utf8'), mdA);

      const llms = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      assert.ok(llms.includes('$d = v_{avg} * T$'), `llms.txt lost multiplication asterisk:\n${llms}`);
      assert.ok(llms.includes('$q^*$'), `llms.txt lost superscript asterisk:\n${llms}`);
      assert.ok(llms.includes('$A * B > 0$'), `llms.txt lost expression asterisk:\n${llms}`);
      assert.ok(llms.includes('`int *p`'), `llms.txt altered inline code:\n${llms}`);
      assert.ok(llms.includes('`node --test test/test_*.mjs`'), `llms.txt altered Dev-Loop glob:\n${llms}`);
      assert.ok(llms.includes('*fixed*'), `llms.txt lost escaped literal asterisks:\n${llms}`);
      assert.ok(llms.includes('Optimal Control $q^*$ and $d = v_{avg} * T$'), `llms.txt altered heading math:\n${llms}`);
      assert.ok(llms.includes('constant deceleration'), `llms.txt should still unwrap ordinary bold prose:\n${llms}`);

      const searchSrc = fs.readFileSync(path.join(dir, 'search-index.js'), 'utf8');
      assert.ok(searchSrc.includes('$d = v_{avg} * T$'), 'search-index.js must preserve math asterisks');
      assert.ok(searchSrc.includes('$q^*$'), 'search-index.js must preserve $q^*$');
      assert.ok(searchSrc.includes('$A * B > 0$'), 'search-index.js must preserve $A * B > 0$');
    });
  });
});

describe('Suite 15: v0.4.3 Hotfix — Non-Finite SVG Geometry & TeX Symbols / --strict Guards', () => {
  it('propBar() warns and emits 0 NaN when segment value is missing, non-finite, or negative', () => {
    const c = new SvgCanvas(600, 180);
    c.propBar(40, 60, 500, 36, [
      { label: 'Missing value' },
      { label: 'Finite', value: 50 }
    ]);
    const { svg, warnings } = c.render();
    assert.ok(warnings.some(w => /propBar:.*invalid\/non-finite segment value at index 0/i.test(w)), `expected propBar warning, got: ${warnings.join('; ')}`);
    assert.equal(svg.includes('NaN'), false, `SVG must not contain NaN:\n${svg}`);
  });

  it('axisFrame() supports hLines { y } and vLines { x } shorthands and warns without NaN on invalid entries', () => {
    const okCanvas = new SvgCanvas(720, 360);
    okCanvas.axisFrame(60, 40, 600, 260, {
      xMin: 0, xMax: 20, yMin: 0, yMax: 100,
      hLines: [{ y: 50, label: 'Half' }],
      vLines: [{ x: 10, label: 'Mid' }]
    });
    const okOut = okCanvas.render();
    assert.equal(okOut.warnings.length, 0, `expected 0 warnings, got: ${okOut.warnings.join('; ')}`);
    assert.equal(okOut.svg.includes('NaN'), false, 'valid { y } / { x } lines must not emit NaN');

    const badCanvas = new SvgCanvas(720, 360);
    badCanvas.axisFrame(60, 40, 600, 260, {
      xMin: 0, xMax: 20, yMin: 0, yMax: 100,
      hLines: [{}],
      vLines: [{ x: Number.NaN }]
    });
    const badOut = badCanvas.render();
    assert.ok(badOut.warnings.some(w => /axisFrame: non-finite hLine value/i.test(w)), `expected hLine warning, got: ${badOut.warnings.join('; ')}`);
    assert.ok(badOut.warnings.some(w => /axisFrame: non-finite vLine value/i.test(w)), `expected vLine warning, got: ${badOut.warnings.join('; ')}`);
    assert.equal(badOut.svg.includes('NaN'), false, 'invalid hLines/vLines must be skipped without NaN');
  });

  it('SvgCanvas.render() catches injected NaN and Infinity geometry attributes', () => {
    const c = new SvgCanvas(400, 200);
    c.els.push('<rect x="10" y="20" width="NaN" height="30"/>');
    c.els.push('<line x1="0" y1="Infinity" x2="100" y2="50"/>');
    const { warnings } = c.render();
    assert.ok(warnings.some(w => /invalid non-finite SVG attribute: width="NaN"/.test(w)), `expected width=NaN warning, got: ${warnings.join('; ')}`);
    assert.ok(warnings.some(w => /invalid non-finite SVG attribute: y1="Infinity"/.test(w)), `expected y1=Infinity warning, got: ${warnings.join('; ')}`);
  });

  it('renderTex() renders \\mid, logic/set/delimiter symbols, and \\binom{n}{k} cleanly and reports unknown commands', () => {
    const condProb = renderTex('P(O_3 \\mid C_1)');
    assert.ok(condProb.includes('∣'), `expected ∣ in ${condProb}`);
    assert.equal(condProb.includes('>mid<'), false, `\\mid must never leak literal mid: ${condProb}`);

    const symbols = renderTex('A \\iff B \\implies x \\in \\emptyset \\land \\langle u, v \\rangle = \\binom{n}{k}');
    assert.ok(symbols.includes('⇔'), 'expected \\iff -> ⇔');
    assert.ok(symbols.includes('⇒'), 'expected \\implies -> ⇒');
    assert.ok(symbols.includes('∅'), 'expected \\emptyset -> ∅');
    assert.ok(symbols.includes('∧'), 'expected \\land -> ∧');
    assert.ok(symbols.includes('⟨') && symbols.includes('⟩'), 'expected \\langle/\\rangle');
    assert.ok(symbols.includes('class="m-binom"'), 'expected \\binom markup');
    assert.deepEqual(findUnknownTexCommands('P(O_3 \\mid C_1) + \\binom{n}{k}'), []);
    assert.deepEqual(findUnknownTexCommands('P(A \\definitelyUnknownCmd B)'), ['definitelyUnknownCmd']);
  });

  it('md-to-html.mjs --strict fails on non-finite SVG attributes and unknown TeX commands, and passes on valid \\mid + valid SVG', () => {
    withTempDir('mousepad-strict-v043-', dir => {
      // (a) Invalid local SVG containing width="NaN"
      const badSvgPath = path.join(dir, 'bad.svg');
      fs.writeFileSync(badSvgPath, '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect x="10" y="10" width="NaN" height="20"/></svg>', 'utf8');
      const mdBadSvg = path.join(dir, 'bad-svg.md');
      fs.writeFileSync(mdBadSvg, '# Bad SVG\n\n![Broken](./bad.svg)\n', 'utf8');
      assert.throws(
        () => renderTarget(mdBadSvg, path.join(dir, 'bad-svg.html'), { quiet: true, strict: true }),
        /invalid non-finite SVG attribute.*width="NaN"/
      );

      // (a2) Invalid inline <svg> containing y1="NaN"
      const mdInlineSvg = path.join(dir, 'inline-svg.md');
      fs.writeFileSync(mdInlineSvg, '# Inline Bad SVG\n\n<svg width="100" height="100"><line x1="0" y1="NaN" x2="100" y2="NaN"/></svg>\n', 'utf8');
      assert.throws(
        () => renderTarget(mdInlineSvg, path.join(dir, 'inline-svg.html'), { quiet: true, strict: true }),
        /invalid non-finite SVG attribute.*y1="NaN"/
      );

      // (b) Unsupported TeX macro
      const mdBadTex = path.join(dir, 'bad-tex.md');
      fs.writeFileSync(mdBadTex, '# Bad TeX\n\nFormula: $P(A \\definitelyUnknownCmd B)$\n', 'utf8');
      assert.throws(
        () => renderTarget(mdBadTex, path.join(dir, 'bad-tex.html'), { quiet: true, strict: true }),
        /unknown TeX command: \\definitelyUnknownCmd/
      );

      // (c) Valid \mid + valid SVG passes --strict with 0 warnings
      const goodSvgPath = path.join(dir, 'good.svg');
      const c = new SvgCanvas(400, 140);
      c.propBar(20, 40, 360, 30, [{ label: 'Stay', value: 1 }, { label: 'Switch', value: 2 }]);
      fs.writeFileSync(goodSvgPath, c.render().svg, 'utf8');
      const mdGood = path.join(dir, 'good.md');
      fs.writeFileSync(mdGood, '# Monty Hall\n\nConditional probability: $P(O_3 \\mid C_1) = \\frac{1}{2}$ and $\\binom{3}{1} = 3$.\n\n![Valid bar](./good.svg)\n', 'utf8');
      const res = renderTarget(mdGood, path.join(dir, 'good.html'), { quiet: true, strict: true });
      assert.equal(res.warnings.length, 0);
      const renderedHtml = fs.readFileSync(path.join(dir, 'good.html'), 'utf8');
      assert.ok(renderedHtml.includes('∣'), 'rendered HTML must contain ∣ for \\mid');
      assert.equal(renderedHtml.includes('>mid<'), false, 'rendered HTML must not leak literal mid');
    });
  });
});

describe('Suite 16: v0.5.0-a Phase 1 — Topic-Slug Roots, Modular Visualization Guides, massFlow & Zero-Dep 3D', () => {
  it('resolves topic-slug roots via explicit root: true, single parentless top-level .md, and backward-compatible overview.md', () => {
    // 1) Single parentless topic-slug root (monty-hall.md) with child doc, no overview.md
    withTempDir('mousepad-slug-auto-', dir => {
      fs.writeFileSync(path.join(dir, 'monty-hall.md'), '# Monty Hall\n\nRoot explanation.\n', 'utf8');
      fs.mkdirSync(path.join(dir, 'concepts'), { recursive: true });
      fs.writeFileSync(
        path.join(dir, 'concepts', 'bayes.md'),
        '# Bayes Update\n\n- **Parent**: [Monty Hall](../monty-hall.md)\n\nChild explanation.\n',
        'utf8'
      );
      const res = renderTarget(dir, null, { quiet: true, strict: true });
      assert.equal(res.manifest.linearOrder[0], 'monty-hall.html');
      const rootNode = res.manifest.nodes.find(n => n.id === 'monty-hall.html');
      assert.deepEqual(rootNode.children, ['concepts/bayes.html']);
    });

    // 2) Explicit root: true overrides alphabetical order among multiple top-level .md files
    withTempDir('mousepad-slug-explicit-', dir => {
      fs.writeFileSync(path.join(dir, 'alpha-notes.md'), '# Alpha Notes\n\nSecondary topic.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'zeta-guide.md'), '---\nroot: true\n---\n# Zeta Guide\n\nExplicit root.\n', 'utf8');
      const res = renderTarget(dir, null, { quiet: true, strict: true });
      assert.equal(res.manifest.linearOrder[0], 'zeta-guide.html');
      const rootNode = res.manifest.nodes.find(n => n.id === 'zeta-guide.html');
      assert.deepEqual(rootNode.children, ['alpha-notes.html']);
    });

    // 3) Backward-compatible overview.md still works when multiple top-level docs exist
    withTempDir('mousepad-slug-compat-', dir => {
      fs.writeFileSync(path.join(dir, 'alpha.md'), '# Alpha\n\nChapter.\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'overview.md'), '# Overview\n\nLegacy root.\n', 'utf8');
      const res = renderTarget(dir, null, { quiet: true, strict: true });
      assert.equal(res.manifest.linearOrder[0], 'overview.html');
    });
  });

  it('massFlow() renders proportional curved ribbons with 0 warnings/NaN and guards non-finite flows', () => {
    const ok = new SvgCanvas(760, 260);
    ok.massFlow(30, 30, 700, 200, {
      sources: [
        { id: 's1', label: 'Initial Pick', value: 1, fill: PALETTE.blueFill, edge: PALETTE.blueEdge },
        { id: 's2', label: 'Other Doors', value: 2, fill: PALETTE.orangeFill, edge: PALETTE.orangeEdge }
      ],
      targets: [
        { id: 't1', label: 'Stay Wins', fill: PALETTE.blueFill, edge: PALETTE.blueEdge },
        { id: 't2', label: 'Switch Wins', fill: PALETTE.tealFill, edge: PALETTE.tealEdge }
      ],
      flows: [
        { from: 's1', to: 't1', value: 1, fill: PALETTE.blue, opacity: 0.35 },
        { from: 's2', to: 't2', value: 2, fill: PALETTE.orange, opacity: 0.42 }
      ]
    });
    const okOut = ok.render();
    assert.equal(okOut.warnings.length, 0, `expected 0 warnings, got: ${okOut.warnings.join('; ')}`);
    assert.equal(okOut.svg.includes('NaN'), false, 'massFlow SVG must not contain NaN');
    assert.ok(okOut.svg.includes('<path d="M '), 'massFlow must emit curved Bezier path ribbons');

    const bad = new SvgCanvas(600, 220);
    bad.massFlow(20, 20, 560, 180, {
      sources: [{ id: 'a', label: 'A', value: 10 }],
      targets: [{ id: 'b', label: 'B', value: 10 }],
      flows: [{ from: 'a', to: 'b', value: Number.NaN }]
    });
    const badOut = bad.render();
    assert.ok(badOut.warnings.some(w => /massFlow: invalid\/non-finite flow value/i.test(w)));
    assert.equal(badOut.svg.includes('NaN'), false);
  });

  it('scene3D() produces finite Painter-sorted SVG with axes, surfaceMesh, translucent polygon3D, wireframe, and vector3D', () => {
    const c = new SvgCanvas(720, 420);
    const s = c.scene3D(30, 20, 660, 380, { projection: 'perspective', yaw: 38, pitch: 24 });
    const originProj = s.project(0, 0, 0);
    assert.ok(originProj && Number.isFinite(originProj.sx) && Number.isFinite(originProj.sy) && Number.isFinite(originProj.depth));
    s.axes3D({ len: 1.2, labels: ['x', 'y', 'z'] });
    s.surfaceMesh((x, y) => 0.4 * (x * x - y * y), { xDomain: [-1, 1], yDomain: [-1, 1], steps: 8, opacity: 0.85, shade: true });
    s.polygon3D([[-1, 0, -0.5], [1, 0, -0.5], [1, 0, 0.5], [-1, 0, 0.5]], { fill: PALETTE.orangeFill, stroke: PALETTE.orangeEdge, opacity: 0.3 });
    s.wireframe([[-1, -1, -0.5], [1, -1, -0.5], [1, 1, -0.5], [-1, 1, -0.5]], [[0, 1], [1, 2], [2, 3], [3, 0]], { dash: true });
    s.vector3D([0, 0, 0], [0.6, 0.4, 0.5], { label: 'v' });
    s.point3D([0, 0, 0], { label: 'O' });
    s.flush();
    const { svg, warnings } = c.render();
    assert.equal(warnings.length, 0, `expected 0 warnings, got: ${warnings.join('; ')}`);
    assert.equal(svg.includes('NaN'), false, 'scene3D SVG must not contain NaN');
    assert.equal(svg.includes('Infinity'), false, 'scene3D SVG must not contain Infinity');
    assert.ok(svg.includes('<polygon points='), 'scene3D must emit polygon faces');
  });

  it('canvas-primitives.js exports createScene3D() and bindOrbitDrag() with working 3D projection and orbit clamping in Node', async () => {
    const mod = await import('../tools/visual/canvas-primitives.js');
    assert.equal(typeof mod.createScene3D, 'function');
    assert.equal(typeof mod.bindOrbitDrag, 'function');

    const ops = [];
    const mockCtx = {
      save() {}, restore() {}, beginPath() {}, closePath() {},
      rect() {}, clip() {}, moveTo() {}, lineTo() {}, arc() {},
      fill() { ops.push('fill'); }, stroke() { ops.push('stroke'); },
      fillText() { ops.push('text'); }, setLineDash() {}
    };
    const scene = mod.createScene3D(mockCtx, 10, 10, 400, 300, { yaw: 35, pitch: 20 });
    const pt = scene.project(0.5, -0.5, 0.25);
    assert.ok(pt && Number.isFinite(pt.sx) && Number.isFinite(pt.sy) && Number.isFinite(pt.depth));
    scene.axes3D({ len: 1 });
    scene.surfaceMesh((x, y) => x * y * 0.5, { steps: 4 });
    scene.flush();
    assert.ok(ops.includes('fill') && ops.includes('stroke'), 'createScene3D flush must draw to 2D context');

    const listeners = new Map();
    const mockCanvas = {
      style: {},
      addEventListener(ev, fn) { listeners.set(ev, fn); },
      removeEventListener(ev) { listeners.delete(ev); }
    };
    const view = { yaw: 30, pitch: 20 };
    let changes = 0;
    const ctrl = mod.bindOrbitDrag(mockCanvas, view, () => { changes++; }, { sensitivity: 1, minPitch: -80, maxPitch: 80 });
    assert.equal(mockCanvas.style.touchAction, 'none');
    listeners.get('pointerdown')({ isPrimary: true, pointerId: 1, clientX: 100, clientY: 100 });
    listeners.get('pointermove')({ pointerId: 1, clientX: 115, clientY: 250 });
    listeners.get('pointerup')({ pointerId: 1 });
    assert.equal(view.yaw, 45);
    assert.equal(view.pitch, 80, 'pitch must clamp to maxPitch');
    assert.ok(changes >= 1);
    listeners.get('dblclick')();
    assert.equal(view.yaw, 30);
    assert.equal(view.pitch, 20);
    ctrl.destroy();
  });
});

describe('Suite 17: v0.5.0-b Phase 2 — Learning Branch Edges, Learner State Handoff & --pedagogy Audit', () => {
  it('parses typed learning relations (YAML + ko/en bullets), indexes llms.txt branches, and exposes relation in nav.js', () => {
    withTempDir('mousepad-rel-v050b-', dir => {
      fs.writeFileSync(path.join(dir, 'monty-hall.md'), '# Monty Hall\n\n- **Assumptions**: Host knows where the car is.\n\nRoot doc.\n', 'utf8');
      fs.mkdirSync(path.join(dir, 'branches'), { recursive: true });
      fs.writeFileSync(
        path.join(dir, 'branches', 'ignorant-host.md'),
        '# 무지한 진행자\n\n- **상위 문서**: [Monty Hall](../monty-hall.md)\n- **연결 성격**: 가정 깨기 — 진행자가 답을 모르고 문을 여는 경우\n\n본문.\n',
        'utf8'
      );
      fs.writeFileSync(
        path.join(dir, 'branches', 'n-doors.md'),
        '---\nparent: ../monty-hall.md\nrelation: generalizes — N개의 문으로 일반화\n---\n# N-Door Generalization\n\nBody.\n',
        'utf8'
      );
      fs.writeFileSync(
        path.join(dir, 'branches', 'bayes-proof.md'),
        '# Bayes Proof\n\n- **Parent**: [Monty Hall](../monty-hall.md)\n- **Relation**: deepens — 조건부 확률 유도\n\nBody.\n',
        'utf8'
      );
      fs.writeFileSync(
        path.join(dir, 'branches', 'ab-testing.md'),
        '---\nparent: ../monty-hall.md\nbranch: applies (online A/B stopping)\n---\n# A/B Testing\n\nBody.\n',
        'utf8'
      );

      const res = renderTarget(dir, null, { quiet: true, strict: true });
      const nodeById = id => res.manifest.nodes.find(n => n.id === id);
      assert.deepEqual(nodeById('branches/ignorant-host.html').relation, {
        kind: 'breaks',
        note: '진행자가 답을 모르고 문을 여는 경우'
      });
      assert.deepEqual(nodeById('branches/n-doors.html').relation, {
        kind: 'generalizes',
        note: 'N개의 문으로 일반화'
      });
      assert.deepEqual(nodeById('branches/bayes-proof.html').relation, {
        kind: 'deepens',
        note: '조건부 확률 유도'
      });
      assert.deepEqual(nodeById('branches/ab-testing.html').relation, {
        kind: 'applies',
        note: 'online A/B stopping'
      });

      const llms = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      assert.ok(llms.includes('- Relation: `breaks` (from [Monty Hall](./monty-hall.md)) — 진행자가 답을 모르고 문을 여는 경우'));
      assert.ok(llms.includes('## Assumption & Learning Branches'));
      assert.ok(llms.includes('- [Monty Hall](./monty-hall.md) --[breaks]--> [무지한 진행자](./branches/ignorant-host.md): 진행자가 답을 모르고 문을 여는 경우'));
      assert.ok(llms.includes('- [Monty Hall](./monty-hall.md) --[generalizes]--> [N-Door Generalization](./branches/n-doors.md): N개의 문으로 일반화'));
      assert.ok(llms.includes('- [Monty Hall](./monty-hall.md) --[deepens]--> [Bayes Proof](./branches/bayes-proof.md): 조건부 확률 유도'));
      assert.ok(llms.includes('- [Monty Hall](./monty-hall.md) --[applies]--> [A/B Testing](./branches/ab-testing.md): online A/B stopping'));

      const navJs = fs.readFileSync(path.join(dir, 'nav.js'), 'utf8');
      assert.ok(navJs.includes('bn-rel is-'));
      new vm.Script(navJs);
    });
  });

  it('builds deterministic mousepad-handoff/1 prompts and embeds copyHandoffBtn + DOC_META continuation fields in ko/en HTML', () => {
    const prompt = buildLearnerHandoffPrompt({
      relHtml: 'monty-hall.html',
      relMd: 'monty-hall.md',
      title: 'Monty Hall',
      multiPage: true,
      assumptions: 'Host knows the car location.',
      conclusion: 'Switching doubles the win probability to 2/3.',
      openQuestion: 'What if the host picks randomly?',
      predicts: [
        { id: 'p1', question: 'Why is stay 1/3?' },
        { id: 'p2', question: 'Why does host knowledge concentrate 2/3?' },
        { id: 'p3', question: 'What happens with 100 doors?' }
      ]
    }, {
      'monty-hall.html': {
        p1: { status: 'gotit', q: 'Why is stay 1/3?' },
        p2: { status: 'fuzzy', q: 'Why does host knowledge concentrate 2/3?' }
      }
    });
    assert.ok(prompt.startsWith('<!-- mousepad-handoff/1 -->'));
    assert.ok(prompt.includes('- **Chapter**: `monty-hall.md` (Monty Hall)'));
    assert.ok(prompt.includes('- **Book Index**: `llms.txt`'));
    assert.ok(prompt.includes('- **Assumptions**: Host knows the car location.'));
    assert.ok(prompt.includes('- **Conclusion**: Switching doubles the win probability to 2/3.'));
    assert.ok(prompt.includes('- **Mastered (Got it — skip re-explaining)**: "Why is stay 1/3?"'));
    assert.ok(prompt.includes('- **Needs Clarity (Fuzzy — resolve first)**: "Why does host knowledge concentrate 2/3?"'));
    assert.ok(prompt.includes('- **Unanswered Predicts**: "What happens with 100 doors?"'));
    assert.ok(prompt.includes('- **Open Question**: What if the host picks randomly?'));
    assert.ok(prompt.includes('parent: ./monty-hall.md'));

    withTempDir('mousepad-handoff-html-', dir => {
      const enMd = path.join(dir, 'monty.md');
      fs.writeFileSync(
        enMd,
        '# Monty Hall\n\n- **Assumptions**: Host knows.\n- **Conclusion**: Switch wins 2/3.\n- **Open Question**: Ignorant host?\n\n<details><summary>Predict: Does switching help?</summary>\n\nYes.\n\n</details>\n',
        'utf8'
      );
      const koMd = path.join(dir, 'monty-ko.md');
      fs.writeFileSync(koMd, '# 몬티홀 문제\n\n- **가정**: 진행자가 답을 안다.\n\n설명 본문입니다.\n', 'utf8');

      renderTarget(enMd, path.join(dir, 'monty.html'), { quiet: true, strict: true, lang: 'en' });
      renderTarget(koMd, path.join(dir, 'monty-ko.html'), { quiet: true, strict: true, lang: 'ko' });

      const enHtml = fs.readFileSync(path.join(dir, 'monty.html'), 'utf8');
      assert.ok(enHtml.includes('id="copyHandoffBtn"'));
      assert.ok(enHtml.includes('Continue Learning'));
      assert.ok(enHtml.includes('id="copyReviewBtn"'), 'existing copyReviewBtn must remain intact');
      assert.ok(enHtml.includes('"assumptions":"Host knows."'));
      assert.ok(enHtml.includes('"openQuestion":"Ignorant host?"'));
      checkInlineScripts(enHtml);

      const koHtml = fs.readFileSync(path.join(dir, 'monty-ko.html'), 'utf8');
      assert.ok(koHtml.includes('id="copyHandoffBtn"'));
      assert.ok(koHtml.includes('다음 학습 이어가기'));
      checkInlineScripts(koHtml);
    });
  });

  it('supports optional --pedagogy audit, exempts reference/recipe docs, and leaves plain --strict unchanged', () => {
    withTempDir('mousepad-pedagogy-', dir => {
      const bareStudy = path.join(dir, 'bare-concept.md');
      fs.writeFileSync(bareStudy, '# Bare Concept\n\nJust a short explanation without anchors.\n', 'utf8');

      // Plain --strict passes with 0 warnings
      const plainStrict = renderTarget(bareStudy, path.join(dir, 'bare-concept.html'), { quiet: true, strict: true });
      assert.equal(plainStrict.warnings.length, 0);

      // --pedagogy (non-strict) reports 4 advisory warnings
      const pedOnly = renderTarget(bareStudy, path.join(dir, 'bare-concept.html'), { quiet: true, pedagogy: true });
      assert.equal(pedOnly.warnings.length, 4, `expected 4 pedagogy warnings, got: ${pedOnly.warnings.join('; ')}`);

      // --strict --pedagogy fails cleanly via CLI
      const cliFail = spawnSync(
        process.execPath,
        [path.join(REPO_ROOT, 'tools', 'render', 'md-to-html.mjs'), bareStudy, '--strict', '--pedagogy'],
        { encoding: 'utf8' }
      );
      assert.notEqual(cliFail.status, 0);
      assert.match(cliFail.stderr, /pedagogy: missing/);

      // Complete learning chapter passes --strict --pedagogy with 0 warnings
      const fullStudy = path.join(dir, 'full-concept.md');
      fs.writeFileSync(
        fullStudy,
        '# Full Concept\n\n- **Assumptions**: Constant acceleration.\n- **Conclusion**: Stopping distance scales with $v^2$.\n- **Open Question**: How does reaction time shift the curve?\n\n<details><summary>Predict: What happens if speed doubles?</summary>\n\nBraking distance quadruples.\n\n</details>\n',
        'utf8'
      );
      const fullRes = renderTarget(fullStudy, path.join(dir, 'full-concept.html'), { quiet: true, strict: true, pedagogy: true });
      assert.equal(fullRes.warnings.length, 0);

      // Pure reference and recipe docs are automatically exempt from --pedagogy
      const refDoc = path.join(dir, 'api-reference.md');
      fs.writeFileSync(refDoc, '# API Reference\n\n- **Kind**: reference\n\nFunction signatures.\n', 'utf8');
      const recipeDoc = path.join(dir, 'setup-recipe.md');
      fs.writeFileSync(recipeDoc, '# Setup Recipe\n\n- **Kind**: recipe\n\nStep 1, Step 2.\n', 'utf8');
      assert.equal(renderTarget(refDoc, path.join(dir, 'api-reference.html'), { quiet: true, strict: true, pedagogy: true }).warnings.length, 0);
      assert.equal(renderTarget(recipeDoc, path.join(dir, 'setup-recipe.html'), { quiet: true, strict: true, pedagogy: true }).warnings.length, 0);
      assert.deepEqual(auditPedagogicalCompleteness({ kind: { code: 'reference' } }), []);
      assert.deepEqual(auditPedagogicalCompleteness({ kind: { code: 'recipe' } }), []);
    });
  });
});

describe('Suite 18: v0.5.0-c Phase 3 — Demo Compiler, --bundle=page|book & Adj-k Preload', () => {
  it('compiles thin demos/*.demo.js (with use3d + createScene3D + bindOrbitDrag + helper) into offline HTML passing vm.Script and --strict', () => {
    withTempDir('mousepad-demo-compile-', dir => {
      fs.mkdirSync(path.join(dir, 'demos'), { recursive: true });
      const demoSrc = path.join(dir, 'demos', 'test-sim.demo.js');
      fs.writeFileSync(demoSrc, `
export const meta = {
  title: '3D Saddle Explorer',
  subtitle: 'Drag to orbit the saddle surface',
  intent: 'Explore z = a(x^2 - y^2) interactively in 3D.',
  parent: '../saddle.md',
  lang: 'en',
  use3d: true
};

export const css = \`.hint { font-size: 12px; color: var(--fg-muted); }\`;

export const body = \`
<section class="control-bar">
  <label>Scale <input id="scale" type="range" min="0.1" max="1" step="0.1" value="0.5"></label>
</section>
<div class="canvas-box"><canvas id="cv" width="600" height="360"></canvas></div>
\`;

function saddleZ(x, y, a) {
  return a * (x * x - y * y);
}

export function mount(root, MP) {
  const cv = root.querySelector('#cv');
  const scaleEl = root.querySelector('#scale');
  const view = { yaw: 38, pitch: 24 };
  function draw() {
    const a = scaleEl ? Number(scaleEl.value) : 0.5;
    const ctx = MP.prepHiDPI(cv, 600, 360);
    const sc = MP.createScene3D(ctx, 10, 10, 580, 340, view);
    sc.axes3D({ len: 1 });
    sc.surfaceMesh((x, y) => saddleZ(x, y, a), { steps: 6 });
    sc.flush();
  }
  if (scaleEl) scaleEl.addEventListener('input', draw);
  MP.bindOrbitDrag(cv, view, draw);
  MP.onThemeChange(draw);
  draw();
}
`, 'utf8');

      const compiled = compileDemoSource(demoSrc);
      assert.equal(compiled.use3d, true);
      assert.ok(fs.existsSync(path.join(dir, 'demos', 'test-sim.html')));
      const html = compiled.html;
      assert.equal(/https?:\/\/|src="\/\/|href="\/\//i.test(html), false, 'compiled demo must have zero external CDNs');
      assert.ok(html.includes('name="mousepad-intent"'));
      assert.ok(html.includes('name="mousepad-parent"'));
      assert.ok(html.includes('createScene3D') && html.includes('bindOrbitDrag'));
      assert.ok(html.includes('createCamera3D') && html.includes('sortPainterItems'), '3D demo must inline math3d helpers');
      assert.ok(html.includes('bindMousepadTheme') && html.includes("data.type !== 'mousepad-theme'"));
      assert.ok(checkInlineScripts(html) >= 1, 'compiled demo inline script must be valid JS');

      // Also verify md-to-html.mjs auto-compiles & audits compiled demo under --strict
      fs.writeFileSync(path.join(dir, 'saddle.md'), '# Saddle Geometry\n\nLaunch [3D Saddle Explorer](./demos/test-sim.html).\n', 'utf8');
      const res = renderTarget(dir, null, { quiet: true, strict: true, lang: 'en' });
      assert.equal(res.warnings.length, 0);
      assert.equal(res.demos.length, 1);
      assert.equal(res.demos[0].relHtml, 'demos/test-sim.html');
    });
  });

  it('Option A (--bundle=page): packs a single chapter and its compiled demo into 1 offline .bundle.html with on-demand modal', () => {
    withTempDir('mousepad-bundle-page-', dir => {
      fs.mkdirSync(path.join(dir, 'demos'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'demos', 'wave.demo.js'), `
export const meta = { title: 'Wave Lab', intent: 'Tune wave frequency', parent: '../waves.md', lang: 'en' };
export const body = '<section class="control-bar"><button class="btn" id="go">Play</button></section><div class="canvas-box"><canvas id="c" width="400" height="200"></canvas></div>';
export function mount(root, MP) {
  const cv = root.querySelector('#c');
  let phase = 1;
  function draw() { const ctx = MP.prepHiDPI(cv, 400, 200); ctx.fillStyle = MP.readPalette().primary; ctx.fillRect(10 * phase, 20, 60, 40); }
  root.querySelector('#go').addEventListener('click', () => { phase++; draw(); });
  draw();
}
`, 'utf8');
      const mdPath = path.join(dir, 'waves.md');
      fs.writeFileSync(mdPath, '# Wave Interference\n\nOpen the [Wave Lab](./demos/wave.html) simulator.\n', 'utf8');

      const res = renderTarget(mdPath, null, { quiet: true, strict: true, lang: 'en', bundle: 'page' });
      assert.equal(res.warnings.length, 0);
      assert.equal(res.bundlePath, path.join(dir, 'waves.bundle.html'));
      const html = fs.readFileSync(res.bundlePath, 'utf8');
      assert.ok(html.includes('id="mousepad-bundled-demos"'), 'must embed bundled demos JSON payload');
      assert.ok(html.includes('demos/wave.html'), 'must include linked demo key');
      assert.ok(html.includes('id="demoModal"') && html.includes('iframe.srcdoc'), 'must include on-demand iframe srcdoc modal');
      assert.equal(/<script\s+src=/i.test(html), false, 'page bundle must have zero external script src tags');
      // Validate JS scripts (skipping type="application/json")
      const jsScripts = [...html.matchAll(/<script(?![^>]*type="application\/json")[^>]*>([\s\S]*?)<\/script>/gi)];
      assert.ok(jsScripts.length >= 2);
      for (const m of jsScripts) {
        if (m[1].trim()) new vm.Script(m[1].trim());
      }
      const jsonMatch = html.match(/<script type="application\/json" id="mousepad-bundled-demos">([\s\S]*?)<\/script>/i);
      assert.ok(jsonMatch);
      const demoMap = JSON.parse(jsonMatch[1]);
      assert.ok(demoMap['demos/wave.html'] && demoMap['demos/wave.html'].includes('Wave Lab'));
    });
  });

  it('Option B (--bundle=book --preload 1): packs 5 chapters + demo into 1 offline file with deduplicated shell and deterministic computePreloadWindow()', () => {
    // Pure preload window math checks
    assert.deepEqual(computePreloadWindow(0, 5, 1), [0, 1]);
    assert.deepEqual(computePreloadWindow(2, 5, 1), [1, 2, 3]);
    assert.deepEqual(computePreloadWindow(2, 5, 0), [2]);
    assert.deepEqual(computePreloadWindow(4, 5, 2), [2, 3, 4]);
    assert.deepEqual(computePreloadWindow(0, 0, 1), []);

    withTempDir('mousepad-bundle-book-', dir => {
      fs.mkdirSync(path.join(dir, 'chapters'), { recursive: true });
      fs.mkdirSync(path.join(dir, 'demos'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'monty-hall.md'), '# Monty Hall Root\n\nRoot intro and [Sim](./demos/sim.html).\n', 'utf8');
      for (let i = 1; i <= 4; i++) {
        fs.writeFileSync(
          path.join(dir, 'chapters', `ch0${i}.md`),
          `# Chapter ${i}\n\n- **Parent**: [Monty Hall Root](../monty-hall.md)\n\nContent for chapter ${i}.\n`,
          'utf8'
        );
      }
      fs.writeFileSync(path.join(dir, 'demos', 'sim.demo.js'), `
export const meta = { title: 'Monty Sim', intent: 'Run trials', parent: '../monty-hall.md', lang: 'en' };
export const body = '<section class="control-bar"><button class="btn" id="run">Run</button></section><div class="canvas-box"><canvas id="c" width="320" height="180"></canvas></div>';
export function mount(root, MP) {
  const cv = root.querySelector('#c');
  let runs = 1;
  function draw() { const ctx = MP.prepHiDPI(cv, 320, 180); ctx.fillStyle = MP.readPalette().primary; ctx.fillRect(10, 20, 20 * runs, 30); }
  root.querySelector('#run').addEventListener('click', () => { runs++; draw(); });
  draw();
}
`, 'utf8');

      // Invalid --preload must throw cleanly
      assert.throws(() => renderTarget(dir, null, { quiet: true, bundle: 'book', preload: -1 }), /Invalid --preload/);
      assert.throws(() => renderTarget(dir, null, { quiet: true, bundle: 'book', preload: 1.5 }), /Invalid --preload/);

      const res = renderTarget(dir, null, { quiet: true, strict: true, lang: 'en', bundle: 'book', preload: 1 });
      assert.equal(res.warnings.length, 0);
      assert.equal(res.bundlePath, path.join(dir, 'monty-hall.bundle.html'));
      const html = fs.readFileSync(res.bundlePath, 'utf8');

      // Shared <style> emitted once, zero external <script src=...>
      const styleTags = html.match(/<style\b/gi) || [];
      assert.equal(styleTags.length, 1, 'book bundle must emit shared <style> exactly once');
      assert.equal(/<script\s+src=/i.test(html), false, 'book bundle must have zero external <script src> tags');

      // 5 inert <template> chapters, embedded NAV + SEARCH_INDEX + bundled demos
      const templates = html.match(/<template\s+data-bundle-chapter="/gi) || [];
      assert.equal(templates.length, 5, 'book bundle must embed all 5 non-demo chapters as inert <template> tags');
      assert.ok(html.includes('window.__MOUSEPAD_NAV__'));
      assert.ok(html.includes('window.__MOUSEPAD_SEARCH__'));
      assert.ok(html.includes('id="mousepad-bundled-demos"'));
      assert.ok(html.includes('id="mousepad-bundle-chapters"'));

      // Validate all executable inline JS scripts
      const jsScripts = [...html.matchAll(/<script(?![^>]*type="application\/json")[^>]*>([\s\S]*?)<\/script>/gi)];
      assert.ok(jsScripts.length >= 4);
      for (const m of jsScripts) {
        if (m[1].trim()) new vm.Script(m[1].trim());
      }
    });
  });

  it('includes mobile slide-over drawer and responsive modal/table styles in rendered HTML', () => {
    withTempDir('mousepad-mobile-', dir => {
      const md = path.join(dir, 'mobile-check.md');
      fs.writeFileSync(md, '# Mobile Layout\n\n| A | B |\n|---|---|\n| 1 | 2 |\n', 'utf8');
      const res = renderTarget(md, path.join(dir, 'mobile-check.html'), { quiet: true, strict: true, lang: 'en' });
      assert.equal(res.warnings.length, 0);
      const html = fs.readFileSync(path.join(dir, 'mobile-check.html'), 'utf8');
      assert.ok(html.includes('id="mobileMenuBtn"'));
      assert.ok(html.includes('id="drawerBackdrop"'));
      assert.ok(html.includes('is-drawer-open'));
      assert.ok(html.includes('@media (max-width: 780px)'));
      assert.ok(html.includes('96vw'));
    });
  });
});

describe('Suite 19: v0.5.1 Patch — Open Question Copy UI, 3D Label Auto-Offset/Halo & plotFn Asymptotes', () => {
  it('attaches 1-click prompt-copy buttons to ## 열린 질문 / ## Open Question bullets and top metadata bullets with delegated click handler', () => {
    withTempDir('mousepad-v051-openq-', dir => {
      const koMd = path.join(dir, 'monty.md');
      fs.writeFileSync(koMd, `# 몬티홀 확장

- **열린 질문**: 진행자가 무작위로 문을 열면 승률은 어떻게 바뀌나?

## 열린 질문

- 문이 100개일 때 98개를 열어주면 승률은?
- 진행자가 가끔만 답을 아는 혼합 전략은?
`, 'utf8');
      const enMd = path.join(dir, 'braking.md');
      fs.writeFileSync(enMd, `# Braking Distance

- **Open Question**: How does wet-road friction alter stopping distance?

## Open Questions

- What happens when reaction time is non-zero?
`, 'utf8');

      renderTarget(koMd, path.join(dir, 'monty.html'), { quiet: true, strict: true, lang: 'ko' });
      renderTarget(enMd, path.join(dir, 'braking.html'), { quiet: true, strict: true, lang: 'en' });

      const koHtml = fs.readFileSync(path.join(dir, 'monty.html'), 'utf8');
      assert.ok(koHtml.includes('class="open-q-meta"'), 'top metadata open-question bullet must get open-q-meta class');
      assert.ok(koHtml.includes('class="open-q-item"'), 'open-question section bullets must get open-q-item class');
      assert.ok(
        koHtml.includes('data-prompt="이전 문서(monty.md)의 열린 질문 이어서 설명해줘: 진행자가 무작위로 문을 열면 승률은 어떻게 바뀌나?"'),
        'Korean top metadata open-question data-prompt must include document context'
      );
      assert.ok(
        koHtml.includes('data-prompt="이전 문서(monty.md)의 열린 질문 이어서 설명해줘: 문이 100개일 때 98개를 열어주면 승률은?"'),
        'Korean section open-question data-prompt must include document context'
      );
      assert.ok(koHtml.includes('.prompt-copy-btn[data-prompt]'), 'rendered HTML must wire click handler for .prompt-copy-btn[data-prompt]');
      checkInlineScripts(koHtml);

      const enHtml = fs.readFileSync(path.join(dir, 'braking.html'), 'utf8');
      assert.ok(
        enHtml.includes('data-prompt="Follow up on the open question from braking.md: How does wet-road friction alter stopping distance?"'),
        'English top metadata open-question data-prompt must include document context'
      );
      assert.ok(
        enHtml.includes('data-prompt="Follow up on the open question from braking.md: What happens when reaction time is non-zero?"'),
        'English section open-question data-prompt must include document context'
      );
      assert.equal(/[\uAC00-\uD7A3]/.test(enHtml), false, 'English HTML with open-question copy buttons must contain zero Korean characters');
      checkInlineScripts(enHtml);
    });
  });

  it('places left-pointing 3D vector labels outward with text-anchor="end" and emits theme-safe halo in SVG and Canvas', async () => {
    const c = new SvgCanvas(600, 360);
    const s = c.scene3D(20, 20, 560, 320, { yaw: 38, pitch: 24 });
    const pOrigin = s.project(0, 0, 0);
    const pLeft = s.project(-1, 0, 0);
    assert.ok(pLeft.sx < pOrigin.sx, 'expected (-1, 0, 0) to project left of origin');
    s.vector3D([0, 0, 0], [-1, 0, 0], { label: 'v_left' });
    s.point3D([0.5, 0.5, 0.2], { label: 'P0', labelDx: -8, labelDy: -6, halo: true });
    s.flush();
    const { svg, warnings } = c.render();
    assert.equal(warnings.length, 0, `unexpected SVG warnings: ${warnings.join('; ')}`);
    const leftTextM = svg.match(/<text\s+x="([^"]+)"[^>]*text-anchor="end"[^>]*paint-order="stroke"[^>]*stroke="var\(--bg[^"]*\)"[^>]*>v_left<\/text>/);
    assert.ok(leftTextM, `expected outward right-aligned haloed v_left text in SVG:\n${svg}`);
    assert.ok(Number(leftTextM[1]) < pLeft.sx, `expected v_left x (${leftTextM[1]}) < tip sx (${pLeft.sx.toFixed(1)})`);
    assert.match(svg, /<text[^>]*text-anchor="end"[^>]*paint-order="stroke"[^>]*>P0<\/text>/);

    // Verify Canvas createScene3D also draws strokeText halo and right-aligns leftward vector label
    const mod = await import('../tools/visual/canvas-primitives.js');
    const strokes = [];
    const fills = [];
    const mockCtx = {
      save() {}, restore() {}, beginPath() {}, closePath() {}, rect() {}, clip() {},
      moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}, setLineDash() {},
      strokeText(text, x, y) { strokes.push({ text, x, y, align: this.textAlign, strokeStyle: this.strokeStyle, lineWidth: this.lineWidth }); },
      fillText(text, x, y) { fills.push({ text, x, y, align: this.textAlign }); }
    };
    const cs = mod.createScene3D(mockCtx, 20, 20, 560, 320, { yaw: 38, pitch: 24 });
    const cpLeft = cs.project(-1, 0, 0);
    cs.vector3D([0, 0, 0], [-1, 0, 0], { label: 'v_left' });
    cs.flush();
    assert.equal(strokes.length, 1);
    assert.equal(strokes[0].text, 'v_left');
    assert.equal(strokes[0].align, 'right');
    assert.ok(strokes[0].x < cpLeft.sx);
    assert.equal(strokes[0].lineWidth, 3.5);
    assert.equal(fills.length, 1);
  });

  it('splits axisFrame().plotFn() into multiple M subpaths across NaN, Infinity, and asymptote jumps', () => {
    const c = new SvgCanvas(640, 320);
    const ax = c.axisFrame(40, 20, 560, 260, { xDomain: [-2, 2], yDomain: [-5, 5] });
    // 1/x diverges and flips sign across x = 0
    ax.plotFn(x => (Math.abs(x) < 1e-6 ? Number.NaN : 1 / x), { samples: 80 });
    // tan(x) has asymptotes at +-pi/2
    const c2 = new SvgCanvas(640, 320);
    const ax2 = c2.axisFrame(40, 20, 560, 260, { xDomain: [-3, 3], yDomain: [-4, 4] });
    ax2.plotFn(x => Math.tan(x), { samples: 120 });

    const out1 = c.render();
    assert.equal(out1.warnings.length, 0, `unexpected warnings: ${out1.warnings.join('; ')}`);
    const path1 = out1.svg.match(/<path d="([^"]+)"[^>]*stroke="var\(--blue[^"]*\)"/);
    assert.ok(path1, 'expected 1/x path');
    const mCount1 = (path1[1].match(/\bM\s/g) || []).length;
    assert.ok(mCount1 >= 2, `expected >= 2 M subpaths for 1/x, got ${mCount1}: ${path1[1]}`);

    const out2 = c2.render();
    assert.equal(out2.warnings.length, 0, `unexpected warnings: ${out2.warnings.join('; ')}`);
    const path2 = out2.svg.match(/<path d="([^"]+)"[^>]*stroke="var\(--blue[^"]*\)"/);
    assert.ok(path2, 'expected tan(x) path');
    const mCount2 = (path2[1].match(/\bM\s/g) || []).length;
    assert.ok(mCount2 >= 3, `expected >= 3 M subpaths for tan(x) on [-3, 3], got ${mCount2}: ${path2[1]}`);
  });
});

describe('Suite 20: v0.5.2 Final Polish — Prompt Card Inline LaTeX, massFlow Label Clamp & Axis Tick Collision', () => {
  it('renders inline LaTeX in .pc-prompt-text without nested <a> while preserving raw LaTeX in data-prompt', () => {
    withTempDir('mousepad-v052-pcmath-', dir => {
      const mdPath = path.join(dir, 'lie-groups.md');
      fs.writeFileSync(mdPath, `# Lie Groups

| 다음 주제 | 요청 프롬프트 |
| :--- | :--- |
| 회전군 심화 | \`$SO(3)$의 $\\exp/\\log$ 맵과 [SE(3)](./se3.md) 연결을 유도해줘.\` |
`, 'utf8');
      renderTarget(mdPath, path.join(dir, 'lie-groups.html'), { quiet: true, strict: false, lang: 'ko' });
      const html = fs.readFileSync(path.join(dir, 'lie-groups.html'), 'utf8');
      assert.ok(
        html.includes('data-prompt="$SO(3)$의 $\\exp/\\log$ 맵과 [SE(3)](./se3.md) 연결을 유도해줘."'),
        'data-prompt must preserve raw LaTeX for clipboard copy'
      );
      const previewM = html.match(/<span class="pc-prompt-text">([\s\S]*?)<\/span><\/div><\/div>/);
      assert.ok(previewM, 'expected .pc-prompt-text markup');
      assert.ok(previewM[1].includes('<span class="math-inline">'), 'expected inline LaTeX to render inside .pc-prompt-text');
      assert.equal(previewM[1].includes('$SO(3)$'), false, 'raw $SO(3)$ must not leak into .pc-prompt-text');
      assert.equal(/<a\b/i.test(previewM[1]), false, '.pc-prompt-text inside role="button" card must not contain nested <a> links');
    });
  });

  it('clamps massFlow() thin top-node label Y inside [y, y + h] without overflowing above y', () => {
    const c = new SvgCanvas(720, 260);
    const boxY = 50;
    const boxH = 180;
    c.massFlow(30, boxY, 660, boxH, {
      sources: [
        { id: 'tiny', label: 'Tiny (2)', value: 2, fill: PALETTE.orangeFill, edge: PALETTE.orangeEdge },
        { id: 'huge', label: 'Huge (134)', value: 134, fill: PALETTE.blueFill, edge: PALETTE.blueEdge }
      ],
      targets: [
        { id: 'out1', label: 'Out A', value: 2 },
        { id: 'out2', label: 'Out B', value: 134 }
      ],
      flows: [
        { from: 'tiny', to: 'out1', value: 2, fill: PALETTE.orange },
        { from: 'huge', to: 'out2', value: 134, fill: PALETTE.blue }
      ]
    });
    const { svg, warnings } = c.render();
    assert.equal(warnings.length, 0, `unexpected massFlow warnings: ${warnings.join('; ')}`);
    const tinyText = c._texts.find(t => t.s.includes('Tiny (2)'));
    assert.ok(tinyText, 'expected tracked Tiny (2) label');
    assert.ok(tinyText.b.t >= boxY, `expected Tiny (2) label top (${tinyText.b.t}) >= massFlow y (${boxY})`);
    assert.equal(svg.includes('NaN'), false);
  });

  it('detects user text overlapping axisFrame() X-axis tick labels via render().warnings', () => {
    const c = new SvgCanvas(640, 320);
    const ax = c.axisFrame(40, 20, 560, 240, {
      xDomain: [0, 1], yDomain: [0, 1], xTicks: 4, yTicks: 4
    });
    // Place manual text directly over the X-axis tick row (y = baseY + 7)
    const [midX, baseY] = ax.map(0.5, 0);
    c.text(midX - 20, baseY + 7, 'Overlaps 0.5', { size: 11.5, color: PALETTE.orange });
    const { warnings } = c.render();
    assert.ok(
      warnings.some(w => /text overlap:.*(?:0\.5|Overlaps 0\.5)/.test(w)),
      `expected text overlap warning against X-axis tick 0.5, got: ${warnings.join('; ')}`
    );
  });
});

describe('Suite 21: v0.5.3 Hotfix — Book Bundle Chapter Hydration & TOC Scroll-Spy', () => {
  it('hydrates .term-btn, [data-zoom-stage], .code-card, .ref-chip and rebuilds TOC scroll-spy on --bundle=book chapter mount & switch', () => {
    withTempDir('mousepad-v053-hydrate-', dir => {
      const fig = new SvgCanvas(360, 140, 'ch1_fig');
      fig.box(20, 20, 120, 60, { label: 'Node A' });
      fs.mkdirSync(path.join(dir, 'figs'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'figs', 'ch1.svg'), fig.render().svg, 'utf8');

      fs.writeFileSync(path.join(dir, 'ch1.md'), `# Chapter One

See [AlphaTerm](#term-alpha) and [Loader](#ref-load).

## First Section

![Diagram](./figs/ch1.svg)

\`\`\`js
const alpha = 1;
\`\`\`

## Reference Code

<a id="ref-load"></a>
<details><summary><code>src/a.js:1-3</code> — Alpha loader</summary>

\`\`\`js start=1
export const alpha = 1;
\`\`\`
</details>

## Glossary

- <a id="term-alpha"></a>**AlphaTerm**: Definition from chapter one.
`, 'utf8');

      fs.writeFileSync(path.join(dir, 'ch2.md'), `# Chapter Two

- **Parent**: [Chapter One](./ch1.md)

See [BetaTerm](#term-beta).

## Second Section

\`\`\`js
const beta = 2;
\`\`\`

## Glossary

- <a id="term-beta"></a>**BetaTerm**: Definition from chapter two.
`, 'utf8');

      const res = renderTarget(dir, null, { quiet: true, strict: true, lang: 'en', bundle: 'book', preload: 1 });
      assert.equal(res.warnings.length, 0);
      const html = fs.readFileSync(res.bundlePath, 'utf8');

      // Extract embedded JSON payloads and main runtime script
      const bundleChaptersJson = html.match(/<script type="application\/json" id="mousepad-bundle-chapters">([\s\S]*?)<\/script>/i)[1];
      const docMetaScript = html.match(/<script>(window\.__MOUSEPAD_DOC_META__\s*=[\s\S]*?)<\/script>/i)[1];
      const allJsScripts = [...html.matchAll(/<script(?![^>]*type="application\/json")[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
      const mainRuntime = allJsScripts[allJsScripts.length - 1];
      assert.ok(mainRuntime.includes('hydrateChapterContent(el)'));
      assert.ok(mainRuntime.includes('rebuildTocScrollSpy(activeChapterEl)'));

      // Minimal DOM harness verifying real runtime execution of --bundle=book hydration & chapter switch
      const makeClassList = (init = '') => {
        const set = new Set(init.split(/\s+/).filter(Boolean));
        return {
          add(...cls) { cls.forEach(c => set.add(c)); },
          remove(...cls) { cls.forEach(c => set.delete(c)); },
          contains(c) { return set.has(c); },
          toggle(c, force) {
            if (force === undefined) {
              if (set.has(c)) { set.delete(c); return false; }
              set.add(c); return true;
            }
            if (force) set.add(c); else set.delete(c);
            return Boolean(force);
          }
        };
      };

      const makeEl = (tag, attrs = {}, children = []) => {
        const listeners = new Map();
        const el = {
          tagName: tag.toUpperCase(),
          id: attrs.id || '',
          className: attrs.className || '',
          classList: makeClassList(attrs.className || ''),
          dataset: { ...(attrs.dataset || {}) },
          attrs: { ...attrs },
          style: {},
          hidden: false,
          textContent: attrs.textContent || '',
          innerHTML: attrs.innerHTML || '',
          offsetWidth: 200,
          offsetHeight: 80,
          children: [...children],
          parentNode: null,
          getAttribute(name) {
            if (name === 'href') return this.attrs.href || '';
            if (name === 'id') return this.id;
            return this.attrs[name] ?? null;
          },
          setAttribute(name, val) {
            this.attrs[name] = String(val);
            if (name === 'id') this.id = String(val);
            if (name.startsWith('data-')) {
              const k = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
              this.dataset[k] = String(val);
            }
          },
          removeAttribute(name) { delete this.attrs[name]; },
          addEventListener(ev, fn) {
            if (!listeners.has(ev)) listeners.set(ev, []);
            listeners.get(ev).push(fn);
          },
          dispatchEvent(ev) {
            const list = listeners.get(ev.type) || [];
            for (const fn of list) fn(ev);
          },
          click() { this.dispatchEvent({ type: 'click', target: this, stopPropagation() {}, preventDefault() {} }); },
          appendChild(child) {
            if (child && child._isFragment) {
              child.children.forEach(c => this.appendChild(c));
              return child;
            }
            child.parentNode = this;
            this.children.push(child);
            return child;
          },
          prepend(child) {
            child.parentNode = this;
            this.children.unshift(child);
          },
          remove() {
            if (!this.parentNode) return;
            const idx = this.parentNode.children.indexOf(this);
            if (idx !== -1) this.parentNode.children.splice(idx, 1);
            this.parentNode = null;
          },
          contains(other) {
            if (other === this) return true;
            return this.children.some(c => c.contains && c.contains(other));
          },
          closest(sel) {
            let cur = this;
            while (cur) {
              if (matchesSelector(cur, sel)) return cur;
              cur = cur.parentNode;
            }
            return null;
          },
          getBoundingClientRect() { return { left: 40, top: 60, right: 120, bottom: 84, width: 80, height: 24 }; },
          cloneNode() {
            const copyChildren = this.children.map(c => c.cloneNode(true));
            return makeEl(this.tagName, { ...this.attrs, id: this.id, className: this.className, dataset: { ...this.dataset }, textContent: this.textContent, innerHTML: this.innerHTML }, copyChildren);
          },
          querySelectorAll(sel) {
            const res = [];
            const walk = node => {
              for (const c of node.children || []) {
                if (matchesSelector(c, sel)) res.push(c);
                walk(c);
              }
            };
            walk(this);
            return res;
          },
          querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
        };
        children.forEach(c => { c.parentNode = el; });
        return el;
      };

      const matchesSingle = (el, part) => {
        const p = part.trim();
        if (!p) return false;
        if (p.startsWith('#')) return el.id === p.slice(1);
        if (p === '.term-btn') return el.classList.contains('term-btn');
        if (p === '.ref-chip') return el.classList.contains('ref-chip');
        if (p === '.code-card') return el.classList.contains('code-card');
        if (p === '.code-copy-btn') return el.classList.contains('code-copy-btn');
        if (p === 'pre.prose-code code') return el.tagName === 'CODE';
        if (p === '[data-zoom-stage]') return 'zoomStage' in el.dataset;
        if (p === '[data-zoom-vp]') return 'zoomVp' in el.dataset;
        if (p === '[data-zoom-canvas]') return 'zoomCanvas' in el.dataset;
        if (p === '[data-zoom-label]') return 'zoomLabel' in el.dataset;
        if (p === '[data-zoom="in"]') return el.dataset.zoom === 'in';
        if (p === '[data-zoom="out"]') return el.dataset.zoom === 'out';
        if (p === '[data-zoom="reset"]') return el.dataset.zoom === 'reset';
        if (p === '[data-zoom="full"]') return el.dataset.zoom === 'full';
        if (p === '.stage-caption') return el.classList.contains('stage-caption');
        if (p === 'svg') return el.tagName === 'SVG';
        if (p === 'h2[id]') return el.tagName === 'H2' && Boolean(el.id);
        if (p === 'h3[id]') return el.tagName === 'H3' && Boolean(el.id);
        if (p === '.toc-link' || p === '#tocNav .toc-link') return el.classList.contains('toc-link');
        if (p.startsWith('template[data-bundle-chapter="')) {
          const target = p.slice('template[data-bundle-chapter="'.length, -2);
          return el.tagName === 'TEMPLATE' && el.dataset.bundleChapter === target;
        }
        return false;
      };
      const matchesSelector = (el, sel) => sel.split(',').some(part => matchesSingle(el, part));

      // Build chapter template fragments mirroring ch1.html and ch2.html interactive elements
      const ch1Frag = {
        _isFragment: true,
        children: [
          makeEl('h2', { id: 'first-section', textContent: 'First Section' }),
          makeEl('button', { className: 'term-btn', dataset: { term: 'term-alpha' }, textContent: 'AlphaTerm' }),
          makeEl('button', { className: 'ref-chip', dataset: { ref: 'ref-load' }, textContent: 'Loader' }),
          makeEl('figure', { dataset: { zoomStage: '' } }, [
            makeEl('span', { className: 'stage-caption', textContent: 'Diagram' }),
            makeEl('div', { dataset: { zoomVp: '' } }, [makeEl('div', { dataset: { zoomCanvas: '' } }, [makeEl('svg')])]),
            makeEl('span', { dataset: { zoomLabel: '' }, textContent: '100%' }),
            makeEl('button', { dataset: { zoom: 'in' } }),
            makeEl('button', { dataset: { zoom: 'out' } }),
            makeEl('button', { dataset: { zoom: 'reset' } }),
            makeEl('button', { dataset: { zoom: 'full' } })
          ]),
          makeEl('div', { className: 'code-card' }, [
            makeEl('button', { className: 'code-copy-btn', textContent: 'Copy' }),
            makeEl('code', { textContent: 'const alpha = 1;' })
          ])
        ],
        cloneNode() { return { _isFragment: true, children: this.children.map(c => c.cloneNode(true)) }; }
      };
      const ch2Frag = {
        _isFragment: true,
        children: [
          makeEl('h2', { id: 'second-section', textContent: 'Second Section' }),
          makeEl('button', { className: 'term-btn', dataset: { term: 'term-beta' }, textContent: 'BetaTerm' }),
          makeEl('div', { className: 'code-card' }, [
            makeEl('button', { className: 'code-copy-btn', textContent: 'Copy' }),
            makeEl('code', { textContent: 'const beta = 2;' })
          ])
        ],
        cloneNode() { return { _isFragment: true, children: this.children.map(c => c.cloneNode(true)) }; }
      };

      const tpl1 = makeEl('template', { dataset: { bundleChapter: 'ch1.html' } }); tpl1.content = ch1Frag;
      const tpl2 = makeEl('template', { dataset: { bundleChapter: 'ch2.html' } }); tpl2.content = ch2Frag;

      const byId = new Map();
      const reg = (id, tag = 'div', extra = {}) => { const e = makeEl(tag, { id, ...extra }); byId.set(id, e); return e; };
      const bundleHost = reg('bundleChapterHost');
      const termPopover = reg('termPopover');
      const tpTitle = reg('tpTitle');
      const tpBody = reg('tpBody');
      reg('declPopover'); reg('dpCode');
      reg('floatWin'); reg('floatHead'); reg('fwLoc'); reg('fwStatus'); reg('fwTitle'); reg('fwCode'); reg('fwNote');
      reg('fwPinBtn', 'button'); reg('fwCopyBtn', 'button'); reg('fwCloseBtn', 'button'); reg('fwPrevBtn', 'button'); reg('fwNextBtn', 'button');
      reg('diagramLightbox'); reg('lbCaption'); reg('lbVp'); reg('lbCanvas'); reg('lbLabel');
      reg('lbOut', 'button'); reg('lbIn', 'button'); reg('lbReset', 'button'); reg('lbClose', 'button');
      reg('themeToggle', 'button'); reg('themeBadge', 'span');
      reg('copyMdBtn', 'button'); reg('copyMdBadge', 'span');
      reg('copyReviewBtn', 'button'); reg('copyReviewBadge', 'span');
      reg('copyHandoffBtn', 'button'); reg('copyHandoffBadge', 'span');
      reg('printBtn', 'button'); reg('mobileTitle', 'span'); reg('tocWrap');
      const tocNav = reg('tocNav', 'nav');
      // Keep tocNav.innerHTML updating toc-link children for rebuildTocScrollSpy
      let tocHtmlVal = '';
      Object.defineProperty(tocNav, 'innerHTML', {
        get() { return tocHtmlVal; },
        set(v) {
          tocHtmlVal = String(v || '');
          tocNav.children = [];
          for (const m of tocHtmlVal.matchAll(/href="#([^"]+)"/g)) {
            tocNav.appendChild(makeEl('a', { className: 'toc-link', href: '#' + m[1] }));
          }
        }
      });
      const bundleScriptEl = reg('mousepad-bundle-chapters', 'script', { textContent: bundleChaptersJson });
      const rootDocEl = makeEl('body', {}, [bundleHost, tpl1, tpl2, tocNav, bundleScriptEl]);

      const ioInstances = [];
      class FakeIntersectionObserver {
        constructor(cb) { this.cb = cb; this.observed = []; this.disconnected = false; ioInstances.push(this); }
        observe(el) { this.observed.push(el); }
        disconnect() { this.disconnected = true; }
      }

      const docListeners = new Map();
      const documentMock = {
        title: '',
        documentElement: makeEl('html'),
        body: rootDocEl,
        getElementById(id) { return byId.get(id) || null; },
        createElement(tag) { return makeEl(tag); },
        querySelectorAll(sel) { return rootDocEl.querySelectorAll(sel); },
        querySelector(sel) { return rootDocEl.querySelector(sel); },
        addEventListener(ev, fn) { if (!docListeners.has(ev)) docListeners.set(ev, []); docListeners.get(ev).push(fn); }
      };

      const sandbox = {
        window: null,
        document: documentMock,
        IntersectionObserver: FakeIntersectionObserver,
        URLSearchParams,
        CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
        navigator: {},
        localStorage: { getItem: () => null, setItem: () => {} },
        setTimeout, clearTimeout, console
      };
      sandbox.window = {
        innerWidth: 1280, innerHeight: 800,
        location: { hash: '' },
        addEventListener() {},
        dispatchEvent() {},
        scrollTo() {},
        getSelection() { return { toString: () => '' }; },
        isSecureContext: false
      };

      vm.runInNewContext(`${docMetaScript}\n${mainRuntime}`, sandbox);

      // 1) Chapter 1 mounted & hydrated
      const ch1El = bundleHost.children.find(c => c.dataset.chapterId === 'ch1.html');
      assert.ok(ch1El && !ch1El.hidden, 'ch1.html must be mounted and visible');
      const ch1TermBtn = ch1El.querySelector('.term-btn');
      const ch1Zoom = ch1El.querySelector('[data-zoom-stage]');
      const ch1Ref = ch1El.querySelector('.ref-chip');
      const ch1Code = ch1El.querySelector('.code-card');
      assert.equal(ch1TermBtn.dataset.mpTermBound, '1');
      assert.equal(ch1Zoom.dataset.mpZoomBound, '1');
      assert.equal(ch1Ref.dataset.mpRefBound, '1');
      assert.equal(ch1Code.dataset.mpCodeBound, '1');

      // Clicking ch1 .term-btn opens #termPopover with Chapter 1's TERMS
      ch1TermBtn.click();
      assert.equal(termPopover.classList.contains('open'), true, 'ch1 .term-btn click must open #termPopover');
      assert.equal(tpTitle.textContent, 'AlphaTerm');
      assert.ok(tpBody.innerHTML.includes('Definition from chapter one'));
      assert.equal(ioInstances.length, 1);
      assert.deepEqual(ioInstances[0].observed.map(h => h.id), ['first-section']);

      // 2) Switch to Chapter 2 -> previous popover closes, previous observer disconnects, ch2 hydrates & opens BetaTerm
      assert.equal(sandbox.window.__MOUSEPAD_NAVIGATE__('ch2.html'), true);
      assert.equal(termPopover.classList.contains('open'), false, 'switching chapters must close stale #termPopover');
      assert.equal(ioInstances[0].disconnected, true, 'previous TOC IntersectionObserver must disconnect on chapter switch');
      assert.equal(ioInstances.length, 2);
      assert.deepEqual(ioInstances[1].observed.map(h => h.id), ['second-section']);

      const ch2El = bundleHost.children.find(c => c.dataset.chapterId === 'ch2.html');
      assert.ok(ch2El && !ch2El.hidden, 'ch2.html must be visible after switch');
      const ch2TermBtn = ch2El.querySelector('.term-btn');
      const ch2Code = ch2El.querySelector('.code-card');
      assert.equal(ch2TermBtn.dataset.mpTermBound, '1');
      assert.equal(ch2Code.dataset.mpCodeBound, '1');
      ch2TermBtn.click();
      assert.equal(termPopover.classList.contains('open'), true, 'ch2 .term-btn click must open #termPopover');
      assert.equal(tpTitle.textContent, 'BetaTerm');
      assert.ok(tpBody.innerHTML.includes('Definition from chapter two'));
    });
  });
});

describe('Suite 22: v0.5.4 — Default-Collapsed Book Layout, YAML Frontmatter & Flexible Templates', () => {
  it('renders #sidebarDrawer collapsed by default with centered book prose, #desktopMenuBtn, and [ / Ctrl+B shortcuts', () => {
    withTempDir('mousepad-v054-drawer-', dir => {
      const mdPath = path.join(dir, 'chapter.md');
      fs.writeFileSync(mdPath, '# Book Chapter\n\nOpening paragraph without spec-sheet bullets.\n\n## Section One\n\nBody text.\n', 'utf8');
      renderTarget(mdPath, path.join(dir, 'chapter.html'), { quiet: true, strict: true, lang: 'en' });
      const html = fs.readFileSync(path.join(dir, 'chapter.html'), 'utf8');

      assert.match(html, /<aside class="sidebar" id="sidebarDrawer">/, 'sidebarDrawer must not start with is-drawer-open');
      assert.ok(html.includes('id="desktopMenuBtn"') && html.includes('aria-expanded="false"'));
      assert.ok(html.includes('max-width: 980px') && html.includes('margin: 0 auto'));
      assert.ok(html.includes('max-width: 74ch'));
      assert.ok(html.includes("e.key === '['") && html.includes("e.key === 'b'"), 'keyboard shortcuts [ and Ctrl/Cmd+B must be wired');
      // Single .brand inside sidebarDrawer (no duplicate brand)
      const drawerSlice = html.slice(html.indexOf('id="sidebarDrawer"'), html.indexOf('</aside>'));
      assert.equal((drawerSlice.match(/class="brand"/g) || []).length, 1, 'sidebarDrawer must render .brand exactly once');
      checkInlineScripts(html);
    });
  });

  it('indexes YAML frontmatter (parent, relation, intent) into nav.js and llms.txt without exposing it in rendered prose HTML', () => {
    withTempDir('mousepad-v054-yaml-', dir => {
      fs.writeFileSync(path.join(dir, 'root-topic.md'), `---
root: true
intent: Establish the core intuition behind memory coalescing
---
# Memory Coalescing

When threads in a warp read adjacent addresses, the memory controller serves them in one transaction.
`, 'utf8');
      fs.writeFileSync(path.join(dir, 'bank-conflicts.md'), `---
parent: ./root-topic.md
relation: deepens — shared memory 32-way banking mechanics
intent: Explain why stride-2 shared-memory access serializes warp loads
---
# Shared Memory Bank Conflicts

Shared memory splits into 32 parallel banks that can each serve one 32-bit word per cycle.
`, 'utf8');

      const res = renderTarget(dir, null, { quiet: true, strict: true, lang: 'en' });
      assert.equal(res.warnings.length, 0);

      const childHtml = fs.readFileSync(path.join(dir, 'bank-conflicts.html'), 'utf8');
      const mainSlice = childHtml.slice(childHtml.indexOf('<main class="prose">'), childHtml.indexOf('</main>'));
      assert.equal(mainSlice.includes('parent: ./root-topic.md'), false, 'YAML parent must not leak into rendered prose HTML');
      assert.equal(mainSlice.includes('relation: deepens'), false, 'YAML relation must not leak into rendered prose HTML');
      assert.equal(mainSlice.includes('Explain why stride-2'), false, 'YAML intent must not leak into rendered prose HTML');

      const llms = fs.readFileSync(path.join(dir, 'llms.txt'), 'utf8');
      assert.ok(llms.includes('Explain why stride-2 shared-memory access serializes warp loads'));
      assert.ok(llms.includes('- Relation: `deepens` (from [Memory Coalescing](./root-topic.md)) — shared memory 32-way banking mechanics'));

      const navJs = fs.readFileSync(path.join(dir, 'nav.js'), 'utf8');
      assert.match(navJs, /"kind":\s*"deepens"/);
      assert.ok(navJs.includes('shared memory 32-way banking mechanics'));
      new vm.Script(navJs);
    });
  });

  it('keeps all 4 category templates free of spec-sheet Purpose/Scope/Target bullets', () => {
    for (const name of ['engineering.md', 'general-study.md', 'library-study.md', 'code-analysis.md']) {
      const content = fs.readFileSync(path.join(REPO_ROOT, 'templates', name), 'utf8');
      assert.equal(/^[-*]\s*\*\*(?:Purpose|Scope|Target|Subject|대상\s*독자|읽는\s*대상|문서\s*목적)\*\*\s*:/mi.test(content), false, `${name} must not contain spec-sheet intro bullets`);
      assert.ok(content.includes('```yaml'), `${name} should provide optional YAML frontmatter example`);
    }
  });
});

describe('Suite 23: v0.6.0 — generate-ui-spec.mjs + Native SVG/Demo Math + 3-Axis Deterministic verify-book Gate', () => {
  it('0) auto-generates Git-untracked .mousepad/ui-spec.json on first render, applies custom proseMaxWidthPx: 860, and overwrites back to 980 via generate-ui-spec.mjs', () => {
    const gitignore = fs.readFileSync(path.join(REPO_ROOT, '.gitignore'), 'utf8');
    assert.match(gitignore, /^\.mousepad\/$/m, '.gitignore must ignore .mousepad/');

    withTempDir('mousepad-v060-uispec-', dir => {
      fs.writeFileSync(path.join(dir, 'chapter.md'), '# Spec Test\n\nBook prose width should follow `.mousepad/ui-spec.json`.\n', 'utf8');

      // 1. First render auto-creates .mousepad/ui-spec.json with proseMaxWidthPx: 980
      renderTarget(dir, null, { quiet: true, strict: true, lang: 'en' });
      const specPath = path.join(dir, '.mousepad', 'ui-spec.json');
      assert.ok(fs.existsSync(specPath), 'first render must auto-create .mousepad/ui-spec.json');
      const spec1 = JSON.parse(fs.readFileSync(specPath, 'utf8'));
      assert.equal(spec1.schemaVersion, 'mousepad-ui-spec/1');
      assert.equal(spec1.book.proseMaxWidthPx, 980);
      assert.ok(fs.readFileSync(path.join(dir, 'chapter.html'), 'utf8').includes('--prose-max-width: 980px'));

      // 2. Agent adjusts proseMaxWidthPx to 860 -> re-render reflects 860px in HTML CSS without overwriting custom spec
      spec1.book.proseMaxWidthPx = 860;
      fs.writeFileSync(specPath, JSON.stringify(spec1, null, 2), 'utf8');
      renderTarget(dir, null, { quiet: true, strict: true, lang: 'en' });
      assert.ok(fs.readFileSync(path.join(dir, 'chapter.html'), 'utf8').includes('--prose-max-width: 860px'));
      assert.equal(JSON.parse(fs.readFileSync(specPath, 'utf8')).book.proseMaxWidthPx, 860);

      // 3. Re-running generate-ui-spec.mjs overwrites .mousepad/ui-spec.json back to upstream spec (980)
      execFileSync(process.execPath, [path.join(REPO_ROOT, 'tools', 'visual', 'generate-ui-spec.mjs'), dir], { stdio: 'pipe' });
      const resetSpec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
      assert.equal(resetSpec.book.proseMaxWidthPx, 980);
      renderTarget(dir, null, { quiet: true, strict: true, lang: 'en' });
      assert.ok(fs.readFileSync(path.join(dir, 'chapter.html'), 'utf8').includes('--prose-max-width: 980px'));
    });
  });

  it('1) renders native $...$ inline math in svg-primitives.mjs (<tspan> sub/sup, accents, Greek) and demo-compiler.mjs offline HTML', async () => {
    const { auditSvgMarkup } = await import('../tools/visual/svg-primitives.mjs');
    const c = new SvgCanvas(640, 200, 'native_svg_math');
    c.text(30, 30, 'Online softmax: $m_{\\text{prev}}$, $\\tilde{O}_i$, $Q_i K_j^\\top / \\sqrt{d}$ ($\\alpha \\in \\mathbb{R}$)');
    c.text(30, 80, 'Escaped price \\$100 stays literal');
    const { svg, warnings } = c.render();
    assert.equal(warnings.length, 0, `unexpected warnings: ${warnings.join('; ')}`);
    assert.match(svg, /<tspan[^>]*font-size="74%"[^>]*>prev<\/tspan>/);
    assert.ok(svg.includes('O\u0303'), 'expected combining tilde on O');
    assert.ok(svg.includes('ᵀ') && svg.includes('α') && svg.includes('∈') && svg.includes('ℝ') && svg.includes('√d'));
    assert.equal(/\$(?:m_|\\tilde|Q_i)/.test(svg), false, 'must not leak raw $...$ into SVG');
    assert.ok(svg.includes('$100'), 'escaped \\$100 must render literally');
    const aud = auditSvgMarkup(svg);
    assert.equal(aud.ok, true, `expected 0 audit errors, got: ${JSON.stringify(aud.errors)}`);

    // Demo compiler subtitle & body HTML inline math + MP.drawMathText / MP.formatMathUnicode
    withTempDir('mousepad-v060-demo-math-', dir => {
      fs.mkdirSync(path.join(dir, 'demos'), { recursive: true });
      const src = path.join(dir, 'demos', 'attn.demo.js');
      fs.writeFileSync(src, `
export const meta = {
  title: 'Online Softmax',
  subtitle: 'Track $m_{\\\\text{prev}}$ and $\\\\tilde{O}_i$ in $\\\\mathbb{R}^d$',
  intent: 'Interactive rescaling of $Q_i K_j^\\\\top$',
  lang: 'en'
};
export const body = \`
<section class="control-bar">
  <label>Scale $\\\\alpha$: <input id="alpha" type="range" min="1" max="5" value="2"></label>
</section>
<div class="canvas-box"><canvas id="cv" width="400" height="180"></canvas></div>
\`;
export function mount(root, MP) {
  const cv = root.querySelector('#cv');
  const sl = root.querySelector('#alpha');
  function draw() {
    const ctx = MP.prepHiDPI(cv, 400, 180);
    const p = MP.readPalette();
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, 400, 180);
    MP.drawMathText(ctx, '$\\\\tilde{O}_i = ' + MP.formatMathUnicode('$\\\\alpha$') + '$ (' + sl.value + ')', 30, 60, { size: 14, color: p.fg });
  }
  sl.addEventListener('input', draw);
  draw();
}
`, 'utf8');
      const compiled = compileDemoSource(src);
      assert.match(compiled.html, /<p class="demo-subtitle">Track <span class="math-inline">/);
      assert.match(compiled.html, /<label>Scale <span class="math-inline">α<\/span>:/);
      assert.ok(compiled.html.includes('formatMathUnicode:') && compiled.html.includes('drawMathText:'));
    });
  });

  it('2) auditSvgMarkup() catches sibling-box crossing (x=485 x x=522), own-box overflow, viewBox clipping, raw $...$, and ASCII pseudo-math with 0 FP on clean SVG', async () => {
    const { auditSvgMarkup } = await import('../tools/visual/svg-primitives.mjs');

    // Clean SVG -> 0 errors, 0 warnings
    const clean = new SvgCanvas(640, 220, 'clean_audit');
    clean.box(40, 40, 200, 80, { title: 'Stage 1', sub: 'Compute $Q_i K_j^\\top$' });
    clean.box(360, 40, 200, 80, { title: 'Stage 2', sub: 'Update $\\tilde{O}_i$' });
    const cleanOut = clean.render();
    const cleanAudit = auditSvgMarkup(cleanOut.svg);
    assert.equal(cleanAudit.ok, true, `clean SVG had errors: ${JSON.stringify(cleanAudit.errors)}`);
    assert.equal(cleanAudit.warnings.length, 0);

    // Defective standalone SVG with all 5 defect types
    const badSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="220" viewBox="0 0 600 220">
      <rect width="600" height="220" fill="#ffffff"/>
      <rect x="40" y="40" width="120" height="60" fill="#edf6fb" stroke="#0b6e99"/>
      <text x="50" y="75" font-size="13" text-anchor="start">This label is way too wide for its own box</text>
      <rect x="522" y="120" width="70" height="60" fill="#fdf3ea" stroke="#c2590a"/>
      <text x="485.1" y="152" font-size="13" text-anchor="start">Callout crosses right box</text>
      <text x="570" y="216" font-size="14" text-anchor="start">Clipped outside</text>
      <text x="40" y="150" font-size="12" text-anchor="start">Raw $\\tilde{O}_i$ leak</text>
      <text x="40" y="190" font-size="12" text-anchor="start">Pseudo O_tilde value</text>
    </svg>`;
    const badAudit = auditSvgMarkup(badSvg);
    assert.equal(badAudit.ok, false);
    const errCodes = new Set(badAudit.errors.map(e => e.code));
    const warnCodes = new Set(badAudit.warnings.map(w => w.code));
    assert.ok(errCodes.has('text_crosses_box'), `expected text_crosses_box in ${[...errCodes]}`);
    assert.ok(errCodes.has('text_overflows_box'), `expected text_overflows_box in ${[...errCodes]}`);
    assert.ok(errCodes.has('out_of_viewbox'), `expected out_of_viewbox in ${[...errCodes]}`);
    assert.ok(errCodes.has('raw_latex_in_svg'), `expected raw_latex_in_svg in ${[...errCodes]}`);
    assert.ok(warnCodes.has('ascii_pseudo_math'), `expected ascii_pseudo_math warning in ${[...warnCodes]}`);
  });

  it('3) verifyDemoHtml() passes a healthy interactive demo (slider, select, preset, reset, Light/Dark theme) with ok: true', async () => {
    const { verifyDemoHtml } = await import('../tools/render/verify-demo.mjs');
    withTempDir('mousepad-v060-good-demo-', dir => {
      fs.mkdirSync(path.join(dir, 'demos'), { recursive: true });
      const src = path.join(dir, 'demos', 'good.demo.js');
      fs.writeFileSync(src, `
export const meta = { title: 'Healthy Sim', subtitle: 'Control $k$ and mode', intent: 'Verify all controls', lang: 'en' };
export const body = \`
<section class="control-bar">
  <label>Gain <input id="gain" type="range" min="1" max="10" value="3"></label>
  <select id="mode"><option value="linear">Linear</option><option value="quad">Quadratic</option></select>
  <button class="btn" id="presetMax">Preset High</button>
  <button class="btn" id="resetBtn">Reset</button>
</section>
<div class="kpi-row"><div class="kpi-card"><div class="kpi-value" id="readout">3.0</div></div></div>
<div class="canvas-box"><canvas id="cv" width="480" height="220"></canvas></div>
\`;
export function mount(root, MP) {
  const cv = root.querySelector('#cv');
  const gain = root.querySelector('#gain');
  const mode = root.querySelector('#mode');
  const readout = root.querySelector('#readout');
  function draw() {
    const g = Number(gain.value);
    const val = mode.value === 'quad' ? g * g : g * 2;
    readout.textContent = val.toFixed(1);
    const ctx = MP.prepHiDPI(cv, 480, 220);
    const p = MP.readPalette();
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, 480, 220);
    ctx.fillStyle = p.primary;
    ctx.fillRect(40, 60, Math.min(360, val * 3), 40);
    ctx.fillStyle = p.fg;
    ctx.font = '600 13px sans-serif';
    ctx.fillText('Value: ' + val.toFixed(1), 40, 40);
  }
  gain.addEventListener('input', draw);
  mode.addEventListener('change', draw);
  root.querySelector('#presetMax').addEventListener('click', () => { gain.value = '8'; mode.value = 'quad'; draw(); });
  root.querySelector('#resetBtn').addEventListener('click', () => { gain.value = '3'; mode.value = 'linear'; draw(); });
  MP.onThemeChange(draw);
  draw();
}
`, 'utf8');
      const { html } = compileDemoSource(src);
      const res = verifyDemoHtml(html, 'demos/good.html');
      assert.equal(res.ok, true, `expected healthy demo to pass, got: ${JSON.stringify(res.errors)}`);
      assert.ok(res.stats.drawCalls > 0);
      assert.equal(res.stats.controlsTested, 4);
    });
  });

  it('4) verifyDemoHtml() blocks defective demos (NaN at slider max, dead button, empty canvas, "undefined" output, Canvas text overlap)', async () => {
    const { verifyDemoHtml } = await import('../tools/render/verify-demo.mjs');

    // A) NaN at slider max + dead button + literal "undefined" + overlapping canvas text
    const badDemo1 = `<!doctype html><html data-theme="light"><body>
      <div id="mpDemoRoot">
        <input id="sl" type="range" min="0" max="10" value="5">
        <button id="deadBtn">Dead</button>
        <span id="out">ok</span>
        <canvas id="cv" width="320" height="160"></canvas>
      </div>
      <script>
        const cv = document.getElementById('cv');
        const sl = document.getElementById('sl');
        const out = document.getElementById('out');
        function draw() {
          const v = Number(sl.value);
          const ctx = cv.getContext('2d');
          ctx.clearRect(0, 0, 320, 160);
          const w = v === 10 ? (0 / 0) : v * 10;
          ctx.fillRect(10, 10, w, 20);
          ctx.font = '14px sans-serif';
          ctx.fillText('Overlap label A', 40, 80);
          ctx.fillText('Overlap label B', 45, 82);
          out.textContent = v === 10 ? String(undefined) : String(v);
        }
        sl.addEventListener('input', draw);
        draw();
      </script>
    </body></html>`;
    const r1 = verifyDemoHtml(badDemo1, 'bad1.html');
    assert.equal(r1.ok, false);
    const c1 = new Set(r1.errors.map(e => e.code));
    assert.ok(c1.has('canvas_non_finite'), `expected canvas_non_finite in ${[...c1]}`);
    assert.ok(c1.has('dead_control'), `expected dead_control in ${[...c1]}`);
    assert.ok(c1.has('dom_literal_nan'), `expected dom_literal_nan in ${[...c1]}`);
    assert.ok(c1.has('canvas_text_overlap'), `expected canvas_text_overlap in ${[...c1]}`);

    // B) Empty canvas (0 draw calls)
    const badDemo2 = `<!doctype html><html data-theme="light"><body><div id="mpDemoRoot"><canvas id="cv" width="300" height="150"></canvas></div><script></script></body></html>`;
    const r2 = verifyDemoHtml(badDemo2, 'empty.html');
    assert.equal(r2.ok, false);
    assert.ok(r2.errors.some(e => e.code === 'empty_canvas'));
  });

  it('5) verify-book.mjs CLI (--json) and md-to-html.mjs --strict block broken SVG/Demo/HTML with exit 1 and pass with exit 0 after fix', () => {
    withTempDir('mousepad-v060-e2e-', dir => {
      fs.mkdirSync(path.join(dir, 'figs'), { recursive: true });
      fs.mkdirSync(path.join(dir, 'demos'), { recursive: true });

      // Write broken SVG (text crosses sibling box) + broken demo (dead button) + clean md
      fs.writeFileSync(path.join(dir, 'figs', 'diag.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200" viewBox="0 0 600 200">
        <rect width="600" height="200" fill="#fff"/>
        <rect x="522" y="80" width="60" height="60" fill="#edf6fb" stroke="#0b6e99"/>
        <text x="485.1" y="112" font-size="13" text-anchor="start">Crosses box border</text>
      </svg>`, 'utf8');
      fs.writeFileSync(path.join(dir, 'demos', 'sim.demo.js'), `
export const meta = { title: 'Sim', intent: 'Test', parent: '../topic.md', lang: 'en' };
export const body = '<button id="dead">Dead</button><canvas id="cv" width="300" height="120"></canvas>';
export function mount() {}
`, 'utf8');
      fs.writeFileSync(path.join(dir, 'topic.md'), '# Topic\n\n![Diag](./figs/diag.svg)\n\nSee [Sim](./demos/sim.html).\n', 'utf8');

      // md-to-html.mjs --strict must fail (exit 1)
      assert.throws(() => {
        execFileSync(process.execPath, [path.join(REPO_ROOT, 'tools', 'render', 'md-to-html.mjs'), dir, '--strict'], { stdio: 'pipe' });
      });

      // Inject raw unrendered $...$ into rendered topic.html and check verify-book.mjs --json -> exit 1 with all 3 axes FAIL
      const htmlPath = path.join(dir, 'topic.html');
      const renderedHtml = fs.readFileSync(htmlPath, 'utf8');
      fs.writeFileSync(htmlPath, renderedHtml.replace('</main>', '<p>Leaked $x_1 + y_2$ here</p></main>'), 'utf8');

      let failedJson = null;
      try {
        execFileSync(process.execPath, [path.join(REPO_ROOT, 'tools', 'render', 'verify-book.mjs'), dir, '--json'], { encoding: 'utf8', stdio: 'pipe' });
        assert.fail('verify-book.mjs should have exited 1');
      } catch (err) {
        assert.equal(err.status, 1);
        failedJson = JSON.parse(err.stdout);
      }
      assert.equal(failedJson.ok, false);
      assert.equal(failedJson.summary.graphics, 'FAIL');
      assert.equal(failedJson.summary.interactive, 'FAIL');
      assert.equal(failedJson.summary.layout, 'FAIL');

      // Fix SVG, Demo, and re-render with --strict -> exit 0, verify-book --json -> ok: true
      const fixedSvg = new SvgCanvas(600, 200, 'fixed_diag');
      fixedSvg.box(40, 60, 220, 70, { title: 'Input', sub: '$\\tilde{O}_i$' });
      fs.writeFileSync(path.join(dir, 'figs', 'diag.svg'), fixedSvg.render().svg, 'utf8');
      fs.writeFileSync(path.join(dir, 'demos', 'sim.demo.js'), `
export const meta = { title: 'Sim', intent: 'Test', parent: '../topic.md', lang: 'en' };
export const body = '<button id="step">Step</button><canvas id="cv" width="300" height="120"></canvas>';
export function mount(root, MP) {
  const cv = root.querySelector('#cv');
  let k = 1;
  function draw() { const ctx = MP.prepHiDPI(cv, 300, 120); ctx.fillStyle = MP.readPalette().primary; ctx.fillRect(10, 20, k * 20, 30); }
  root.querySelector('#step').addEventListener('click', () => { k++; draw(); });
  draw();
}
`, 'utf8');

      execFileSync(process.execPath, [path.join(REPO_ROOT, 'tools', 'render', 'md-to-html.mjs'), dir, '--strict'], { stdio: 'pipe' });
      const passOut = execFileSync(process.execPath, [path.join(REPO_ROOT, 'tools', 'render', 'verify-book.mjs'), dir, '--json'], { encoding: 'utf8' });
      const passJson = JSON.parse(passOut);
      assert.equal(passJson.ok, true);
      assert.equal(passJson.summary.graphics, 'PASS');
      assert.equal(passJson.summary.interactive, 'PASS');
      assert.equal(passJson.summary.layout, 'PASS');
    });
  });

  it('6) includes generate-ui-spec.mjs, ui-spec.mjs, verify-book.mjs, and verify-demo.mjs cleanly in all 3 SSOT exporter bundles', () => {
    withTempDir('mousepad-v060-export-', dir => {
      const skillOut = path.join(dir, 'skill');
      const out = execFileSync(process.execPath, [path.join(REPO_ROOT, 'export', 'export-skill.mjs'), '--out', skillOut, '--force'], { encoding: 'utf8' });
      assert.match(out, /Integrity check: PASS/);
      assert.ok(fs.existsSync(path.join(skillOut, 'mousepad', 'scripts', 'visual', 'generate-ui-spec.mjs')));
      assert.ok(fs.existsSync(path.join(skillOut, 'mousepad', 'scripts', 'visual', 'ui-spec.mjs')));
      assert.ok(fs.existsSync(path.join(skillOut, 'mousepad', 'scripts', 'render', 'verify-book.mjs')));
      assert.ok(fs.existsSync(path.join(skillOut, 'mousepad', 'scripts', 'render', 'verify-demo.mjs')));
    });
  });

  it('7) v0.6.1: default c.box(..., { align: "l" }) produces 0 tight_box_padding warnings under auditSvgMarkup()', async () => {
    const { auditSvgMarkup } = await import('../tools/visual/svg-primitives.mjs');
    const c = new SvgCanvas(480, 140, 'box_pad_check');
    c.box(40, 30, 260, 64, 'Left-aligned label', { align: 'l' });
    const { svg } = c.render();
    const aud = auditSvgMarkup(svg);
    assert.equal(aud.ok, true, `unexpected errors: ${JSON.stringify(aud.errors)}`);
    assert.equal(
      aud.warnings.filter(w => w.code === 'tight_box_padding').length,
      0,
      `expected 0 tight_box_padding warnings, got: ${JSON.stringify(aud.warnings)}`
    );
  });

  it('8) v0.6.1: verify-book.mjs reports an identical SVG defect only once across standalone .svg, .html, and .bundle.html', async () => {
    const { verifyBook } = await import('../tools/render/verify-book.mjs');
    withTempDir('mousepad-v061-svg-dedup-', dir => {
      fs.mkdirSync(path.join(dir, 'figs'), { recursive: true });
      const badSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200" viewBox="0 0 600 200">
  <rect width="600" height="200" fill="#ffffff"/>
  <rect x="522" y="80" width="60" height="60" fill="#edf6fb" stroke="#0b6e99"/>
  <text x="485.1" y="112" font-size="13" text-anchor="start">Crosses box border</text>
</svg>\n`;
      fs.writeFileSync(path.join(dir, 'figs', 'dup.svg'), badSvg, 'utf8');
      fs.writeFileSync(path.join(dir, 'doc.md'), '# Dedup Check\n\n![Dup](./figs/dup.svg)\n', 'utf8');

      // Render both standalone HTML and page bundle (both inline figs/dup.svg)
      renderTarget(dir, null, { quiet: true, strict: false, lang: 'en' });
      renderTarget(path.join(dir, 'doc.md'), null, { quiet: true, strict: false, lang: 'en', bundle: 'page' });

      const rep = verifyBook(dir);
      const crossErrors = rep.axes.graphics.errors.filter(e => e.code === 'text_crosses_box');
      assert.equal(crossErrors.length, 1, `expected identical SVG defect reported once, got ${crossErrors.length}: ${JSON.stringify(crossErrors)}`);
      assert.equal(crossErrors[0].file, 'figs/dup.svg');
    });
  });

  it('9) v0.6.2: readPalette() returns valid non-empty colors for all standard keys in both Light and Dark themes', async () => {
    const cp = await import('../tools/visual/canvas-primitives.js');
    const expectedKeys = [
      'bg', 'bgAlt', 'elev', 'card', 'surface', 'border', 'borderStrong', 'hair',
      'fg', 'ink', 'soft', 'sub', 'fgSoft', 'muted', 'fgMuted', 'navy',
      'primary', 'accent', 'ok', 'warn', 'err', 'c2', 'c4',
      'blue', 'teal', 'orange', 'amber', 'purple', 'plum',
      'blueFill', 'tealFill', 'orangeFill', 'plumFill', 'grayFill',
      'blueEdge', 'tealEdge', 'orangeEdge'
    ];
    const origDoc = globalThis.document;
    const origGcs = globalThis.getComputedStyle;
    try {
      let theme = 'light';
      globalThis.document = { documentElement: { getAttribute: k => (k === 'data-theme' ? theme : null) } };
      globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });

      for (const mode of ['light', 'dark']) {
        theme = mode;
        const P = cp.readPalette();
        assert.equal(P.dark, mode === 'dark');
        for (const key of expectedKeys) {
          assert.equal(typeof P[key], 'string', `missing ${key} in ${mode} palette`);
          assert.ok(P[key].trim().length > 0, `empty ${key} in ${mode} palette`);
        }
      }
    } finally {
      globalThis.document = origDoc;
      globalThis.getComputedStyle = origGcs;
    }
  });

  it('10) v0.6.2: verifyDemoHtml() blocks undefined fillStyle/strokeStyle with invalid_canvas_style and passes valid P.blue/P.teal/P.orange', async () => {
    const { verifyDemoHtml } = await import('../tools/render/verify-demo.mjs');
    withTempDir('mousepad-v062-style-gate-', dir => {
      fs.mkdirSync(path.join(dir, 'demos'), { recursive: true });

      const badSrc = path.join(dir, 'demos', 'bad-style.demo.js');
      fs.writeFileSync(badSrc, `
export const meta = { title: 'Bad Style', intent: 'Trigger invalid_canvas_style', lang: 'en' };
export const body = '<div class="canvas-box"><canvas id="cv" width="320" height="160"></canvas></div>';
export function mount(root, MP) {
  const ctx = MP.prepHiDPI(root.querySelector('#cv'), 320, 160);
  const P = MP.readPalette();
  ctx.fillStyle = P.nonExistentKey;
  ctx.fillRect(10, 10, 80, 40);
}
`, 'utf8');
      const badCompiled = compileDemoSource(badSrc);
      const badRes = verifyDemoHtml(badCompiled.html, 'demos/bad-style.html');
      assert.equal(badRes.ok, false);
      assert.ok(badRes.errors.some(e => e.code === 'invalid_canvas_style'), `expected invalid_canvas_style, got: ${JSON.stringify(badRes.errors)}`);

      const goodSrc = path.join(dir, 'demos', 'good-style.demo.js');
      fs.writeFileSync(goodSrc, `
export const meta = { title: 'Good Style', intent: 'Use standard palette keys', lang: 'en' };
export const body = '<div class="canvas-box"><canvas id="cv" width="320" height="160"></canvas></div>';
export function mount(root, MP) {
  const ctx = MP.prepHiDPI(root.querySelector('#cv'), 320, 160);
  const P = MP.readPalette();
  ctx.fillStyle = P.bgAlt;
  ctx.fillRect(0, 0, 320, 160);
  ctx.fillStyle = P.blue;
  ctx.fillRect(20, 20, 60, 40);
  ctx.strokeStyle = P.teal;
  ctx.strokeRect(100, 20, 60, 40);
  ctx.fillStyle = P.orange;
  ctx.fillRect(180, 20, 60, 40);
}
`, 'utf8');
      const goodCompiled = compileDemoSource(goodSrc);
      const goodRes = verifyDemoHtml(goodCompiled.html, 'demos/good-style.html');
      assert.equal(goodRes.ok, true, `expected valid palette demo to pass, got: ${JSON.stringify(goodRes.errors)}`);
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
      for (const f of ['2d-diagrams-and-flows.md', '3d-projection-and-meshes.md', 'interactive-canvas.md']) {
        assert.ok(fs.existsSync(path.join(skillOut, 'mousepad', 'references', 'rules', 'visualization', f)), `missing exported visual sub-guide ${f}`);
      }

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
