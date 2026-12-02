/**
 * deck-rules · Zero-Dependency Explanatory SVG Primitives & Layout Linter
 *
 * Purpose:
 *   Provide a consistent, colorblind-safe (Blue/Navy vs Orange + Gray) SVG diagram builder
 *   with geometric Box anchoring, dimension expansion/contraction ribbons, orthogonal routing,
 *   and automated layout linting (min font size, box overflow, out-of-bounds, text overlap, diagonals).
 *
 * Usage (Node.js ESM):
 *   import { PALETTE, SvgCanvas } from './svg-primitives.mjs';
 *   const c = new SvgCanvas(1080, 320, 'my_figure');
 *   ...
 *   const { svg, warnings } = c.render();
 */

export const FONT_SANS = "Pretendard, 'Malgun Gothic', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif";
export const FONT_MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
export const MIN_FONT_PX = 11;

// Colorblind-safe (Okabe-Ito aligned) semantic palette — avoids red-green reliance
export const PALETTE = {
  ink: '#0F172A',
  sub: '#475569',
  muted: '#64748B',
  slate: '#334155',
  hair: '#E2E8F0',
  border: '#CBD5E1',
  navy: '#002060',       // Focal anchor
  blue: '#0072B2',       // Normal / Improved / After
  blueFill: '#E6F2FA',
  blueEdge: '#0072B2',
  sky: '#56B4E9',        // Secondary accent
  orange: '#D55E00',     // Issue / Bottleneck / Attention
  amber: '#E07B00',
  orangeFill: '#FDF0E5',
  orangeEdge: '#D55E00',
  grayFill: '#F1F5F9',
  grayEdge: '#94A3B8'
};

export function escXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Estimate rendered text width in px (Korean full-width ~0.96em, Latin ~0.54–0.65em).
 */
export function estimateTextWidth(str, px) {
  let em = 0;
  for (const ch of String(str)) {
    const o = ch.codePointAt(0);
    if ((o >= 0xAC00 && o <= 0xD7A3) || (o >= 0x3000 && o <= 0x9FFF)) em += 0.96;
    else if (ch === ' ') em += 0.28;
    else if ('→←↑↓·×≤≥①②③④⑤⑥—'.includes(ch)) em += 0.9;
    else if ((o >= 65 && o <= 90) || 'mwMW@%'.includes(ch)) em += 0.65;
    else em += 0.54;
  }
  return em * px;
}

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

export class SvgCanvas {
  constructor(w, h, name = 'figure') {
    this.W = w;
    this.H = h;
    this.name = name;
    this.els = [];
    this.warnings = [];
    this._texts = [];
  }

  _checkBounds(b, what) {
    if (b.l < -1 || b.t < -1 || b.r > this.W + 1 || b.b > this.H + 1) {
      this.warnings.push(`${what} out of bounds: (${b.l.toFixed(0)},${b.t.toFixed(0)},${b.w.toFixed(0)}x${b.h.toFixed(0)}) in ${this.W}x${this.H}`);
    }
  }

  raw(svgFragment) {
    this.els.push(svgFragment);
  }

