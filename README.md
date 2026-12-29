# MousePad

[![CI](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml/badge.svg)](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml)

**Turn complex ideas into intuitive explanations.**

English | [한국어](./README.ko.md)

Why does switching doors improve the odds in the Monty Hall problem?

A diagram can show when switching wins. An interactive experiment lets you try both strategies across repeated rounds.

MousePad helps you create both kinds of explanations with an AI agent, combining Markdown, SVG diagrams, and interactive Canvas examples in materials readers can open offline.

<p align="center">
  <img src="https://raw.githubusercontent.com/MouseCastle/MouseCastle/main/assets/mousepad-demo.gif?v=828eb44" alt="MousePad offline handbook with interactive SVG highlighting, Ctrl/Cmd+K Omnibox search, active-retention Predict cards, and an interactive Canvas simulator" width="840"/>
</p>

> In this GPU inference handbook, readers can explore a diagram and try the same idea in an interactive simulation.

---

## Try It in One Prompt (Hello World)

Once MousePad is installed as a Skill or loaded via `AGENTS.md`, try a prompt like this to test the workflow:

```text
Explain the Monty Hall problem. Assume the host knows where the prize is and always opens another door hiding a goat, then offers a switch. Diagram when staying or switching wins, then build a simulator that compares both strategies over repeated trials.
```

*(When loaded without a specific topic yet, the agent will also offer to run this quick Hello World check first.)*

---

## Quick Start

Requires **Node.js 18+** only—no `npm install`, no source repository, no compiler, and no Git dependency.

```bash
git clone https://github.com/MouseCastle/mousepad.git
cd mousepad

# Render a single Markdown document to standalone offline HTML
node tools/render/md-to-html.mjs path/to/topic-slug.md --strict

# Render a folder of linked chapters into an offline multi-chapter book
# (compiles demos/*.demo.js, generates shared nav.js, search-index.js, and llms.txt)
node tools/render/md-to-html.mjs path/to/handbook-dir --strict

# Pack a single chapter (+ linked demos) or an entire book into 1 portable offline HTML file
node tools/render/md-to-html.mjs path/to/topic-slug.md --bundle=page --strict
node tools/render/md-to-html.mjs path/to/handbook-dir --bundle=book --preload 1 --strict

# Optional: override UI locale (`ko` or `en`) or run pedagogical completeness checks
node tools/render/md-to-html.mjs path/to/topic-slug.md --lang en --pedagogy
```

### Install for your agent

- **Agent Skill or Plugin (recommended)**: Run `npm run export:skill`, `npm run export:antigravity`, or `npm run export:claude` so MousePad loads on demand only when authoring learning materials or visual explanations. See [`export/README.md`](./export/README.md).
- **Direct workspace use**: Point your agent at [`AGENTS.md`](./AGENTS.md) (Codex), [`CLAUDE.md`](./CLAUDE.md) (Claude Code), or [`GEMINI.md`](./GEMINI.md) (Antigravity / Gemini CLI).
- **Verification suite (for contributors)**: Run `npm test` (50 tests covering Markdown/math semantics, SVG/Canvas/3D helpers, Demo Compiler, `--bundle=page|book` + `--preload`, `--strict`/`--pedagogy` gates, `llms.txt` branch handoff, and all three SSOT exporters).

---

## How Explanations Grow Over Time

Suppose the first chapter of a cycling guide explains why doubling speed quadruples braking distance under constant deceleration. The measurement starts when the rider applies the brakes.

What if we start measuring when the rider first sees the hazard?

For a fixed reaction time, the distance traveled before braking grows in proportion to speed. That changes how the total stopping distance scales.

That question can open the next chapter. The first chapter keeps its original assumptions and conclusion.

When you render a book folder, MousePad generates an `llms.txt` index alongside the HTML. Follow its links to earlier sections, figures, and definitions, then read the original chapter for the full derivation.

---

## What You Can Compose

- **Static SVG diagrams** (`tools/visual/svg-primitives.mjs`): Coordinate plots, vectors, angles, shaded intervals, proportional `massFlow` ribbons, pure-math `scene3D` surfaces/wireframes, multi-panel comparisons, timelines with causal connectors, trees, and focus-linked diagrams synchronized with Dark Mode and checked by a layout collision linter.
- **Zero-boilerplate interactive Canvas demos** (`tools/render/demo-compiler.mjs` + `tools/visual/canvas-primitives.js`): Author thin `demos/<slug>.demo.js` simulators (2D plots, 3D orbit meshes, sliders, playback) and compile them automatically into 100% offline `demos/<slug>.html` files.
- **Standalone offline books & single-file bundles** (`tools/render/md-to-html.mjs`): Auto-detected Korean/English UI, offline TeX math, syntax highlighting, `Ctrl/Cmd+K` Omnibox search, mobile slide-over drawer, 1-click `Continue Learning` (`mousepad-handoff/1`) prompts, and `--bundle=page|book` portable single-file packaging.

---

## Further Reading

- [**Capabilities, Visual Primitives & Architecture (`docs/capabilities-and-architecture.md`)**](./docs/capabilities-and-architecture.md) — Full SVG/Canvas helper list, `--strict` validation scope, active-retention details, and component/platform map.
- [**Skill & Plugin Packaging (`export/README.md`)**](./export/README.md) — Exporting and verifying Skill and Plugin bundles.

---

## Related Projects

- [`mouselens`](https://github.com/MouseCastle/mouselens) — Inline CPU and GPU performance visualization (VS Code / Cursor + CLI) for C/C++, CUDA, and Python.
- [`mousetrap`](https://github.com/MouseCastle/mousetrap) — Evidence-driven CPU and GPU performance analysis engine (CLI + MCP) for diagnosing bottlenecks and validating optimizations.
- [`mousepeek`](https://github.com/MouseCastle/mousepeek) — Lightweight Tree-sitter AST code navigation and symbol-diff verification (CLI + MCP).

## License

[MIT License](./LICENSE)
