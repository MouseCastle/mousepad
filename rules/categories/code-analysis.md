# Code Analysis Rules

> Scope: Source architecture, entry-to-exit execution tracing, conventions & invariants, subsystem deep dives, change-impact analysis  
> Lens: **Maintainer** (verified source implementation). Pair with [`library-study.md`](./library-study.md) when detailed caller API recipes are also needed.  
> Patterns: [`rules/patterns/code-analysis.md`](../patterns/code-analysis.md) · [`rules/patterns/core.md`](../patterns/core.md) | Template: [`templates/code-analysis.md`](../../templates/code-analysis.md)

## 1. Exploration & Abstraction Principles

- **Source-verified only**: Cite only symbols, paths, and line ranges verified by reading actual files.
- **Outside-in flow**: Start from Public API / CLI / `main()` entry points and trace end-to-end execution → design philosophy & invariants → module ownership boundaries. Never start a large repo from low-level helpers, and never expose methodology labels (`top-down analysis`, `Step 1 doc`) in titles or prose.
- **No layer bleeding**: Keep `overview.md` at architectural boundaries, entry symbols, and state ownership. Push internal pass names, helper details, and micro-optimizations into child deep-dive docs (`architecture/<subsystem>.md`).

## 2. Required Elements

- **Root overview (`overview.md`)**: (1) Purpose & top-level boundaries, (2) Entry points & minimal **Dev-Loop** (`C6`: build, single-test, debug/trace entry — optionally mirrored in header `- **Dev-Loop**: ...` so `llms.txt` indexes it automatically), (3) Main execution spine with `#ref-*` citations, (4) Design conventions & implicit invariants, (5) Module responsibility boundaries & edit risks, (6) 2-track follow-up prompt table (`architecture/<subsystem>.md` & `architecture/extend-<feature>.md`).
- **Child deep dive (`architecture/<topic>.md`)**: Link to parent (`상위 문서` / `탐구 의도`), internal state/data transitions with `file:line`, and implicit contracts / breakage risks.

## 3. Citation & Diagram Conventions

- Pin code references as `` [`path/file.ext:line`](#ref-id) `` and link terms via `[Term](#term-id)`.
- Define reference snippets at the bottom under `## 참조 코드` / `## Reference Code`:
  - `<a id="ref-id"></a>` followed by `<details><summary><code>path:start-end[#Symbol]</code> — Title</summary>` + fenced block (` ```lang start=N highlight=a,b `) + `[↑ Back](#top)`.
  - **Zero-copy hydration, symbol-safe sync & impact check**: You may leave the fenced block empty (or verify existing snippets) and run `node tools/render/md-to-html.mjs <input.md|dir> --repo <repo-path> --sync-refs --strict` (optional `--changed <csv>` / `--git-diff [rev]` prints affected chapters) to hydrate from source, relocate shifted+edited blocks via `#symbol`/similarity, and block blind overwrites on rewritten code (`SEMANTIC_REWRITE_REQUIRED`).
- Use Markdown tables for directory/module listings; reserve SVGs ([`visualization.md`](./visualization.md)) for one decisive visual insight (data shape transforms, state ownership split, fast-path vs fallback).
