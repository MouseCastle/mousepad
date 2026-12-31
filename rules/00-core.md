# 00. Core Document Rules

Invariant qualitative standards across all categories. Adapt section count and structure to the topic; never force a rigid template.

## 1. Logical Build-Up & Depth Floor

- **Dependency order**: Introduce prerequisites before conclusions, metrics, or compressed jargon.
- **Foundation before optimization**: Complete the base mechanism first, then derive optimizations from its concrete cost or bottleneck.
- **Pattern variety with a Depth Floor**: Mix narrative arcs, reinforcement blocks, and visual archetypes from [`rules/patterns/core.md`](./patterns/core.md) and category catalogs to avoid template fatigue. Never use variety to dilute substance: overview docs must retain core taxonomy, verified real-world cases/sources, concrete mechanisms, and trade-offs (prefer real canonical cases over AI-invented stories).
- **Narrative bridges *(recommended)***: Opening a section with a motivating question or connecting each concept to the next often helps readers follow causal progression—adapt freely for tutorials, derivations, references, or narratives.

## 2. Tone, Jargon Layering & Implicit Reader Tier

- **Open like a book chapter (no spec-sheet front-matter in prose)**: Never stack report/spec metadata bullets (`- **읽는 대상**: ...`, `- **대상 독자**: ...`, `- **범위**: ...`, `- **문서 목적**: ...`, `- **Target**: ...`, `- **Scope**: ...`, `- **Purpose**: ...`) at the top of the rendered body. Right below `# Title`, open directly with an engaging paragraph—a concrete phenomenon, question, real case, or sharp insight. Put machine-indexed chapter metadata in **YAML Frontmatter** (`---` block) instead (see §5).
- **No mechanical label stamping**: Do not stamp fixed callout prefixes (`> **핵심 질문**:`, `> **Core Question**:`, `> **관전 포인트**:`, `> **Watch Point**:`) onto every section. Use natural lead-in sentences only where the flow genuinely benefits (for example, directly above a dense diagram).
- **Apply language copy-editing**: Consult [`rules/language/ko.md`](./language/ko.md) or [`rules/language/en.md`](./language/en.md). Keep tone clear and concrete—avoid hype, clichés, or rendering-tool meta-labels (`<canvas> simulator`, `SVG diagram`, `Step 1 doc`).
- **Phenomenon first, term second *(recommended)***: Explaining *why it matters / what happens* before naming formal terminology usually improves clarity.
- **Progressive Depth *(optional layers)***:
  1. Clear surface intuition in plain language.
  2. Inline `#term-*` tooltips (defined under `## 용어 정리` / `## Glossary` as `- <a id="term-id"></a>**Term**: definition`).
  3. Collapsible `<details>` blocks for extended derivations, edge cases, or optional `<details><summary>예측: ...</summary>` *(or `Predict: ...`)* self-checks (`Got it` / `Fuzzy` with `Copy Review Note` handoff).
- **Infer reader level without asking** from workspace context and prompt granularity:

| Tier | Prompt Signals | Depth & Jargon Control |
| :--- | :--- | :--- |
| **Tier 1: Beginner** | Broad topic, `"What is X?"`, `"explain simply"` | Plain-language titles & opening chapters; attach formal terms after intuition + `#term-*` tooltips; move heavy derivations to `<details>` when helpful. |
| **Tier 2: Practitioner / Switcher** | Specific mechanism/task, or experienced practitioner learning a new domain, framework, or tool | Focus on the requested mechanism, conceptual contrasts, idioms, and edge cases; use `#term-*` for unfamiliar domain terms. |
| **Tier 3: Expert** | Generalization, system/service modeling, formal trade-offs | Jump straight to generalized models, invariants, failure modes, and rigorous trade-offs. |

- For **neutral / zero-context prompts**, separating plain surface intuition, `#term-*` tooltips, and optional `<details>` deep dives helps both beginners and experts read comfortably.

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
| **Standalone `<canvas>` HTML** | Time-axis state accumulation, interactive What-If sliders, or real-time comparisons where manipulation is the core insight | `tools/visual/canvas-primitives.js` |
| **Hybrid (`.md`/`.html` + `demos/*.html`)** | Full handbook in `.md`/`.html` plus standalone interactive explorers for dynamic mechanisms | Both |

