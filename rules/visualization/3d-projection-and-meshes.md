# 3D Projection, Wireframes & Surface Meshes (Zero-Dep)

> Parent Hub: [`rules/categories/visualization.md`](../categories/visualization.md)  
> Tools: [`tools/visual/svg-primitives.mjs`](../../tools/visual/svg-primitives.mjs) (`scene3D`) · [`tools/visual/canvas-primitives.js`](../../tools/visual/canvas-primitives.js) (`createScene3D`, `bindOrbitDrag`) · [`tools/visual/math3d.mjs`](../../tools/visual/math3d.mjs)

## 1. When 3D Improves Comprehension vs. When 2D Is Clearer

- **Use 3D when spatial structure is the core insight**:
  - Loss landscapes and bivariate surfaces $z = f(x, y)$ (saddle points, curvature, gradient descent paths).
  - 3D tensor slices, volumetric cuts, and multi-axis memory layouts.
  - Spatial coordinate frames, basis transforms, cross products, and 3D vector projections.
  - Multi-variable decision boundaries and alpha-blended cut planes.
- **Prefer 2D for 1D/2D metrics**: Avoid decorative 3D extrusions on simple bar charts, single-variable curves, or flat tables—2D comparisons are easier to read accurately.

## 2. Zero-Dep Pure-Math 3D Architecture

MousePad projects 3D scenes using pure JavaScript camera math (no WebGL or Three.js), Painter's back-to-front depth sorting, theme-safe Lambert flat shading, and alpha blending:
- **Static SVG (`c.scene3D(x, y, w, h, opts)`)**: Emits crisp, theme-synced vector surfaces, wireframes, cut planes, axes, and vectors that work offline and print cleanly.
- **Interactive Canvas (`createScene3D(ctx, x, y, w, h, opts)` + `bindOrbitDrag(...)`)**: Lets readers drag to orbit `{ yaw, pitch }` and double-click to reset view while inspecting a surface or spatial transform.

## 3. Shared Scene API

Options: `{ projection: 'perspective' | 'orthographic', yaw: 38, pitch: 24, distance: 5.5, fov: 45, bounds: [-1, 1], clip: true, lightDir: [0.45, 0.75, 0.5] }`.

| Method | Purpose |
| :--- | :--- |
| `s.project(px, py, pz)` | Project 3D point → `{ sx, sy, depth }` (finite-checked) |
| `s.axes3D({ len, labels, origin, color })` | Draw labeled 3D coordinate axes |
| `s.wireframe(vertices, edges, { color, w, dash, opacity })` | Draw 3D silhouettes, bounding cages, and wireframe outlines |
| `s.polygon3D(pts3D, { fill, stroke, strokeW, opacity, shade })` | Draw 3D faces or translucent cut planes with optional Lambert flat shading |
| `s.surfaceMesh(fn, { xDomain, yDomain, steps, fill, stroke, opacity, shade, wireframe })` | Sample `z = fn(x, y)` or parametric `fn(u, v) -> [x, y, z]` into depth-sorted quads |
| `s.vector3D(from, to, { color, w, label, labelDx, labelDy, halo })` / `s.point3D(pt, { r, fill, label, labelDx, labelDy, halo })` | Annotate gradients, normal vectors, optima, or sample points (auto-offsets outward along 2D vector direction with theme-safe `halo: true` by default) |
| `s.flush()` | Painter-sort buffered faces/edges back-to-front and emit SVG or draw to Canvas |

## 4. Example: Static SVG Saddle Surface + Translucent Cut Plane

```js
const c = new SvgCanvas(720, 420);
const s = c.scene3D(40, 30, 640, 360, { yaw: 38, pitch: 26, projection: 'perspective' });
s.axes3D({ len: 1.25, labels: ['x', 'y', 'z'] });
s.surfaceMesh((x, y) => 0.45 * (x * x - y * y), {
  xDomain: [-1, 1], yDomain: [-1, 1], steps: 14,
  fill: PALETTE.blueFill, stroke: PALETTE.blueEdge, opacity: 0.88, shade: true
});
s.polygon3D([[-1, 0, -0.6], [1, 0, -0.6], [1, 0, 0.6], [-1, 0, 0.6]], {
  fill: PALETTE.orangeFill, stroke: PALETTE.orangeEdge, opacity: 0.28, shade: false
});
s.point3D([0, 0, 0], { r: 4.5, fill: PALETTE.orange, label: 'Saddle (0,0,0)' });
s.flush();
const { svg, warnings } = c.render();
```

- **Tip**: When displaying numeric matrices or tensor readouts alongside 3D demos, style the readout box with `white-space: pre; font-family: var(--font-mono);` so columns stay aligned across updates.
