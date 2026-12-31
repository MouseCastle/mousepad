# General Study & Conceptual — Optional Authoring Building Blocks

> **Not a rigid skeleton**: Choose section count, sequence, and headings freely to fit the subject like a chapter in a good non-fiction book. Open directly below `# Title` with a concrete scene, dilemma, or historical/real-world case—never open with spec-sheet bullets (`Purpose`, `Scope`, `Target`).

---

## Optional YAML Frontmatter (Invisible in HTML, Indexed into `nav.js` & `llms.txt`)

```yaml
---
root: true                # optional: mark book root when multiple top-level .md exist
parent: ../topic.md       # optional: attach as a child chapter
relation: breaks — relaxes the rational-actor assumption
intent: Contrast two competing explanations of institutional change using concrete historical cases
assumptions: Focus on post-1945 monetary institutions
open_question: Which failure modes repeat when central banks face supply shocks?
---
```

---

## Composable Markdown Blocks (Auto-Upgraded by `md-to-html.mjs`)

- **Opening prose**: Lead with a vivid real-world case, decision tension, or paradox before introducing abstract frameworks.
- **Comparison tables**: Contrast competing schools, periods, or design lenses across concrete criteria without forcing engineering jargon.
- **Visual explanations**: Embed dark-synced SVGs from `./figs/<slug>.svg` (standard Markdown image syntax) for timelines, trade-off maps, or causal flows.
- **Collapsible context & active recall (`<details>`)**:
  ```markdown
  <details>
  <summary>Primary source context and caveats</summary>
  Background evidence, counter-interpretations, or historical footnotes.
  </details>

  <details>
  <summary>Predict: Which incentive breaks first if transparency rises without enforcement?</summary>
  Actors shift from visible rule-breaking to formal compliance with hollow metrics.
  </details>
  ```
- **Inline glossary tooltips (`#term-*`)**: Link `[Concept](#term-concept)` in prose and define under `## Glossary` (or `## 용어 정리`):
  ```markdown
  - <a id="term-concept"></a>**Concept**: Plain-language definition grounded in context.
  ```
- **Optional follow-up prompt table** *(last column header must include `Prompt` or `프롬프트` for 1-click copyable cards)*:
  ```markdown
  | Next Inquiry | Angle | Prompt |
  | :--- | :--- | :--- |
  | Supply-Shock Counterexample | Challenge the baseline framework | `Test this framework against the 1970s stagflation episode and highlight where its predictions fail.` |
  ```
