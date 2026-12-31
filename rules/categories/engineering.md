# Engineering & Math Explanation Rules

> Scope: CS, mathematics, signal processing, AI, distributed & hardware systems—principles, algorithms, equations, quantitative trade-offs  
> Lens: **First-principles designer** (implementation-agnostic mechanisms). Pair with [`library-study.md`](./library-study.md) for specific library APIs or [`code-analysis.md`](./code-analysis.md) for source traces.  
> Patterns: [`rules/patterns/engineering.md`](../patterns/engineering.md) · [`rules/patterns/core.md`](../patterns/core.md) | Optional Blocks: [`templates/engineering.md`](../../templates/engineering.md)

## 1. Build-Up Principles

- **Why before what**: Open with where the naive/existing approach breaks before introducing the mechanism.
- **Foundation before optimization**: Make the base structure self-contained first; derive optimizations strictly from its concrete bottleneck.
- **Intuition → Mechanism → Math/Verification → Trade-offs**: Keep main prose crisp and intuitive; isolate formal derivations, worst-case proofs, and low-level details in collapsible `<details>` blocks.

## 2. Engineering Rigor

- **Relevant trade-offs only**: State what is gained, what is paid, and the exact assumptions under which the method holds or breaks. Never pad with irrelevant evaluation axes.
- **Transparent math & numbers**: Define every symbol near its equation (`$...$` / `$$...$$`, rendered offline by `md-to-html.mjs`). Clearly separate empirical benchmarks from theoretical estimates, stating baseline and test conditions.
- **Substitutes vs complements**: When comparing multiple techniques, state explicitly which ones are mutually exclusive vs composable, and finish with concrete selection criteria.

## 3. Visuals, Glossary & Optional Follow-Up

- Pair with [`visualization.md`](./visualization.md) when geometric transforms, curves, state transitions, or dynamic simulations prove the insight faster than prose.
- Link core terms via `[Term](#term-id)` to `## 용어 정리` / `## Glossary` when helpful, and render paired HTML via `md-to-html.mjs`.
- Optionally close with a follow-up prompt table (`concepts/<topic>.md`, `guide/recipe-<usecase>.md`, or `architecture/<subsystem>.md`) when suggesting next exploration paths — **the last column header must include `프롬프트` or `Prompt` (e.g., `요청 프롬프트`)** so `md-to-html.mjs` converts it into 1-click copyable cards.
