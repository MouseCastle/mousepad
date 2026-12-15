# mousepad — Agent Document Writing Protocol

Single Source of Truth (SSOT) for AI coding agents (Codex, Claude Code, Antigravity, Gemini CLI) to produce consistent, well-structured technical, conceptual, and visual documents.

## 1. Execution Protocol

Before authoring a document, follow this order:

1. **Classify & scope**:
   - Route the topic across the 3 pillars (`SW Engineering`, `General Engineering`, `General Study`) + cross-cutting `Visualization` (multi-pillar allowed).
   - Infer reader level (Tiers 1–3) directly from prompt vocabulary/granularity without asking (`rules/00-core.md` §2).
   - Judge scope (single doc vs multi-doc split vs incremental book chain — `rules/00-core.md` §5), output format (`.md` + `.html` vs standalone `<canvas>` vs hybrid — §4), and output language (`ko`/`en`).
2. **Load core & language rules**: Read [`rules/00-core.md`](./rules/00-core.md) and the matching copy-editing rule ([`rules/language/ko.md`](./rules/language/ko.md) or [`rules/language/en.md`](./rules/language/en.md)).
3. **Load matching category & pattern rules**: Load only the needed category rules (`rules/categories/`) and composable patterns ([`rules/patterns/core.md`](./rules/patterns/core.md) + category pattern). Vary patterns across chapters so documents never feel templated. (`templates/` are optional skeletons.)
4. **Use built-in visual & render tools**: When adding diagrams, interactive sims, or responsive HTML, read [`rules/categories/visualization.md`](./rules/categories/visualization.md), draft the **4-line Visual Contract** (§1) *before* writing any SVG/`<canvas>` code, and use `tools/visual/svg-primitives.mjs`, `tools/visual/canvas-primitives.js`, and `tools/render/md-to-html.mjs`.
5. **Self-verify**: Run `md-to-html.mjs --strict` (plus `--repo <path>` when citing source code), audit against [`checklists/quality-gate.md`](./checklists/quality-gate.md) (including the Adversarial Self-Audit) and the language copy-editing rule, and when a browser/screenshot tool is available run the **Visual Render-Inspect Gate** (`rules/categories/visualization.md` §4: inspect ≥3 rendered captures and fix any Fail-Fast defect before delivery).

### First-Run Smoke Check
- If `mousepad` was auto-loaded without a concrete topic yet (or the user asked to verify installation), briefly offer a 1-shot Monty Hall Hello World guide + convergence simulator and run it only after confirmation.
- If the user already specified a concrete topic, skip this prompt and start Steps 1–5 immediately.

## 2. Routing Table (3 Pillars + Cross-Cutting Visualization)

| Pillar | Category | Lens & Boundary | Rule File | Patterns | Template (opt.) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **SW Engineering** | **Code Analysis** | **Maintainer**: verified source (`file:line`), entry-to-exit flow, invariants, edit boundaries | [`code-analysis.md`](./rules/categories/code-analysis.md) | [`patterns/code-analysis.md`](./rules/patterns/code-analysis.md) | [`code-analysis.md`](./templates/code-analysis.md) |
| **SW Engineering** | **Library & Language** | **Caller / Switcher**: versioned mental model, API discovery, typed signatures, language paradigm shift | [`library-study.md`](./rules/categories/library-study.md) | [`patterns/library-study.md`](./rules/patterns/library-study.md) | [`library-study.md`](./templates/library-study.md) |
| **General Engineering** | **Engineering & Math** | **First-principles designer**: implementation-agnostic mechanisms, equations, quantitative trade-offs | [`engineering.md`](./rules/categories/engineering.md) | [`patterns/engineering.md`](./rules/patterns/engineering.md) | [`engineering.md`](./templates/engineering.md) |
| **General Study** | **General & Conceptual** | **Conceptual / Craft**: humanities, economics, history, UX, design & strategy craft | [`general-study.md`](./rules/categories/general-study.md) | [`patterns/general-study.md`](./rules/patterns/general-study.md) | [`general-study.md`](./templates/general-study.md) |
| **Cross-cutting** | **Visualization & UX** | **Visual translation**: non-box SVGs, interactive `<canvas>`, colorblind-safe palette, HTML UX | [`visualization.md`](./rules/categories/visualization.md) | [`patterns/core.md`](./rules/patterns/core.md) | [`visualization.md`](./templates/visualization.md) |

- **Shared Patterns**: [`rules/patterns/core.md`](./rules/patterns/core.md) (Narrative Arcs `A1–A5`, Reinforcement Blocks `R1–R5`, Visual Archetypes `V1–V6`).
- **Copy-Editing**: [`rules/language/ko.md`](./rules/language/ko.md) (Korean) · [`rules/language/en.md`](./rules/language/en.md) (English).
- **Hybrid & Unclassified Topics**: Combine pillars per section while respecting each boundary. For boundary topics, use `rules/00-core.md` + `rules/patterns/core.md` and borrow only relevant criteria (never force code/equations onto non-engineering topics).
- **Precedence**: Category specifics > `rules/00-core.md` (logical build-up and active verification always hold).

## 3. Repository Hygiene

- Version-control only rules, patterns, templates, checklists, tests, export scripts, and shared modules (`tools/`).
- Never create or commit generated test handbooks, reference clones, temporary scripts, or personal paths inside the `mousepad` repo.
