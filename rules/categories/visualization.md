# Visualization & Interactive UX Rules

> Scope: Explanatory SVGs, geometric/mathematical plots, timelines, conceptual diagrams, interactive `<canvas>` explorers  
> Tools: [`tools/visual/svg-primitives.mjs`](../../tools/visual/svg-primitives.mjs) (SVG + layout linter) · [`tools/visual/canvas-primitives.js`](../../tools/visual/canvas-primitives.js) (HiDPI Canvas) · [`tools/render/md-to-html.mjs`](../../tools/render/md-to-html.mjs) (MD → HTML)  
> Template: [`templates/visualization.md`](../../templates/visualization.md)

## 1. Explanatory Appeal First (Earn Your Visual)

- **Use the simplest medium**: Static SVG for fixed geometry, relationships, plots, and timelines; interactive `<canvas>` when manipulating parameters, stepping time, or comparing states directly teaches the mechanism.
- **Design for visual clarity *(recommended)***: Before coding a visual, clarify the single insight it should communicate, encode relationships via ≥2 visual channels (position, slope, area, vector direction/length, alignment, path travel) rather than identical text-in-boxes, and check whether the diagram remains readable without prose.
- **Orient the reader *(optional)***: Placing a short `> **관전 포인트**: ...` *(or `> **Watch Point**: ...`)* callout above a complex figure helps readers know what relationship to look for first.

## 2. Primitive Quick-Reference (Progressive Discovery)

Use these composable building blocks instead of hand-coding raw SVG paths or Canvas boilerplate:

| Visual Need | Static SVG (`SvgCanvas`) | Interactive `<canvas>` (`canvas-primitives.js`) |
| :--- | :--- | :--- |
| **2D Plots, Curves, Shading & Grids** | `ax = c.axisFrame(x, y, w, h, { xDomain, yDomain, originAxes, showXTicks, showYTicks })` → `[sx, sy] = ax.map(vx, vy)`, `ax.plotFn(fn, { xMin, xMax, color })`, `ax.plotParametric(fn, opts)`, `ax.shadeBetween(top, bot, opts)`, `ax.dropGuides(vx, vy)`, `ax.transformedGrid(T)`, `ax.vector(x1,y1,x2,y2,opts)` | `ax = createPlotFrame(ctx, x, y, w, h, { xDomain, yDomain, originAxes })` → `ax.drawCurve(pts)`, `ax.shadeBetween(top, bot, opts)`, `ax.drawVector(...)`, `ax.drawPoint(...)`, `ax.unmap(sx, sy)` |
| **Coordinated Multi-Axis & Insets** | `c.layoutRow(x, y, w, h, 2 \| [1,2], { gap })`, `c.layoutCol(x, y, w, h, 2, { gap })`, `c.linkValue(axA, axB, val, { axis: 'x'\|'y', label })`, `c.linkZoom(srcAxis, dstAxis, opts)`, `c.group(dx, dy, fn)`, `c.clipRect(x, y, w, h, fn)` | Multiple `createPlotFrame()` calls on one HiDPI canvas driven by shared `bindControls()` state |
| **Vectors, Angles & Callouts** | `c.vector(x1, y1, x2, y2, { label, labelPos, labelSide, both })`, `c.angleMark(cx, cy, r, sDeg, eDeg, { label, rightAngle })`, `c.calloutNote(textX, textY, targetX, targetY, str)`, `c.braceSpan(x1, y1, x2, y2, label)` | `drawPolylineArrow(ctx, pts, col)`, `drawOrthogonalArrow(ctx, boxA, boxB, col)` |
| **Timelines & Parallel History** | `c.timelineTrack(x, y, w, tracks, { domain: [start, end], unit, syncs: [{ from, to, t \| fromT, toT, label, lside }] })` | — |
| **Pipelines, Memory & Trees** | `stageFrame`, `tensorSlab`, `tensorGrid`, `opNode`, `curvedFlow`, `flowWave` (DAG SMIL), `memoryStrip`, `treeDiagram`, `focusGroup(id, { step, tip, ref? }, fn)` | `drawMatrixGrid`, `drawProbabilityBars`, `drawVectorStrip` |
| **Interactive Controls & Theme** | Theme-synced CSS-var `PALETTE` (Blue/Teal/Plum vs Orange, colorblind-safe) | `prepHiDPI(cv, W, H)`, `readPalette()`, `bindMousepadTheme(btn, redraw)`, `bindControls(specs, onChange)`, `createPlayback({ playBtn, stepBtn, resetBtn, getDuration, onFrame })` |

## 3. Color, Mechanical & Render-Inspect Standards

- **Colorblind-safe palette**: Contrast Blue/Teal/Plum against Orange/Amber plus shape/dash/label cues—never green vs red alone.
- **Zero external CDNs *(mechanical)***: Every `.html`/`.svg` must work 100% offline via `file:///`. Standalone `<canvas>` demos default to Light mode (`data-theme="light"`) synced via `bindMousepadTheme()` with meaningful initial state and reader-driven controls.
- **Meaningful motion**: Bind animations directly to real data state or causal DAG order (`flowWave()`); avoid scattering `≥3` drifting `flowPulse()` calls or decorative scan sweeps.
- **SVG Layout Lint *(mechanical)***: Inspect `c.render().warnings` and resolve layout collisions (`MIN_FONT_PX >= 11`, text overlap, out-of-bounds, ellipse/border crossing, arrow/vector/leader-vs-text intersection).
- **Visual Render-Inspect *(recommended when browser/screenshot tools are available)***: Inspect rendered SVG/HTML/Canvas outputs (including Dark Mode and narrow viewports) directly to verify legibility, geometry, and causal clarity.

