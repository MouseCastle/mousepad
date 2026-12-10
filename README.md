# mousepad

**Structured learning, technical documentation, incremental book chains, and zero-dependency visual explainers for AI coding agents.**

English | [한국어](./README.ko.md)

A rules-first documentation and visualization toolset for **Codex, Claude Code, Antigravity, and Gemini CLI**—combining 3-pillar authoring rules, composable chapter patterns, Korean/English copy-editing, explanatory non-box SVG primitives, HiDPI interactive `<canvas>` helpers, and a zero-dependency offline HTML renderer. Follows the same SSOT, Progressive Disclosure, and Skill/Plugin packaging architecture as [`mousepeek`](https://github.com/MouseCastle/mousepeek).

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
# Single document -> standalone offline HTML (syntax highlighting, TeX math, SVG zoom, Copy MD)
node tools/render/md-to-html.mjs path/to/overview.md

# Folder of linked docs -> independent HTML pages + shared nav.js (5-level draggable tree) + llms.txt
node tools/render/md-to-html.mjs path/to/handbook-dir
```

## Components

| Area | Path | Role |
| :--- | :--- | :--- |
| **Core Protocol** | [`AGENTS.md`](./AGENTS.md), [`rules/00-core.md`](./rules/00-core.md) | 3-tier implicit reader inference, logical build-up, Depth Floor, incremental book chain protocol |
| **Category Rules** | [`rules/categories/`](./rules/categories/) | 3 pillars (`code-analysis`, `library-study`, `engineering`, `general-study`) + cross-cutting `visualization` |
| **Composable Patterns** | [`rules/patterns/`](./rules/patterns/) | Narrative arcs (`A1–A5`), reinforcement blocks (`R1–R5`), visual archetypes (`V1–V6`), and category patterns (`C1–C5`, `L1–L6`, `E1–E5`, `G1–G5`) |
| **Copy-Editing** | [`rules/language/`](./rules/language/) | Korean ([`ko.md`](./rules/language/ko.md)) and English ([`en.md`](./rules/language/en.md)) technical prose discipline |
| **Visual & Render Tools** | [`tools/`](./tools/) | Non-box SVG primitives + layout linter (`tools/visual/svg-primitives.mjs`), HiDPI Canvas helpers (`tools/visual/canvas-primitives.js`), modular offline HTML & book-tree renderer (`tools/render/`) |
| **Quality Gate & Tests** | [`checklists/quality-gate.md`](./checklists/quality-gate.md), [`test/`](./test/) | Pre-delivery self-audit checklist and zero-dependency `npm test` regression suite |
| **Packaging** | [`export/`](./export/README.md) | Automated Skill & Plugin exporters with link, SSOT, and JS syntax integrity checks |

## Supported Agent Platforms

| Platform | Entrypoint | Role |
| :--- | :--- | :--- |
| **Codex / Generic Agents** | [`AGENTS.md`](./AGENTS.md) | Frozen Single Source of Truth (SSOT) & task router |
| **Claude Code** | [`CLAUDE.md`](./CLAUDE.md) | Claude Code entrypoint (`@AGENTS.md`) |
| **Antigravity / Gemini CLI** | [`GEMINI.md`](./GEMINI.md) | Thin adapter preventing duplicate context loading |

## License

[MIT License](./LICENSE)
