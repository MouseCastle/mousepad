# Changelog

All notable changes to **MousePad** are documented in this file.

## v0.6.2

- **Complete Standard Palette Keys (`tools/visual/canvas-primitives.js`, `rules/visualization/interactive-canvas.md`)**: Expanded `readPalette()` with full SVG/CSS-aligned standard keys (`blue`, `teal`, `orange`, `amber`, `purple`, `plum`, `ink`, `sub`, `bgAlt`, `fgSoft`, `fgMuted`, `blueFill`, `tealFill`, `orangeFill`, `plumFill`, `grayFill`, `blueEdge`, `tealEdge`, `orangeEdge`, `borderStrong`) with high-contrast Light/Dark fallbacks while keeping all legacy keys 100% backward-compatible; documented primary keys in `interactive-canvas.md`.
- **Invalid Canvas Style Gate (`tools/render/verify-demo.mjs`)**: Added `fillStyle`/`strokeStyle` setter validation in the headless Canvas2D mock so assigning `undefined`, `null`, `''`, or `'undefined'` immediately fails verification with `ERROR [invalid_canvas_style]`.

## v0.6.1

- **Docs Fix (`rules/visualization/interactive-canvas.md`)**: Fixed the `prepHiDPI(canvas, W, H)` example (`const W = 760, H = 420; const ctx = prepHiDPI(canvas, W, H);`) and clarified in the helper table that `prepHiDPI` returns `ctx` directly.
- **Box Inner Padding (`tools/visual/svg-primitives.mjs`)**: Increased `SvgCanvas.box()` default `padX` from `10` (5px/side) to `14` (7px/side) so default left-aligned boxes cleanly satisfy `minBoxInnerPaddingX: 6` with zero `tight_box_padding` warnings.
- **SVG Report Deduplication (`tools/render/verify-book.mjs`)**: Recorded normalized SVG content hashes during standalone `.svg` auditing and skipped exact duplicates when scanning inline `<svg>` blocks in `.html` and `.bundle.html` files so each identical SVG defect is reported once.

## v0.6.0

- **Generator-Based Git-Untracked UI & Clearance Spec (`tools/visual/generate-ui-spec.mjs`, `tools/visual/ui-spec.mjs`)**: Added `.mousepad/` to `.gitignore`, `npm run gen-spec`, and `resolveUiSpec()` so `md-to-html.mjs` auto-generates `.mousepad/ui-spec.json` (`mousepad-ui-spec/1`: `book`, `typography`, `clearance`, `palette`) on first render, preserves custom user/agent adjustments across re-renders, and lets `node tools/visual/generate-ui-spec.mjs <dir>` overwrite back to the latest upstream spec anytime. Wired `uiSpec` and optional `--ui-spec <path>` into `html-template.mjs`, `demo-compiler.mjs`, `svg-primitives.mjs`, `verify-demo.mjs`, and `verify-book.mjs`.
- **Native Inline Math (`$...$`) in SVGs & Interactive Demos**: Extended `tools/visual/svg-primitives.mjs` (`INLINE_TOKEN_RE`, `stripInlineMarks`, `estimateTextWidth`, `<text>` rendering) to natively parse `$...$` into Unicode symbols, Greek letters, combining accents (`\tilde`, `\hat`, `\bar`, `\vec`), `\mathbf`/`\text`/`\mathrm`/`\mathbb`/`\sqrt`, and `74%` `<tspan>` sub/superscripts with exact `dy` baseline restoration. Added `formatMathUnicode()` and `drawMathText()` to `tools/visual/canvas-primitives.js` (exposed on `MP`) and automatic offline `renderTex()` conversion for `meta.subtitle` and `body` HTML labels in `tools/render/demo-compiler.mjs`.
- **1-Command 3-Axis Deterministic Verifier (`tools/render/verify-book.mjs` & `tools/render/verify-demo.mjs`)**: Added `npm run verify` (`node tools/render/verify-book.mjs <dir|file> [--json]`) auditing **graphics** (`auditSvgMarkup`: text×sibling-box crossing, own-box overflow, text overlap, clearance warnings, viewBox clipping/aspect, non-finite attrs, raw LaTeX leaks, ASCII pseudo-math warnings), **interactive** (`verifyDemoHtml`: headless `node:vm` Mock DOM + Canvas2D mount/control sweep/theme toggle/text overlap & clipping + HTML/bundle wiring), and **layout** (visible HTML raw `$...$`/`$$...$$` leaks, broken local links/assets, `nav.js`/`llms.txt` consistency) in `<1s` without a browser.
- **`--strict` & `--verify` Gate Integration**: Wired `verifyBook()` into `tools/render/md-to-html.mjs --strict`, added `--verify` / `--ui-spec` to `tools/render/demo-compiler.mjs`, and documented `.mousepad/ui-spec.json` tuning, native `$...$` math, and the mandatory 3-axis verification gate in `rules/00-core.md` and `rules/categories/visualization.md`.

