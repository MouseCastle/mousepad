# English Copy-Editing Rules (영문 기술 문서 윤문 규칙)

Apply these qualitative copy-editing guidelines whenever authoring or revising English technical documents.

## 1. Direct, Active Engineering Prose

- Lead with concrete subjects and active verbs instead of heavy nominalizations or weak passive voice.
  - Avoid: `A 4x reduction in memory overhead is achieved by sharing worker connection pools.`
  - Prefer: `Sharing worker connection pools cuts memory overhead by 4x.`
- Cut throat-clearing and meta-openings (`In order to`, `It is worth noting that`, `As shown below`, `This document aims to help you understand...`). State the technical fact directly.

## 2. Zero Hype and Anti-Cliché Discipline

- Eliminate promotional or dramatic phrasing (`journey`, `unlock`, `delve into`, `game-changer`, `seamless`, `robust`, `effortlessly`, `supercharge`, `revolutionize`).
- Replace vague praise with concrete mechanisms, constraints, or verified measurements.

## 3. Precise Verbs and Terminology Consistency

- Pick verbs that match the exact technical operation (`projects`, `clamps`, `fuses`, `evicts`, `partitions`, `allocates`) rather than generic verbs (`handles`, `deals with`, `processes`, `does`).
- Use one consistent term per concept across headings, prose, tables, and diagrams. Define domain acronyms once in context before reusing them.

## 4. No Author Notes or Process Leakage

- Do not leave author-side notes (`not verified`, `left for later`, `not found in logs`) or narrate intermediate drafting decisions in reader-facing prose.
- Do not put methodology or **authoring/rendering tool labels** (`top-down analysis`, `Step 1 doc`, `<canvas> simulator`, `SVG diagram`, `Mermaid chart`) into reader-facing headings, links, or captions. Name the subject directly (e.g., `Async Ring-Buffer Simulator`, `Request Execution Flow`).
- Keep cross-references explicit by section name rather than vague positional cues (`above`, `below`).

## 5. Structure, Rhythm, and Scannability

- **Headings**: Use crisp noun phrases or direct technical questions that tell the reader exactly what the section resolves.
- **Sentence Rhythm**: Express one main idea per sentence. Break multi-clause chains into short sentences or structured tables/lists.
- **Emphasis**: Bold key conclusions sparingly so a reader scanning bold text follows the logical spine.

## 6. Pre-Delivery Check

1. Does every sentence read like an experienced engineer wrote it directly, free of AI clichés and hype?
2. Are verbs technically accurate and subjects concrete?
3. Are headings concise, terminology consistent, and meta-commentary removed?
