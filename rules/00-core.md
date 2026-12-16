# 00. Core Document Rules

Invariant qualitative standards across all categories. Adapt section count and structure to the topic; never force a rigid template.

## 1. Logical Build-Up & Depth Floor

- **Dependency order**: Introduce prerequisites before conclusions, metrics, or compressed jargon.
- **Foundation before optimization**: Complete the base mechanism first, then derive optimizations from its concrete cost or bottleneck.
- **Pattern variety with a Depth Floor**: Mix narrative arcs, reinforcement blocks, and visual archetypes from [`rules/patterns/core.md`](./patterns/core.md) and category catalogs to avoid template fatigue. Never use variety to dilute substance: overview docs must retain core taxonomy, verified real-world cases/sources, concrete mechanisms, and trade-offs (prefer real canonical cases over AI-invented stories).
- **Narrative bridges**: Open each major section with a concrete core question and close with a causal link to the next section.

## 2. Tone, Jargon Layering & Implicit Reader Tier

- **Apply language copy-editing**: Always load [`rules/language/ko.md`](./language/ko.md) or [`rules/language/en.md`](./language/en.md). Keep tone sober and concrete—no hype, clichés, or rendering-tool meta-labels (`<canvas> simulator`, `SVG diagram`, `Step 1 doc`).
- **Phenomenon first, term second**: Explain *why it matters / what happens* before naming the formal term.
- **3-Layer Progressive Depth**:
  1. Surface intuition in plain language.
  2. Inline `#term-*` tooltips (defined under `## 용어 정리` / `## Glossary` as `- <a id="term-id"></a>**Term**: definition`).
  3. Collapsible `<details>` blocks for derivations, worst-case edge cases, and advanced options. At **1–2 decisive counter-intuitive points** per doc, you may optionally use `<details><summary>예측: ...</summary>` *(or `Predict: ...`)* so the renderer upgrades it into a calm predict-before-reveal check (`Got it` / `Fuzzy` with `Copy Review Note` handoff). Do not overuse or gamify.
- **Infer reader level without asking** from workspace context and prompt granularity:

| Tier | Prompt Signals | Depth & Jargon Control |
| :--- | :--- | :--- |
| **Tier 1: Beginner** | Broad topic, `"What is X?"`, `"explain simply"` | Plain-language titles & opening chapters; attach formal terms after intuition + `#term-*` tooltips; move derivations to `<details>`. |
| **Tier 2: Practitioner / Switcher** | Specific mechanism/task, or experienced dev learning a new language/tool (`"I know C++/Python, learning Rust"`) | Compress basic CS/overview; focus on the requested mechanism, paradigm differences, idioms, and edge cases; use `#term-*` for unfamiliar domain terms. |
| **Tier 3: Expert** | Generalization, system/service modeling, formal trade-offs | Skip intro background; jump straight to generalized models, invariants, failure modes, and rigorous trade-offs. |

- For **neutral / zero-context prompts**, enforce clean 3-layer separation (plain surface → `#term-*` tooltips → `<details>` deep dives) so beginners and experts both read comfortably.

## 3. Active Verification First

- **Verify before writing**: Check source files, official docs/papers, web search, or explicit math. Never leave escape placeholders (`[TBD]`, `[확인 필요]`, `[추정]`).
- **Distinguish measured vs theoretical**: State baselines, assumptions, and conditions explicitly. If a local benchmark cannot be run, note that briefly and complete the argument from verified specs/theory.
- **Preserve approved text**: On incremental revisions, keep approved phrasing and terminology consistent unless explicitly asked to change them.

## 4. Output Format Selection

| Format | Best For | Tooling |
| :--- | :--- | :--- |
| **Markdown (`.md`) + Offline HTML** | Code analysis, library/language guides, engineering & conceptual handbooks (clean Git diff + fixed-quality HTML with code copy, syntax highlighting, offline TeX math, zoomable SVGs, popovers, Copy MD, PDF appendix) | `node tools/render/md-to-html.mjs <file\|dir>` |
| **Standalone `<canvas>` HTML** | Time-axis state accumulation, interactive What-If sliders, or real-time Before/After races where manipulation is the core insight | `tools/visual/canvas-primitives.js` |
| **Hybrid (`.md`/`.html` + `demos/*.html`)** | Full handbook in `.md`/`.html` plus 1–2 standalone interactive simulators for dynamic mechanisms | Both |

## 5. Scope Sizing & Incremental Book Chain

- **Small / medium scope**: Write a single complete `overview.md` autonomously without asking.
- **Large scope**: Only when 3+ independent subsystems or massive references would break single-doc flow, ask briefly before writing: *(1) Overview first → expand on demand, (2) Split upfront, or (3) Compressed 1-doc summary*.
- **Incremental Book Chain (Growing Personal Textbook)**:
  - Keep every document **self-contained**; never create artificial glue documents or force an `index.md` hub when growing from `overview.md`.
  - When branching into a child `.md` (under `concepts/`, `guide/`, or `architecture/`), add two fixed metadata bullets before the first `##` heading:
    - `- **상위 문서**:` *(or `**Parent**:`)* relative Markdown link to the parent `.md` (e.g., `` `../overview.md` ``)
    - `- **탐구 의도**:` *(or `**Intent**:`)* one sentence stating the triggering question/goal
    - *(Optional)* `- **문서 성격**:` (`개요`/`원리`/`레시피`/`레퍼런스`/`분석` — auto-inferred from path/filename when omitted)
    - *(Optional)* `- **대조 개념**:` *(or `**Contrast**:`)* anchor to a familiar prior concept (e.g., `PagedAttention vs CUDA Ring Buffer`; opens with a 3-row contrast table and is indexed into `llms.txt`)
    - *(Optional)* **3rd follow-up prompt track**: alongside Track 1 (deep dive) & Track 2 (extension), add 1 **Retrieval / Break-It** prompt row (e.g., 3-line Socratic self-explanation or 5-minute invariant break-it repro) to close reading with active recall.
  - **Inherit parent context**: Do not re-explain basics already covered in the parent doc; start from the new question. Child chapters automatically inherit ancestor `#term-*` glossary definitions (link `[Term](#term-id)` directly instead of duplicating conflicting definitions).
  - **Zero parent edits**: Re-run `node tools/render/md-to-html.mjs <book-dir>` once. It auto-generates shared root `nav.js`, offline `search-index.js` (`Ctrl/⌘+K`), and `llms.txt` (with reverse source map & canonical glossary) across all pages while keeping standalone single docs clutter-free.