## 5. Scope Sizing & Incremental Book Chain

- **Small / medium scope**: Write a single complete document named with a **descriptive topic slug** (e.g., `monty-hall.md`, `cuda-coalescing.md`, `kv-cache-budget.md`) autonomously without asking.
- **Large scope**: Only when 3+ independent subsystems or massive references would break single-doc flow, ask briefly before writing: *(1) Overview first → expand on demand, (2) Split upfront, or (3) Compressed 1-doc summary*.
- **Incremental Book Chain (Growing Personal Textbook)**:
  - Keep every document **self-contained**; never create artificial glue documents or force an `index.md` or `overview.md` hub when growing from a topic-slug root document.
  - Incremental authoring extends, refines, qualifies, or revisits authored knowledge (adding chapters, prerequisites, examples, experiments, or requested revisions) while leaving existing chapters untouched unless explicitly asked to edit them.
  - **YAML Frontmatter first for book metadata**: Store machine-indexed chapter metadata in a top `---` YAML Frontmatter block so it stays invisible in rendered reader HTML while indexing identically into `nav.js` and `llms.txt`:
    - `root: true` — optional root marker when multiple top-level `.md` files exist (a single parentless top-level `.md` with child chapters pointing to it is auto-detected as root regardless of filename).
    - `parent: ../topic.md` — relative link to the parent chapter when attaching a child `.md` into a book tree.
    - `relation: breaks | generalizes | deepens | applies` (with optional inline note after `—`) — typed learning branch edge indexed into `nav.js` and `llms.txt` `## Assumption & Learning Branches`.
    - Optional handoff fields: `intent`, `kind` (`overview`/`concept`/`recipe`/`reference`/`analysis`), `contrast`, `notation`, `assumptions`, `conclusion`, `open_question` — indexed verbatim into `llms.txt` alongside clickable section links, embedded figures, and related links.
    - *(Backward-compatible alternative: legacy header bullets such as `- **상위 문서**:` / `- **Parent**:` and `- **열린 질문**:` remain supported by `md-parser.mjs`, but prefer YAML Frontmatter for clean book-like openings.)*
  - **Build on established knowledge & `mousepad-handoff/1`**: Use `llms.txt` as a map of prior chapters, assumption/learning branches, section anchors, figures, established conventions, and canonical glossary, and **read complete prior `.md` chapters directly** whenever their full reasoning, derivations, or examples contribute to a better continuation. When the user pastes a `<!-- mousepad-handoff/1 -->` block, read `llms.txt` (if present) and the referenced chapter `.md`, **skip re-explaining `Got it` items**, address **`Fuzzy` items first** via contrast/counterexample/visual, leave existing chapters untouched, and attach the new child chapter with `parent` + `relation`. Child chapters automatically inherit ancestor `#term-*` glossary definitions (link `[Term](#term-id)` directly instead of duplicating conflicting definitions).
  - **Follow-up prompt tables & open questions**: When writing a follow-up prompt table, always include `프롬프트` or `Prompt` (e.g., `요청 프롬프트`) in the **last column header** so `md-to-html.mjs` automatically upgrades rows into 1-click copyable `prompt-card` items (bullets under `## 열린 질문` / `## Open Question` and `- **열린 질문**:` metadata also receive 1-click copy buttons automatically).
  - **Zero parent edits, UI spec tuning & 3-axis verification gate**: Re-run `node tools/render/md-to-html.mjs <book-dir> --strict` (or `node tools/render/verify-book.mjs <book-dir>`). It auto-generates shared root `nav.js`, offline `search-index.js` (`Ctrl/⌘+K`), `llms.txt`, and Git-untracked `.mousepad/ui-spec.json`, and deterministically audits all 3 axes (`graphics`, `interactive`, `layout`) in `<1s` without a browser—confirm `exit 0` before delivering final outputs. On spacing/width/palette feedback, adjust `.mousepad/ui-spec.json` instead of editing renderer source (reset to the latest upstream spec anytime via `node tools/visual/generate-ui-spec.mjs <dir>`). Use standard `$...$` inline math natively across Markdown, SVGs (`svg-primitives.mjs`), and interactive demos (`MP.drawMathText` / HTML labels) instead of ASCII pseudo-math (`O_tilde`, `m_prev`).
