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
  return {
    dark,
    bg: cssVar('--bg', dark ? '#0b1120' : '#f8fafc'),
    elev: cssVar('--bg-elevated', dark ? '#0f172a' : '#f1f5f9'),
    card: cssVar('--card', dark ? '#111827' : '#ffffff'),
    surface: cssVar('--surface', dark ? '#151f33' : '#f1f5f9'),
    border: cssVar('--border-strong', dark ? '#334155' : '#cbd5e1'),
    hair: cssVar('--border', dark ? '#1e293b' : '#e2e8f0'),
    fg: cssVar('--fg', dark ? '#f1f5f9' : '#0f172a'),
    soft: cssVar('--fg-soft', dark ? '#cbd5e1' : '#334155'),
    muted: cssVar('--muted', dark ? '#94a3b8' : '#64748b'),
    navy: cssVar('--navy', dark ? '#60a5fa' : '#002060'),
    primary: cssVar('--primary', dark ? '#38bdf8' : '#0072b2'),
    accent: cssVar('--accent', dark ? '#60a5fa' : '#2563eb'),
    ok: cssVar('--ok', dark ? '#38bdf8' : '#0072b2'),
    warn: cssVar('--warn', dark ? '#f59e0b' : '#e07b00'),
    err: cssVar('--err', dark ? '#fb923c' : '#c55a11'),
    c2: cssVar('--c2', dark ? '#22d3ee' : '#0891b2'),
    c4: cssVar('--c4', dark ? '#c084fc' : '#7c3aed'),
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
