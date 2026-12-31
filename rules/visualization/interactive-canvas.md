# Interactive `<canvas>` Explorers

> Parent Hub: [`rules/categories/visualization.md`](../categories/visualization.md)  
> Tool: [`tools/visual/canvas-primitives.js`](../../tools/visual/canvas-primitives.js) · Template: [`templates/visualization.md`](../../templates/visualization.md)

## 1. When to Build an Interactive `<canvas>` Explorer

Author interactive explorers as **thin `demos/<slug>.demo.js` sources** (compiled automatically by [`tools/render/demo-compiler.mjs`](../../tools/render/demo-compiler.mjs) / `md-to-html.mjs` into standalone offline `demos/<slug>.html` files; hand-written `demos/<slug>.html` remains supported for custom layouts) when **direct manipulation** reveals the mechanism better than static frames:
- Continuous parameter sliders (e.g., learning rate, temperature, velocity, elasticity) updating coupled plots live.
- Step-by-step or animated playback of stateful systems (e.g., queues, Monte Carlo convergence, PDE time steps).
- Orbiting 3D surfaces, vector fields, or tensor slices via `createScene3D()` + `bindOrbitDrag()`.

```js
// demos/<slug>.demo.js — zero-boilerplate contract (no CSS/theme/script shell needed)
export const meta = { title: '...', intent: '...', parent: '../topic.md', lang: 'en', use3d: false };
export const css = ``; // optional small demo-specific styles
export const body = `<section class="control-bar">...</section><div class="canvas-box"><canvas id="cv" width="760" height="420"></canvas></div>`;
export function mount(root, MP) { /* MP exposes canvas-primitives.js (+ math3d.mjs when 3D is used) and MP.onThemeChange(redraw) */ }
```

## 2. Core Primitives (`canvas-primitives.js`)

| Capability | Helper |
| :--- | :--- |
| **HiDPI Setup & Theme Sync** | `prepHiDPI(canvas, W, H)` *(returns `ctx`)*, `readPalette()` *(keys: `bg`, `bgAlt`, `ink`/`fg`, `sub`, `muted`, `border`, `blue`, `teal`, `orange`, `amber`, `purple`/`plum`)*, `bindMousepadTheme(btnEl, redraw)` |
| **2D Coordinated Plots** | `createPlotFrame(ctx, x, y, w, h, { xDomain, yDomain, originAxes })` → `drawCurve`, `shadeBetween`, `drawVector`, `drawPoint`, `unmap` |
| **3D Orbit & Projection** | `createScene3D(ctx, x, y, w, h, opts)` + `bindOrbitDrag(canvas, state, onChange, { minPitch: -85, maxPitch: 85 })` |
| **Controls & Playback** | `bindControls(specs, onChange)`, `createPlayback({ playBtn, stepBtn, resetBtn, getDuration, onFrame })` |
| **Domain Helpers** | `drawMatrixGrid`, `drawProbabilityBars`, `drawVectorStrip`, `drawPolylineArrow`, `drawOrthogonalArrow`, `drawRoundedBox` |

## 3. Example: Interactive 3D Orbit Explorer

```js
import { prepHiDPI, readPalette, bindMousepadTheme, createScene3D, bindOrbitDrag, bindControls } from '../tools/visual/canvas-primitives.js';

const view = { yaw: 38, pitch: 24 };
const params = { scale: 0.5 };

function redraw() {
  const W = 760, H = 420;
  const ctx = prepHiDPI(canvas, W, H);
  const P = readPalette();
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, W, H);
  const s = createScene3D(ctx, 20, 20, W - 40, H - 40, { yaw: view.yaw, pitch: view.pitch });
  s.axes3D({ len: 1.2, labels: ['x', 'y', 'z'] });
  s.surfaceMesh((x, y) => params.scale * (x * x - y * y), { steps: 16, fill: P.blueFill, stroke: P.blueEdge, opacity: 0.88 });
  s.flush();
}

bindOrbitDrag(canvas, view, redraw);
bindControls([{ el: scaleSlider, key: 'scale', outEl: scaleOut }], (st) => { params.scale = st.scale; redraw(); });
bindMousepadTheme(themeBtn, redraw);
redraw();
```

## 4. Offline Mechanical Requirements

- **Zero external CDNs**: Inline or load only local relative ES modules so the page works via `file:///`.
- **Theme sync**: Default to Light mode (`data-theme="light"`) and sync with the book theme via `bindMousepadTheme()`.
- **Reader controls & initial state**: Render a meaningful initial state on load and provide interactive controls (`<button>`, `<input>`, or `<select>`).
