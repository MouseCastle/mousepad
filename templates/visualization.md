# Interactive Visualization / Diagram Checklist Skeleton

Use `tools/visual/svg-primitives.mjs` for static explanatory SVGs (`./figs/*.svg`) and `tools/visual/canvas-primitives.js` for standalone dynamic `<canvas>` simulators (`demos/<topic>.html`).

## Required Structure (Standalone `<canvas>` HTML)
1. **Header**: Direct subject title + Light/Dark theme toggle + return link (`../overview.html` if hybrid).
2. **Watch Point (`above` the stage)**: 1–2 concise sentences explaining what change/contrast to observe.
3. **Single Primary Stage Anchor** (no Box-in-Box nesting):
   - Scenario / parameter selector bar
   - HiDPI `<canvas>` synced to CSS theme variables via `readPalette()` & `prepHiDPI()`
   - Reader-driven controls: `◀ Prev`, `Play / Pause`, `Next ▶`, and step/parameter slider
4. **Compact Takeaway Strip**: 2–3 color-keyed takeaways (Blue/Teal vs Orange, never green vs red alone).

## Required Verification (Static SVG)
- Encode ≥2 visual channels (avoid bordered text-in-boxes).
- Inspect `c.render().warnings` and resolve every warning (`warnings.length === 0`) before embedding.
