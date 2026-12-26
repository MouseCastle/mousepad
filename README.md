# mousepad

[![CI](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml/badge.svg)](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml)

**Turn complex ideas into intuitive explanations.**

English | [한국어](./README.ko.md)

MousePad is a general-purpose knowledge authoring toolkit for humans and AI agents (**Codex, Claude Code, Antigravity, and Gemini CLI**). Create independently readable explanations (**authored knowledge snapshots**), connected learning materials, composable SVG diagrams, and interactive Canvas simulations across mathematics, science, history, engineering, and other subjects. Generate Markdown and standalone offline HTML with zero external dependencies while retaining control over how knowledge is explained. Follows the same SSOT, Progressive Disclosure, and Skill/Plugin packaging architecture as [`mousepeek`](https://github.com/MouseCastle/mousepeek).

<p align="center">
  <img src="https://raw.githubusercontent.com/MouseCastle/MouseCastle/main/assets/mousepad-demo.gif?v=828eb44" alt="mousepad offline handbook, interactive SVG coupling, Ctrl/Cmd+K Omnibox, and interactive simulator walkthrough" width="840"/>
</p>

## Hello World

> [!TIP]
> Just installed `mousepad`? Paste this single line into your agent to see what it produces—an intuitive visual explanation paired with an interactive probability simulator you can open offline right away.

```text
Explain the counterintuitive Monty Hall Problem so it clicks in 3 seconds, complete with diagrams and an interactive simulator.
```

*(When loaded without a concrete topic yet, the agent will also offer to run this quick Hello World check first.)*

## Quick Start

```bash
git clone https://github.com/MouseCastle/mousepad.git
cd mousepad
npm test
```

- **Install as Skill / Plugin (recommended)**: Run `npm run export:skill`, `npm run export:antigravity`, or `npm run export:claude` so `mousepad` loads on demand only for authoring tasks. See [`export/README.md`](./export/README.md).
- **Standalone / offline**: Point your agent at `mousepad/AGENTS.md` (or clone into your workspace). Zero `npm install` needed—everything runs on built-in Node.js 18+ with no repository, compiler, or Git dependency.

### Render Markdown to Offline HTML / Incremental Book

```bash
# Single document -> standalone offline HTML (auto ko/en UI, offline TeX math, syntax highlighting, dark-synced SVG zoom, Copy MD)
node tools/render/md-to-html.mjs path/to/overview.md --strict

# Folder of linked chapters -> independent HTML pages + shared nav.js (5-level draggable tree + Fuzzy filter) + search-index.js + llms.txt
node tools/render/md-to-html.mjs path/to/handbook-dir --strict

# Force UI locale when needed (auto-detected by default)
node tools/render/md-to-html.mjs path/to/overview.md --lang en
```

## Key Capabilities

- **Authored Knowledge Snapshots & Incremental Books**: Every document is an independently readable snapshot of understanding—equally at home on mathematics, science, history, conceptual craft, engineering, or optional software topics without requiring an external repository. Multi-chapter books auto-generate shared 5-level `nav.js`, `file:///`-safe `search-index.js` (`Ctrl/⌘+K` Omnibox), inherited book-wide `#term-*` glossaries, automatic `demos/*.html` `[Interactive]` indexing, and an enriched `llms.txt` (book outline, clickable chapter `Sections`, embedded `Figures`, cross-document `Related` links, optional `Notation`/`Assumptions`/`Conclusion`/`Open Question` handoff cues preserving math verbatim, and canonical glossary).
- **Zero-Dependency Offline HTML & Internal Integrity Gate (`--strict`)**: Auto-detected `ko`/`en` UI chrome, offline TeX math, multi-language syntax highlighting (Python, JS/TS, C/C++, CUDA, Rust, Go, C#, GDScript, Bash, SQL), 2-level nested lists, Copy Markdown, and local `#ref-*` excerpt drawers. `--strict` validates **internal document integrity**—broken `#ref-*`/`#term-*`/SVG `data-ref`/relative `.md` links, unused local definitions, unfinished markers, scattered `flowPulse()` calls, and `demos/*.html` offline/theme/control violations—without coupling documents to external source freshness.
- **Active Retention Layer (Zero LMS Bloat)**: Pure-Markdown `<details><summary>Predict: ...</summary>` blocks upgrade into calm predict-before-reveal cards (`Got it` / `Fuzzy` with timestamps in `localStorage`), paired with 3-track follow-up prompt cards (Deep Dive, Extension, Retrieval / Break-It), a Book Navigator `Recall Queue` (`Fuzzy` → `Unanswered` → `7d+ review`), book-wide `Copy Fuzzy Review Prompt`, and portable `Export / Import Progress (.json)`.
- **Live Semantic SVGs, Canvas Helpers & Layout Linter**: `svg-primitives.mjs` provides composable geometric & domain-general primitives (`axisFrame` with `originAxes`, `showXTicks`/`showYTicks`, `plotFn`, `plotParametric`, `shadeBetween`, `dropGuides`, `transformedGrid`, `vector`, `angleMark`, `layoutRow`, `layoutCol`, `linkValue`, `linkZoom`, `clipRect`, Catmull-Rom `smoothCurve`, arbitrary-domain `timelineTrack` with cross-time causal connectors, `braceSpan`, `treeDiagram`, `stageFrame`, `tensorSlab`, `tensorGrid`, `opNode`, `curvedFlow`, DAG-scheduled `flowWave`, `memoryStrip`) plus `focusGroup({ step, tip, ref, highlight })`, dark-synced CSS variables, and automated collision linting; `canvas-primitives.js` adds `createPlotFrame()` (with `shadeBetween`), `bindControls()`, `createPlayback()`, `bindMousepadTheme()`, `drawProbabilityBars()`, and `drawVectorStrip()`.

## Components

| Area | Path | Role |
| :--- | :--- | :--- |
| **Core Protocol** | [`AGENTS.md`](./AGENTS.md), [`rules/00-core.md`](./rules/00-core.md) | Authored knowledge snapshot model, 3-tier reader inference, logical build-up, Depth Floor, predict/contrast retention, incremental book chain |
| **Category Rules** | [`rules/categories/`](./rules/categories/) | 3 pillars (`general-study`, `engineering`, optional SW `library-study` & `code-analysis`) + cross-cutting `visualization` |
| **Composable Patterns** | [`rules/patterns/`](./rules/patterns/) | Narrative arcs (`A1–A5`), reinforcement blocks (`R1–R5`), visual archetypes (`V1–V6`), and category patterns (`G1–G5`, `E1–E5`, `L1–L6`, `C1–C6`) |
| **Copy-Editing** | [`rules/language/`](./rules/language/) | Korean ([`ko.md`](./rules/language/ko.md)) and English ([`en.md`](./rules/language/en.md)) prose discipline |
| **Visual & Render Tools** | [`tools/`](./tools/) | Dark-synced non-box SVG primitives + layout linter (`tools/visual/svg-primitives.mjs`), HiDPI Canvas (`tools/visual/canvas-primitives.js`), offline HTML & incremental book renderer (`tools/render/`) |
| **Quality Gate & Tests** | [`checklists/quality-gate.md`](./checklists/quality-gate.md), [`test/`](./test/) | Pre-delivery self-audit checklist, `--strict` internal integrity checks, and zero-dependency `npm test` regression suite |
| **Packaging** | [`export/`](./export/README.md) | Automated Skill & Plugin exporters with link, SSOT, and JS syntax integrity checks |

## Supported Agent Platforms

| Platform | Entrypoint | Role |
| :--- | :--- | :--- |
| **Codex / Generic Agents** | [`AGENTS.md`](./AGENTS.md) | Frozen Single Source of Truth (SSOT) & task router |
| **Claude Code** | [`CLAUDE.md`](./CLAUDE.md) | Claude Code entrypoint (`@AGENTS.md`) |
| **Antigravity / Gemini CLI** | [`GEMINI.md`](./GEMINI.md) | Thin adapter preventing duplicate context loading |

## Related Projects

- [`mousepeek`](https://github.com/MouseCastle/mousepeek) — Lightweight code intelligence and Tree-sitter AST navigation (CLI + MCP) for exploring codebases, retrieving symbols, and verifying changes.
- [`mouselens`](https://github.com/MouseCastle/mouselens) — Inline CPU and GPU performance visualization (VS Code / Cursor + CLI) showing how C/C++, CUDA, and Python code maps to SIMD lanes, cache access, GPU warps, and profiler overlays.
- [`mousetrap`](https://github.com/MouseCastle/mousetrap) — Evidence-driven CPU and GPU performance analysis engine (CLI + MCP) for diagnosing bottlenecks and validating optimizations.

## License

[MIT License](./LICENSE)
