# Quality Gate Checklist

Run this concise check before delivering any document.

## 1. Structure, Depth & Copy-Editing
- [ ] **Logical build-up**: Prerequisites precede conclusions; foundation completes before optimizations; sections open with a core question and bridge cleanly.
- [ ] **Reader tier & Depth Floor**: Depth/jargon matches the inferred tier (neutral prompts separate plain surface, `#term-*` tooltips, and `<details>` deep dives); real verified cases/sources outweigh invented stories.
- [ ] **Pattern variety**: Narrative arc, reinforcement block, and visual archetype fit the topic rather than repeating a fixed template.
- [ ] **Copy-editing & hygiene**: Matches `rules/language/ko.md` or `en.md` (no translationese, hype, placeholders, author notes, or tool meta-labels like `<canvas> simulator` / `SVG diagram`).
- [ ] **Active verification**: All versions, symbols, citations, and numbers are verified; measured vs theoretical values are distinguished.

## 2. Category & Format Checks
- [ ] **General Study / Engineering & Math**: Why-before-what; clear symbol/concept definitions; relevant trade-offs, assumptions & breakdown boundaries; 3-track clickable follow-up prompt table (`요청 프롬프트 예시` / `Prompt`: Deep Dive, Extension, Retrieval / Break-It) at the end.
- [ ] **Library & Language** *(when applicable)*: Version/edition stated; API discovery map first; core 4–6 args in parameter stacks (with explicit types & `-> ReturnType` for static languages, advanced opts in `<details>`); `L6` linear flow for language switches.
- [ ] **Code Analysis** *(when applicable)*: Outside-in flow (entry → spine → invariants → boundaries); no low-level layer bleeding in `overview.md`; illustrative pseudocode clearly distinguished from optional verbatim `#ref-*` snapshot excerpts.
- [ ] **Incremental Book Chain** *(when adding child docs)*: Fixed top header (`상위 문서`/`Parent` + `탐구 의도`/`Intent`), existing chapters preserved intact, no redundant basics, and folder re-rendered (`nav.js` + `llms.txt` + `search-index.js` updated).

## 3. Visuals & Technical Integrity
- [ ] **Earn Your Visual**: Simplest suitable medium; ≥2 visual channels, 1 core point per figure; watch-point callout placed *above* the visual; colorblind-safe palette.
- [ ] **Layout & Offline Integrity**: `svg-primitives.mjs` `warnings === 0`; `md-to-html.mjs --strict` passes with 0 internal warnings (links, `#term-*`/`#ref-*`/SVG `data-ref`, zero external CDNs, Light/Dark sync, interactive controls).
- [ ] **Render-Inspect Audit *(when browser/screenshot tools are available)***: View ≥3 live captures (SVG + interactive states + Dark Mode / narrow viewport) and confirm zero **Disconnected Panels**, **Dead Steps**, fake pre-filled future states, or **Decorative Noise** (`rules/categories/visualization.md` §3).
- [ ] **Repo cleanliness**: Zero test files, temp scripts, or personal paths left inside `mousepad`.

