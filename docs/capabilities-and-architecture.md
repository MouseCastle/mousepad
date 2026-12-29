# MousePad — Capabilities, Visual Primitives & Architecture

This reference collects the detailed SVG/Canvas primitives, offline HTML renderer features, active-retention controls, `llms.txt` handoff format, and repository components referenced from [`README.md`](../README.md) and [`README.ko.md`](../README.ko.md).

---

## 1. Visual Primitives & Layout Linter

### 1.1 Composable SVG Primitives (`tools/visual/svg-primitives.mjs`)
Zero-dependency Node ESM helpers with dark-mode CSS variable synchronization and an automated layout collision linter:

- **Coordinate frames, flows & 3D**: `axisFrame` (`originAxes`, `showXTicks`, `showYTicks`, `plotFn`, `plotParametric`, `shadeBetween`, `dropGuides`, `transformedGrid`, `vector`), `angleMark`, Catmull-Rom `smoothCurve`, `massFlow` (proportional curved concentration ribbons), zero-dep `scene3D` (`axes3D`, `wireframe`, `polygon3D`, `surfaceMesh`, `vector3D`, `point3D`, Painter-sorted `flush`), `clipRect`
- **Multi-view & layout composition**: `layoutRow`, `layoutCol`, `linkValue`, `linkZoom`, `stageFrame`, `braceSpan`, `treeDiagram`
- **Timelines & causal diagrams**: Arbitrary-domain `timelineTrack` (with cross-time causal connectors), `curvedFlow`, DAG-scheduled `flowWave`, `opNode`, `tensorSlab`, `tensorGrid`, `memoryStrip`
- **Interactive SVG coupling**: `focusGroup({ step, tip, ref, highlight })` links SVG elements to inline step emphasis, tooltips, and document-local `#ref-*` excerpt drawers.

### 1.2 Interactive HiDPI Canvas Helpers (`tools/visual/canvas-primitives.js`)
Zero-dependency client-side helpers for standalone offline HTML demos:

- `createPlotFrame()` (including `shadeBetween`) for coordinate-mapped mathematical or scientific plots
- `createScene3D()` & `bindOrbitDrag()` (backed by shared pure-math [`tools/visual/math3d.mjs`](../tools/visual/math3d.mjs)) for interactive 3D wireframes, surface meshes, and pointer/touch orbit controls
- `bindControls()` for parameter sliders and toggles
- `createPlayback()` for play/pause/step/reset loops
- `bindMousepadTheme()` for automatic light/dark theme synchronization
- `drawProbabilityBars()` and `drawVectorStrip()` for quantitative visual states

---

## 2. Offline HTML Renderer & Internal Integrity Gate (`--strict`)

[`tools/render/md-to-html.mjs`](../tools/render/md-to-html.mjs) converts a single Markdown document or an entire multi-chapter directory into standalone offline HTML with zero external dependencies (Node.js 18+ built-ins only):

