# Visualization & Interactive UX Rules

> Scope: Explanatory SVGs, geometric/mathematical plots, timelines, conceptual diagrams, interactive `<canvas>` explorers  
> Tools: [`tools/visual/svg-primitives.mjs`](../../tools/visual/svg-primitives.mjs) (SVG + layout linter) · [`tools/visual/canvas-primitives.js`](../../tools/visual/canvas-primitives.js) (HiDPI Canvas) · [`tools/render/md-to-html.mjs`](../../tools/render/md-to-html.mjs) (MD → HTML)  
> Template: [`templates/visualization.md`](../../templates/visualization.md)

## 1. Explanatory Appeal First (Earn Your Visual)

- **Use the simplest medium**: Static SVG for fixed geometry, relationships, plots, and timelines; interactive `<canvas>` only when manipulating parameters, stepping time, or comparing states directly teaches the mechanism. Never add interactivity when a static figure suffices.
- **4-Line Visual Contract *(draft before writing SVG/`<canvas>` code)***:
  1. **Core claim (1 sentence)** the reader grasps within 3 seconds.
  2. **State / visual delta**: exact geometry or step-to-step change carrying the insight.
  3. **Encoding channels (≥2)**: position, slope, area, vector length/direction, thickness, or path travel—never identical text-in-boxes when a table/list would read equally well.
  4. **Blind test**: hiding bottom captions still leaves the visual relationship legible.
- **1 figure = 1 decisive point**: Place a 1–2 sentence `> **관전 포인트**: ...` *(or `> **Watch Point**: ...`)* directly *above* each diagram.

## 2. Primitive Quick-Reference (Progressive Discovery)

Use these composable building blocks instead of hand-coding raw SVG paths or Canvas boilerplate:

| Visual Need | Static SVG (`SvgCanvas`) | Interactive `<canvas>` (`canvas-primitives.js`) |
| :--- | :--- | :--- |
| **2D Plots, Curves, Shading & Grids** | `ax = c.axisFrame(x, y, w, h, { xDomain, yDomain, originAxes })` → `[sx, sy] = ax.map(vx, vy)`, `ax.plotFn(fn, { xMin, xMax, color })`, `ax.plotParametric(fn, opts)`, `ax.shadeBetween(top, bot, opts)`, `ax.dropGuides(vx, vy)`, `ax.transformedGrid(T)`, `ax.vector(x1,y1,x2,y2,opts)` | `ax = createPlotFrame(ctx, x, y, w, h, { xDomain, yDomain, originAxes })` → `ax.drawCurve(pts)`, `ax.drawVector(...)`, `ax.drawPoint(...)`, `ax.unmap(sx, sy)` |
| **Vectors, Angles & Callouts** | `c.vector(x1, y1, x2, y2, { label, labelPos, labelSide, both })`, `c.angleMark(cx, cy, r, sDeg, eDeg, { label, rightAngle })`, `c.calloutNote(textX, textY, targetX, targetY, str)`, `c.braceSpan(x1, y1, x2, y2, label)` | `drawPolylineArrow(ctx, pts, col)`, `drawOrthogonalArrow(ctx, boxA, boxB, col)` |
| **Multi-Panel & Grouped Layouts** | `panels = c.layoutRow(x, y, w, h, 2 \| [1,2], { gap })` + `panels.gapBetween(i)`, `c.group(dx, dy, fn)`, `c.clipRect(x, y, w, h, fn)` | `new Box(x, y, w, h)` + `drawRoundedBox(...)` |
| **Timelines & Parallel History** | `c.timelineTrack(x, y, w, tracks, { domain: [start, end], unit, syncs: [{ from, to, t \| fromT, toT, label }] })` | — |
| **Pipelines, Memory & Trees** | `stageFrame`, `tensorSlab`, `tensorGrid`, `opNode`, `curvedFlow`, `flowWave` (DAG SMIL), `memoryStrip`, `treeDiagram`, `focusGroup(id, { step, tip, ref? }, fn)` | `drawMatrixGrid`, `drawProbabilityBars`, `drawVectorStrip` |
| **Interactive Controls & Theme** | Theme-synced CSS-var `PALETTE` (Blue/Teal/Plum vs Orange, colorblind-safe) | `prepHiDPI(cv, W, H)`, `readPalette()`, `bindMousepadTheme(btn, redraw)`, `bindControls(specs, onChange)`, `createPlayback({ playBtn, stepBtn, resetBtn, getDuration, onFrame })` |

## 3. Color, Technical & Render-Inspect Standards

- **Colorblind-safe palette**: Contrast Blue/Teal/Plum against Orange/Amber plus shape/dash/label cues—never green vs red alone.
- **Zero external CDNs**: Every `.html`/`.svg` must work 100% offline via `file:///`. Standalone `<canvas>` demos default to Light mode (`data-theme="light"`) synced via `bindMousepadTheme()` with meaningful initial state and reader-driven controls.
- **Ban decorative fake animations**: Bind motion strictly to real state or causal DAG order (`flowWave()`); never scatter `≥3` drifting `flowPulse()` calls or decorative scan sweeps.
- **Mandatory SVG Lint (`warnings === 0`)**: Always check `c.render().warnings` (`MIN_FONT_PX >= 11`, zero text overlap, out-of-bounds, ellipse/border crossing, arrow/vector/leader-vs-text intersection).
- **Visual Render-Inspect Gate *(when browser/screenshot tools are available)***: Inspect ≥3 rendered captures (SVG + interactive states + Dark Mode / narrow viewport) and fix any **Disconnected Panels**, **Dead Step**, or **Decorative Noise** defect before delivery.

