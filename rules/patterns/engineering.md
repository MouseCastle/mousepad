# Engineering Composition Patterns

> Paired with [`rules/categories/engineering.md`](../categories/engineering.md) · [`rules/patterns/core.md`](./core.md)

| ID | Flow | Best For | Common Pairings |
| :--- | :--- | :--- | :--- |
| **E1. First-Principles Derivation** | Naive attempt → exact failure/inefficiency → core idea → equation/invariant → small numeric sanity check | Algorithms, math structures, protocols, encodings | `A1` + `R4` + `V4`/`V3` |
| **E2. Two-Act Foundation & Optimization** | Part I self-contained base structure → quantify bottleneck → Part II targeted optimizations | Combined architecture + optimization handbooks | Part I `A5` (`V3`/`V4`) → Part II `A1` (`V1`/`V5`) |
| **E3. Design-Space & Trade-Off Map** | 2–3 evaluation axes → position techniques in 2D space → **substitutes vs complements** → selector | Workloads with coexisting approaches (indexes, schedulers, quantization) | `A4` + `R1` + `V2` + `V6` |
| **E4. Assumptions & Breakdown Analysis** | Hidden theoretical assumptions → worst-case trigger → collapse mechanism → practical mitigations | Complexity vs reality gaps, distributed/numerical instability | `A2` + `R2` + `R4` + `V5` |
| **E5. Model-to-Hardware Reality** | Abstract complexity model → hardware/OS constraints (cache, bandwidth, locks, I/O) → where reality inverts theory | Memory-bound or I/O-bound systems | `A1` + `V4` + `V1`/`V5` |

## Chapter Mixing Examples
- **Single principle deep dive**: `E1` derivation → `E4` breakdown modes → `R3` practical check.
- **Foundation + optimization**: Part I `E1`+`V4` → Part II `E2`+`E5` (`V1`/`V5`) → Synthesis `E3` (`V2`+`R1`).
- **Technique comparison**: `A2` failure case → `E3` design-space map (`V2`) → `R1` selector + `V6` flowchart.
