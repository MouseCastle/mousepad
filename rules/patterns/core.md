# Core Composition Patterns

Composable catalog for structuring documents and varying chapter rhythm. Mix patterns freely per chapter without sacrificing the **Depth Floor** (`rules/00-core.md` §1: core taxonomy, verified real cases/sources, concrete mechanisms, trade-offs).

## 1. Narrative Arcs (`A1–A5`)

| ID | Flow | Best For | Avoid When |
| :--- | :--- | :--- | :--- |
| **A1. Problem-Solution** | Naive approach → concrete cost/bottleneck → mechanism → new trade-off | Optimizations, algorithms, concurrency, architecture fixes | Broad first-look overview needing a map first |
| **A2. Case-to-Principle** | 1–2 concrete success/failure cases → diagnosis → general principle | Design principles, UX, debugging, abstract concepts | Formal reference specs |
| **A3. Guided Workshop** | Target goal → step-by-step build → checkpoints | Tutorials, practical recipes, craft workflows | Pure comparison or analytical taxonomy |
| **A4. Decision & Trade-Off** | Evaluation criteria → trade-off map → situational selector | Tech/library selection, design-space comparisons | Deep dive into a single internal mechanism |
| **A5. Map & Anatomy** | High-level map → core flow trace → ownership boundaries & rules | Large codebases, multi-layer systems, complex processes | Short single-concept explainers |

## 2. Reinforcement Blocks (`R1–R5`)

Pick the 1–2 closing/verification blocks that match the topic—do not stamp `Do/Don't` on every doc.

| ID | Format | Best When |
| :--- | :--- | :--- |
| **R1. Situational Selector** | If-Then decision matrix | Choice depends on context/constraints rather than universal right/wrong |
| **R2. Failure Anatomy** | Plausible broken example → why it breaks → idiomatic fix (+ optional `<details><summary>예측:/Predict: ...</summary>` reveal) | One concrete counterexample teaches faster than abstract rules |
| **R3. Self-Review Checklist** | 4–6 actionable review questions | Reader must immediately audit a PR, spec, or draft |
| **R4. Works When / Breaks When** | Explicit preconditions vs failure symptoms | Assumption-sensitive models, optimizations, or heuristics |
| **R5. Do vs Don't** | Recommended vs misuse contrast | Clear binary safety/API misuse boundaries |

## 3. Visual Archetypes (`V1–V6`)

| ID | Form | Best Insight |
| :--- | :--- | :--- |
| **V1. Before / After** | Same-axis baseline vs improved comparison | Proving measurable bottleneck or latency gains only |
| **V2. 2-Axis Trade-Off Map** | Coordinate space (`scatterZone` + `dataPoint` + `glyph`) | Positioning alternatives across competing dimensions |
| **V3. Topology / Pipeline / State** | Nodes, branches, fallbacks, railway tracks, state loops | Data transforms, error rails, request lifecycles |
| **V4. Layered / Cutaway Anatomy** | Physical stack/heap blocks, boundaries, ownership | Memory layouts, system strata, architectural ownership |
| **V5. Curve / Pacing Timeline** | Smooth curves over time or scale | Scaling trends, tension/pacing waves, convergence |
| **V6. Decision Flowchart** | Conditional branches leading to concrete picks | Guiding readers across 3+ structured options |
