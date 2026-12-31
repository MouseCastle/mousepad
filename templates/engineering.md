# Engineering & Math — Optional Authoring Building Blocks

> **Not a rigid skeleton**: Decide section count, ordering, and headings freely like a well-written book chapter. Start directly below `# Title` with an engaging phenomenon, failure mode, or question—never stack spec-sheet bullets (`Purpose`, `Scope`, `Target`) in reader-facing prose.

---

## Optional YAML Frontmatter (Invisible in HTML, Indexed into `nav.js` & `llms.txt`)

```yaml
---
root: true                # optional: mark book root when multiple top-level .md exist
parent: ../topic.md       # optional: attach as a child chapter
relation: deepens — formal derivation of the steady-state bound
intent: Why naive polling saturates memory bandwidth and how batching changes the scaling law
assumptions: Fixed packet size, single-producer single-consumer ring buffer
notation: "$B$ bandwidth, $L$ latency, $N$ batch size"
open_question: How does the optimal batch size shift under bursty arrivals?
---
```

---

## Composable Markdown Blocks (Auto-Upgraded by `md-to-html.mjs`)

- **Opening prose**: Begin directly with where the naive mechanism breaks or what physical/mathematical tension drives the design.
- **Inline & block math**: Use `$...$` and `$$...$$` for equations; define symbols naturally in context.
- **SVG figures & optional lead-in**: Embed dark-synced SVGs from `./figs/<slug>.svg` using standard Markdown image syntax (`![]` + path). Add a brief natural lead-in sentence only when a dense diagram genuinely benefits from guidance.
- **Collapsible derivations & active recall (`<details>`)**:
  ```markdown
  <details>
  <summary>Full derivation of the stability bound</summary>
  Step-by-step algebra or proof isolated from the main narrative flow.
  </details>

  <details>
  <summary>Predict: What happens to latency when the batch size doubles while arrival rate stays fixed?</summary>
  Queueing wait grows linearly with batch size even as per-item overhead drops.
  </details>
  ```
- **Inline glossary tooltips (`#term-*`)**: Link `[Term](#term-id)` anywhere in prose and define at the bottom under `## Glossary` (or `## 용어 정리`):
  ```markdown
  - <a id="term-id"></a>**Term**: Crisp one-line definition.
  ```
- **Optional follow-up prompt table** *(last column header must include `Prompt` or `프롬프트` for 1-click copyable cards)*:
  ```markdown
  | Next Topic | Why Explore Next | Prompt |
  | :--- | :--- | :--- |
  | Bursty Arrivals | Break the steady-state arrival assumption | `Extend this batching model to bursty Poisson arrivals and show where tail latency spikes.` |
  ```
