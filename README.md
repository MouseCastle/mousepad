# mousepad

[![CI](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml/badge.svg)](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml)

**Structured learning, technical documentation, incremental book chains, and zero-dependency visual explainers for AI coding agents.**

English | [한국어](./README.ko.md)

A rules-first documentation and visualization toolset for **Codex, Claude Code, Antigravity, and Gemini CLI**—combining 3-pillar authoring rules, composable chapter patterns, Korean/English copy-editing, semantic non-box SVG primitives, HiDPI interactive `<canvas>` helpers, and a zero-dependency offline HTML renderer. Follows the same SSOT, Progressive Disclosure, and Skill/Plugin packaging architecture as [`mousepeek`](https://github.com/MouseCastle/mousepeek).

<p align="center">
  <img src="https://raw.githubusercontent.com/MouseCastle/MouseCastle/main/assets/mousepad-demo.gif?v=828eb44" alt="mousepad v0.3.0 Live Doc handbook, SVG-to-source coupling, Ctrl/Cmd+K Omnibox, and interactive dataflow simulator walkthrough" width="840"/>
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

- **Zero-dependency Offline HTML & Incremental Book**: Auto-detected `ko`/`en` UI chrome, multi-language syntax highlighting (Python, JS/TS, C/C++, CUDA, Rust, Go, C#, GDScript, Bash, SQL), offline TeX math, 2-level nested lists, Copy Markdown, shared 5-level `nav.js`, `file:///`-safe `search-index.js` (`Ctrl/⌘+K` Omnibox), inherited book-wide `#term-*` glossary, automatic `demos/*.html` `[Interactive]` tree indexing, and `llms.txt` v2 (with `Dev-Loop`, `Contrast`, `Covers`, source reverse index, and canonical glossary).
- **Mechanical Quality Gate & Symbol-Safe `#ref-*` Sync (`v0.3.3`)**: `--strict` catches broken `#ref-*`/`#term-*`/SVG `data-ref`/relative `.md` links, unused definitions, scattered `flowPulse()` calls, and `demos/*.html` offline/theme/control violations; `--repo` + `--sync-refs` relocates shifted+edited slices via `#symbol`/similarity, enforces bounded multiline definition-boundary & normalized signature compatibility (abstaining safely on `INCOMPLETE_DECLARATION` when identity cannot be established within the bounded scan, while preserving sliding-window tracking for partial excerpts), blocks empty/ambiguous symbol overwrites (`AMBIGUOUS_SYMBOL`) and blind rewrite overwrites (`SEMANTIC_REWRITE_REQUIRED`), and reports affected chapters consistently via NUL-delimited `git diff -z` (`--changed` / `--git-diff`, Unicode and leading/trailing-space safe).
- **Active Retention Layer (Zero LMS Bloat)**: Pure-Markdown `<details><summary>Predict: ...</summary>` blocks upgrade into calm predict-before-reveal cards (`Got it` / `Fuzzy` with timestamps in `localStorage`), paired with 3-track follow-up prompt cards (Deep Dive, Extension, Retrieval / Break-It), a Book Navigator `Recall Queue` (`Fuzzy` → `Unanswered` → `7d+ review`), book-wide `Copy Fuzzy Review Prompt`, and portable `Export / Import Progress (.json)`.
- **Live Semantic SVGs, Canvas Helpers & Layout Linter**: `svg-primitives.mjs` provides archetype-matched primitives (`stageFrame`, `tensorSlab`, `tensorGrid`, `opNode`, `curvedFlow`, DAG-scheduled `flowWave`, `flowPulse`, `timelineTrack`, `memoryStrip`, `axisFrame` with linear/log `map()`, `braceSpan`, `treeDiagram`, scoped `hatchFill`/`dotGridBg`) plus `focusGroup({ step, tip, ref, highlight })` for inline step-focus & clickable `#ref-*` source viewing, dark-synced CSS variables, and automated collision linting; `canvas-primitives.js` adds `bindMousepadTheme()`, `drawProbabilityBars()`, and `drawVectorStrip()`.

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
