# Library & Language Study Rules

> Scope: Frameworks, SDKs, open-source packages, **programming language onboarding & paradigm shifts**, practical API recipes & references  
> Lens: **Caller / Switcher** (how to use idioms and APIs safely and effectively). Separate internal source tracing into [`code-analysis.md`](./code-analysis.md).  
> Patterns: [`rules/patterns/library-study.md`](../patterns/library-study.md) · [`rules/patterns/core.md`](../patterns/core.md) | Optional Blocks: [`templates/library-study.md`](../../templates/library-study.md)

## 1. Core Principles

- **Pin version / edition**: Always state the exact target library version or language edition at the top.
- **Mental model → minimal runnable example → practical patterns**: Explain core abstractions before listing APIs. Keep code examples runnable end-to-end (imports, setup, call, output).
- **Language paradigm shifts**: When an experienced developer learns a new language (e.g., C++/Python → Rust), use pattern `L6` in [`rules/patterns/library-study.md`](../patterns/library-study.md)—organize linearly around the new language's defining pillars and differences, resolving habit conflicts immediately inside each pillar instead of backtracking.

## 2. Required Elements

1. **Overview & version**: Problem solved, key differences vs alternatives, baseline version/edition.
2. **Core mental model**: Essential abstractions, lifecycles, and ownership/execution semantics.
3. **Quickstart & practical patterns**: Minimal runnable snippet + real-world task patterns.
4. **API / idiom guide**: Discovery map + layered core parameters/methods.
5. **Pitfalls & verification block**: Choose the reinforcement block that fits best (`R1–R5` in `patterns/core.md`: failure anatomy, situational selector, Do/Don't, etc.).
6. **2-track follow-up prompt table**: Area/concept deep dives (`concepts/` or `guide/<area>.md`) and practical recipes (`guide/recipe-<usecase>.md`) with a final column named `요청 프롬프트 예시` or `Prompt` (rendered automatically as clickable copy/navigation cards).

## 3. API Notation Rules (Renderer-Synced Markdown)

- **API Discovery First**: Start API reference sections with a 1-screen mapping table (`Goal | API | Key Point`).
- **Parameter & function stacks** (avoid flat 3-column `Arg | Default | Description` tables for multi-arg APIs):
  - Parameter item: `` - **`arg_name`** *(`Type` · 필수 / 기본: `val`)* — concise description ``
  - Function / method item (supports dot-qualified names like `pkg.Class.method`): `` - **`fn_name(TypeA a, TypeB b = def)`** *(`-> ReturnType`)* — concise description ``
  - **Static-typed languages (C/C++/Rust/Go/Java/TS)**: Always include explicit parameter types and `-> ReturnType`. Never attach `필수`/`required` to the function itself (only to required parameters).
- **Card sizing & layering**:
  - Functions with **0–3 args**: group cleanly as a function-card stack.
  - Functions/constructors with **4+ args**: promote to a dedicated `###` section with the signature at the top and a parameter-card stack below.
  - Expose only the **4–6 most common parameters** by default; fold rare/advanced options into `<details>`.
