# mousepad

[![CI](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml/badge.svg)](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml)

**Structured learning, technical documentation, incremental book chains, and zero-dependency visual explainers for AI coding agents.**

English | [한국어](./README.ko.md)

A rules-first documentation and visualization toolset for **Codex, Claude Code, Antigravity, and Gemini CLI**—combining 3-pillar authoring rules, composable chapter patterns, Korean/English copy-editing, semantic non-box SVG primitives, HiDPI interactive `<canvas>` helpers, and a zero-dependency offline HTML renderer. Follows the same SSOT, Progressive Disclosure, and Skill/Plugin packaging architecture as [`mousepeek`](https://github.com/MouseCastle/mousepeek).

<p align="center">
  <img src="https://raw.githubusercontent.com/MouseCastle/MouseCastle/main/assets/mousepad-demo.gif?v=dab7d44" alt="mousepad Live Doc handbook and interactive dataflow simulator walkthrough" width="840"/>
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

- **Install as Skill / Plugin (recommended)**: Run `npm run export:skill`, `npm run export:antigravity`, or `npm run export:claude` so `mousepad` loads on demand only for documentation tasks. See [`export/README.md`](./export/README.md).
- **Standalone / repo-local**: Point your agent at `mousepad/AGENTS.md` (or clone into your workspace). Zero `npm install` needed—everything runs on built-in Node.js 18+.

### Render Markdown to Offline HTML / Incremental Book

```bash
# Single document -> standalone offline HTML (auto ko/en UI, syntax highlighting, TeX math, dark-synced SVG zoom, Copy MD)
node tools/render/md-to-html.mjs path/to/overview.md --strict

# Folder of linked docs -> independent HTML pages + shared nav.js (5-level draggable tree + Fuzzy filter) + llms.txt
node tools/render/md-to-html.mjs path/to/handbook-dir --strict

# Force UI locale when needed (auto-detected by default)
node tools/render/md-to-html.mjs path/to/overview.md --lang en

# Code analysis docs: verify #ref-* citations against source repo (read-only) or hydrate/shift them automatically
node tools/render/md-to-html.mjs path/to/handbook-dir --repo path/to/target-repo --strict
node tools/render/md-to-html.mjs path/to/handbook-dir --repo path/to/target-repo --sync-refs --strict
```

## Key Capabilities

- **Zero-dependency Offline HTML & Incremental Book**: Auto-detected `ko`/`en` UI chrome, multi-language syntax highlighting (Python, JS/TS, C/C++, CUDA, Rust, Go, C#, GDScript, Bash, SQL), offline TeX math, 2-level nested lists, Copy Markdown, shared 5-level `nav.js`, automatic `demos/*.html` `[Interactive]` tree indexing, and `llms.txt` agent index (with `Dev-Loop` & `Contrast` metadata).
- **Mechanical Quality Gate & Live `#ref-*` Sync**: `--strict` catches broken `#ref-*`/`#term-*`/relative `.md` links, unused definitions, and leftover `[TBD]`/meta-labels; `--repo` + `--sync-refs` detects bit-rot (`LINE_DRIFT`, `CONTENT_DRIFT`, `MISSING_FILE`), hydrates empty code fences directly from source, and shifts both `<summary>` and inline body line numbers automatically.
- **Active Retention Layer (Zero LMS Bloat)**: Pure-Markdown `<details><summary>Predict: ...</summary>` blocks upgrade into calm predict-before-reveal cards (`Got it` / `Fuzzy` in `localStorage`), paired with 3-track follow-up prompt cards (Deep Dive, Extension, Retrieval / Break-It), a `Copy Review Note` agent handoff button, and a `Fuzzy only` book-tree filter.
- **Live Semantic SVGs, Canvas Helpers & Layout Linter**: `svg-primitives.mjs` provides archetype-matched primitives (`stageFrame`, `tensorSlab`, `tensorGrid`, `opNode`, `curvedFlow`, DAG-scheduled `flowWave`, `flowPulse`, `timelineTrack`, `memoryStrip`, `axisFrame` with linear/log `map()`, `braceSpan`, `treeDiagram`, scoped `hatchFill`/`dotGridBg`) plus `focusGroup()` for inline step-focus & hover tips, dark-synced CSS variables, and automated collision linting; `canvas-primitives.js` adds `bindMousepadTheme()`, `drawProbabilityBars()`, and `drawVectorStrip()`.

## Components

| Area | Path | Role |
| :--- | :--- | :--- |
| **Core Protocol** | [`AGENTS.md`](./AGENTS.md), [`rules/00-core.md`](./rules/00-core.md) | 3-tier implicit reader inference, logical build-up, Depth Floor, predict/contrast retention, incremental book chain |
| **Category Rules** | [`rules/categories/`](./rules/categories/) | 3 pillars (`code-analysis`, `library-study`, `engineering`, `general-study`) + cross-cutting `visualization` |
| **Composable Patterns** | [`rules/patterns/`](./rules/patterns/) | Narrative arcs (`A1–A5`), reinforcement blocks (`R1–R5`), visual archetypes (`V1–V6`), and category patterns (`C1–C6`, `L1–L6`, `E1–E5`, `G1–G5`) |
| **Copy-Editing** | [`rules/language/`](./rules/language/) | Korean ([`ko.md`](./rules/language/ko.md)) and English ([`en.md`](./rules/language/en.md)) technical prose discipline |
| **Visual & Render Tools** | [`tools/`](./tools/) | Dark-synced non-box SVG primitives + layout linter (`tools/visual/svg-primitives.mjs`), HiDPI Canvas (`tools/visual/canvas-primitives.js`), offline HTML/book renderer & `#ref-*` sync (`tools/render/`) |
| **Quality Gate & Tests** | [`checklists/quality-gate.md`](./checklists/quality-gate.md), [`test/`](./test/) | Pre-delivery self-audit checklist, `--strict` mechanical checks, and zero-dependency `npm test` regression suite |
| **Packaging** | [`export/`](./export/README.md) | Automated Skill & Plugin exporters with link, SSOT, and JS syntax integrity checks |

## Supported Agent Platforms

| Platform | Entrypoint | Role |
| :--- | :--- | :--- |
| **Codex / Generic Agents** | [`AGENTS.md`](./AGENTS.md) | Frozen Single Source of Truth (SSOT) & task router |
| **Claude Code** | [`CLAUDE.md`](./CLAUDE.md) | Claude Code entrypoint (`@AGENTS.md`) |
| **Antigravity / Gemini CLI** | [`GEMINI.md`](./GEMINI.md) | Thin adapter preventing duplicate context loading |

## License

[MIT License](./LICENSE)
