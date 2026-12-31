# Code Analysis — Optional Authoring Building Blocks

> **Not a rigid skeleton**: Shape sections around the codebase's actual boundaries and execution flow like an architectural essay. Open directly below `# Title` with what the system does and its defining architectural boundary—never open with spec-sheet bullets (`Purpose`, `Scope`, `Target`).

---

## Optional YAML Frontmatter (Invisible in HTML, Indexed into `nav.js` & `llms.txt`)

```yaml
---
root: true                # optional: mark book root when multiple top-level .md exist
parent: ../arch.md        # optional: attach subsystem deep dive to root guide
relation: deepens — trace request scheduling and state ownership
intent: Trace end-to-end execution from CLI entry to worker dispatch and identify edit risks
dev_loop: "npm test -- --test-name-pattern=scheduler"
assumptions: Snapshot of commit abc1234 (main)
open_question: Which invariants break if worker queues become lock-free?
---
```

---

## Composable Markdown Blocks (Auto-Upgraded by `md-to-html.mjs`)

- **Opening prose**: Start from public entry points and high-level ownership boundaries rather than helper functions.
- **Architectural diagrams**: Embed dark-synced SVGs from `./figs/<slug>.svg` (standard Markdown image syntax) and optionally couple `focusGroup({ ref: '#ref-id', highlight: '12-16' })` to local code snapshots.
- **Optional verbatim code snapshots (`#ref-*`)**: Link `` [`src/entry.ts:10-24`](#ref-entry) `` in prose and define at the bottom under `## Reference Code` (or `## 참조 코드`):
  ```markdown
  <a id="ref-entry"></a>
  <details><summary><code>src/entry.ts:10-24</code> — Entry dispatch</summary>

  ```ts start=10 highlight=14,15
  export function dispatch(req: Request) { ... }
  ```
  [↑ Back](#top)
  </details>
  ```
- **Inline glossary tooltips (`#term-*`)** and **collapsible invariant checks (`<details><summary>Predict: ...</summary>...</details>`)** where helpful.
- **Optional follow-up prompt table** *(last column header must include `Prompt` or `프롬프트` for 1-click copyable cards)*:
  ```markdown
  | Subsystem | Focus | Prompt |
  | :--- | :--- | :--- |
  | Scheduler Deep Dive | Lock ordering & backpressure | `Trace the worker scheduler queue invariants and document safe edit boundaries in architecture/scheduler.md.` |
  ```