  line(x1, y1, x2, y2, { color = PALETTE.border, w = 1.2, dash = false } = {}) {
    const da = dash ? ' stroke-dasharray="5,4"' : '';
    this.els.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="${w}"${da}/>`);
  }

  text(x, y, str, { size = 12.5, color = PALETTE.ink, bold = false, align = 'l', w = null, mono = false, track = true } = {}) {
    if (size < MIN_FONT_PX) this.warnings.push(`text ${size}px < ${MIN_FONT_PX}px: "${String(str).slice(0, 24)}"`);
    const lines = String(str).split('\n');
    const lh = size * 1.38;
    const maxW = Math.max(...lines.map(l => estimateTextWidth(l, size)));
    const bw = w ?? maxW;
    const anchor = align === 'c' ? 'middle' : (align === 'r' ? 'end' : 'start');
    const ax = align === 'c' ? x + bw / 2 : (align === 'r' ? x + bw : x);
    const ff = mono ? FONT_MONO : FONT_SANS;

    lines.forEach((ln, i) => {
      const base = y + i * lh + size * 0.9;
      this.els.push(`<text x="${ax.toFixed(1)}" y="${base.toFixed(1)}" font-family="${ff}" font-size="${size}" font-weight="${bold ? 700 : 400}" fill="${color}" text-anchor="${anchor}">${escXml(ln)}</text>`);
    });
    const bxX = align === 'l' || !w ? x : (align === 'c' ? x + (w - maxW) / 2 : x + w - maxW);
    const b = new Box(bxX, y, maxW, lh * lines.length);
    this._checkBounds(b, `text "${String(str).slice(0, 18)}"`);
    if (track) this._texts.push({ b, s: String(str).replace(/\n/g, ' ').slice(0, 24) });
    return b;
  }

  box(x, y, w, h, str = '', {
    fill = '#FFFFFF', edge = PALETTE.grayEdge, color = PALETTE.ink,
    size = 12, bold = false, align = 'c', rx = 7, lw = 1.2, dash = false, mono = false, padX = 10
  } = {}) {
    const da = dash ? ' stroke-dasharray="5,4"' : '';
    this.els.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx}" fill="${fill}" stroke="${edge}" stroke-width="${lw}"${da}/>`);
    const b = new Box(x, y, w, h);
    this._checkBounds(b, `box "${String(str).slice(0, 16)}"`);
    if (str) {
      if (size < MIN_FONT_PX) this.warnings.push(`box text ${size}px < ${MIN_FONT_PX}px`);
      const lines = String(str).split('\n');
      const lh = size * 1.36;
      const tw = Math.max(...lines.map(l => estimateTextWidth(l, size)));
      const th = lines.length * lh;
      if (tw > w - padX + 4) this.warnings.push(`text wider than box (${tw.toFixed(0)}>${(w - padX).toFixed(0)}): "${String(str).replace(/\n/g, ' ').slice(0, 24)}"`);
      if (th > h + 4) this.warnings.push(`text taller than box (${th.toFixed(0)}>${h.toFixed(0)}): "${String(str).replace(/\n/g, ' ').slice(0, 24)}"`);
      this.text(x + padX / 2, y + (h - th) / 2, str, { size, color, bold, align, w: w - padX, mono, track: false });
    }
    return b;
  }

  /**
   * Draw an expansion/contraction projection ribbon (trapezoid fan) between two vertical spans
   * to visualize dimension scaling (e.g., d -> 4d, [1 x d] -> [Vocab], feature projection).
   */
  projectionRibbon(x1, y1Top, y1Bot, x2, y2Top, y2Bot, { fill = PALETTE.blueFill, edge = PALETTE.blueEdge, opacity = 0.75, lw = 1.0 } = {}) {
    this.els.push(
      `<polygon points="${x1.toFixed(1)},${y1Top.toFixed(1)} ${x2.toFixed(1)},${y2Top.toFixed(1)} ${x2.toFixed(1)},${y2Bot.toFixed(1)} ${x1.toFixed(1)},${y1Bot.toFixed(1)}" fill="${fill}" stroke="${edge}" stroke-width="${lw}" opacity="${opacity}"/>`
    );
  }

  badge(cx, cy, label, { r = 11, fill = PALETTE.navy, color = '#FFFFFF' } = {}) {
    this.els.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${fill}"/>`);
    this.els.push(`<text x="${cx.toFixed(1)}" y="${(cy + 4.2).toFixed(1)}" font-family="${FONT_SANS}" font-size="11.5" font-weight="700" fill="${color}" text-anchor="middle">${escXml(label)}</text>`);
  }

  arrow(pts, { color = PALETTE.slate, w = 1.8, dash = false, head = true, allowDiagonal = false } = {}) {
    if (!allowDiagonal) {
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
        if (Math.abs(x1 - x2) > 0.5 && Math.abs(y1 - y2) > 0.5) {
          this.warnings.push(`diagonal segment (${x1.toFixed(0)},${y1.toFixed(0)})->(${x2.toFixed(0)},${y2.toFixed(0)})`);
        }
      }
    }
    const draw = pts.slice();
    const hl = 8, hw = 4.2;
    let ux = 0, uy = 0, xb = 0, yb = 0;
    if (head) {
      const [xa, ya] = pts[pts.length - 2];
      [xb, yb] = pts[pts.length - 1];
      const L = Math.hypot(xb - xa, yb - ya) || 1;
      ux = (xb - xa) / L; uy = (yb - ya) / L;
      draw[draw.length - 1] = [xb - ux * hl, yb - uy * hl];
    }
    const d = draw.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const da = dash ? ' stroke-dasharray="5,4"' : '';
    this.els.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"${da}/>`);
    if (head) {
      const px = -uy, py = ux;
      this.els.push(`<polygon points="${xb.toFixed(1)},${yb.toFixed(1)} ${(xb - ux * hl + px * hw).toFixed(1)},${(yb - uy * hl + py * hw).toFixed(1)} ${(xb - ux * hl - px * hw).toFixed(1)},${(yb - uy * hl - py * hw).toFixed(1)}" fill="${color}"/>`);
    }
  }

  drawOrthogonalArrow(boxA, boxB, { sa = 'r', sb = 'l', fa = 0.5, fb = 0.5, via = 'h', ...rest } = {}) {
    const p1 = boxA.pt(sa, fa), p2 = boxB.pt(sb, fb);
    let pts;
    if (!via || Math.abs(p1[0] - p2[0]) < 1 || Math.abs(p1[1] - p2[1]) < 1) pts = [p1, p2];
    else if (via === 'h') { const mx = (p1[0] + p2[0]) / 2; pts = [p1, [mx, p1[1]], [mx, p2[1]], p2]; }
    else { const my = (p1[1] + p2[1]) / 2; pts = [p1, [p1[0], my], [p2[0], my], p2]; }
    this.arrow(pts, rest);
  }

  render() {
    for (let i = 0; i < this._texts.length; i++) {
      for (let j = i + 1; j < this._texts.length; j++) {
        const a = this._texts[i].b, b = this._texts[j].b;
        if (a.l < b.r - 2 && b.l < a.r - 2 && a.t < b.b - 2 && b.t < a.b - 2) {
          this.warnings.push(`text overlap: "${this._texts[i].s}" x "${this._texts[j].s}"`);
        }
      }
    }
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${this.W}" height="${this.H}" viewBox="0 0 ${this.W} ${this.H}">` +
      `<rect width="${this.W}" height="${this.H}" fill="#FFFFFF" rx="10"/>` +
      `<rect x="0.5" y="0.5" width="${this.W - 1}" height="${this.H - 1}" fill="none" stroke="${PALETTE.hair}" rx="10"/>` +
      this.els.join('') +
      `</svg>\n`;
    return { svg, warnings: this.warnings.slice() };
  }
}
