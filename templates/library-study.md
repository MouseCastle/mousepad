# [Library / Language] Practical Guide

<a id="top"></a>

- **Target**: `<package or language>` (`<version / edition>`)
- **Purpose**: `<1-sentence goal & audience>`

## 1. Overview & Mental Model
> **Core Question**: What friction does this tool/language solve, and what is its core abstraction?

## 2. Quickstart & Minimal Runnable Example
```bash
# Install / init
```

```python
# Complete minimal runnable example
```

## 3. API Discovery & Core Reference

| Goal | API | Key Point |
| :--- | :--- | :--- |
| Core task A | [`CoreAPI`](#31-coreapi) | Primary entrypoint |

### 3.1 `CoreAPI`
- **`arg_a`** *(`TypeA` · required)* — Role and constraint in one sentence.
- **`arg_b`** *(`bool` · default: `true`)* — Behavior controlled by this option.
- **`pkg.do_action(TypeA a, int limit = 10)`** *(`-> Result`)* — Static-typed method card with explicit return type.

<details>
<summary><strong>Advanced options</strong></summary>

- **`advanced_opt`** *(`OptType` · default: `auto`)* — Rarely tuned option.

</details>

## 4. Pitfalls & Failure Anatomy
- Concrete broken snippet → why it fails → idiomatic fix.

## 5. Next Exploration Directions
| Topic | Scope | When to Read | Prompt |
| :--- | :--- | :--- | :--- |
| **Area Deep Dive** | Detailed options & internals | Using `<area>` in production | "Document `<area>` patterns and pitfalls into concepts/<area>.md" |
| **End-to-End Recipe** | Combining APIs for `<usecase>` | Building `<usecase>` | "Write a runnable `<usecase>` recipe into guide/recipe-<usecase>.md" |

---

## Glossary
- <a id="term-example"></a>**Example Term**: Concise definition shown in inline popovers.
