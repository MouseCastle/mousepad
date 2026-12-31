/**
 * mousepad · Zero-Dependency Interactive HTML Visual Primitives
 *
 * Purpose:
 *   Keep Canvas rendering sharpness, Light/Dark + colorblind-safe (Blue vs Orange)
 *   theme synchronization, Box-anchored orthogonal routing, active-panel animation loops,
 *   and accessible inline term tooltips consistent across all agent platforms.
 *
 * Usage:
 *   Inline or adapt the needed helpers inside a standalone offline HTML document's
 *   <script> block. Do NOT load external CDNs.
 */

import { createCamera3D, isFinitePt3, sampleSurfaceQuads, sortPainterItems } from './math3d.mjs';

export function cssVar(name, fallback) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

export function isDarkTheme() {
  return document.documentElement.getAttribute('data-theme') === 'dark';
}

/**
 * Read semantic colors directly from CSS custom properties so Canvas drawings
 * stay synchronized when toggling Light (default) <-> Dark mode.
 * Default semantic contrast avoids red-green reliance (Blue/Navy vs Orange/Amber + luminance).
 */
export function readPalette() {
  const dark = isDarkTheme();
  const bg = cssVar('--bg', dark ? '#0b1120' : '#f8fafc');
  const elev = cssVar('--bg-elevated', dark ? '#0f172a' : '#f1f5f9');
  const surface = cssVar('--surface', dark ? '#151f33' : '#f1f5f9');
  const border = cssVar('--border-strong', dark ? '#334155' : '#cbd5e1');
  const fg = cssVar('--fg', dark ? '#f1f5f9' : '#0f172a');
  const soft = cssVar('--fg-soft', dark ? '#cbd5e1' : '#334155');
  const muted = cssVar('--muted', cssVar('--fg-muted', dark ? '#94a3b8' : '#64748b'));
  const blue = cssVar('--blue', cssVar('--primary', dark ? '#56b4e9' : '#0b6e99'));
  const teal = cssVar('--teal', cssVar('--c2', dark ? '#34d399' : '#0f766e'));
  const orange = cssVar('--orange', cssVar('--warn', dark ? '#f59e0b' : '#c2590a'));
  const amber = cssVar('--amber', dark ? '#fbbf24' : '#d97706');
  const purple = cssVar('--purple', cssVar('--plum', cssVar('--c4', dark ? '#c4b5fd' : '#5b4b8a')));
  return {
    dark,
    bg,
    bgAlt: elev,
    elev,
    card: cssVar('--card', dark ? '#111827' : '#ffffff'),
    surface,
    border,
    borderStrong: border,
    hair: cssVar('--border', dark ? '#1e293b' : '#e2e8f0'),
    fg,
    ink: fg,
    soft,
    sub: soft,
    fgSoft: soft,
    muted,
    fgMuted: muted,
    navy: cssVar('--navy', dark ? '#7dd3fc' : '#13294b'),
    primary: cssVar('--primary', blue),
    accent: cssVar('--accent', dark ? '#60a5fa' : '#2563eb'),
    ok: cssVar('--ok', blue),
    warn: cssVar('--warn', orange),
    err: cssVar('--err', dark ? '#fb923c' : '#c55a11'),
    c2: cssVar('--c2', teal),
    c4: cssVar('--c4', purple),
    blue,
    teal,
    orange,
    amber,
    purple,
    plum: purple,
    blueFill: dark ? 'rgba(86,180,233,0.16)' : '#edf6fb',
    tealFill: dark ? 'rgba(52,211,153,0.16)' : '#ecf7f5',
    orangeFill: dark ? 'rgba(245,158,11,0.18)' : '#fdf3ea',
    plumFill: dark ? 'rgba(196,181,253,0.16)' : '#f3f1fa',
    grayFill: surface,
    blueEdge: blue,
    tealEdge: teal,
    orangeEdge: orange,
    tintPrimary: dark ? 'rgba(56,189,248,0.16)' : 'rgba(0,114,178,0.10)',
    tintOk: dark ? 'rgba(56,189,248,0.16)' : 'rgba(0,114,178,0.10)',
    tintWarn: dark ? 'rgba(245,158,11,0.18)' : 'rgba(224,123,0,0.12)',
    tintErr: dark ? 'rgba(251,146,60,0.18)' : 'rgba(197,90,17,0.12)',
    tintC4: dark ? 'rgba(192,132,252,0.16)' : 'rgba(124,58,237,0.10)'
  };
}

/**
 * Geometric Box helper for relative coordinate anchoring.
 */
export class Box {
  constructor(x, y, w, h) {
    this.x = x; this.y = y; this.w = w; this.h = h;
  }
  get l() { return this.x; }
  get t() { return this.y; }
  get r() { return this.x + this.w; }
  get b() { return this.y + this.h; }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  pt(side, f = 0.5) {
    if (side === 'l') return [this.l, this.t + this.h * f];
    if (side === 'r') return [this.r, this.t + this.h * f];
    if (side === 't') return [this.l + this.w * f, this.t];
    return [this.l + this.w * f, this.b];
  }
}

/**
 * Prepare a crisp HiDPI 2D canvas using logical coordinates (logicalW x logicalH).
 */
export function prepHiDPI(canvas, logicalW, logicalH) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(logicalW * dpr);
  const targetH = Math.round(logicalH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, logicalW, logicalH);
  return ctx;
}

/**
 * Draw a crisp polyline arrow (solid or dashed).
 */
