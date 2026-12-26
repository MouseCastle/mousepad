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
| **Tier 2: Practitioner / Switcher** | Specific mechanism/task, or experienced practitioner learning a new domain, framework, or tool | Compress introductory background; focus on the requested mechanism, conceptual contrasts, idioms, and edge cases; use `#term-*` for unfamiliar domain terms. |
| **Tier 3: Expert** | Generalization, system/service modeling, formal trade-offs | Skip intro background; jump straight to generalized models, invariants, failure modes, and rigorous trade-offs. |

- For **neutral / zero-context prompts**, enforce clean 3-layer separation (plain surface → `#term-*` tooltips → `<details>` deep dives) so beginners and experts both read comfortably.

## 3. Authored Knowledge Snapshot & Active Verification

- **Snapshot independence**: Treat every authored document as a self-contained **knowledge snapshot** capturing understanding, reasoning, assumptions, and context at creation time. Documents must remain independently meaningful offline without continued access to external repositories or live synchronization.
- **Accuracy of understanding first**: Prioritize logical clarity, explicit assumptions, internal consistency, and suitable representations (diagrams, derivations, examples, or pseudocode) over verbatim quotations. Exact source locations, file paths, and line numbers are optional supporting metadata—use them when they clarify traceability, and clearly distinguish illustrative examples or pseudocode from verbatim excerpts.
- **Verify before writing**: Check primary sources, papers, official docs, explicit math, or relevant files when available. Acknowledge genuine uncertainty honestly; never leave escape placeholders (`[TBD]`, `[확인 필요]`, `[추정]`).
- **Distinguish measured vs theoretical**: State baselines, assumptions, and conditions explicitly. If a local benchmark or experiment cannot be run, note that briefly and complete the argument from verified specs/theory.
- **Explicit revisions only**: External changes do not invalidate or mechanically rewrite an existing snapshot. When the user requests an update based on newer source material, treat it as an explicit authorial revision: re-evaluate the logic, assumptions, and surrounding prose coherently while preserving approved text and historical context where appropriate.

## 4. Output Format Selection

| Format | Best For | Tooling |
| :--- | :--- | :--- |
| **Markdown (`.md`) + Offline HTML** | General study, math, science, history, engineering handbooks, and optional software guides (clean Git diff + fixed-quality HTML with code/excerpt copy, syntax highlighting, offline TeX math, zoomable SVGs, popovers, Copy MD, PDF appendix) | `node tools/render/md-to-html.mjs <file\|dir>` |
| **Standalone `<canvas>` HTML** | Time-axis state accumulation, interactive What-If sliders, or real-time Before/After races where manipulation is the core insight | `tools/visual/canvas-primitives.js` |
| **Hybrid (`.md`/`.html` + `demos/*.html`)** | Full handbook in `.md`/`.html` plus 1–2 standalone interactive simulators for dynamic mechanisms | Both |

## 5. Scope Sizing & Incremental Book Chain

- **Small / medium scope**: Write a single complete `overview.md` autonomously without asking.
- **Large scope**: Only when 3+ independent subsystems or massive references would break single-doc flow, ask briefly before writing: *(1) Overview first → expand on demand, (2) Split upfront, or (3) Compressed 1-doc summary*.
- **Incremental Book Chain (Growing Personal Textbook)**:
  - Keep every document **self-contained**; never create artificial glue documents or force an `index.md` hub when growing from `overview.md`.
  - Incremental authoring extends and refines authored knowledge (adding chapters, prerequisites, examples, experiments, or requested revisions) while leaving unrelated existing chapters stable.
  - When branching into a child `.md` (under `concepts/`, `guide/`, or `architecture/`), add two fixed metadata bullets before the first `##` heading:
    - `- **상위 문서**:` *(or `**Parent**:`)* relative Markdown link to the parent `.md` (e.g., `` `../overview.md` ``)
    - `- **탐구 의도**:` *(or `**Intent**:`)* one sentence stating the triggering question/goal
    - *(Optional)* `- **문서 성격**:` (`개요`/`원리`/`레시피`/`레퍼런스`/`분석` — auto-inferred from path/filename when omitted)
    - *(Optional)* `- **대조 개념**:` *(or `**Contrast**:`)* anchor to a familiar prior concept (indexed into `llms.txt`)
    - *(Optional)* `- **표기법**:` (`**Notation**:`), `- **가정**:` (`**Assumptions**:`), `- **열린 질문**:` (`**Open Question**:` or `## Open Question` heading) — deterministically indexed alongside section headings into `llms.txt` so fresh sessions can continue without rereading every prior chapter.
    - *(Optional)* **3rd follow-up prompt track**: alongside Track 1 (deep dive) & Track 2 (extension), add 1 **Retrieval / Break-It** prompt row to close reading with active recall.
  - **Inherit parent context**: Read `llms.txt` first when continuing an existing book instead of loading all prior chapters; open specific prior chapters only when exact prose/derivations are needed. Child chapters automatically inherit ancestor `#term-*` glossary definitions (link `[Term](#term-id)` directly instead of duplicating conflicting definitions).
  - **Zero parent edits**: Re-run `node tools/render/md-to-html.mjs <book-dir>` once. It auto-generates shared root `nav.js`, offline `search-index.js` (`Ctrl/⌘+K`), and `llms.txt` (outline, sections, optional notation/assumptions/open questions, and canonical glossary) across all pages while keeping standalone single docs clutter-free.
