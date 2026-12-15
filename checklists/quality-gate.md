# Quality Gate Checklist

Run this concise check before delivering any document.

## 1. Structure, Depth & Copy-Editing
- [ ] **Logical build-up**: Prerequisites precede conclusions; foundation completes before optimizations; sections open with a core question and bridge cleanly.
- [ ] **Reader tier & Depth Floor**: Depth/jargon matches the inferred tier (neutral prompts separate plain surface, `#term-*` tooltips, and `<details>` deep dives); real verified cases/sources outweigh invented stories.
- [ ] **Pattern variety**: Narrative arc, reinforcement block, and visual archetype fit the topic rather than repeating a fixed template.
- [ ] **Copy-editing & hygiene**: Matches `rules/language/ko.md` or `en.md` (no translationese, hype, placeholders, author notes, or tool meta-labels like `<canvas> simulator` / `SVG diagram`).
- [ ] **Active verification**: All versions, symbols, citations, and numbers are verified; measured vs theoretical values are distinguished.

## 2. Category & Format Checks
- [ ] **Code Analysis**: Verified `file:line` (`#ref-*`) citations; outside-in flow (entry → spine → invariants → boundaries); no low-level layer bleeding in `overview.md`.
- [ ] **Library & Language**: Version/edition stated; API discovery map first; core 4–6 args in parameter stacks (with explicit types & `-> ReturnType` for static languages, advanced opts in `<details>`); `L6` linear flow for language switches.
- [ ] **Engineering / General Study**: Why-before-what; clear symbol definitions; relevant trade-offs & breakdown boundaries; 3-track clickable follow-up prompt table (`요청 프롬프트 예시` / `Prompt`: Deep Dive, Extension, Retrieval / Break-It) at the end.
- [ ] **Incremental Book Chain** *(when adding child docs)*: Fixed top header (`상위 문서`/`Parent` + `탐구 의도`/`Intent`), no redundant basics, and folder re-rendered (`nav.js` + `llms.txt` updated).

## 3. Visuals & Technical Integrity
- [ ] **Earn Your Visual**: Non-box geometric encoding (≥2 visual channels, 1 core point per figure); watch-point callout placed *above* the visual; red-green colorblind-safe palette (Blue/Teal/Plum vs Orange + shape/text cues).
- [ ] **Layout & Offline HTML**: `svg-primitives.mjs` warnings = 0 (no text overlap, out-of-bounds, ellipse/border, arrow/leader-vs-text crossing, or ≥3 scattered `flowPulse()` calls); `md-to-html.mjs --strict` passes with 0 warnings (including `demos/*.html` offline CDN ban, theme sync, and interactive controls); Light default + Dark toggle synced.
- [ ] **Repo cleanliness**: Zero test files, temp scripts, or personal paths left inside `mousepad`.

## 4. Adversarial Self-Audit *(Fail-Fast — Visuals & Interactive Sims)*
Before delivering any diagram or interactive `<canvas>` demo, fail and fix if the answer to any question below is **No**:
1. **Finger-trace causality**: Ignoring all explanatory prose and clicking only `Step k -> Step k+1`, can a reader point with a finger to *which left-side value produced the center number and where it flows on the right*? *(Rejects **Disconnected Panels** & **Dead Step**)*
2. **No fake pre-filled future state**: Are uncomputed downstream panels clearly blank/pending rather than pre-filled with misleading dummy values (e.g., uniform `20%` bars before Softmax runs)?
3. **Causal motion vs decorative noise**: Does every animation follow actual data order (Fork/Join `flowWave()`, value interpolation, clipped progress), rather than independent drifting dots or scan-box sweeps? *(Rejects **Decorative Noise**)*
4. **Live capture verified** *(when browser/screenshot tools are available)*: Did you actually view ≥3 rendered screenshots (SVG + `<canvas>` steps + Dark Mode) rather than trusting text linters alone?