export function drawPolylineArrow(ctx, pts, color, { lineWidth = 2, dashed = false, head = true } = {}) {
  if (pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  if (dashed) ctx.setLineDash([5, 4]);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();
  if (head) {
    const [xa, ya] = pts[pts.length - 2];
    const [xb, yb] = pts[pts.length - 1];
    const angle = Math.atan2(yb - ya, xb - xa);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(xb, yb);
    ctx.lineTo(xb - 8 * Math.cos(angle - 0.4), yb - 8 * Math.sin(angle - 0.4));
    ctx.lineTo(xb - 8 * Math.cos(angle + 0.4), yb - 8 * Math.sin(angle + 0.4));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawArrow(ctx, x1, y1, x2, y2, color, dashed = false) {
  drawPolylineArrow(ctx, [[x1, y1], [x2, y2]], color, { dashed });
}

/**
 * Draw an orthogonal arrow between two Box instances (via: 'h' | 'v' | null).
 */
export function drawOrthogonalArrow(ctx, boxA, boxB, color, { sa = 'r', sb = 'l', fa = 0.5, fb = 0.5, via = 'h', dashed = false } = {}) {
  const p1 = boxA.pt(sa, fa);
  const p2 = boxB.pt(sb, fb);
  let pts;
  if (!via || Math.abs(p1[0] - p2[0]) < 1 || Math.abs(p1[1] - p2[1]) < 1) {
    pts = [p1, p2];
  } else if (via === 'h') {
    const mx = (p1[0] + p2[0]) / 2;
    pts = [p1, [mx, p1[1]], [mx, p2[1]], p2];
  } else {
    const my = (p1[1] + p2[1]) / 2;
    pts = [p1, [p1[0], my], [p2[0], my], p2];
  }
  drawPolylineArrow(ctx, pts, color, { dashed });
}

/**
 * Draw a rounded box and return its geometric Box instance for chaining.
 */
export function drawRoundedBox(ctx, x, y, w, h, { fill, stroke, radius = 8, lineWidth = 1.3, dashed = false } = {}) {
  ctx.save();
  if (dashed) ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
  ctx.restore();
  return new Box(x, y, w, h);
}

/**
 * Draw a matrix/tile grid with optional active row, column, or single-cell highlight.
 */
export function drawMatrixGrid(ctx, x, y, rows, cols, cell, {
  hlRow = -1, hlCol = -1, hlColor, palette, labels = null
} = {}) {
  const p = palette || readPalette();
  const activeCol = hlColor || p.primary;
  ctx.save();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = x + c * cell;
      const cy = y + r * cell;
      const active =
        (hlRow === r && hlCol === -1) ||
        (hlCol === c && hlRow === -1) ||
        (hlRow === r && hlCol === c);
      ctx.fillStyle = active ? activeCol : p.surface;
      ctx.strokeStyle = active ? p.fg : p.hair;
      ctx.lineWidth = active ? 1.6 : 1;
      ctx.beginPath();
      ctx.roundRect(cx + 2, cy + 2, cell - 4, cell - 4, 4);
      ctx.fill();
      ctx.stroke();
      if (labels && labels[r] && labels[r][c] !== undefined) {
        ctx.fillStyle = active ? '#ffffff' : p.fg;
        ctx.font = '600 10.5px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(labels[r][c]), cx + cell / 2, cy + cell / 2 + 3.5);
        ctx.textAlign = 'left';
      }
    }
  }
  ctx.restore();
}

/**
 * Run a dt-clamped requestAnimationFrame loop that updates/draws ONLY the active view.
 */
export function createActiveLoop(getActiveKey, handlers) {
  let lastTs = 0;
  function tick(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min((ts - lastTs) / 1000, 0.1);
    lastTs = ts;
    const fn = handlers[getActiveKey()];
    if (typeof fn === 'function') fn(dt);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/**
 * Bind Light-default -> Dark toggle button and trigger Canvas redraw callback.
 */
export function bindThemeToggle(buttonEl, onRedraw) {
  if (!buttonEl) return;
  const syncLabel = () => { buttonEl.textContent = isDarkTheme() ? '☀ Light' : '☾ Dark'; };
  syncLabel();
  buttonEl.addEventListener('click', () => {
    document.documentElement.setAttribute('data-theme', isDarkTheme() ? 'light' : 'dark');
    syncLabel();
    if (typeof onRedraw === 'function') onRedraw();
  });
}

/**
 * Sync standalone demo Light/Dark theme with mousepad's shared localStorage('mousepad-theme').
 */
export function bindMousepadTheme(buttonEl, onRedraw, storageKey = 'mousepad-theme') {
  const apply = theme => {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    if (buttonEl) buttonEl.textContent = t === 'dark' ? '☀ Light' : '☾ Dark';
    if (typeof onRedraw === 'function') onRedraw();
  };
  try {
    const saved = window.localStorage.getItem(storageKey);
    if (saved === 'dark' || saved === 'light') apply(saved);
    else if (buttonEl) buttonEl.textContent = isDarkTheme() ? '☀ Light' : '☾ Dark';
  } catch (_) {}
  if (buttonEl) {
    buttonEl.addEventListener('click', () => {
      const next = isDarkTheme() ? 'light' : 'dark';
      try { window.localStorage.setItem(storageKey, next); } catch (_) {}
      apply(next);
    });
  }
  window.addEventListener('storage', e => {
    if (e.key === storageKey && (e.newValue === 'dark' || e.newValue === 'light')) {
      apply(e.newValue);
    }
  });
}

/**
 * Draw horizontal probability / distribution bars (label + clipped rounded track + value bar + numeric readout).
 * items: [{ label, value, color?, highlight? }]
 */
export function drawProbabilityBars(ctx, x, y, w, items, {
  rowH = 24, gap = 8, labelW = 92, valueW = 54, maxVal = 1, palette,
  formatValue = v => `${(v * 100).toFixed(1)}%`
} = {}) {
  const p = palette || readPalette();
  const trackW = Math.max(40, w - labelW - valueW - 14);
  const trackX = x + labelW + 8;
  const denom = maxVal > 0 ? maxVal : 1;
  ctx.save();
  items.forEach((it, idx) => {
    const ry = y + idx * (rowH + gap);
    const val = Math.max(0, Number(it.value || 0));
    const frac = Math.min(1, val / denom);
    const barCol = it.color || (it.highlight ? p.warn : p.primary);

    // Label
    ctx.fillStyle = it.highlight ? p.fg : p.soft;
    ctx.font = `${it.highlight ? '700' : '500'} 12px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(String(it.label ?? ''), x + labelW, ry + rowH * 0.66);

    // Clipped track + value fill
    const trackH = Math.max(10, rowH - 8);
    const trackY = ry + (rowH - trackH) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(trackX, trackY, trackW, trackH, 5);
    ctx.fillStyle = p.surface;
    ctx.fill();
    ctx.clip();
    if (frac > 0) {
      ctx.fillStyle = barCol;
      ctx.fillRect(trackX, trackY, trackW * frac, trackH);
    }
    ctx.restore();

    ctx.strokeStyle = p.hair;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(trackX, trackY, trackW, trackH, 5);
    ctx.stroke();

    // Numeric readout
    ctx.fillStyle = it.highlight ? barCol : p.muted;
    ctx.font = '600 11.5px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(formatValue(val, it), x + w, ry + rowH * 0.66);
  });
  ctx.restore();
  return new Box(x, y, w, Math.max(0, items.length * (rowH + gap) - gap));
}

/**
 * Draw a 1D embedding / feature vector color strip (Blue positive / Orange negative, colorblind-safe).
 */
export function drawVectorStrip(ctx, x, y, w, h, values, {
  min = -1, max = 1, palette, label = '', rx = 4
} = {}) {
  const p = palette || readPalette();
  const n = Math.max(1, (values || []).length);
  const cw = w / n;
  const maxAbs = Math.max(Math.abs(min), Math.abs(max), 1e-6);

  ctx.save();
  if (label) {
    ctx.fillStyle = p.muted;
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(String(label), x, y - 6);
  }
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rx);
  ctx.fillStyle = p.surface;
  ctx.fill();
  ctx.clip();
  for (let i = 0; i < n; i++) {
    const v = Number((values || [])[i] || 0);
    const mag = Math.min(1, Math.abs(v) / maxAbs);
    ctx.fillStyle = v >= 0 ? p.primary : p.err;
    ctx.globalAlpha = 0.12 + mag * 0.82;
    ctx.fillRect(x + i * cw, y, Math.ceil(cw), h);
  }
  ctx.restore();

  ctx.strokeStyle = p.border;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rx);
  ctx.stroke();
  ctx.restore();
  return new Box(x, y, w, h);
}

/**
 * Bind viewport-safe hover/click/focus accessible inline term tooltips.
 */
export function bindTermPopover(popoverEl, termsMap, selector = '.term') {
  if (!popoverEl) return;
  let activeEl = null;

  function show(el) {
    const data = termsMap[el.dataset.term];
    if (!data) return;
    activeEl = el;
    popoverEl.innerHTML =
      `<div class="tp-title">${data.title}</div>` +
      `<div>${data.def}</div>` +
      (data.ctx ? `<div class="tp-ctx">${data.ctx}</div>` : '');
    popoverEl.style.display = 'block';
    const r = el.getBoundingClientRect();
    const pw = popoverEl.offsetWidth;
    const ph = popoverEl.offsetHeight;
    const left = Math.max(12, Math.min(window.innerWidth - pw - 12, r.left + r.width / 2 - pw / 2));
    let top = r.bottom + 8;
    if (top + ph > window.innerHeight - 12) top = r.top - ph - 8;
    popoverEl.style.left = `${left}px`;
    popoverEl.style.top = `${Math.max(12, top)}px`;
  }

  function hide() { popoverEl.style.display = 'none'; activeEl = null; }

  document.querySelectorAll(selector).forEach(el => {
    el.addEventListener('mouseenter', () => show(el));
    el.addEventListener('focus', () => show(el));
    el.addEventListener('click', e => {
      e.stopPropagation();
      if (activeEl === el && popoverEl.style.display === 'block') hide();
      else show(el);
    });
    el.addEventListener('mouseleave', () => {
      setTimeout(() => {
        if (!popoverEl.matches(':hover') && document.activeElement !== el) hide();
      }, 120);
    });
  });

  popoverEl.addEventListener('mouseleave', hide);
  document.addEventListener('click', hide);
  window.addEventListener('scroll', hide, { passive: true });
  return { show, hide };
}

/**
 * Calibrated 2D Cartesian coordinate frame on Canvas matching SvgCanvas.axisFrame semantics.
 * Draws optional dashed grid, ticks, zero-origin axes, and axis labels, and returns
 * `{ plotBox, map, mapX, mapY, unmap, drawCurve, drawVector, drawPoint }` for interactive explorers.
 */
export function createPlotFrame(ctx, x, y, w, h, {
  xDomain = [0, 10], yDomain = [0, 10], xTicks = 5, yTicks = 5,
  xLabel = '', yLabel = '', grid = true, originAxes = 'auto',
  pad = { l: 52, r: 18, t: 16, b: 38 }, palette
} = {}) {
  const p = palette || readPalette();
  const pl = pad.l ?? 52, pr = pad.r ?? 18, pt = pad.t ?? 16, pb = pad.b ?? 38;
  const px = x + pl, py = y + pt;
  const pw = Math.max(40, w - pl - pr);
  const ph = Math.max(40, h - pt - pb);
  const [x0, x1] = xDomain;
  const [y0, y1] = yDomain;

  const mapX = vx => px + ((vx - x0) / ((x1 - x0) || 1)) * pw;
  const mapY = vy => py + ph - ((vy - y0) / ((y1 - y0) || 1)) * ph;
  const map = (vx, vy) => [mapX(vx), mapY(vy)];
  const unmap = (sx, sy) => [
    x0 + ((sx - px) / pw) * (x1 - x0),
    y0 + ((py + ph - sy) / ph) * (y1 - y0)
  ];

  const fmt = v => (Math.abs(v - Math.round(v)) < 1e-6 ? String(Math.round(v)) : String(+v.toFixed(1)));
  const ticksOf = (spec, a, b) => Array.isArray(spec)
    ? spec
    : Array.from({ length: Math.max(2, spec) + 1 }, (_, i) => a + ((b - a) * i) / Math.max(2, spec));

  ctx.save();
  ctx.fillStyle = p.surface;
  ctx.fillRect(px, py, pw, ph);

  ctx.font = '500 11px ui-monospace, monospace';
  for (const tv of ticksOf(xTicks, x0, x1)) {
    const gx = mapX(tv);
    if (grid) {
      ctx.save();
      ctx.strokeStyle = p.hair;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(gx, py); ctx.lineTo(gx, py + ph); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = p.muted;
    ctx.textAlign = 'center';
    ctx.fillText(fmt(tv), gx, py + ph + 15);
  }
  for (const tv of ticksOf(yTicks, y0, y1)) {
    const gy = mapY(tv);
    if (grid) {
      ctx.save();
      ctx.strokeStyle = p.hair;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(px, gy); ctx.lineTo(px + pw, gy); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = p.muted;
    ctx.textAlign = 'right';
    ctx.fillText(fmt(tv), px - 7, gy + 3.5);
  }

  const showOrigin = originAxes === true || (originAxes === 'auto' && ((x0 < 0 && x1 > 0) || (y0 < 0 && y1 > 0)));
  if (showOrigin) {
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 1.2;
    if (x0 < 0 && x1 > 0) {
      const zx = mapX(0);
      ctx.beginPath(); ctx.moveTo(zx, py); ctx.lineTo(zx, py + ph); ctx.stroke();
    }
    if (y0 < 0 && y1 > 0) {
      const zy = mapY(0);
      ctx.beginPath(); ctx.moveTo(px, zy); ctx.lineTo(px + pw, zy); ctx.stroke();
    }
  }

  ctx.strokeStyle = p.soft;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(px, py); ctx.lineTo(px, py + ph); ctx.lineTo(px + pw, py + ph);
  ctx.stroke();

  if (xLabel) {
    ctx.fillStyle = p.soft;
    ctx.font = '600 11.5px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(xLabel, px + pw / 2, py + ph + 32);
  }
  if (yLabel) {
    ctx.save();
    ctx.translate(x + 13, py + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = p.soft;
    ctx.font = '600 11.5px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(yLabel, 0, 0);
    ctx.restore();
  }
  ctx.restore();

  const drawCurve = (pts, { color = p.primary, lineWidth = 2.4, dashed = false, clip = true } = {}) => {
    if (!pts || pts.length < 2) return;
    ctx.save();
    if (clip) { ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip(); }
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    if (dashed) ctx.setLineDash([5, 4]);
    ctx.beginPath();
    pts.forEach(([vx, vy], i) => {
      const [sx, sy] = map(vx, vy);
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
    ctx.restore();
  };

  const drawVector = (xA, yA, xB, yB, { color = p.navy, lineWidth = 2.1, dashed = false, label = '', labelDx = 6, labelDy = -4, labelAlign = 'left' } = {}) => {
    const [sx1, sy1] = map(xA, yA);
    const [sx2, sy2] = map(xB, yB);
    drawPolylineArrow(ctx, [[sx1, sy1], [sx2, sy2]], color, { lineWidth, dashed });
    if (label) {
      ctx.save();
      ctx.fillStyle = color;
      ctx.font = '600 11.5px ui-monospace, monospace';
      ctx.textAlign = labelAlign;
      ctx.fillText(label, sx2 + labelDx, sy2 + labelDy);
      ctx.restore();
    }
  };

  const drawPoint = (vx, vy, { r = 6, color = p.warn, ring = true, label = '' } = {}) => {
    const [sx, sy] = map(vx, vy);
    ctx.save();
    if (ring) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.22;
      ctx.beginPath(); ctx.arc(sx, sy, r + 5, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    if (label) {
      ctx.fillStyle = p.fg;
      ctx.font = '600 11.5px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, sx, sy - r - 8);
    }
    ctx.restore();
  };

  const shadeBetween = (ptsTop, ptsBot, { fill = p.tintPrimary, opacity = 1, clip = true } = {}) => {
    if (!ptsTop || ptsTop.length < 2 || !ptsBot || ptsBot.length < 2) return;
    ctx.save();
    if (clip) { ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip(); }
    ctx.fillStyle = fill;
    ctx.globalAlpha = opacity;
    ctx.beginPath();
    ptsTop.forEach(([vx, vy], i) => {
      const [sx, sy] = map(vx, vy);
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    for (let i = ptsBot.length - 1; i >= 0; i--) {
      const [sx, sy] = map(ptsBot[i][0], ptsBot[i][1]);
      ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  return { plotBox: new Box(px, py, pw, ph), xDomain: [x0, x1], yDomain: [y0, y1], map, mapX, mapY, unmap, drawCurve, shadeBetween, drawVector, drawPoint };
}

/**
 * Declaratively bind parameter inputs (`range`, `number`, `checkbox`, `select`) and optional
 * readout elements into a reactive `state` object. Calls `onChange(state, key)` on user input.
 * specs: `{ key: { el, out?, format?, parse? } }`
 */
export function bindControls(specs, onChange) {
  const state = {};
  const readOne = (key, cfg) => {
    const el = cfg.el;
    if (!el) return;
    const raw = el.type === 'checkbox'
      ? Boolean(el.checked)
      : (cfg.parse ? cfg.parse(el.value) : (el.type === 'range' || el.type === 'number' ? Number(el.value) : el.value));
    state[key] = raw;
    if (cfg.out) {
      cfg.out.textContent = cfg.format ? cfg.format(raw, state) : String(raw);
    }
  };
  const syncAll = () => {
    for (const [k, cfg] of Object.entries(specs || {})) readOne(k, cfg);
    return state;
  };
  for (const [key, cfg] of Object.entries(specs || {})) {
    readOne(key, cfg);
    if (!cfg.el) continue;
    const evt = (cfg.el.type === 'checkbox' || cfg.el.tagName === 'SELECT') ? 'change' : 'input';
    cfg.el.addEventListener(evt, () => {
      readOne(key, cfg);
      if (typeof onChange === 'function') onChange(state, key);
    });
  }
  return {
    state,
    read: syncAll,
    set(key, val) {
      const cfg = specs && specs[key];
      if (!cfg || !cfg.el) return;
      if (cfg.el.type === 'checkbox') cfg.el.checked = Boolean(val);
      else cfg.el.value = String(val);
      readOne(key, cfg);
      if (typeof onChange === 'function') onChange(state, key);
    }
  };
}

/**
 * Lightweight Play / Pause / Step / Reset playback controller for educational animations.
 * Keeps the author in full control of mathematical/explanatory state (`onFrame(t, dt)`).
 */
export function createPlayback({
  playBtn = null, resetBtn = null, stepBtn = null,
  getDuration = () => 1, stepSize = 0.1, loop = false,
  onFrame = null, onStateChange = null
} = {}) {
  let playing = false;
  let t = 0;
  let lastTs = 0;

  const syncPlayLabel = () => {
    if (playBtn) playBtn.textContent = playing ? '⏸ Pause' : '▶ Play';
  };
  const notify = () => {
    syncPlayLabel();
    if (typeof onStateChange === 'function') onStateChange({ playing, t });
  };
  const setTime = nextT => {
    const dur = Math.max(1e-6, Number(getDuration()) || 1);
    t = Math.max(0, Math.min(dur, nextT));
    if (typeof onFrame === 'function') onFrame(t, 0);
    notify();
  };
  const reset = () => { playing = false; setTime(0); };
  const toggle = () => {
    const dur = Math.max(1e-6, Number(getDuration()) || 1);
    if (!playing && t >= dur - 1e-6) t = 0;
    playing = !playing;
    lastTs = 0;
    notify();
  };
  const step = () => {
    playing = false;
    const dur = Math.max(1e-6, Number(getDuration()) || 1);
    setTime(t + stepSize >= dur ? dur : t + stepSize);
  };

  if (playBtn) playBtn.addEventListener('click', toggle);
  if (resetBtn) resetBtn.addEventListener('click', reset);
  if (stepBtn) stepBtn.addEventListener('click', step);
  syncPlayLabel();

  function tick(ts) {
    if (playing) {
      if (!lastTs) lastTs = ts;
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;
      const dur = Math.max(1e-6, Number(getDuration()) || 1);
      t += dt;
      if (t >= dur) {
        if (loop) { t = 0; }
        else { t = dur; playing = false; notify(); }
      }
      if (typeof onFrame === 'function') onFrame(t, dt);
    } else {
      lastTs = 0;
    }
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
  }
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);

  return {
    get t() { return t; },
    get playing() { return playing; },
    play() { if (!playing) toggle(); },
    pause() { if (playing) toggle(); },
    toggle,
    step,
    reset,
    setTime
  };
}

const FALLBACK_3D_PALETTE = {
  bg: '#FFFFFF',
  ink: '#1E293B',
  sub: '#64748B',
  slate: '#475569',
  blue: '#2563EB',
  blueFill: '#EFF6FF',
  blueEdge: '#60A5FA',
  orange: '#D97706'
};

/**
 * Zero-dependency pure-math 3D Canvas 2D scene synced with readPalette().
 * Supports project, axes3D, wireframe, polygon3D, surfaceMesh, vector3D, point3D, and Painter-sorted flush().
 */
export function createScene3D(ctx, x, y, w, h, {
  projection = 'perspective',
  yaw = 38,
  pitch = 24,
  distance = 5.5,
  fov = 45,
  bounds = [-1, 1],
  clip = true,
  lightDir = [0.45, 0.75, 0.5]
} = {}) {
  const P = (typeof document !== 'undefined' && typeof getComputedStyle === 'function')
    ? readPalette()
    : FALLBACK_3D_PALETTE;
  const cam = createCamera3D(x, y, w, h, { projection, yaw, pitch, distance, fov, bounds, lightDir });
  const items = [];
  const labels = [];

  const project = (px, py, pz) => cam.project(px, py, pz);

  const addLine = (a3, b3, { color = P.slate, w: sw = 1.4, dash = false, opacity = 1, arrow = false } = {}) => {
    if (!isFinitePt3(a3) || !isFinitePt3(b3)) return;
    const p1 = project(a3[0], a3[1], a3[2]);
    const p2 = project(b3[0], b3[1], b3[2]);
    if (!p1 || !p2) return;
    items.push({ kind: 'line', depth: (p1.depth + p2.depth) / 2, p1, p2, color, sw, dash, opacity, arrow });
  };

  const polygon3D = (pts3D, {
    fill = P.blueFill,
    stroke = P.blueEdge,
    strokeW = 0.9,
    opacity = 0.9,
    shade = true
  } = {}) => {
    if (!Array.isArray(pts3D) || pts3D.length < 3) return;
    const proj = [];
    let depthSum = 0;
    for (const pt of pts3D) {
      if (!isFinitePt3(pt)) return;
      const p = project(pt[0], pt[1], pt[2]);
      if (!p) return;
      proj.push(p);
      depthSum += p.depth;
    }
    const tint = shade ? cam.computeShadeTint(pts3D) : null;
    items.push({
      kind: 'poly',
      depth: depthSum / proj.length,
      proj, fill, stroke, strokeW,
      opacity: Number.isFinite(Number(opacity)) ? Number(opacity) : 0.9,
      tint
    });
  };

  const wireframe = (vertices, edges, { color = P.slate, w: sw = 1.3, dash = false, opacity = 0.9 } = {}) => {
    if (!Array.isArray(vertices) || !Array.isArray(edges)) return;
    for (const edge of edges) {
      if (!Array.isArray(edge) || edge.length < 2) continue;
      addLine(vertices[edge[0]], vertices[edge[1]], { color, w: sw, dash, opacity });
    }
  };

  const axes3D = ({ len = 1.2, labels: axLabels = ['x', 'y', 'z'], origin = [0, 0, 0], color = P.sub } = {}) => {
    const L = Number.isFinite(Number(len)) ? Number(len) : 1.2;
    const o = isFinitePt3(origin) ? origin : [0, 0, 0];
    const tips = [
      [o[0] + L, o[1], o[2]],
      [o[0], o[1] + L, o[2]],
      [o[0], o[1], o[2] + L]
    ];
    tips.forEach((tip, idx) => {
      addLine(o, tip, { color, w: 1.4, arrow: true, opacity: 0.95 });
      const lbl = axLabels && axLabels[idx];
      if (lbl) {
        const lp = project(tip[0] * 1.08, tip[1] * 1.08, tip[2] * 1.08);
        if (lp) labels.push({ x: lp.sx + 5, y: lp.sy, text: lbl, color });
      }
    });
  };

  const surfaceMesh = (fn, {
    xDomain = [-1, 1],
    yDomain = [-1, 1],
    steps = 16,
    fill = P.blueFill,
    stroke = P.blueEdge,
    strokeW = 0.75,
    opacity = 0.88,
    shade = true,
    wireframe: showWire = true
  } = {}) => {
    const quads = sampleSurfaceQuads(fn, { xDomain, yDomain, steps });
    for (const quad of quads) {
      polygon3D(quad, {
        fill,
        stroke: showWire ? stroke : null,
        strokeW: showWire ? strokeW : 0,
        opacity,
        shade
      });
    }
  };

  const vector3D = (from, to, { color = P.orange, w: sw = 2.0, label = null, labelDx = null, labelDy = null, halo = true } = {}) => {
    if (!isFinitePt3(from) || !isFinitePt3(to)) return;
    addLine(from, to, { color, w: sw, arrow: true, opacity: 1 });
    if (label) {
      const p1 = project(from[0], from[1], from[2]);
      const p2 = project(to[0], to[1], to[2]);
      if (p2) {
        let dx = labelDx, dy = labelDy, align = 'left';
        if (dx === null || dy === null) {
          const vx = p1 ? (p2.sx - p1.sx) : 1;
          const vy = p1 ? (p2.sy - p1.sy) : -0.4;
          const L = Math.hypot(vx, vy);
          const ux = L > 1e-3 ? vx / L : 1;
          const uy = L > 1e-3 ? vy / L : -0.4;
          const pad = 10;
          if (dx === null) dx = ux * pad;
          if (dy === null) dy = uy * pad;
          align = ux < -0.25 ? 'right' : (ux > 0.25 ? 'left' : 'center');
        } else {
          align = dx < -2 ? 'right' : (dx > 2 ? 'left' : 'center');
        }
        labels.push({ x: p2.sx + dx, y: p2.sy + dy, text: label, color, align, halo: halo !== false });
      }
    }
  };

  const point3D = (pt, { r = 4, fill = P.orange, stroke = P.bg, label = null, labelDx = null, labelDy = null, halo = true } = {}) => {
    if (!isFinitePt3(pt)) return;
    const p = project(pt[0], pt[1], pt[2]);
    if (!p) return;
    items.push({ kind: 'point', depth: p.depth - 0.01, p, r, fill, stroke });
    if (label) {
      const dx = labelDx !== null ? labelDx : (r + 5);
      const dy = labelDy !== null ? labelDy : -4;
      const align = dx < -2 ? 'right' : (dx > 2 ? 'left' : 'center');
      labels.push({ x: p.sx + dx, y: p.sy + dy, text: label, color: fill, align, halo: halo !== false });
    }
  };

  const flush = () => {
    if (!ctx) {
      items.length = 0;
      labels.length = 0;
      return new Box(x, y, w, h);
    }
    const sorted = sortPainterItems(items);
    ctx.save();
    if (clip) {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
    }
    for (const it of sorted) {
      if (it.kind === 'poly') {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(it.proj[0].sx, it.proj[0].sy);
        for (let k = 1; k < it.proj.length; k++) ctx.lineTo(it.proj[k].sx, it.proj[k].sy);
        ctx.closePath();
        ctx.globalAlpha = it.opacity;
        ctx.fillStyle = it.fill;
        ctx.fill();
        if (it.tint) {
          ctx.globalAlpha = Math.min(0.45, it.tint.alpha * it.opacity);
          ctx.fillStyle = it.tint.color;
          ctx.fill();
        }
        if (it.stroke && it.stroke !== 'none' && it.strokeW > 0) {
          ctx.globalAlpha = Math.min(1, it.opacity + 0.1);
          ctx.strokeStyle = it.stroke;
          ctx.lineWidth = it.strokeW;
          ctx.lineJoin = 'round';
          ctx.stroke();
        }
        ctx.restore();
      } else if (it.kind === 'line') {
        ctx.save();
        ctx.globalAlpha = it.opacity;
        if (it.arrow) {
          drawPolylineArrow(ctx, [[it.p1.sx, it.p1.sy], [it.p2.sx, it.p2.sy]], it.color, {
            lineWidth: it.sw,
            dashed: Boolean(it.dash),
            head: true
          });
        } else {
          ctx.strokeStyle = it.color;
          ctx.lineWidth = it.sw;
          ctx.lineCap = 'round';
          ctx.setLineDash(it.dash ? [4, 3] : []);
          ctx.beginPath();
          ctx.moveTo(it.p1.sx, it.p1.sy);
          ctx.lineTo(it.p2.sx, it.p2.sy);
          ctx.stroke();
        }
        ctx.restore();
      } else if (it.kind === 'point') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(it.p.sx, it.p.sy, it.r, 0, Math.PI * 2);
        ctx.fillStyle = it.fill;
        ctx.fill();
        ctx.strokeStyle = it.stroke;
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.save();
    ctx.font = '700 11.5px Pretendard, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    for (const lb of labels) {
      ctx.textAlign = lb.align || 'left';
      if (lb.halo !== false && typeof ctx.strokeText === 'function') {
        ctx.strokeStyle = P.bg;
        ctx.lineWidth = 3.5;
        ctx.lineJoin = 'round';
        ctx.strokeText(lb.text, lb.x, lb.y);
      }
      ctx.fillStyle = lb.color;
      ctx.fillText(lb.text, lb.x, lb.y);
    }
    ctx.restore();
    ctx.restore();
    items.length = 0;
    labels.length = 0;
    return new Box(x, y, w, h);
  };

  return { project, axes3D, wireframe, polygon3D, surfaceMesh, vector3D, point3D, flush };
}

/**
 * Bind pointer/mouse/touch drag orbit rotation for a 3D canvas view state `{ yaw, pitch }`.
 * Supports smooth pitch clamping and double-click reset to initial view.
 */
export function bindOrbitDrag(canvas, state, onChange, {
  sensitivity = 0.45,
  minPitch = -85,
  maxPitch = 85
} = {}) {
  const initYaw = Number.isFinite(Number(state?.yaw)) ? Number(state.yaw) : 38;
  const initPitch = Number.isFinite(Number(state?.pitch)) ? Number(state.pitch) : 24;
  if (state) {
    state.yaw = initYaw;
    state.pitch = initPitch;
  }
  if (!canvas || typeof canvas.addEventListener !== 'function') {
    return {
      reset() {
        if (state) { state.yaw = initYaw; state.pitch = initPitch; }
        if (typeof onChange === 'function') onChange(state);
      },
      destroy() {}
    };
  }

  if (canvas.style) {
    canvas.style.touchAction = 'none';
    if (!canvas.style.cursor) canvas.style.cursor = 'grab';
  }

  let dragging = false;
  let activePointerId = null;
  let lastX = 0;
  let lastY = 0;

  const clampPitch = v => Math.max(minPitch, Math.min(maxPitch, v));

  const startDrag = (cx, cy, pid = null) => {
    dragging = true;
    activePointerId = pid;
    lastX = cx;
    lastY = cy;
    if (canvas.style) canvas.style.cursor = 'grabbing';
  };

  const moveDrag = (cx, cy) => {
    if (!dragging || !state) return;
    const dx = cx - lastX;
    const dy = cy - lastY;
    lastX = cx;
    lastY = cy;
    state.yaw = (Number(state.yaw) || 0) + dx * sensitivity;
    state.pitch = clampPitch((Number(state.pitch) || 0) + dy * sensitivity);
    if (typeof onChange === 'function') onChange(state);
  };

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    activePointerId = null;
    if (canvas.style) canvas.style.cursor = 'grab';
  };

  const onPointerDown = (e) => {
    if (e.isPrimary === false) return;
    startDrag(e.clientX, e.clientY, e.pointerId ?? null);
    if (typeof canvas.setPointerCapture === 'function' && e.pointerId != null) {
      try { canvas.setPointerCapture(e.pointerId); } catch {}
    }
  };
  const onPointerMove = (e) => {
    if (!dragging) return;
    if (activePointerId != null && e.pointerId != null && e.pointerId !== activePointerId) return;
    moveDrag(e.clientX, e.clientY);
  };
  const onPointerUp = (e) => {
    if (activePointerId != null && e.pointerId != null && e.pointerId !== activePointerId) return;
    endDrag();
  };
  const onDblClick = () => reset();

  const reset = () => {
    if (state) {
      state.yaw = initYaw;
      state.pitch = initPitch;
    }
    if (typeof onChange === 'function') onChange(state);
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('dblclick', onDblClick);

  return {
    reset,
    destroy() {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('dblclick', onDblClick);
    }
  };
}

const CANVAS_MATH_SYMBOLS = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', omicron: 'ο', pi: 'π', rho: 'ρ', varrho: 'ϱ',
  sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Alpha: 'Α', Beta: 'Β', Gamma: 'Γ', Delta: 'Δ', Epsilon: 'Ε', Zeta: 'Ζ', Eta: 'Η', Theta: 'Θ',
  Iota: 'Ι', Kappa: 'Κ', Lambda: 'Λ', Mu: 'Μ', Nu: 'Ν', Xi: 'Ξ', Omicron: 'Ο', Pi: 'Π',
  Rho: 'Ρ', Sigma: 'Σ', Tau: 'Τ', Upsilon: 'Υ', Phi: 'Φ', Chi: 'Χ', Psi: 'Ψ', Omega: 'Ω',
  ell: 'ℓ', top: 'ᵀ', bot: '⊥', infty: '∞',
  in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', supset: '⊃', cup: '∪', cap: '∩',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', ll: '≪', gg: '≫', ne: '≠', neq: '≠',
  approx: '≈', equiv: '≡', sim: '∼', propto: '∝',
  cdot: '·', times: '×', pm: '±', mp: '∓', odot: '⊙', oplus: '⊕', otimes: '⊗',
  leftarrow: '←', rightarrow: '→', to: '→', Rightarrow: '⇒', implies: '⇒',
  Leftarrow: '⇐', leftrightarrow: '↔', iff: '⇔', mapsto: '↦',
  partial: '∂', nabla: '∇', forall: '∀', exists: '∃', neg: '¬',
  mid: '∣', nmid: '∤', vert: '|', Vert: '‖', parallel: '∥', perp: '⊥',
  land: '∧', wedge: '∧', lor: '∨', vee: '∨',
  langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉',
  setminus: '∖', emptyset: '∅', varnothing: '∅', deg: '°', angle: '∠', triangle: '△', dagger: '†',
  dots: '…', ldots: '…', cdots: '⋯', sum: '∑', prod: '∏', int: '∫',
  star: '⋆', circ: '∘', bullet: '•', prime: '′'
};

const CANVAS_MATH_BB = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', E: '𝔼', P: 'ℙ', F: '𝔽' };
const CANVAS_MATH_ACCENTS = {
  tilde: '\u0303', widetilde: '\u0303',
  hat: '\u0302', widehat: '\u0302',
  bar: '\u0304', overline: '\u0304',
  vec: '\u20D7', dot: '\u0307', ddot: '\u0308'
};
const CANVAS_SUB_MAP = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
  a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ'
};
const CANVAS_SUP_MAP = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', i: 'ⁱ', n: 'ⁿ', T: 'ᵀ'
};

function _readCanvasMathGroup(src, start) {
  let i = start;
  while (i < src.length && /\s/.test(src[i])) i++;
  if (i >= src.length) return { content: '', next: i };
  if (src[i] === '{') {
    let depth = 1;
    let j = i + 1;
    while (j < src.length && depth > 0) {
      if (src[j] === '\\' && j + 1 < src.length) { j += 2; continue; }
      if (src[j] === '{') depth++;
      else if (src[j] === '}') depth--;
      j++;
    }
    return { content: src.slice(i + 1, j - 1), next: j };
  }
  if (src[i] === '\\') {
    let j = i + 1;
    if (j < src.length && /[A-Za-z]/.test(src[j])) {
      while (j < src.length && /[A-Za-z]/.test(src[j])) j++;
    } else if (j < src.length) {
      j++;
    }
    return { content: src.slice(i, j), next: j };
  }
  return { content: src[i], next: i + 1 };
}

function _parseCanvasMathRuns(expr, baseBold = false, script = null) {
  const runs = [];
  const push = (text, opts = {}) => {
    if (!text) return;
    const r = {
      text,
      bold: opts.bold ?? baseBold,
      script: opts.script !== undefined ? opts.script : script
    };
    const prev = runs[runs.length - 1];
    if (prev && prev.bold === r.bold && prev.script === r.script) prev.text += r.text;
    else runs.push(r);
  };
  let i = 0;
  const src = String(expr || '');
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      let j = i + 1;
      let cmd = '';
      if (j < src.length && /[A-Za-z]/.test(src[j])) {
        while (j < src.length && /[A-Za-z]/.test(src[j])) j++;
        cmd = src.slice(i + 1, j);
      } else if (j < src.length) {
        cmd = src[j];
        j++;
      }
      i = j;
      if (cmd === ',' || cmd === ';' || cmd === ':' || cmd === ' ') { push(' '); continue; }
      if (cmd === 'quad') { push('  '); continue; }
      if (cmd === 'qquad') { push('    '); continue; }
      if (cmd === '!' || cmd === 'left' || cmd === 'right' || cmd === 'big' || cmd === 'Big') continue;
      if (cmd === '|') { push('‖'); continue; }
      if (cmd === '{' || cmd === '}' || cmd === '%' || cmd === '_' || cmd === '&' || cmd === '$') { push(cmd); continue; }
      if (CANVAS_MATH_ACCENTS[cmd]) {
        const g = _readCanvasMathGroup(src, i);
        i = g.next;
        const plain = _parseCanvasMathRuns(g.content, baseBold, script).map(r => r.text).join('');
        push(plain ? plain[0] + CANVAS_MATH_ACCENTS[cmd] + plain.slice(1) : '');
        continue;
      }
      if (cmd === 'mathbf' || cmd === 'boldsymbol' || cmd === 'bm') {
        const g = _readCanvasMathGroup(src, i);
        i = g.next;
        for (const r of _parseCanvasMathRuns(g.content, true, script)) push(r.text, r);
        continue;
      }
      if (cmd === 'text' || cmd === 'mathrm' || cmd === 'operatorname') {
        const g = _readCanvasMathGroup(src, i);
        i = g.next;
        push(g.content, { bold: baseBold, script });
        continue;
      }
      if (cmd === 'mathbb') {
        const g = _readCanvasMathGroup(src, i);
        i = g.next;
        push(g.content.split('').map(c => CANVAS_MATH_BB[c] || c).join(''));
        continue;
      }
      if (cmd === 'sqrt') {
        const g = _readCanvasMathGroup(src, i);
        i = g.next;
        const inner = _parseCanvasMathRuns(g.content, baseBold, script);
        const plain = inner.map(r => r.text).join('');
        if (plain.length <= 1) push(`√${plain}`);
        else { push('√('); for (const r of inner) push(r.text, r); push(')'); }
        continue;
      }
      if (cmd === 'frac') {
        const num = _readCanvasMathGroup(src, i);
        const den = _readCanvasMathGroup(src, num.next);
        i = den.next;
        for (const r of _parseCanvasMathRuns(num.content, baseBold, script)) push(r.text, r);
        push('/');
        for (const r of _parseCanvasMathRuns(den.content, baseBold, script)) push(r.text, r);
        continue;
      }
      if (CANVAS_MATH_SYMBOLS[cmd] !== undefined) { push(CANVAS_MATH_SYMBOLS[cmd]); continue; }
      push(cmd);
      continue;
    }
    if (ch === '_' || ch === '^') {
      const kind = ch === '_' ? 'sub' : 'sup';
      const g = _readCanvasMathGroup(src, i + 1);
      i = g.next;
      for (const r of _parseCanvasMathRuns(g.content, baseBold, kind)) push(r.text, { ...r, script: kind });
      continue;
    }
    if (ch === '{' || ch === '}') { i++; continue; }
    if (ch === '\'') { push('′'); i++; continue; }
    if (ch === '-') { push('−'); i++; continue; }
    push(ch);
    i++;
  }
  return runs;
}

/**
 * Convert inline `$...$` TeX math inside a string into clean Unicode text (for Canvas labels/KPIs).
 */
export function formatMathUnicode(str) {
  const src = String(str ?? '');
  const re = /(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)(?<!\\)\$/g;
  const converted = src.replace(re, (_, expr) => {
    const runs = _parseCanvasMathRuns(expr, false, null);
    return runs.map(r => {
      if (r.script === 'sub') return r.text.split('').map(c => CANVAS_SUB_MAP[c] || c).join('');
      if (r.script === 'sup') return r.text.split('').map(c => CANVAS_SUP_MAP[c] || c).join('');
      return r.text;
    }).join('');
  });
  return converted.replace(/\\\$/g, '$');
}

/**
 * Draw text containing inline `$...$` math on a Canvas 2D context with crisp sub/sup sizing and alignment.
 */
export function drawMathText(ctx, text, x, y, {
  size = 12,
  color = null,
  bold = false,
  align = 'left',
  family = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans KR", sans-serif',
  halo = false,
  haloColor = null
} = {}) {
  const src = String(text ?? '');
  const re = /(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)(?<!\\)\$/g;
  const runs = [];
  let pos = 0;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (m.index > pos) runs.push({ text: src.slice(pos, m.index).replace(/\\\$/g, '$'), bold, script: null });
    runs.push(..._parseCanvasMathRuns(m[1], bold, null));
    pos = m.index + m[0].length;
  }
  if (pos < src.length) runs.push({ text: src.slice(pos).replace(/\\\$/g, '$'), bold, script: null });
  if (!runs.length) return;

  const fontFor = r => {
    const sz = r.script ? Math.max(8, Math.round(size * 0.74 * 10) / 10) : size;
    const wt = r.bold ? '700' : '500';
    return `${wt} ${sz}px ${family}`;
  };

  ctx.save();
  let totalW = 0;
  const widths = runs.map(r => {
    ctx.font = fontFor(r);
    const w = ctx.measureText(r.text).width;
    totalW += w;
    return w;
  });

  let curX = align === 'center' ? x - totalW / 2 : (align === 'right' || align === 'end' ? x - totalW : x);
  ctx.textAlign = 'left';
  if (color) ctx.fillStyle = color;

  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    ctx.font = fontFor(r);
    const dy = r.script === 'sub' ? size * 0.25 : (r.script === 'sup' ? -size * 0.34 : 0);
    if (halo) {
      ctx.strokeStyle = haloColor || (typeof readPalette === 'function' ? readPalette().bg : '#ffffff');
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.strokeText(r.text, curX, y + dy);
    }
    ctx.fillText(r.text, curX, y + dy);
    curX += widths[i];
  }
  ctx.restore();
}



