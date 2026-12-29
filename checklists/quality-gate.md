# Quality Gate Checklist

Run mechanical checks before delivering any rendered document, and use the explanatory review items according to the document's purpose.

## 1. Mechanical Integrity Checks *(Required for Rendered Output)*
- [ ] **Offline HTML & Internal Links**: `md-to-html.mjs --strict` passes with 0 internal warnings (relative `.md` links, local `#term-*`/`#ref-*`/SVG `data-ref` anchors, unfinished placeholders, `demos/*.html` offline CDN ban, Light/Dark theme sync, and interactive controls).
- [ ] **SVG Layout Lint**: `svg-primitives.mjs` `c.render().warnings.length === 0` (no text overlaps, out-of-bounds shapes, ellipse border crossings, or vector/arrow/leader-vs-text intersections).
- [ ] **Incremental Book Chain *(when adding child docs)***: Child doc includes a relative `Parent` (`상위 문서`) link to attach into the tree, existing chapters remain untouched unless edits were requested, and the book folder is re-rendered (`nav.js`, `llms.txt`, `search-index.js` updated).
- [ ] **Repo cleanliness**: Zero temporary test files, scratch scripts, or personal paths left inside `mousepad`.

## 2. Explanatory Quality Review *(Adapt to Document Form)*
- [ ] **Logical clarity & accuracy**: Prerequisites, intermediate reasoning, assumptions, and boundaries are clear; facts, formulas, and citations are verified; measured vs theoretical values are distinguished.
- [ ] **Reader fit & prose**: Depth and terminology fit the intended audience (`ko`/`en` copy-editing hygiene—no hype, translationese, escape placeholders, or rendering-tool meta-labels).
- [ ] **Visual communication *(when visuals are included)***: Chosen medium (static SVG vs interactive `<canvas>`) matches the insight; colorblind-safe palette. Standard 2D/prose chapters pass once `render().warnings === 0` and `--strict` pass; reserve browser Light/Dark screenshot inspection for dense multi-panel diagrams, 3D projections, or new interactive `<canvas>` demos.
- [ ] **Optional pedagogical completeness *(learning chapters)***: Optionally run `md-to-html.mjs --pedagogy` to check assumptions, conclusion, active-recall `Predict` card, and continuity cues (reference/recipe docs exempt).
- [ ] **Optional domain conventions *(when applicable)***: Library/language guides state target version and typed signatures; code analysis distinguishes illustrative pseudocode from verbatim `#ref-*` snapshot excerpts.

