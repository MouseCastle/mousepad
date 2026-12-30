# 2D Diagrams, Coordinate Plots & Proportional Flows

> Parent Hub: [`rules/categories/visualization.md`](../categories/visualization.md)  
> Tool: [`tools/visual/svg-primitives.mjs`](../../tools/visual/svg-primitives.mjs)

## 1. Choosing the Right 2D Encoding

Encode relationships through the visual channel that mirrors the underlying quantity:
- **Continuous functions & quantitative comparison**: `axisFrame()` with `plotFn`, `plotParametric`, `shadeBetween`, `dropGuides`, `hLines`/`vLines`, and coordinated multi-axis layouts (`layoutRow`, `layoutCol`, `linkValue`, `linkZoom`).
- **Conservation, redistribution & probability mass concentration**: `massFlow()` renders smooth cubic-Bezier ribbons whose widths scale proportionally to each flow value—ideal for Bayesian updates, conditional probability shifts, budget/traffic allocation, and energy/memory breakdowns.
- **Vector geometry & transformations**: `vector()`, `angleMark()`, `transformedGrid()`, `braceSpan()`, and `calloutNote()`.
- **Temporal & causal progressions**: `timelineTrack()` for parallel tracks with sync markers; `stageFrame`, `opNode`, `curvedFlow`, and `flowWave()` (DAG SMIL) for data pipelines and state transitions; `memoryStrip`, `tensorSlab`, `tensorGrid`, and `treeDiagram` for structural layouts.

## 2. Quick-Reference API (`SvgCanvas`)

| Visual Need | Composable Primitives |
| :--- | :--- |
| **2D Plots & Shading** | `ax = c.axisFrame(x, y, w, h, { xDomain, yDomain, originAxes, hLines: [{ y, label }], vLines: [{ x, label }] })` → `ax.plotFn(fn, opts)`, `ax.plotParametric(fn, opts)`, `ax.shadeBetween(top, bot, opts)`, `ax.dropGuides(vx, vy)`, `ax.transformedGrid(T)`, `ax.vector(x1,y1,x2,y2,opts)` |
| **Proportional Mass Flow** | `c.massFlow(x, y, w, h, { sources, targets, flows }, { orientation: 'horizontal' \| 'vertical', bandW, gap, opacity })` |
| **Coordinated Multi-Axis** | `c.layoutRow(x, y, w, h, [1, 2], { gap })`, `c.layoutCol(...)`, `c.linkValue(axA, axB, val, opts)`, `c.linkZoom(srcAx, dstAx, opts)`, `c.group(dx, dy, fn)`, `c.clipRect(x, y, w, h, fn)` |
| **Geometry & Annotations** | `c.vector(x1, y1, x2, y2, opts)`, `c.angleMark(cx, cy, r, sDeg, eDeg, opts)`, `c.calloutNote(tx, ty, x, y, str)`, `c.braceSpan(x1, y1, x2, y2, label)`, `c.propBar(x, y, w, h, segments)` |
| **Timelines & Structure** | `c.timelineTrack(x, y, w, tracks, { domain, unit, syncs })`, `c.memoryStrip(...)`, `c.tensorSlab(...)`, `c.tensorGrid(...)`, `c.treeDiagram(...)`, `c.focusGroup(id, { step, tip, ref }, fn)` |

## 3. Example: `massFlow()`

```js
const c = new SvgCanvas(760, 280);
c.massFlow(40, 40, 680, 200, {
  sources: [
    { id: 'stay', label: 'Initial Pick (1/3)', value: 1, fill: PALETTE.blueFill, edge: PALETTE.blueEdge },
    { id: 'rest', label: 'Other Doors (2/3)', value: 2, fill: PALETTE.orangeFill, edge: PALETTE.orangeEdge }
  ],
  targets: [
    { id: 'keep', label: 'Stay Wins (1/3)', value: 1, fill: PALETTE.blueFill, edge: PALETTE.blueEdge },
    { id: 'switch', label: 'Switch Wins (2/3)', value: 2, fill: PALETTE.tealFill, edge: PALETTE.tealEdge }
  ],
  flows: [
    { from: 'stay', to: 'keep', value: 1, fill: PALETTE.blue, opacity: 0.35 },
    { from: 'rest', to: 'switch', value: 2, fill: PALETTE.orange, opacity: 0.42 }
  ]
});
const { svg, warnings } = c.render();
```

## 4. Layout & Geometry Hygiene

- Always inspect `c.render().warnings`: resolve text overlaps, out-of-bounds labels, border crossings, and any non-finite geometry warnings (`NaN`/`Infinity`).
- Use `flowWave()` for multi-edge causal motion instead of scattering `≥3` independent `flowPulse()` calls.
- When proportional magnitude comparison (bandwidth, traffic, probability mass, budget share) is the core insight, prefer `massFlow()` or `propBar()` over generic boxes with uniform single arrows.
