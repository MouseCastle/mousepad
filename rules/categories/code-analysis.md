# Code Analysis Rules *(Optional SW Engineering Domain)*

> Scope: Source architecture, entry-to-exit execution tracing, conventions & invariants, subsystem deep dives  
> Lens: **Maintainer** (authored architectural snapshot grounded in observed code). Pair with [`library-study.md`](./library-study.md) when detailed caller API recipes are also needed.  
> Patterns: [`rules/patterns/code-analysis.md`](../patterns/code-analysis.md) · [`rules/patterns/core.md`](../patterns/core.md) | Optional Blocks: [`templates/code-analysis.md`](../../templates/code-analysis.md)

## 1. Exploration & Abstraction Principles

- **Verified understanding first**: Ground explanations in actually read files, behavior, or specifications, and record the target version/revision when historical context matters. Choose whichever representation best communicates the logic—simplified diagrams or clearly labeled pseudocode are often clearer than quoting entire production functions.
- **Outside-in flow**: Start from Public API / CLI / `main()` entry points and trace end-to-end execution → design philosophy & invariants → module ownership boundaries. Never start a large codebase from low-level helpers, and never expose methodology labels (`top-down analysis`, `Step 1 doc`) in titles or prose.
- **No layer bleeding**: Keep the root architectural guide (e.g., `<repo>-architecture.md` or `overview.md`) at architectural boundaries, entry symbols, and state ownership. Push internal pass names, helper details, and micro-optimizations into child deep-dive docs (`architecture/<subsystem>.md`).

## 2. Required Elements

- **Root architectural guide (`<repo>-architecture.md` or `overview.md`)**: (1) Purpose & top-level boundaries, (2) Entry points & optional **Dev-Loop** (`C6`: build, single-test, debug/trace entry — optionally mirrored in header `- **Dev-Loop**: ...` so `llms.txt` indexes it automatically), (3) Main execution spine (with optional `#ref-*` snapshot excerpts), (4) Design conventions & implicit invariants, (5) Module responsibility boundaries & edit risks, (6) Follow-up prompt table (`architecture/<subsystem>.md` & `architecture/extend-<feature>.md`; **the last column header must include `프롬프트` or `Prompt`**, e.g., `요청 프롬프트`, for 1-click copyable card conversion).
- **Child deep dive (`architecture/<topic>.md`)**: Link to parent (`상위 문서` / `탐구 의도`), internal state/data transitions, and implicit contracts / breakage risks.

## 3. Optional Citation & Diagram Conventions

- When verbatim excerpts aid factual traceability, link them locally as `` [`path/file.ext:line`](#ref-id) `` (or a descriptive label) and link terms via `[Term](#term-id)`. Always distinguish illustrative pseudocode clearly from verbatim captured excerpts.
- Define captured excerpts at the bottom under `## 참조 코드` / `## Reference Code`:
  - `<a id="ref-id"></a>` followed by `<details><summary><code>path:start-end</code> — Title</summary>` + fenced block (` ```lang start=N highlight=a,b `) + `[↑ Back](#top)`.
  - **Self-contained snapshot**: Captured excerpts stay fixed as authored historical context and render offline without repository access. Run `node tools/render/md-to-html.mjs <input.md|dir> --strict` to verify internal anchor, link, and asset integrity. When the user later asks to update a guide for newer code, revise the affected explanations and excerpts explicitly as a new authoring task.
- Use Markdown tables for directory/module listings; reserve SVGs ([`visualization.md`](./visualization.md)) for one decisive visual insight (data shape transforms, state ownership split, fast-path vs fallback).