## v0.5.4

- **Default-Collapsed Book Layout**: Collapsed `#sidebarDrawer` by default across all viewports so `.prose` centers cleanly like a book page (`max-width: 980px`, paragraph width `74ch`); added floating desktop toggle `#desktopMenuBtn` (`☰`, subtle `opacity: 0.55`, hidden on mobile/print), unified single-`.brand` slide-over drawer, and `[` / `Ctrl/⌘+B` keyboard shortcuts (plus `Esc` / backdrop / TOC click close).
- **No Spec-Sheet Intros & YAML Frontmatter Default**: Updated `rules/00-core.md`, `rules/language/ko.md`, and `rules/language/en.md` so chapters open naturally like a book directly under `# Title`, placing machine-indexed book metadata (`root`, `parent`, `relation`, `intent`, `assumptions`, `notation`, `open_question`) in YAML Frontmatter by default (preserving legacy body bullets as backward-compatible fallback) and avoiding mechanical `Core Question` / `Watch Point` label stamping.
- **Flexible Optional Building Blocks**: Rewrote `templates/{engineering,general-study,library-study,code-analysis}.md` as non-prescriptive authoring building blocks without spec-sheet bullets or forced numbered skeletons, and softened `Template:` labels in `rules/categories/*.md` to `Optional Blocks:`.

## v0.5.3

- **Book Bundle Chapter Hydration (`hydrateChapterContent`)**: Consolidated all chapter-scoped interactive bindings (`.term-btn`, `[data-zoom-stage]` + SVG `focusGroup`, `.ref-chip`, `.param-item.is-fn[data-decl]`, `.code-card`, `.predict-card`, detached `a.cross-doc-link`) into an idempotent `hydrateChapterContent(scopeEl)` helper invoked on initial standalone load and on every `--bundle=book` `<template>` mount; close open term/decl/ref popovers cleanly on chapter switches.
- **Dynamic TOC Scroll-Spy (`rebuildTocScrollSpy`)**: Extracted TOC `IntersectionObserver` into `rebuildTocScrollSpy(activeRootEl)` so switching chapters in `--bundle=book` disconnects the previous observer and tracks only the active visible chapter's headings.

## v0.5.2

- **Prompt Card Inline LaTeX Preview**: Render inline math and emphasis inside `.pc-prompt-text` (flattening any nested `<a>` inside `role="button"` cards) while preserving raw LaTeX verbatim in `data-prompt` for clipboard pasting.
- **SVG Label Boundary, Tick Collision & Width Estimation**: Clamped `massFlow()` thin-band label Y coordinates inside `[y, y + h - sz * 1.2]` with minimum sibling spacing; tracked `axisFrame()` X/Y tick labels for user-label overlap warnings without tick-vs-tick false positives; refined `estimateTextWidth()` coefficients for math operators, blackboard bold, Greek letters, superscripts/subscripts, and arrows.

## v0.5.1

- **1-Click Open Question & Follow-Up Prompt Copy**: Automatically attach 1-click `.prompt-copy-btn[data-prompt]` buttons (with document context) to bullets under `## 열린 질문` / `## Open Question(s)` and top metadata `- **열린 질문**:` / `- **Open Question**:` bullets, wired via delegated click handling; unified the follow-up table last-column header rule (`프롬프트` / `Prompt`) across `rules/00-core.md` and category guides.
- **3D Label Directional Auto-Offset & Theme-Safe Halo**: Updated `scene3D` (SVG) and `createScene3D` (Canvas) `vector3D()` to auto-offset labels outward along the projected 2D vector direction with smart alignment (`r`/`c`/`l`), added `labelDx`/`labelDy`/`halo` options to `vector3D()` and `point3D()`, and rendered theme-safe `var(--bg)` / `P.bg` halos in `flush()`.
- **`plotFn()` Asymptote & Discontinuity Splitting**: Split `axisFrame().plotFn()` into separate `M` subpaths across non-finite values, extreme divergence, or adjacent asymptote jumps (`1/x`, `tan`, `sec`) to prevent spurious vertical lines; added concise 2D/3D authoring tips.

## v0.5.0

Consolidates Phases 1–3 (`v0.5.0-a`, `v0.5.0-b`, `v0.5.0-c`) into the `v0.5.0` release while preserving **zero external npm/CDN dependencies**, **100% offline `file:///` execution**, and **full backward compatibility** with existing `overview.md` books and hand-written `demos/*.html` simulators.

