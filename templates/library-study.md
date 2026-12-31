# Library & Language Study — Optional Authoring Building Blocks

> **Not a rigid skeleton**: Organize sections around the library's mental model or the language's defining pillars like a concise handbook chapter. State the target version/edition naturally in prose or YAML Frontmatter—never stack spec-sheet bullets (`Purpose`, `Scope`, `Target`) at the top.

---

## Optional YAML Frontmatter (Invisible in HTML, Indexed into `nav.js` & `llms.txt`)

```yaml
---
root: true                # optional: mark book root when multiple top-level .md exist
parent: ../topic.md       # optional: attach as a child chapter
relation: applies — practical async patterns in production services
intent: Build a clean mental model of structured concurrency in Python 3.12 asyncio
assumptions: Python 3.12+, standard library only
open_question: How do cancellation scopes behave across nested task groups?
---
```

---

## Composable Markdown Blocks (Auto-Upgraded by `md-to-html.mjs`)

- **Opening prose**: Start directly with the core abstraction or paradigm shift (e.g., why the API exists and what habit from another language breaks here).
- **Runnable examples**: Include end-to-end fenced code blocks (` ```python `, ` ```rust `, ` ```ts `) that copy cleanly via the rendered copy button.
- **Typed signature / parameter list**: Bullet lists formatted as `` - **`fn(a, b)`** *(ReturnType)* — description `` automatically upgrade into interactive parameter cards.
- **Collapsible deep dives & active recall (`<details>`)**:
  ```markdown
  <details>
  <summary>Predict: What happens to sibling tasks if one child raises inside a TaskGroup?</summary>
  Remaining sibling tasks are cancelled and exceptions are collected into an ExceptionGroup.
  </details>
  ```
- **Inline glossary tooltips (`#term-*`)**: Link `[Term](#term-id)` in prose and define under `## Glossary` (or `## 용어 정리`):
  ```markdown
  - <a id="term-id"></a>**Term**: Short, caller-oriented definition.
  ```
- **Optional follow-up prompt table** *(last column header must include `Prompt` or `프롬프트` for 1-click copyable cards)*:
  ```markdown
  | Next Recipe | Goal | Prompt |
  | :--- | :--- | :--- |
  | Cancellation & Cleanup | Handle timeouts without leaking sockets | `Write a Python 3.12 TaskGroup recipe for graceful cancellation and resource cleanup on timeout.` |
  ```
