# Visualization & Interactive UX Rules

> Scope: Explanatory SVGs, architecture/concept diagrams, interactive `<canvas>` simulations, standalone HTML visual reports  
> Tools: [`tools/visual/svg-primitives.mjs`](../../tools/visual/svg-primitives.mjs) (SVG + layout linter) · [`tools/visual/canvas-primitives.js`](../../tools/visual/canvas-primitives.js) (HiDPI Canvas) · [`tools/render/md-to-html.mjs`](../../tools/render/md-to-html.mjs) (MD → HTML)  
> Template: [`templates/visualization.md`](../../templates/visualization.md)

## 1. Explanatory Appeal First (Earn Your Visual)

- **4-Line Visual Contract *(draft before writing any SVG or `<canvas>` code)***:
  1. **Core causal claim (1 sentence)**: the single insight the reader should grasp within 3 seconds.
  2. **Step state transitions (`Step k -> k+1`)**: exact `input -> operation -> output` delta per step (if two adjacent steps lack a clear visual delta, redesign the steps).
  3. **Visual encoding map**: which numbers/relations are encoded via geometry, thickness, intensity, or path travel rather than text.
  4. **Blind test**: if bottom captions are hidden, does the dataflow still read from the visuals and motion alone?
- **Shape-Carries-Meaning (no empty text-in-boxes)**: Never draw identical empty boxes holding only a word—if removing borders leaves a plain table or bullet list with equal clarity, do not draw the diagram. Use rectangles **when their geometry encodes information** (tensor dimensions, matrix cells, proportional cost bars, or architectural stage boundaries) instead of forcing every diagram into ovals.
- **Match primitives to diagram archetype** (prevent oval/box misuse):
  - **2D Coordinates / Roofline / Trade-off / Scaling**: `axisFrame` (linear or `logX`/`logY` with `map(vx, vy)`) + `scatterZone` + `dataPoint` + `smoothCurve`
  - **Compute Graphs / ML & System Pipelines** (Transformer, compiler, thread pipelines): `stageFrame` + `tensorSlab` + `tensorGrid` + `projectionRibbon` + `opNode` + `curvedFlow` + `flowWave` *(do **not** wrap architecture layers in `scatterZone` ovals; use `flowWave` for causal Fork/Join cycles and reserve `flowPulse` solely for simple causal-free single loops)*
  - **Timelines / Concurrency / Latency Overlap** (Nsight/Perfetto style): `timelineTrack` + `braceSpan` + `hatchFill` (for stalls/idle bubbles)
  - **Hardware / Memory / Packet Layouts** (caches, AoS/SoA, coalescing sectors, KV blocks): `memoryStrip` + `isoBlock` + `propBar` + `tensorGrid` + `braceSpan`
  - **Hierarchies / AST / Call Graphs / Module Trees**: `treeDiagram` (`td` or `lr` auto-layout + critical-path highlight)
  - **Live Inline SVG Interaction**: Wrap sequential stages in `focusGroup(id, { step, tip, ref?, highlight? }, fn)` so rendered HTML automatically gets `[All] [1] [2] ...` step filters, hover tips, and direct clickable `#ref-*` source viewing (`data-ref` validated by `--strict`) while remaining 100% static-safe as a standalone `.svg`.
- **Encode with ≥2 visual channels**: Convey meaning via position, dimension/thickness, matrix intensity/masking, bubble radius, curve slope, structural mini-glyphs (`glyph`), and unboxed callouts (`calloutNote`).
- **1 figure = 1 decisive point**: Keep elements and text lines restrained with generous whitespace; never cram an entire repo directory list into one diagram.
- **Watch point above**: Place a 1–2 sentence `> **관전 포인트**: ...` *(or `> **Watch Point**: ...`)* callout directly *above* every diagram or interactive stage.
- **Match archetype to insight**: Pick from `V1–V6` in [`rules/patterns/core.md`](../patterns/core.md) instead of repeating Before/After boxes. Write self-contained labels without cryptic abbreviations.

