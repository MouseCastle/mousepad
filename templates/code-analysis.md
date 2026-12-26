# [Repository / Subsystem] Architecture Analysis

<a id="top"></a>

- **Target**: `<repo-name>` (`<branch or commit>`)
- **Purpose**: `<1-sentence scope of this analysis>`
- **Dev-Loop**: `<minimal build> · <single test / repro command>`
<!-- For child deep dives, add two bullets before the first H2:
- **Parent**: relative Markdown link to `../overview.md`
- **Intent**: `<triggering question>`
- **Contrast**: `<familiar prior concept vs this subsystem>` (optional)
-->

## 1. Core Architecture Summary
> **Core Question**: What problem does this system solve, and what are its top-level boundaries?

## 2. Entry Points & Minimal Dev-Loop (`C6`)
- Public API / CLI / `main()` entry symbols with [`file:line`](#ref-entry) links.
- Minimal build, single-test command, and debug/trace entry point (`file:line`).

## 3. Main Execution Spine
> **Watch Point**: State what data transform or boundary crossing to observe in the diagram below.

<!-- Embed generated SVG here: ./figs/execution_flow.svg -->

1. Stage 1 — [`module/entry.ext:10-42`](#ref-entry)
2. Stage 2 — [`module/core.ext:55-98`](#ref-core)

## 4. Design Conventions & Implicit Invariants
- State ownership, error/fallback contracts, and rules maintainers must preserve.

## 5. Module Boundaries & Edit Risks
| Directory / Module | Owned Responsibility | Explicitly Not Owned | Edit Risk |
| :--- | :--- | :--- | :--- |
| `src/core/` | ... | ... | ... |

## 6. Next Exploration Directions
| Topic | Scope | When to Read | Prompt |
| :--- | :--- | :--- | :--- |
| **Subsystem Deep Dive** | Internal state transitions | Modifying `<subsystem>` | "Analyze `<subsystem>` internals and invariants into architecture/<subsystem>.md" |
| **Extension Guide** | Files & contracts to add `<feature>` | Adding a new `<feature>` | "Write an extension guide for `<feature>` in architecture/extend-<feature>.md" |
| **Retrieval / Break-It** | Active recall & invariant check | Before first PR | "Give me a 5-minute break-it repro for `<invariant>`, or challenge my 3-line summary with 2 counterexamples." |

---

## Reference Code

<!-- Optional captured excerpts for factual traceability (self-contained snapshot; no live repo sync required).
     Validate internal links and anchors with: node tools/render/md-to-html.mjs <doc-or-dir> --strict -->

<a id="ref-entry"></a>
<details>
<summary><code>module/entry.ext:10-25</code> — Entrypoint Summary</summary>

```python start=10 highlight=14,15
# Captured excerpt (optional; clearly label illustrative pseudocode if not verbatim)
```

Brief explanation of the highlighted lines. [↑ Back to body](#top)
</details>

---

## Glossary
- <a id="term-invariant"></a>**Invariant**: Condition that must hold across every state transition.