### Visual Expression & Flexible Authoring (Phase 1 — `v0.5.0-a`)
- **Topic-Slug Naming & Flexible Book Root Resolution**: Support descriptive topic-slug roots (e.g., `monty-hall.md`, `kv-cache-budget.md`), explicit `root: true` / `- **Root**: true` metadata, automatic single parentless top-level root detection, and backward-compatible `index.md` / `overview.md` fallback.
- **Effectiveness-First Modular Visualization Rules**: Refactored `rules/categories/visualization.md` into a concise routing hub linking on-demand sub-guides under `rules/visualization/` (`2d-diagrams-and-flows.md`, `3d-projection-and-meshes.md`, `interactive-canvas.md`) and updated SSOT exporters to bundle and verify them cleanly.
- **Zero-Dep `massFlow()` & Pure-Math 3D Projection**: Added `massFlow()` proportional curved ribbons, shared pure-math `tools/visual/math3d.mjs`, SVG `scene3D()` (wireframes, surface meshes, translucent cut planes, Painter's sorting, Lambert flat shading), and Canvas `createScene3D()` + `bindOrbitDrag()`.

### Continuous Learning Closed-Loop & Fast Authoring (Phase 2 — `v0.5.0-b`)
- **Typed Learning Branch Edges**: Parse optional `relation` / `branch` metadata (`breaks`, `generalizes`, `deepens`, `applies` + Korean aliases and inline notes) from YAML frontmatter and header bullets; render compact `.bn-rel` badges in `nav.js` and emit `Relation:` lines plus `## Assumption & Learning Branches` in `llms.txt`.
- **Bidirectional `Learner State` Handoff (`mousepad-handoff/1`)**: Added 1-click `Continue Learning` / `다음 학습 이어가기` (`#copyHandoffBtn`) with deterministic `buildLearnerHandoffPrompt()` exporting `Got it`, `Fuzzy`, `Unanswered` predict states alongside chapter assumptions, conclusions, open questions, and `llms.txt` pointer.
- **Optional `--pedagogy` Audit**: Added opt-in `--pedagogy` completeness audit (assumptions, conclusion, active-recall `Predict`, continuity cue) that auto-exempts `reference`/`recipe`/static demos and leaves plain `--strict` unchanged.
- **Fast Authoring Protocol**: Streamlined `AGENTS.md` §1 and `checklists/quality-gate.md` for single-turn parallel rule loads, Quick-Reference-first primitive usage, single batch SVG generation, and tiered visual inspection.

### Zero-Boilerplate Demo Compiler, Portable Bundles & Mobile Polish (Phase 3 — `v0.5.0-c`)
- **Zero-Boilerplate Demo Compiler (`tools/render/demo-compiler.mjs`)**: Compiles thin `demos/<slug>.demo.js` (or `.demo.mjs`) files (`meta`, `css`, `body`, `mount(root, MP)`) into 100% offline standalone `demos/<slug>.html` simulators with shared Light/Dark CSS shell, inlined `canvas-primitives.js` (+ `math3d.mjs` when 3D is used), and parent modal theme sync (`postMessage`). Auto-invoked by `md-to-html.mjs` before `--strict` auditing.
- **Single-File Portable Bundles (`--bundle=page` & `--bundle=book`) + Adj-`k` Preload (`--preload <k>`, default `1`)**:
  - `--bundle=page`: Packs a single chapter and its linked `demos/*.html` into 1 offline `.bundle.html` with an on-demand modal (`iframe srcdoc`) that unmounts cleanly on close.
  - `--bundle=book`: Packs an entire multi-chapter book, all `demos/*.html`, and inline `NAV` + `SEARCH_INDEX` into 1 offline `.bundle.html` with deduplicated CSS/JS, inert `<template>` chapters, and an O(1) sliding-window preloader (`computePreloadWindow(activeIdx, totalCount, k)`) that never preloads interactive demos.
- **Mobile / Narrow-Viewport Polish**: Sticky mobile topbar with slide-over `.sidebar` drawer (`<= 960px`), touch-friendly controls (`min-height: 38px`), horizontal scrolling for wide tables and math blocks, and responsive `96vw × 88vh` demo modals.

## v0.4.3

- Fixed silent `NaN` SVG geometry in `propBar()` and `axisFrame()` (`hLines`/`vLines` shorthand `{ y }` / `{ x }`) and added deterministic non-finite SVG attribute detection in `SvgCanvas.render()` and `md-to-html.mjs --strict`.
- Added missing TeX symbols (`\mid`, `\nmid`, `\iff`, `\implies`, `\emptyset`, `\langle`/`\rangle`, `\binom{n}{k}`, etc.) and unknown TeX command warnings under `--strict`.