- **Document features**: Auto-detected `ko`/`en` UI chrome (`--lang` override supported), offline TeX math rendering, multi-language syntax highlighting (Python, JS/TS, C/C++, CUDA, Rust, Go, C#, GDScript, Bash, SQL), 2-level nested lists, Copy Markdown button, dark-synced SVG zoom, mobile slide-over drawer (`<= 960px`), and local `#ref-*` excerpt drawers.
- **Zero-boilerplate Demo Compiler (`tools/render/demo-compiler.mjs`)**: Automatically compiles thin `demos/<slug>.demo.js` sources (`meta`, `css`, `body`, `mount(root, MP)`) into 100% offline standalone `demos/<slug>.html` files (inlining `canvas-primitives.js` and `math3d.mjs` on demand) before `--strict` auditing.
- **Single-file portable bundles (`--bundle=page` / `--bundle=book --preload <k>`)**:
  - `--bundle=page`: Packs one chapter and its linked `demos/*.html` into a single offline `.bundle.html` with an on-demand modal (`iframe srcdoc`) that unmounts cleanly on close.
  - `--bundle=book --preload <k>`: Packs an entire book, all `demos/*.html`, and inline `NAV`/`SEARCH_INDEX` into 1 offline file with deduplicated CSS/JS and an O(1) sliding-window preloader (`computePreloadWindow(activeIdx, totalCount, k)`, default `k = 1`, never preloading demos).
- **Multi-chapter book features**:
  - Shared 5-level draggable `nav.js` tree with fuzzy filtering
  - `file:///`-safe `search-index.js` powering `Ctrl/Cmd+K` Book Omnibox
  - Inherited book-wide `#term-*` glossary resolution across parent and sibling chapters
  - Automatic `demos/*.html` `[Interactive]` tree indexing
  - Enriched `llms.txt` handoff index: book outline, typed learning branch edges (`breaks` / `generalizes` / `deepens` / `applies` + `## Assumption & Learning Branches`), clickable chapter `Sections`, embedded `Figures`, cross-document `Related` links, optional `Notation`, `Assumptions`, `Conclusion` (direct section links for multi-line conclusion sections; verbatim preservation for explicit single-line metadata), `Open Question`, and canonical glossary — preserving mathematical operators, asterisks, superscripts, inline code, and Unicode symbols verbatim.
- **`--strict` & optional `--pedagogy` validation**: `--strict` checks **document-internal integrity only** — broken `#ref-*`, `#term-*`, SVG `data-ref`, or relative `.md` links; non-finite SVG attributes (`NaN`/`Infinity`/`undefined`); unknown TeX commands; unused local definitions; unfinished placeholder markers; scattered `flowPulse()` calls; and `demos/*.html` offline CDN, theme, or control issues. Optional `--pedagogy` audits learning chapters for explicit assumptions, conclusion, active-recall `Predict` cards, and continuity cues while automatically exempting `reference`/`recipe` docs.

---

## 3. Active Retention & Continuous Learning Loop (Zero LMS Bloat)

- Pure-Markdown `<details><summary>Predict: ...</summary>` (or `예측: ...`) blocks upgrade into calm predict-before-reveal cards (`Got it` / `Fuzzy` with timestamps stored locally in `localStorage`).
- **1-Click `Continue Learning` (`mousepad-handoff/1`)**: Copies a structured continuation prompt carrying `Got it` (mastered), `Fuzzy` (needs clarity), `Unanswered` predicts, chapter assumptions/conclusions/open questions, and `llms.txt` pointer so the next agent session resumes without repeating mastered material.
- 3-track follow-up prompt cards (Deep Dive, Extension, Retrieval / Break-It).
- Book Navigator `Recall Queue` (`Fuzzy` → `Unanswered` → `7d+ review`), typed branch badges (`breaks` / `generalizes` / `deepens` / `applies`), book-wide `Copy Fuzzy Review Prompt`, and portable `Export / Import Progress (.json)`.

---

## 4. Components & Supported Platforms

| Area | Path | Role |
| :--- | :--- | :--- |
| **Core Protocol** | [`AGENTS.md`](../AGENTS.md), [`rules/00-core.md`](../rules/00-core.md) | Authored knowledge snapshot model, 3-tier reader inference, logical build-up, depth floor, active retention, incremental book chain |
| **Category & Visual Rules** | [`rules/categories/`](../rules/categories/), [`rules/visualization/`](../rules/visualization/) | 3 pillars (`general-study`, `engineering`, optional software `library-study` & `code-analysis`), `visualization` routing hub, and on-demand visual sub-guides (`2d-diagrams-and-flows`, `3d-projection-and-meshes`, `interactive-canvas`) |
| **Composable Patterns** | [`rules/patterns/`](../rules/patterns/) | Narrative arcs (`A1–A5`), reinforcement blocks (`R1–R5`), visual archetypes (`V1–V6`), and category patterns (`G1–G5`, `E1–E5`, `L1–L6`, `C1–C6`) |
| **Copy-Editing** | [`rules/language/`](../rules/language/) | Korean ([`ko.md`](../rules/language/ko.md)) and English ([`en.md`](../rules/language/en.md)) prose discipline |
| **Visual & Render Tools** | [`tools/`](../tools/) | Dark-synced SVG primitives + linter (`svg-primitives.mjs`), HiDPI Canvas (`canvas-primitives.js`), pure-math 3D core (`math3d.mjs`), Demo Compiler (`demo-compiler.mjs`), offline HTML & bundle renderer (`tools/render/`) |
| **Quality Gate & Tests** | [`checklists/quality-gate.md`](../checklists/quality-gate.md), [`test/`](../test/) | Pre-delivery self-audit checklist, `--strict`/`--pedagogy` checks, and `npm test` (50 tests) |
| **Packaging** | [`export/`](../export/README.md) | Automated Skill (`SKILL.md`) & Plugin (`plugin.json`) exporters with link, SSOT, and JS syntax verification |

| Platform | Entrypoint | Role |
| :--- | :--- | :--- |
| **Codex / Generic Agents** | [`AGENTS.md`](../AGENTS.md) | Frozen Single Source of Truth (SSOT) & task router |
| **Claude Code** | [`CLAUDE.md`](../CLAUDE.md) | Claude Code entrypoint (`@AGENTS.md`) |
| **Antigravity / Gemini CLI** | [`GEMINI.md`](../GEMINI.md) | Thin adapter preventing duplicate context loading |
