# Library & Language Composition Patterns

> Paired with [`rules/categories/library-study.md`](../categories/library-study.md) · [`rules/patterns/core.md`](./core.md)

| ID | Flow | Best For | Common Pairings |
| :--- | :--- | :--- | :--- |
| **L1. Quickstart-First** | Minimal 5-min runnable example → reverse-explain core objects → top 4–6 options | Small utilities, clients, CLI wrappers | `A3` + `R3` + `V3` |
| **L2. Task-Driven Cookbook** | Task discovery map → 3–5 end-to-end recipes (goal → code → why these options) → compact API summary | Multi-API workflow libs (auth, streaming, async, batching) | `A4` + `R1` + `V6` |
| **L3. Discovery Map + Layered Stack** | Core mental model → 1-screen API selector → core 4–6 args exposed + advanced `<details>` | Large SDKs/frameworks with dense options | `A5` + `R5`/`R2` + `V4` |
| **L4. Mental-Model Shift & Migration** | Friction in old tool → 1:1 concept mapping → Before/After code → subtle behavioral breaks | Upgrading major versions or migrating across tools/bindings | `A2` + `R2` + `V1`/`V2` |
| **L5. Defaults vs Production Overrides** | Hidden costs of defaults → critical prod levers (threads/pools/memory) → symptom diagnosis table | Runtimes, DB drivers, inference engines under load | `A1` + `R4` + `V5`/`V1` |
| **L6. Language Paradigm-Shift Build** | Dilemma of prior languages & 2–3 core pillars → linear pillar-by-pillar anatomy (**resolve habit clashes & compiler/runtime errors immediately inside each pillar**) → unified runnable example + toolchain + production ecosystem map | Experienced devs switching to a new language (Rust, Go, Zig, TS). **Never detach toolchain or error anatomy to backtrack over earlier chapters.** | `A1` + `R2` (`<details>` predict checks) + `V4`/`V3` + optional sim |

## Chapter Mixing Examples
- **Small library guide**: `L1` quickstart → `L3` layered API stack → `R2` 2 failure cases.
- **Large multi-backend SDK**: `L4` mental-model map → `L2` recipes → `L3` discovery + stack → `L5` prod tuning.
- **Language switch guide (e.g., C++/Python → Rust)**: `L6` spine (Ch1 3 pillars → Ch2–4 each pillar + immediate `R2` compiler errors → Ch5 unified example + `L1` toolchain + `L3` ecosystem map).
