/**
 * deck-rules · Zero-Dependency Interactive HTML Visual Primitives
 *
 * Purpose:
 *   Keep Canvas rendering sharpness, Light/Dark theme synchronization,
 *   active-panel animation loops, and accessible inline term tooltips
 *   consistent across all agent platforms (Claude Code, Codex, Antigravity/Gemini).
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
 * automatically stay synchronized when toggling Light (default) <-> Dark mode.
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
    primary: cssVar('--primary', dark ? '#3b82f6' : '#2563eb'),
    accent: cssVar('--accent', dark ? '#38bdf8' : '#0284c7'),
    c2: cssVar('--c2', dark ? '#06b6d4' : '#0891b2'),
    c4: cssVar('--c4', dark ? '#a855f7' : '#7c3aed'),
    ok: cssVar('--ok', dark ? '#10b981' : '#059669'),
    warn: cssVar('--warn', dark ? '#f59e0b' : '#d97706'),
    err: cssVar('--err', dark ? '#ef4444' : '#dc2626'),
    tintPrimary: dark ? 'rgba(59,130,246,0.18)' : 'rgba(37,99,235,0.10)',
    tintOk: dark ? 'rgba(16,185,129,0.18)' : 'rgba(5,150,105,0.11)',
    tintWarn: dark ? 'rgba(245,158,11,0.18)' : 'rgba(217,119,6,0.11)',
    tintErr: dark ? 'rgba(239,68,68,0.18)' : 'rgba(220,38,38,0.10)',
    tintC4: dark ? 'rgba(168,85,247,0.18)' : 'rgba(124,58,237,0.11)'
  };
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
 * Draw a crisp directional arrow (solid or dashed).
 */
export function drawArrow(ctx, x1, y1, x2, y2, color, dashed = false) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  if (dashed) ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - 8 * Math.cos(angle - 0.4), y2 - 8 * Math.sin(angle - 0.4));
  ctx.lineTo(x2 - 8 * Math.cos(angle + 0.4), y2 - 8 * Math.sin(angle + 0.4));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draw a rounded frame box with consistent stroke/fill styling.
 */
export function drawRoundedBox(ctx, x, y, w, h, { fill, stroke, radius = 8, lineWidth = 1.3, dashed = false } = {}) {
  ctx.save();
  if (dashed) ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
  ctx.restore();
}

/**
 * Draw a matrix/tile grid with optional active row, column, or single-cell highlight.
 */
export function drawMatrixGrid(ctx, x, y, rows, cols, cell, {
  hlRow = -1,
  hlCol = -1,
  hlColor,
  palette,
  labels = null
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
 * handlers: { [viewKey]: (dt) => void }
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
  const syncLabel = () => {
    buttonEl.textContent = isDarkTheme() ? '☀ Light' : '☾ Dark';
  };
  syncLabel();
  buttonEl.addEventListener('click', () => {
    document.documentElement.setAttribute('data-theme', isDarkTheme() ? 'light' : 'dark');
    syncLabel();
    if (typeof onRedraw === 'function') onRedraw();
  });
}

/**
 * Bind viewport-safe hover/click/focus accessible inline term tooltips.
 * termsMap: { [termKey]: { title: string, def: string, ctx?: string } }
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

  function hide() {
    popoverEl.style.display = 'none';
    activeEl = null;
  }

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
