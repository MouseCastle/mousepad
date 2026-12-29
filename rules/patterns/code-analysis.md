# Code Analysis Composition Patterns

> Paired with [`rules/categories/code-analysis.md`](../categories/code-analysis.md) · [`rules/patterns/core.md`](./core.md)

| ID | Flow | Best For | Common Pairings |
| :--- | :--- | :--- | :--- |
| **C1. Entry-to-Exit Spine** | Public API/CLI entry → 4–6 key internal boundaries (`file:line`) → output/side effects | Root onboarding guide (`<repo>-architecture.md` or `overview.md`) | `A5` + `V3` |
| **C2. State Ownership Trace** | State creation → mutation/lock/transfer boundaries → cleanup & race/leak risks | Concurrency, queues, pools, caches, memory lifecycles | `A5` + `R4` + `V3`/`V4` |
| **C3. Conventions & Invariants** | Recurring patterns → undocumented implicit invariants → cascade failure when violated | Mature repos before safe modification | `A2` + `R2` + `R3` |
| **C4. Change-Impact Map** | Concrete extension goal → files/interfaces to touch → untouched boundaries → regression checks | Feature extension guides (`extend-<feature>.md`) | `A3` + `R3` + `V4`/`V6` |
| **C5. Fast-Path vs Fallback** | Normal fast path vs slow/retry/fallback path side-by-side → branch trigger (`file:line`) → cost shift | Compilers, routers, cache hit/miss, error recovery | `A1` + `V3` + `R4` |
| **C6. Dev-Loop & Minimal Repro** | Minimal build command → single-test / repro invocation → debug log or trace entry point (`file:line`) | First commit / bugfix / rapid onboarding handoff | `A3` + `R3` |

## Chapter Mixing Examples
- **Repo onboarding (`<repo>-architecture.md` or `overview.md`)**: Ch1 `C1` (`V3`) → Ch2 `C3` invariants → Ch3 `C6` minimal dev-loop + `R3` pre-edit checklist.
- **Stateful subsystem deep dive**: Ch1 `C2` (`V4`) → Ch2 `C5` fast vs fallback → Ch3 `R2` broken-edit anatomy.
- **Extension guide (`extend-*.md`)**: Ch1 `C4` (`V4`) → Ch2 `A3` checkpoints → Ch3 `R3` regression checklist.
