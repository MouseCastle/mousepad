# mousepad — General-Purpose Knowledge Authoring & Visualization Protocol

Single Source of Truth (SSOT) for AI agents and human readers (Codex, Claude Code, Antigravity, Gemini CLI) to author general-purpose knowledge snapshots, incremental learning books, structured explanations, and offline visualizations across conceptual, mathematical, scientific, historical, engineering, and optional software subjects.

> **Core Document Model — Authored Knowledge Snapshot**: Every document captures understanding, reasoning, assumptions, and examples at the time of authoring. Documents remain independently readable offline without a source repository, compiler, or continuous external synchronization. Updating an explanation for changed external materials is an explicit authoring revision task, never mechanical drift syncing.

## 1. Execution Protocol

Before authoring a document, follow this streamlined order:

1. **Classify, scope & check handoff**:
   - Route the topic across the 3 pillars (`General Study`, `General Engineering`, `SW Engineering` — optional domain) + cross-cutting `Visualization` (multi-pillar allowed).
   - Infer reader level (Tiers 1–3) directly from prompt vocabulary/granularity without asking (`rules/00-core.md` §2).
   - Judge scope (single topic-slug doc vs multi-doc split vs incremental book chain — `rules/00-core.md` §5), output format (`.md` + `.html` vs standalone `<canvas>` vs hybrid — §4), and output language (`ko`/`en`).
   - If the user pastes a `<!-- mousepad-handoff/1 -->` block, read `llms.txt` (if present) and the referenced chapter `.md`, skip re-explaining `Got it` items, resolve `Fuzzy` items first, and attach the new child chapter with `parent` + typed `relation` (`breaks` / `generalizes` / `deepens` / `applies`).
2. **Single-Turn Parallel Rule Load**: Load only the needed rules **in parallel in one turn**—[`rules/00-core.md`](./rules/00-core.md) + matching copy-editing rule ([`rules/language/ko.md`](./rules/language/ko.md) or [`rules/language/en.md`](./rules/language/en.md)) + matching category/pattern rules (`rules/categories/`, [`rules/patterns/core.md`](./rules/patterns/core.md)) + only the matching visual sub-guide from [`rules/categories/visualization.md`](./rules/categories/visualization.md) when visuals are planned. Vary patterns across chapters; `templates/` are optional.
3. **API Quick-Reference First & Single Batch SVG Script**:
   - Rely on the Quick-Reference tables and examples in `rules/visualization/*.md`; do **not** sequentially read all of `tools/visual/svg-primitives.mjs` or `tools/visual/canvas-primitives.js`—inspect a specific function only when needed.
   - When authoring multiple SVGs for one document, generate all of them in **one temporary batch script** and inspect all `render().warnings` together before cleanup. For interactive simulators, prefer thin `demos/<slug>.demo.js` sources compiled automatically into offline `demos/<slug>.html` by `tools/render/demo-compiler.mjs` / `md-to-html.mjs`.
4. **Tiered Self-Verify**:
   - Run `node tools/render/md-to-html.mjs <input.md|dir> --strict` (optionally `--pedagogy` for learning-chapter completeness checks, or `--bundle=page|book [--preload <k>]` for single-file portable HTML delivery) and review against [`checklists/quality-gate.md`](./checklists/quality-gate.md).
   - Standard 2D/prose chapters pass once `SvgCanvas.render().warnings.length === 0` and `--strict` pass; reserve browser Light/Dark screenshot inspection for dense multi-panel diagrams, 3D projections (`scene3D`), or newly authored interactive `<canvas>` demos.

### First-Run Smoke Check
- If `mousepad` was auto-loaded without a concrete topic yet (or the user asked to verify installation), briefly offer a 1-shot Monty Hall Hello World guide + convergence simulator and run it only after confirmation.
- If the user already specified a concrete topic, skip this prompt and start Steps 1–4 immediately.

## 2. Routing Table (3 Pillars + Cross-Cutting Visualization)

| Pillar | Category | Lens & Boundary | Rule File | Patterns | Template (opt.) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **General Study** | **General & Conceptual** | **Conceptual / Craft**: general education, history, humanities, economics, science context, UX & strategy | [`general-study.md`](./rules/categories/general-study.md) | [`patterns/general-study.md`](./rules/patterns/general-study.md) | [`general-study.md`](./templates/general-study.md) |
| **General Engineering** | **Engineering, Science & Math** | **First-principles designer**: implementation-agnostic mechanisms, derivations, experiments, quantitative trade-offs | [`engineering.md`](./rules/categories/engineering.md) | [`patterns/engineering.md`](./rules/patterns/engineering.md) | [`engineering.md`](./templates/engineering.md) |
| **SW Engineering (opt.)** | **Library & Language** | **Caller / Switcher**: versioned mental model, API discovery, typed signatures, language paradigm shift | [`library-study.md`](./rules/categories/library-study.md) | [`patterns/library-study.md`](./rules/patterns/library-study.md) | [`library-study.md`](./templates/library-study.md) |
| **SW Engineering (opt.)** | **Code Analysis** | **Maintainer**: architecture, entry-to-exit flow, invariants, edit boundaries, optional snapshot excerpts | [`code-analysis.md`](./rules/categories/code-analysis.md) | [`patterns/code-analysis.md`](./rules/patterns/code-analysis.md) | [`code-analysis.md`](./templates/code-analysis.md) |
| **Cross-cutting** | **Visualization & UX** | **Visual translation**: non-box SVGs, interactive `<canvas>`, colorblind-safe palette, offline HTML UX | [`visualization.md`](./rules/categories/visualization.md) | [`patterns/core.md`](./rules/patterns/core.md) | [`visualization.md`](./templates/visualization.md) |

- **Shared Patterns**: [`rules/patterns/core.md`](./rules/patterns/core.md) (Narrative Arcs `A1–A5`, Reinforcement Blocks `R1–R5`, Visual Archetypes `V1–V6`).
- **Copy-Editing**: [`rules/language/ko.md`](./rules/language/ko.md) (Korean) · [`rules/language/en.md`](./rules/language/en.md) (English).
- **Hybrid & Unclassified Topics**: Combine pillars per section while respecting each boundary. For boundary topics, use `rules/00-core.md` + `rules/patterns/core.md` and borrow only relevant criteria (never force code, repository paths, or equations onto unrelated topics).
- **Precedence**: Category specifics > `rules/00-core.md` (logical build-up, snapshot independence, and active verification always hold).

## 3. Repository Hygiene

- Version-control only rules, patterns, templates, checklists, tests, export scripts, and shared modules (`tools/`).
- Never create or commit generated test handbooks, reference clones, temporary scripts, or personal paths inside the `mousepad` repo.
