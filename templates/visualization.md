# Visualization & Interactive Explorer Reference Skeleton

Use `tools/visual/svg-primitives.mjs` for static explanatory SVGs (`./figs/*.svg`) and `tools/visual/canvas-primitives.js` for standalone interactive `<canvas>` explorers (`demos/<topic>.html`). The author chooses the simplest composition that fits the explanation—a single static diagram, a single slider paired with a plot, or multiple coordinated views are all equally valid.

## Mechanical Requirements
- **Offline execution (`file:///`)**: Do not load external CDNs (`<script src="http...">`, `<link href="http...">`, `@import url(...)`). Because browsers block local ES module imports over `file:///`, inline `canvas-primitives.js` cleanly inside `<script>` when generating `demos/<topic>.html`:
  ```js
  const runtime = fs.readFileSync('tools/visual/canvas-primitives.js', 'utf8').replace(/^export\s+/gm, '');
  ```
- **Theme & interactive initialization (standalone `<canvas>` HTML)**: Sync Light/Dark theme state via `bindMousepadTheme()` (or `data-theme` / `mousepad-theme`), initialize HiDPI rendering via `prepHiDPI()`, and include functional interactive controls (`<input>`, `<button>`, or `<select>`) when embedding an interactive `<canvas>`.
- **Valid references & SVG layout lint**: Verify all relative links/assets resolve and inspect `c.render().warnings` (`warnings.length === 0`) before embedding static SVGs.

## Recommended Practices
- Keep labels readable, spacing uncluttered, and visual relationships legible on their own.
- Use colorblind-safe luminance contrast (Blue/Teal/Plum vs Orange/Amber) paired with labels or dash/shape cues rather than green vs red alone.
- Encode relationships across multiple visual channels (position, slope, area, vector length/direction, alignment) when doing so improves clarity over plain text-in-boxes.
- Visually inspect rendered SVG/HTML/Canvas output (including Dark Mode) whenever a browser or screenshot tool is available.

## Optional Composition Patterns
Mix and omit freely according to the subject:
- **Orientation cue**: A short `> **Watch Point**:` *(or `> **관전 포인트**:`)* callout above a figure or interactive stage.
- **Interactive controls**: Parameter sliders or selectors (`bindControls()`), or playback/step controls (`createPlayback()` — `Play / Pause`, `Step`, `Reset`, `◀ Prev` / `Next ▶`).
- **Coordinated layouts**: Single-stage focus, side-by-side / vertically stacked plots (`layoutRow()`, `layoutCol()`, `linkValue()`, `linkZoom()`, or multiple `createPlotFrame()` panels on one HiDPI canvas).
- **Navigation & summary**: A return link (`../overview.html`) when linked from a multi-chapter book, or a compact color-keyed takeaway strip beneath an interactive stage.
