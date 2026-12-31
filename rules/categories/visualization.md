# Visualization & Interactive UX Rules

> Scope: Explanatory SVGs, 2D/3D mathematical plots, proportional flows, timelines, and interactive `<canvas>` explorers  
> Tools: [`tools/visual/svg-primitives.mjs`](../../tools/visual/svg-primitives.mjs) · [`tools/visual/canvas-primitives.js`](../../tools/visual/canvas-primitives.js) · [`tools/visual/math3d.mjs`](../../tools/visual/math3d.mjs) · [`tools/render/md-to-html.mjs`](../../tools/render/md-to-html.mjs)  
> Template: [`templates/visualization.md`](../../templates/visualization.md)

## 1. Effectiveness Over Efficiency

- **Optimize strictly for reader comprehension effectiveness, never authoring efficiency**: Never pick a visual form merely because it is shortest or fastest to code. Choose the medium, coordinate space, and visual encoding that make the underlying relationship, proportion, geometry, or causality legible on sight.
- **Match the medium to the insight**: Use static SVG for fixed geometry, relationships, distributions, and timelines; use interactive `<canvas>` when manipulating parameters, stepping time, or orbiting a 3D surface directly teaches the mechanism.
- **Orient complex figures *(optional)***: A brief `> **관전 포인트**: ...` *(or `> **Watch Point**: ...`)* callout above a dense figure helps readers spot the decisive relationship immediately.

## 2. Visual Type Routing Table (Load On-Demand)

Load only the sub-guide matching the visual you are authoring:

| Visual Type | When to Use | Sub-Guide |
| :--- | :--- | :--- |
| **2D Diagrams, Plots & Flows** | 2D coordinate plots, `massFlow` proportional concentration ribbons, timelines, causal DAGs, memory/tensor layouts, SVG layout lint | [`rules/visualization/2d-diagrams-and-flows.md`](../visualization/2d-diagrams-and-flows.md) |
| **3D Projection & Meshes** | Loss surfaces $z=f(x,y)$, 3D tensor slices, spatial frames/vectors, multi-variable decision boundaries via zero-dep `scene3D()` / `createScene3D()` | [`rules/visualization/3d-projection-and-meshes.md`](../visualization/3d-projection-and-meshes.md) |
| **Interactive `<canvas>`** | Parameter sliders, step-by-step simulations, and 3D orbit explorers via `createPlotFrame`, `createScene3D` + `bindOrbitDrag`, `bindControls`, `createPlayback` | [`rules/visualization/interactive-canvas.md`](../visualization/interactive-canvas.md) |

## 3. Mechanical Standards

- **Colorblind-safe palette & UI clearance spec (`.mousepad/ui-spec.json`)**: Contrast Blue/Teal/Plum against Orange/Amber paired with shape, dash, or label cues—never rely on green vs. red alone. When the user gives spacing, margin, prose-width, or palette feedback, do **not** edit renderer source files: adjust the Git-untracked `.mousepad/ui-spec.json` values (auto-generated on first render) and re-render + re-verify. To overwrite and reset `.mousepad/ui-spec.json` back to the latest upstream project spec, run `node tools/visual/generate-ui-spec.mjs <dir>`.
- **Native inline math (`$...$`)**: `svg-primitives.mjs` `<text>` and Demo HTML/Canvas (`MP.drawMathText` / `MP.formatMathUnicode` / `meta.subtitle` / `body`) natively render `$...$` (Greek letters, symbols, combining accents like `\tilde{O}_i`, sub/superscripts like `$m_{\text{prev}}$`, `$Q_i K_j^\top$`). Write standard `$...$` instead of ASCII pseudo-math (`O_tilde`, `m_prev`).
- **Zero external CDNs *(mechanical)***: Every `.html` and `.svg` must work 100% offline via `file:///`. Standalone `<canvas>` demos sync Light/Dark themes via `bindMousepadTheme()` and expose reader-driven controls.
- **Mandatory 3-axis deterministic verification *(mechanical)***: After generating documents, SVGs, or demos, run `node tools/render/verify-book.mjs <dir>` (or `node tools/render/md-to-html.mjs <input.md|dir> --strict`, and `demo-compiler.mjs <slug>.demo.js --verify` for single demos) and confirm `exit 0` across all 3 axes (`graphics`, `interactive`, `layout`) before delivering final outputs.
- **Visual inspection *(recommended)***: When screenshot or browser tools are available, additionally inspect rendered SVG/HTML outputs in both Light and Dark themes to confirm legibility and alignment.