## 2. Color & Accessibility

- **Theme-synced 4-role mineral palette**: Match perceptual luminance across roles—Primary Blue (`#0B6E99`), Structural Teal (`#0F766E`), Deep-Dive Plum (`#5B4B8A`), Caution/Constraint Amber-Orange (`#C2590A`), Navy anchor (`#13294B`). `svg-primitives.mjs` emits CSS variables with light-mode Hex fallbacks (`var(--bg, #FFFFFF)`, etc.) so inline SVGs sync with HTML Dark mode while standalone `.svg` files stay white-base.
- **Red-green colorblind safe**: Never separate meaning by green vs red alone. Contrast Blue/Teal vs Orange/Amber + luminance difference, and always pair color with text labels, numbers, or solid/dashed patterns.

## 3. Static SVG vs Dynamic `<canvas>` Selection

| Criterion | Static SVG (`svg-primitives.mjs`) | Dynamic `<canvas>` (`canvas-primitives.js`) |
| :--- | :--- | :--- |
| **Core insight** | Fixed structure, geometry, 2-axis positioning, curves, pipeline topology | Time-axis state accumulation (queues, memory, convergence), What-If parameter sliders, real-time race |
| **Output role** | Embedded `./figs/*.svg` in `.md` / `.html`, Git diff, PDF print | Standalone interactive HTML or hybrid `demos/<topic>.html` |

## 4. Technical & Layout Quality Standards

- **Zero external CDNs**: Every generated HTML/SVG must run 100% offline via `file:///`.
- **Standalone HTML UX** (for custom `<canvas>` sims):
  - Default **Light mode (`data-theme="light"`) + Dark mode toggle** syncing Canvas colors via `readPalette()`.
  - Avoid Box-in-Box nesting; place controls cleanly inside the primary stage anchor.
  - Provide reader-driven motion controls: `◀ Prev` / `Next ▶`, step slider/selector, and `Play / Pause` via `prepHiDPI()` and `createActiveLoop()`, and sync Light/Dark persistence via `bindMousepadTheme()`.
  - **Ban decorative fake animations**: Never sweep translucent scan rectangles across text or pulse elements without data meaning, and never scatter independent `flowPulse()` calls across multi-stage edges (their phases drift and break causal reading). Every animation must bind directly to a real state or causal step: matrix cell weight interpolation, probability bar convergence, clipped progress tracks, or a single DAG-scheduled `flowWave()` cycle (with Fork `after`, Join `join`, and arrival `ping` rings; reserve `flowPulse()` strictly for causal-free single loops).
- **SVG Geometry & Mandatory Lint (`warnings === 0`)**:
  - Use dense proportional `viewBox` (`760–960px` wide) and orthogonal or `curvedFlow` routing anchored to `Box.pt()`.
  - Always inspect `c.render().warnings` and fix every warning before delivery: minimum readable font (`>= 11px`), exact centered text inside shapes, zero box/ellipse border crossing, zero `arrow`/`line`/`polyline`/`curvedFlow`/`leader`-vs-text intersection, `>= 12px` clearance between shapes/ribbons/arrows, zero out-of-bounds or overlapping text, and `flowWave()` instead of `>= 3` independent `flowPulse()` calls.
- **Visual Render-Inspect Gate *(mandatory when a browser or screenshot tool is available)***:
  - Render and visually inspect at least **3 live captures** before delivery: default SVG view, `<canvas>` initial + mid/final step states, and Dark Mode.
  - **Fail-Fast Rubric** *(any single hit blocks delivery — fix and re-capture)*:
    - **Disconnected Panels**: inter-panel calculation causality collapsed into a bare arrow with no visible value/flow link.
    - **Dead Step**: stepping forward changes only a text caption without a distinct visual computation delta.
    - **Decorative Noise**: animations or shapes unbound to actual data state or Fork/Join causality.
