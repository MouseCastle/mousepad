/**
 * mousepad · Zero-Dependency Explanatory SVG Primitives & Layout Linter
 *
 * Purpose:
 *   Provide a rich, colorblind-safe, tone-mapped SVG vector toolkit that moves beyond
 *   generic text-in-boxes diagrams: coordinate data points, translucent territory zones,
 *   smooth Bezier curves & area fills, miniature structural glyphs, leader callouts,
 *   swimlanes, proportional bars, 2.5D isometric blocks, composite icons, inline rich text,
 *   composable translation groups, and automated layout linting.
 *
 * Usage (Node.js ESM):
 *   import { PALETTE, SvgCanvas } from './svg-primitives.mjs';
 *   const c = new SvgCanvas(940, 440, 'my_figure');
 *   ...
 *   const { svg, warnings } = c.render();
 */

import { createCamera3D, isFinitePt3, sampleSurfaceQuads, sortPainterItems } from './math3d.mjs';
import { buildProjectUiSpec } from './generate-ui-spec.mjs';

export const FONT_SANS = "Pretendard, 'Malgun Gothic', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif";
export const FONT_MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
export const MIN_FONT_PX = 11;

// Tone-mapped 4-role mineral palette (CSS variables with light-mode Hex fallbacks so
// inline SVGs sync with HTML dark mode while standalone .svg files render identically in light mode)
export const PALETTE = {
  bg: 'var(--bg, #FFFFFF)',
  ink: 'var(--ink, #0F172A)',
  sub: 'var(--sub, #475569)',
  muted: 'var(--muted, #64748B)',
  slate: 'var(--slate, #334155)',
  hair: 'var(--hair, #E2E8F0)',
  border: 'var(--border, #CBD5E1)',
  navy: 'var(--navy, #13294B)',       // Primary structural anchor
  blue: 'var(--blue, #0B6E99)',       // Primary accent / link / normal
  blueFill: 'var(--blue-fill, #EDF6FB)',
  blueEdge: 'var(--blue, #0B6E99)',
  teal: 'var(--teal, #0F766E)',       // Structural sub-accent / insight
  tealFill: 'var(--teal-fill, #ECF7F5)',
  tealEdge: 'var(--teal, #0F766E)',
  plum: 'var(--plum, #5B4B8A)',       // Deep-dive / editorial note / secondary category
  plumFill: 'var(--plum-fill, #F3F1FA)',
  plumEdge: 'var(--plum, #5B4B8A)',
  sky: 'var(--sky, #56B4E9)',         // Soft secondary highlight
  orange: 'var(--orange, #C2590A)',   // Caution / bottleneck / constraint
  amber: 'var(--amber, #D97706)',
  orangeFill: 'var(--orange-fill, #FDF3EA)',
  orangeEdge: 'var(--orange, #C2590A)',
  grayFill: 'var(--bg-soft, #F4F6F9)',
  grayEdge: 'var(--gray-edge, #94A3B8)',
  isoSide: 'var(--iso-side, #CBE4F2)'
};

const INLINE_TOKEN_RE = /\*\*(.+?)\*\*|\{\{(.+?)\}\}|`(.+?)`|(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)(?<!\\)\$/g;

const SVG_MATH_SYMBOLS = {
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

const SVG_MATH_BB = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', E: '𝔼', P: 'ℙ', F: '𝔽' };
const SVG_MATH_ACCENTS = {
  tilde: '\u0303', widetilde: '\u0303',
  hat: '\u0302', widehat: '\u0302',
  bar: '\u0304', overline: '\u0304',
  vec: '\u20D7', dot: '\u0307', ddot: '\u0308'
};
const SVG_MATH_OPS = new Set([
  'max', 'min', 'exp', 'log', 'ln', 'sin', 'cos', 'tan', 'arg', 'lim', 'sup', 'inf',
  'det', 'dim', 'ker', 'Pr', 'softmax', 'argmax', 'argmin', 'Var', 'Cov',
  'std', 'rank', 'tr', 'diag', 'sign', 'sgn', 'mod', 'gcd', 'lcm'
]);

function readMathGroup(src, start) {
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

function parseSvgMathRuns(expr, baseColor, baseBold, baseMono, script = null) {
  const runs = [];
  const push = (text, opts = {}) => {
    if (!text) return;
    const r = {
      text,
      color: opts.color ?? baseColor,
      bold: opts.bold ?? baseBold,
      mono: opts.mono ?? baseMono,
      script: opts.script !== undefined ? opts.script : script
    };
    const prev = runs[runs.length - 1];
    if (prev && prev.color === r.color && prev.bold === r.bold && prev.mono === r.mono && prev.script === r.script) {
      prev.text += r.text;
    } else {
      runs.push(r);
    }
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
      if (cmd === '!') continue;
      if (cmd === '|') { push('‖'); continue; }
      if (cmd === '{' || cmd === '}' || cmd === '%' || cmd === '_' || cmd === '&' || cmd === '$') { push(cmd); continue; }
      if (cmd === 'left' || cmd === 'right' || cmd === 'big' || cmd === 'Big' || cmd === 'bigg' || cmd === 'Bigg') continue;

      if (SVG_MATH_ACCENTS[cmd]) {
        const g = readMathGroup(src, i);
        i = g.next;
        const inner = parseSvgMathRuns(g.content, baseColor, baseBold, baseMono, script);
        const plain = inner.map(r => r.text).join('');
        const accented = plain ? plain[0] + SVG_MATH_ACCENTS[cmd] + plain.slice(1) : '';
        push(accented);
        continue;
      }
      if (cmd === 'mathbf' || cmd === 'boldsymbol' || cmd === 'bm') {
        const g = readMathGroup(src, i);
        i = g.next;
        for (const r of parseSvgMathRuns(g.content, baseColor, true, baseMono, script)) push(r.text, r);
        continue;
      }
      if (cmd === 'text' || cmd === 'mathrm' || cmd === 'operatorname') {
        const g = readMathGroup(src, i);
        i = g.next;
        push(g.content, { bold: baseBold, mono: false, script });
        continue;
      }
      if (cmd === 'mathbb') {
        const g = readMathGroup(src, i);
        i = g.next;
        const mapped = g.content.split('').map(c => SVG_MATH_BB[c] || c).join('');
        push(mapped);
        continue;
      }
      if (cmd === 'sqrt') {
        const g = readMathGroup(src, i);
        i = g.next;
        const inner = parseSvgMathRuns(g.content, baseColor, baseBold, baseMono, script);
        const plain = inner.map(r => r.text).join('');
        if (plain.length <= 1) {
          push(`√${plain}`);
        } else {
          push('√(');
          for (const r of inner) push(r.text, r);
          push(')');
        }
        continue;
      }
      if (cmd === 'frac') {
        const num = readMathGroup(src, i);
        const den = readMathGroup(src, num.next);
        i = den.next;
        const nRuns = parseSvgMathRuns(num.content, baseColor, baseBold, baseMono, script);
        const dRuns = parseSvgMathRuns(den.content, baseColor, baseBold, baseMono, script);
        for (const r of nRuns) push(r.text, r);
        push('/');
        for (const r of dRuns) push(r.text, r);
        continue;
      }
      if (SVG_MATH_SYMBOLS[cmd] !== undefined) {
        push(SVG_MATH_SYMBOLS[cmd]);
        continue;
      }
      if (SVG_MATH_OPS.has(cmd)) {
        push(cmd);
        continue;
      }
      push(cmd);
      continue;
    }

    if (ch === '_' || ch === '^') {
      const kind = ch === '_' ? 'sub' : 'sup';
      const g = readMathGroup(src, i + 1);
      i = g.next;
      const subRuns = parseSvgMathRuns(g.content, baseColor, baseBold, baseMono, kind);
      for (const r of subRuns) push(r.text, { ...r, script: kind });
      continue;
    }

    if (ch === '{' || ch === '}') {
      i++;
      continue;
    }

    if (ch === '\'') { push('′'); i++; continue; }
    if (ch === '-') { push('−'); i++; continue; }
    push(ch);
    i++;
  }
  return runs;
}

function parseLineRuns(line, baseColor = '', baseBold = false, baseMono = false) {
  const runs = [];
  let pos = 0;
  const src = String(line || '');
  const re = new RegExp(INLINE_TOKEN_RE.source, 'g');
  let m;
  while ((m = re.exec(src)) !== null) {
    if (m.index > pos) {
      runs.push({ text: src.slice(pos, m.index).replace(/\\\$/g, '$'), color: baseColor, bold: baseBold, mono: baseMono, script: null });
    }
    if (m[1] !== undefined) runs.push({ text: m[1], color: baseColor, bold: true, mono: baseMono, script: null });
    else if (m[2] !== undefined) runs.push({ text: m[2], color: PALETTE.orange, bold: true, mono: baseMono, script: null });
    else if (m[3] !== undefined) runs.push({ text: m[3], color: PALETTE.blue, bold: baseBold, mono: true, script: null });
    else if (m[4] !== undefined) runs.push(...parseSvgMathRuns(m[4], baseColor, baseBold, baseMono, null));
    pos = m.index + m[0].length;
  }
  if (pos < src.length) {
    runs.push({ text: src.slice(pos).replace(/\\\$/g, '$'), color: baseColor, bold: baseBold, mono: baseMono, script: null });
  }
  return runs.length ? runs : [{ text: '', color: baseColor, bold: baseBold, mono: baseMono, script: null }];
}

export function escXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function stripInlineMarks(str) {
  return parseLineRuns(String(str)).map(r => r.text).join('');
}

function estimatePlainEm(text) {
  let em = 0;
  for (const ch of text) {
    const o = ch.codePointAt(0);
    if ((o >= 0x0300 && o <= 0x036F) || (o >= 0x20D0 && o <= 0x20FF)) continue; // Zero-width combining marks
    if ((o >= 0xAC00 && o <= 0xD7A3) || (o >= 0x3000 && o <= 0x9FFF)) em += 0.96;
    else if (ch === ' ') em += 0.28;
    else if (
      (o >= 0x2190 && o <= 0x21FF) || // Arrows (→←↑↓↔⇒⇔...)
      (o >= 0x2200 && o <= 0x22FF) || // Mathematical Operators (∈∉∀∃∑∏∫∂∇∞≈≠≡⊂⊆∪∩⊗⊕...)
      (o >= 0x2100 && o <= 0x214F) || // Letterlike Symbols (ℝℤℕℂ...)
      '·×±①②③④⑤⑥⑦⑧⑨—▲▼'.includes(ch)
    ) em += 0.92;
    else if ((o >= 0x0391 && o <= 0x03C9) || (o >= 0x1D2C && o <= 0x1D6A) || (o >= 0x2070 && o <= 0x209F)) em += 0.64; // Greek & super/subscripts (φ, ξ, ᵀ, ⁶...)
    else if ((o >= 65 && o <= 90) || 'mwMW@%'.includes(ch)) em += 0.66;
    else em += 0.54;
  }
  return em;
}

/**
 * Estimate rendered text width in px (Korean full-width ~0.96em, Latin ~0.54-0.65em, sub/sup 0.74x).
 */
export function estimateTextWidth(str, px) {
  let em = 0;
  for (const r of parseLineRuns(String(str))) {
    const scale = r.script ? 0.74 : 1;
    em += estimatePlainEm(r.text) * scale;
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
  constructor(w, h, name = 'figure', { uiSpec = null } = {}) {
    this.W = w;
    this.H = h;
    this.name = name;
    this.uiSpec = uiSpec || buildProjectUiSpec();
    this.minFontPx = Number(this.uiSpec?.typography?.minFontPx) || MIN_FONT_PX;
    this._idPrefix = `mp-${String(name || 'fig').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 24)}`;
    this.els = [];
    this.defs = [];
    this._defIds = new Set();
    this.warnings = [];
    this._texts = [];
    this._strokedEllipses = [];
    this._ribbons = [];
    this._segments = [];
    this._flowPulseCount = 0;
    this._clipSeq = 0;
  }

  /** Clip child SVG output cleanly to a rectangular region (x, y, w, h). */
  clipRect(x, y, w, h, fn) {
    const id = `${this._idPrefix}-clip-${++this._clipSeq}`;
    if (!this._defIds.has(id)) {
      this._defIds.add(id);
      this.defs.push(
        `<clipPath id="${id}"><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/></clipPath>`
      );
    }
    this.els.push(`<g clip-path="url(#${id})">`);
    if (typeof fn === 'function') fn(id);
    this.els.push('</g>');
    return id;
  }

  /** Lazily emit a canvas-scoped diagonal hatch pattern (theme-synced via CSS var) and return `url(#id)`. */
  hatchFill(color = PALETTE.border, spacing = 7) {
    const key = String(color).replace(/[^a-z0-9]+/gi, '').slice(-10) || 'def';
    const id = `${this._idPrefix}-hatch-${key}-${spacing}`;
    if (!this._defIds.has(id)) {
      this._defIds.add(id);
      this.defs.push(
        `<pattern id="${id}" width="${spacing}" height="${spacing}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
          `<line x1="0" y1="0" x2="0" y2="${spacing}" stroke="${color}" stroke-width="1.2" opacity="0.68"/>` +
        `</pattern>`
      );
    }
    return `url(#${id})`;
  }

  /** Lazily emit a canvas-scoped subtle dot-grid background pattern and draw it over (x, y, w, h). */
  dotGridBg(x = 0, y = 0, w = this.W, h = this.H, { color = PALETTE.border, spacing = 16, r = 1.1, opacity = 0.55, rx = 8 } = {}) {
    const id = `${this._idPrefix}-dotgrid-${spacing}`;
    if (!this._defIds.has(id)) {
      this._defIds.add(id);
      this.defs.push(
        `<pattern id="${id}" width="${spacing}" height="${spacing}" patternUnits="userSpaceOnUse">` +
          `<circle cx="${(spacing / 2).toFixed(1)}" cy="${(spacing / 2).toFixed(1)}" r="${r}" fill="${color}" opacity="${opacity}"/>` +
        `</pattern>`
      );
    }
    this.els.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx}" fill="url(#${id})"/>`);
  }

  /**
   * Interactive Live-Doc focus group (step buttons + hover highlight + bottom 1-line tip in mousepad HTML;
   * renders cleanly as a standard static <g> when opened as a standalone .svg).
   */
  focusGroup(id, optsOrFn = {}, maybeFn = null) {
    const opts = typeof optsOrFn === 'function' ? {} : (optsOrFn || {});
    const fn = typeof optsOrFn === 'function' ? optsOrFn : maybeFn;
    if (typeof fn !== 'function') return;
    const startEl = this.els.length;
    fn(this);
    const body = this.els.splice(startEl).join('');
    const attrs = [`class="mp-focus"`, `data-focus-id="${escXml(id)}"`];
    if (opts.step !== undefined && opts.step !== null && opts.step !== '') {
      attrs.push(`data-focus-step="${escXml(opts.step)}"`);
    }
    if (opts.tip) attrs.push(`data-focus-tip="${escXml(opts.tip)}"`);
    if (opts.label || opts.title) attrs.push(`data-focus-label="${escXml(opts.label || opts.title)}"`);
    if (opts.ref) {
      const cleanRef = String(opts.ref).trim().replace(/^#/, '');
      if (cleanRef) attrs.push(`data-ref="${escXml(cleanRef)}"`);
    }
    if (opts.highlight !== undefined && opts.highlight !== null && String(opts.highlight).trim() !== '') {
      const hl = Array.isArray(opts.highlight) ? opts.highlight.join(',') : String(opts.highlight).trim();
      attrs.push(`data-ref-highlight="${escXml(hl)}"`);
    }
    this.els.push(`<g ${attrs.join(' ')}>${body}</g>`);
  }

  _checkBounds(b, what) {
    if (b.l < -1 || b.t < -1 || b.r > this.W + 1 || b.b > this.H + 1) {
      this.warnings.push(`${what} out of bounds: (${b.l.toFixed(0)},${b.t.toFixed(0)},${b.w.toFixed(0)}x${b.h.toFixed(0)}) in ${this.W}x${this.H}`);
    }
  }

  raw(svgFragment) {
    this.els.push(svgFragment);
  }

  def(svgDefFragment) {
    this.defs.push(svgDefFragment);
  }

  /**
   * Composable translation group (shifts rendered elements AND tracked text bounds by dx, dy).
   */
  group(dx, dy, fn) {
    const startEl = this.els.length;
    const startTxt = this._texts.length;
    const startSeg = this._segments.length;
    fn(this);
    const body = this.els.splice(startEl).join('');
    this.els.push(`<g transform="translate(${dx.toFixed(1)},${dy.toFixed(1)})">${body}</g>`);
    for (let k = startTxt; k < this._texts.length; k++) {
      const tb = this._texts[k].b;
      this._texts[k].b = new Box(tb.x + dx, tb.y + dy, tb.w, tb.h);
    }
    for (let k = startSeg; k < this._segments.length; k++) {
      const sg = this._segments[k];
      sg.x1 += dx; sg.y1 += dy; sg.x2 += dx; sg.y2 += dy;
    }
  }

  /**
   * Partition (x, y, w, h) horizontally into `count` equal (or ratio-weighted) Box panels with `gap`.
   * Returns an array of `Box` regions with `.gapBetween(i)` returning `{ x1, x2, cy }` for connecting arrows.
   */
  layoutRow(x, y, w, h, countOrRatios = 2, { gap = 24 } = {}) {
    const ratios = Array.isArray(countOrRatios)
      ? countOrRatios.map(n => Math.max(0.01, Number(n) || 1))
      : Array.from({ length: Math.max(1, Number(countOrRatios) || 2) }, () => 1);
    const totalGap = gap * Math.max(0, ratios.length - 1);
    const availW = Math.max(20, w - totalGap);
    const sum = ratios.reduce((a, b) => a + b, 0);
    const boxes = [];
    let curX = x;
    for (let i = 0; i < ratios.length; i++) {
      const pw = (availW * ratios[i]) / sum;
      boxes.push(new Box(curX, y, pw, h));
      curX += pw + gap;
    }
    boxes.gapBetween = i => {
      const a = boxes[i], b = boxes[i + 1];
      if (!a || !b) return null;
      return { x1: a.r + 6, x2: b.l - 6, cy: y + h / 2 };
    };
    return boxes;
  }

  /**
   * Partition (x, y, w, h) vertically into `count` equal (or ratio-weighted) Box panels with `gap`.
   * Returns an array of `Box` regions with `.gapBetween(i)` returning `{ y1, y2, cx }` for vertical links.
   */
  layoutCol(x, y, w, h, countOrRatios = 2, { gap = 20 } = {}) {
    const ratios = Array.isArray(countOrRatios)
      ? countOrRatios.map(n => Math.max(0.01, Number(n) || 1))
      : Array.from({ length: Math.max(1, Number(countOrRatios) || 2) }, () => 1);
    const totalGap = gap * Math.max(0, ratios.length - 1);
    const availH = Math.max(20, h - totalGap);
    const sum = ratios.reduce((a, b) => a + b, 0);
    const boxes = [];
    let curY = y;
    for (let i = 0; i < ratios.length; i++) {
      const ph = (availH * ratios[i]) / sum;
      boxes.push(new Box(x, curY, w, ph));
      curY += ph + gap;
    }
    boxes.gapBetween = i => {
      const a = boxes[i], b = boxes[i + 1];
      if (!a || !b) return null;
      return { y1: a.b + 4, y2: b.t - 4, cx: x + w / 2 };
    };
    return boxes;
  }

  // -------------------------------------------------------------------------
  // Rich Text & Typography
  // -------------------------------------------------------------------------
  _parseRuns(line, baseColor, baseBold, baseMono) {
    return parseLineRuns(line, baseColor, baseBold, baseMono);
  }

  text(x, y, str, { size = 12.5, color = PALETTE.ink, bold = false, align = 'l', w = null, mono = false, track = true, opacity = 1, halo = false, _isTick = false } = {}) {
    if (size < MIN_FONT_PX) this.warnings.push(`text ${size}px < ${MIN_FONT_PX}px: "${stripInlineMarks(str).slice(0, 24)}"`);
    const lines = String(str).split('\n');
    const lh = size * 1.38;
    const maxW = Math.max(...lines.map(l => estimateTextWidth(l, size)));
    const bw = w ?? maxW;
    const anchor = align === 'c' ? 'middle' : (align === 'r' ? 'end' : 'start');
    const ax = align === 'c' ? x + bw / 2 : (align === 'r' ? x + bw : x);
    const opAttr = opacity < 1 ? ` opacity="${opacity}"` : '';
    const haloAttr = halo ? ` paint-order="stroke" stroke="${PALETTE.bg}" stroke-width="3.5" stroke-linejoin="round"` : '';

    lines.forEach((ln, i) => {
      const base = y + i * lh + size * 0.82;
      const runs = this._parseRuns(ln, color, bold, mono);
      if (runs.length === 1 && !runs[0].mono && !runs[0].script && runs[0].color === color && runs[0].bold === bold) {
        const ff = mono ? FONT_MONO : FONT_SANS;
        this.els.push(`<text x="${ax.toFixed(1)}" y="${base.toFixed(1)}" font-family="${ff}" font-size="${size}" font-weight="${bold ? 700 : 400}" fill="${color}" text-anchor="${anchor}"${opAttr}${haloAttr}>${escXml(runs[0].text)}</text>`);
      } else {
        let curDy = 0;
        const spans = runs.map(r => {
          const ff = r.mono ? ` font-family="${FONT_MONO}"` : '';
          const fs = r.script ? ' font-size="74%"' : '';
          const targetDy = r.script === 'sub' ? (size * 0.24) : (r.script === 'sup' ? -(size * 0.34) : 0);
          const deltaDy = targetDy - curDy;
          curDy = targetDy;
          const dyAttr = Math.abs(deltaDy) > 0.01 ? ` dy="${deltaDy.toFixed(2)}"` : '';
          return `<tspan fill="${r.color}" font-weight="${r.bold ? 700 : 400}"${ff}${fs}${dyAttr}>${escXml(r.text)}</tspan>`;
        }).join('');
        this.els.push(`<text x="${ax.toFixed(1)}" y="${base.toFixed(1)}" font-family="${mono ? FONT_MONO : FONT_SANS}" font-size="${size}" text-anchor="${anchor}" xml:space="preserve"${opAttr}${haloAttr}>${spans}</text>`);
      }
    });
    const bxX = align === 'l' || !w ? x : (align === 'c' ? x + (w - maxW) / 2 : x + w - maxW);
    const visualH = (lines.length - 1) * lh + size * 0.92;
    const b = new Box(bxX, y, maxW, visualH);
    this._checkBounds(b, `text "${stripInlineMarks(str).slice(0, 18)}"`);
    if (track) this._texts.push({ b, s: stripInlineMarks(str).replace(/\n/g, ' ').slice(0, 24), isTick: Boolean(_isTick) });
    return b;
  }

  /** Center-anchored text at horizontal center cx, top y. */
  ctext(cx, y, str, opts = {}) {
    const size = opts.size ?? 12.5;
    const maxW = Math.max(...String(str).split('\n').map(l => estimateTextWidth(l, size)));
    return this.text(cx - maxW / 2, y, str, { ...opts, w: maxW, align: 'c' });
  }

  // -------------------------------------------------------------------------
  // Basic Vector Geometry
  // -------------------------------------------------------------------------
  line(x1, y1, x2, y2, { color = PALETTE.border, w = 1.2, dash = false, opacity = 1, track = true, ownTextIdx = -1 } = {}) {
    const da = dash ? (typeof dash === 'string' ? ` stroke-dasharray="${dash}"` : ' stroke-dasharray="5,4"') : '';
    const op = opacity < 1 ? ` opacity="${opacity}"` : '';
    this.els.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="${w}"${da}${op}/>`);
    if (track) {
      this._segments.push({ x1, y1, x2, y2, ownTextIdx, kind: 'line' });
    }
  }

  circle(cx, cy, r, { fill = PALETTE.bg, edge = PALETTE.blueEdge, lw = 1.5, dash = false, opacity = 1, label = '', labelColor = PALETTE.bg, size = 11.5, bold = true } = {}) {
    const da = dash ? ' stroke-dasharray="4,3"' : '';
    const op = opacity < 1 ? ` opacity="${opacity}"` : '';
    const st = edge === 'none' ? 'none' : edge;
    this.els.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}" stroke="${st}" stroke-width="${lw}"${da}${op}/>`);
    const b = new Box(cx - r, cy - r, r * 2, r * 2);
    this._checkBounds(b, 'circle');
    if (label) {
      this.els.push(`<text x="${cx.toFixed(1)}" y="${(cy + size * 0.36).toFixed(1)}" font-family="${FONT_SANS}" font-size="${size}" font-weight="${bold ? 700 : 400}" fill="${labelColor}" text-anchor="middle">${escXml(label)}</text>`);
    }
    return b;
  }

  ellipse(cx, cy, rx, ry, { fill = PALETTE.blueFill, edge = 'none', lw = 1.2, dash = false, opacity = 1 } = {}) {
    const da = dash ? ' stroke-dasharray="5,4"' : '';
    const op = opacity < 1 ? ` opacity="${opacity}"` : '';
    const st = edge === 'none' ? 'none' : edge;
    this.els.push(`<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${fill}" stroke="${st}" stroke-width="${lw}"${da}${op}/>`);
    if (st !== 'none') this._strokedEllipses.push({ cx, cy, rx, ry });
    return new Box(cx - rx, cy - ry, rx * 2, ry * 2);
  }

  polygon(pts, { fill = PALETTE.grayFill, edge = PALETTE.grayEdge, lw = 1.1, dash = false, opacity = 1 } = {}) {
    const pStr = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const da = dash ? ' stroke-dasharray="4,3"' : '';
    const op = opacity < 1 ? ` opacity="${opacity}"` : '';
    const st = edge === 'none' ? 'none' : edge;
    this.els.push(`<polygon points="${pStr}" fill="${fill}" stroke="${st}" stroke-width="${lw}" stroke-linejoin="round"${da}${op}/>`);
  }

  polyline(pts, { color = PALETTE.slate, w = 1.5, dash = false, opacity = 1, track = true, ownTextIdx = -1 } = {}) {
    const pStr = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const da = dash ? ' stroke-dasharray="5,4"' : '';
    const op = opacity < 1 ? ` opacity="${opacity}"` : '';
    this.els.push(`<polyline points="${pStr}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"${da}${op}/>`);
    if (track) {
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
        this._segments.push({ x1, y1, x2, y2, ownTextIdx, kind: 'polyline' });
      }
    }
  }

  path(d, { fill = 'none', color = PALETTE.slate, w = 1.6, dash = false, opacity = 1 } = {}) {
    const da = dash ? (typeof dash === 'string' ? ` stroke-dasharray="${dash}"` : ' stroke-dasharray="5,4"') : '';
    const op = opacity < 1 ? ` opacity="${opacity}"` : '';
    const st = color === 'none' ? 'none' : color;
    this.els.push(`<path d="${d}" fill="${fill}" stroke="${st}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${da}${op}/>`);
  }

  /** Circular arc from startDeg to endDeg (0 deg = 3 o'clock, clockwise). */
  arc(cx, cy, r, startDeg, endDeg, { color = PALETTE.blue, w = 2.4, fill = 'none', dash = false, head = false } = {}) {
    const rad = deg => (deg * Math.PI) / 180;
    const sx = cx + r * Math.cos(rad(startDeg));
    const sy = cy + r * Math.sin(rad(startDeg));
    const ex = cx + r * Math.cos(rad(endDeg));
    const ey = cy + r * Math.sin(rad(endDeg));
    const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
    const sweep = endDeg >= startDeg ? 1 : 0;
    const d = `M ${sx.toFixed(1)},${sy.toFixed(1)} A ${r.toFixed(1)},${r.toFixed(1)} 0 ${large} ${sweep} ${ex.toFixed(1)},${ey.toFixed(1)}`;
    this.path(d, { fill, color, w, dash });
    if (head) {
      const tang = rad(endDeg) + (sweep ? Math.PI / 2 : -Math.PI / 2);
      const ux = Math.cos(tang), uy = Math.sin(tang);
      const px = -uy, py = ux;
      const hl = 7, hw = 3.8;
      this.polygon([
        [ex, ey],
        [ex - ux * hl + px * hw, ey - uy * hl + py * hw],
        [ex - ux * hl - px * hw, ey - uy * hl - py * hw]
      ], { fill: color, edge: 'none', lw: 0 });
    }
  }

  /**
   * Geometric angle marker around (cx, cy) with optional bisector label or right-angle square.
   * By default `mathDeg: true` uses counter-clockwise mathematical degrees (0° = +X right, 90° = +Y up).
   */
  angleMark(cx, cy, r, startDeg, endDeg, {
    label = '', color = PALETTE.plum, w = 1.6, fill = 'none', fillOpacity = 0.16,
    rightAngle = false, mathDeg = true, labelOffset = 12, size = MIN_FONT_PX, bold = true
  } = {}) {
    const toSvgRad = deg => ((mathDeg ? -deg : deg) * Math.PI) / 180;
    const sRad = toSvgRad(startDeg);
    const eRad = toSvgRad(endDeg);
    const sx = cx + r * Math.cos(sRad), sy = cy + r * Math.sin(sRad);
    const ex = cx + r * Math.cos(eRad), ey = cy + r * Math.sin(eRad);

    if (rightAngle) {
      const mx = cx + r * (Math.cos(sRad) + Math.cos(eRad));
      const my = cy + r * (Math.sin(sRad) + Math.sin(eRad));
      const d = `M ${sx.toFixed(1)},${sy.toFixed(1)} L ${mx.toFixed(1)},${my.toFixed(1)} L ${ex.toFixed(1)},${ey.toFixed(1)}`;
      this.path(d, { fill: 'none', color, w });
    } else {
      const span = endDeg - startDeg;
      const large = Math.abs(span) > 180 ? 1 : 0;
      const sweep = mathDeg ? (span >= 0 ? 0 : 1) : (span >= 0 ? 1 : 0);
      const arcD = `M ${sx.toFixed(1)},${sy.toFixed(1)} A ${r.toFixed(1)},${r.toFixed(1)} 0 ${large} ${sweep} ${ex.toFixed(1)},${ey.toFixed(1)}`;
      if (fill && fill !== 'none') {
        const sectorD = `M ${cx.toFixed(1)},${cy.toFixed(1)} L ${sx.toFixed(1)},${sy.toFixed(1)} A ${r.toFixed(1)},${r.toFixed(1)} 0 ${large} ${sweep} ${ex.toFixed(1)},${ey.toFixed(1)} Z`;
        this.els.push(`<path d="${sectorD}" fill="${fill}" opacity="${fillOpacity}" stroke="none"/>`);
      }
      this.path(arcD, { fill: 'none', color, w });
    }

    if (label) {
      const midRad = toSvgRad((startDeg + endDeg) / 2);
      const sz = Math.max(MIN_FONT_PX, size);
      const tw = estimateTextWidth(label, sz);
      const th = sz * 1.35;
      const lr = r + labelOffset;
      const lx = cx + lr * Math.cos(midRad);
      const ly = cy + lr * Math.sin(midRad);
      const align = Math.cos(midRad) > 0.25 ? 'l' : (Math.cos(midRad) < -0.25 ? 'r' : 'c');
      const tx = align === 'l' ? lx : (align === 'r' ? lx - tw : lx - tw / 2);
      const ty = ly - th / 2;
      this.text(tx, ty, label, { size: sz, color, bold, align, w: tw });
    }
  }

  /**
   * First-class geometric vector arrow from (x1, y1) to (x2, y2) with normal-offset label placement.
   * Supports arbitrary angles (no diagonal warning), optional bidirectional arrowheads, and crisp tip/midpoint labels.
   */
  vector(x1, y1, x2, y2, {
    color = PALETTE.navy, w = 2.2, dash = false, head = true, both = false,
    label = '', lsize = 11.5, labelPos = 'mid', labelSide = 'left', offset = 10,
    bold = true, mono = false, opacity = 1
  } = {}) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const px = -uy, py = ux; // screen-space right-hand normal; (-px, -py) is left-hand (above for rightward vectors)
    const hl = Math.min(9.5, Math.max(6.5, w * 3.8));
    const hw = Math.min(5.0, Math.max(3.6, w * 2.0));

    const sx = both ? x1 + ux * hl : x1;
    const sy = both ? y1 + uy * hl : y1;
    const ex = head ? x2 - ux * hl : x2;
    const ey = head ? y2 - uy * hl : y2;
    const da = dash ? (typeof dash === 'string' ? ` stroke-dasharray="${dash}"` : ' stroke-dasharray="5,4"') : '';
    const op = opacity < 1 ? ` opacity="${opacity}"` : '';

    this.els.push(
      `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" ` +
      `stroke="${color}" stroke-width="${w}" stroke-linecap="round"${da}${op}/>`
    );
    if (head) {
      this.els.push(
        `<polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${(x2 - ux * hl + px * hw).toFixed(1)},${(y2 - uy * hl + py * hw).toFixed(1)} ` +
        `${(x2 - ux * hl - px * hw).toFixed(1)},${(y2 - uy * hl - py * hw).toFixed(1)}" fill="${color}"${op}/>`
      );
    }
    if (both) {
      this.els.push(
        `<polygon points="${x1.toFixed(1)},${y1.toFixed(1)} ${(x1 + ux * hl + px * hw).toFixed(1)},${(y1 + uy * hl + py * hw).toFixed(1)} ` +
        `${(x1 + ux * hl - px * hw).toFixed(1)},${(y1 + uy * hl - py * hw).toFixed(1)}" fill="${color}"${op}/>`
      );
    }

    let ownTextIdx = -1;
    if (label) {
      ownTextIdx = this._texts.length;
      const sz = Math.max(MIN_FONT_PX, lsize);
      const lines = String(label).split('\n');
      const tw = Math.max(...lines.map(l => estimateTextWidth(l, sz)));
      const th = lines.length * sz * 1.35;
      const frac = typeof labelPos === 'number' ? labelPos : (labelPos === 'end' ? 1.0 : (labelPos === 'start' ? 0.0 : 0.5));
      const ax = x1 + dx * frac;
      const ay = y1 + dy * frac;

      let tx, ty, align = 'c';
      if (labelPos === 'end') {
        const cx = ax + ux * (offset + 2);
        const cy = ay + uy * (offset + 2);
        align = ux > 0.25 ? 'l' : (ux < -0.25 ? 'r' : 'c');
        tx = align === 'l' ? cx : (align === 'r' ? cx - tw : cx - tw / 2);
        ty = uy < -0.25 ? cy - th : (uy > 0.25 ? cy : cy - th / 2);
      } else {
        // Choose normal side: 'left' means CCW/above for rightward vectors (-px,-py) in screen coords
        let nx = -px, ny = -py;
        if (labelSide === 'right' || labelSide === 'below') { nx = px; ny = py; }
        else if (labelSide === 'above' && ny > 0) { nx = -nx; ny = -ny; }
        else if (labelSide === 'left' && Math.abs(ux) < 0.25) {
          // For near-vertical vectors, 'left' means -X and 'right' means +X
          nx = -1; ny = 0;
        } else if (labelSide === 'right' && Math.abs(ux) < 0.25) {
          nx = 1; ny = 0;
        }
        const cx = ax + nx * (offset + Math.abs(nx) * (tw / 2) + (1 - Math.abs(nx)) * 2);
        const cy = ay + ny * (offset + Math.abs(ny) * (th / 2) + (1 - Math.abs(ny)) * 2);
        tx = cx - tw / 2;
        ty = cy - th / 2;
      }
      this.text(tx, ty, label, { size: sz, color, bold, mono, align, w: tw });
    }
    this._segments.push({ x1, y1, x2, y2, ownTextIdx, kind: 'vector' });
    return { start: [x1, y1], end: [x2, y2] };
  }

  /**
   * Smooth cubic Bezier curve through `pts` with optional translucent area fill down to `areaBaseY`.
   * Default `mode: 'spline'` uses Catmull-Rom tangents so straight lines stay straight and smooth
   * mathematical functions do not wiggle; pass `mode: 'step'` for horizontal-tangent S-curves.
   */
  smoothCurve(pts, {
    color = PALETTE.blue, w = 2.6, dash = false,
    areaFill = null, areaBaseY = null, areaOpacity = 0.35,
    mode = 'spline', tension = 0.5
  } = {}) {
    if (pts.length < 2) return '';
    let d = `M ${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    if (mode === 'step') {
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[i + 1];
        const mx = ((x0 + x1) / 2).toFixed(1);
        d += ` C ${mx},${y0.toFixed(1)} ${mx},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
      }
    } else if (pts.length === 2) {
      d += ` L ${pts[1][0].toFixed(1)},${pts[1][1].toFixed(1)}`;
    } else {
      const k = tension / 3;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[Math.min(pts.length - 1, i + 2)];
        const c1x = p1[0] + (p2[0] - p0[0]) * k;
        const c1y = p1[1] + (p2[1] - p0[1]) * k;
        const c2x = p2[0] - (p3[0] - p1[0]) * k;
        const c2y = p2[1] - (p3[1] - p1[1]) * k;
        d += ` C ${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
      }
    }
    if (areaFill && areaBaseY !== null) {
      const last = pts[pts.length - 1];
      const first = pts[0];
      const areaD = `${d} L ${last[0].toFixed(1)},${areaBaseY.toFixed(1)} L ${first[0].toFixed(1)},${areaBaseY.toFixed(1)} Z`;
      this.els.push(`<path d="${areaD}" fill="${areaFill}" opacity="${areaOpacity}"/>`);
    }
    this.path(d, { color, w, dash });
    return d;
  }

  /** 2.5D isometric 3-face block (front + top + right side). */
  isoBlock(x, y, w, h, { dx = 14, dy = 9, front = PALETTE.blueFill, top = PALETTE.bg, side = PALETTE.isoSide, edge = PALETTE.blueEdge, lw = 1.0, label = '', labelColor = PALETTE.navy, size = 11.5 } = {}) {
    this.polygon([[x, y], [x + w, y], [x + w + dx, y - dy], [x + dx, y - dy]], { fill: top, edge, lw });
    this.polygon([[x + w, y], [x + w + dx, y - dy], [x + w + dx, y + h - dy], [x + w, y + h]], { fill: side, edge, lw });
    this.polygon([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { fill: front, edge, lw });
    if (label) {
      const lines = String(label).split('\n');
      const th = (lines.length - 1) * (size * 1.38) + size * 0.88;
      this.text(x + 4, y + (h - th) / 2, label, { size, color: labelColor, bold: true, align: 'c', w: w - 8, track: false });
    }
    return new Box(x, y - dy, w + dx, h + dy);
  }

  // -------------------------------------------------------------------------
  // Non-Box Infographic & Data Encoding Primitives
  // -------------------------------------------------------------------------

  /** Soft translucent territory zone (organic background grouping without boxy cards). */
  scatterZone(cx, cy, rx, ry, label = '', { fill = PALETTE.blueFill, edge = 'none', opacity = 0.6, labelColor = PALETTE.muted, labelPos = 'above', size = 11 } = {}) {
    this.ellipse(cx, cy, rx, ry, { fill, edge, dash: edge !== 'none', lw: 1.0, opacity });
    if (label) {
      let ly = cy - ry - size * 1.45;
      if (labelPos === 'below') ly = cy + ry + 6;
      else if (labelPos === 'top' || labelPos === 'inside-top') ly = cy - ry + 12;
      else if (labelPos === 'bottom' || labelPos === 'inside-bottom') ly = cy + ry - size * 1.8;
      this.ctext(cx, ly, label, { size, color: labelColor, bold: true, track: true });
    }
    return new Box(cx - rx, cy - ry, rx * 2, ry * 2);
  }

  /**
   * Tufte/NYT-style coordinate data point:
   * bubble radius encodes a 3rd dimension + unboxed typography + optional leader line.
   */
  dataPoint(cx, cy, label, {
    r = 9, fill = PALETTE.blue, ring = true, ringOpacity = 0.2,
    sublabel = '', labelPos = 'r', offset = 12,
    color = PALETTE.ink, subColor = PALETTE.muted, size = 12, subSize = 11,
    leader = false
  } = {}) {
    if (ring) {
      this.els.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r + 5).toFixed(1)}" fill="${fill}" opacity="${ringOpacity}"/>`);
    }
    this.els.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}" stroke="${PALETTE.bg}" stroke-width="1.8"/>`);

    const fullText = sublabel ? `${label}\n${sublabel}` : label;
    const tw1 = estimateTextWidth(label, size);
    const tw2 = sublabel ? estimateTextWidth(sublabel, subSize) : 0;
    const tw = Math.max(tw1, tw2);
    const th = size * 1.35 + (sublabel ? subSize * 1.35 : 0);

    let lx = cx + r + offset, ly = cy - th / 2, align = 'l';
    let lStart = [cx + r + 2, cy], lEnd = [lx - 3, cy];
    if (labelPos === 'l') {
      lx = cx - r - offset - tw; ly = cy - th / 2; align = 'r';
      lStart = [cx - r - 2, cy]; lEnd = [lx + tw + 3, cy];
    } else if (labelPos === 't') {
      lx = cx - tw / 2; ly = cy - r - offset - th; align = 'c';
      lStart = [cx, cy - r - 2]; lEnd = [cx, ly + th + 2];
    } else if (labelPos === 'b') {
      lx = cx - tw / 2; ly = cy + r + offset; align = 'c';
      lStart = [cx, cy + r + 2]; lEnd = [cx, ly - 2];
    } else if (labelPos === 'tr') {
      lx = cx + r + offset; ly = cy - r - th + 2; align = 'l';
      lStart = [cx + r * 0.7, cy - r * 0.7]; lEnd = [lx - 3, ly + size * 0.7];
    } else if (labelPos === 'br') {
      lx = cx + r + offset; ly = cy + r - 4; align = 'l';
      lStart = [cx + r * 0.7, cy + r * 0.7]; lEnd = [lx - 3, ly + size * 0.7];
    } else if (labelPos === 'tl') {
      lx = cx - r - offset - tw; ly = cy - r - th + 2; align = 'r';
      lStart = [cx - r * 0.7, cy - r * 0.7]; lEnd = [lx + tw + 3, ly + size * 0.7];
    } else if (labelPos === 'bl') {
      lx = cx - r - offset - tw; ly = cy + r - 4; align = 'r';
      lStart = [cx - r * 0.7, cy + r * 0.7]; lEnd = [lx + tw + 3, ly + size * 0.7];
    }

    if (leader) {
      this.line(lStart[0], lStart[1], lEnd[0], lEnd[1], { color: PALETTE.grayEdge, w: 1.0, track: false });
    }
    this.text(lx, ly, label, { size, color, bold: true, align, w: tw });
    if (sublabel) {
      this.text(lx, ly + size * 1.32, sublabel, { size: subSize, color: subColor, bold: false, align, w: tw });
    }
    return new Box(cx - r, cy - r, r * 2, r * 2);
  }

  /** Clean unboxed annotation connected to a target coordinate via a thin leader line & dot. */
  calloutNote(x, y, targetX, targetY, str, { color = PALETTE.sub, dotColor = PALETTE.blue, size = 11.2, bold = false, align = 'l', w = null } = {}) {
    const ownTextIdx = this._texts.length;
    const tb = this.text(x, y, str, { size, color, bold, align, w });
    let anchorX = tb.cx, anchorY = tb.cy;
    if (targetY < tb.t - 6 && targetX >= tb.l - 12 && targetX <= tb.r + 12) {
      anchorX = Math.max(tb.l + 8, Math.min(tb.r - 8, targetX));
      anchorY = tb.t - 3;
    } else if (targetY > tb.b + 6 && targetX >= tb.l - 12 && targetX <= tb.r + 12) {
      anchorX = Math.max(tb.l + 8, Math.min(tb.r - 8, targetX));
      anchorY = tb.b + 3;
    } else {
      anchorX = targetX < tb.l ? tb.l - 5 : (targetX > tb.r ? tb.r + 5 : tb.cx);
      anchorY = tb.cy;
    }
    this.polyline([[anchorX, anchorY], [targetX, targetY]], { color: PALETTE.grayEdge, w: 1.0, track: false });
    this._segments.push({ x1: anchorX, y1: anchorY, x2: targetX, y2: targetY, ownTextIdx, kind: 'leader' });
    this.els.push(`<circle cx="${targetX.toFixed(1)}" cy="${targetY.toFixed(1)}" r="3.2" fill="${dotColor}"/>`);
    return tb;
  }

  /**
   * Miniature geometric structural glyph (linear | tree | foldback | hub | loop | scatter | network | layers).
   * Visually encodes topology without needing heavy text boxes.
   */
  glyph(cx, cy, kind, { size = 34, color = PALETTE.blue, opacity = 0.85 } = {}) {
    const s = size / 2;
    this.els.push(`<g opacity="${opacity}">`);
    if (kind === 'linear') {
      this.line(cx - s, cy, cx + s, cy, { color, w: 1.8, track: false });
      [-s, 0, s].forEach(dx => this.els.push(`<circle cx="${(cx + dx).toFixed(1)}" cy="${cy.toFixed(1)}" r="3.2" fill="${color}"/>`));
    } else if (kind === 'tree') {
      const lx = cx - s, mx = cx, rx = cx + s;
      this.polyline([[lx, cy], [mx, cy - s * 0.55], [rx, cy - s * 0.85]], { color, w: 1.5, track: false });
      this.polyline([[mx, cy - s * 0.55], [rx, cy - s * 0.25]], { color, w: 1.5, track: false });
      this.polyline([[lx, cy], [mx, cy + s * 0.55], [rx, cy + s * 0.25]], { color, w: 1.5, track: false });
      this.polyline([[mx, cy + s * 0.55], [rx, cy + s * 0.85]], { color, w: 1.5, track: false });
      [[lx, cy], [mx, cy - s * 0.55], [mx, cy + s * 0.55]].forEach(([px, py]) =>
        this.els.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.8" fill="${color}"/>`));
    } else if (kind === 'foldback') {
      const lx = cx - s, rx = cx + s;
      this.path(`M ${lx},${cy} Q ${cx},${cy - s * 0.85} ${rx},${cy}`, { color, w: 1.5 });
      this.line(lx, cy, rx, cy, { color, w: 1.5, track: false });
      this.path(`M ${lx},${cy} Q ${cx},${cy + s * 0.85} ${rx},${cy}`, { color, w: 1.5 });
      this.els.push(`<circle cx="${lx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.4" fill="${color}"/>`);
      this.els.push(`<circle cx="${rx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.4" fill="${color}"/>`);
    } else if (kind === 'hub') {
      const angles = [-145, -35, 35, 145];
      angles.forEach(a => {
        const ex = cx + Math.cos((a * Math.PI) / 180) * s;
        const ey = cy + Math.sin((a * Math.PI) / 180) * s * 0.85;
        this.line(cx, cy, ex, ey, { color, w: 1.4, track: false });
        this.els.push(`<circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="2.6" fill="${PALETTE.bg}" stroke="${color}" stroke-width="1.4"/>`);
      });
      this.els.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.2" fill="${color}"/>`);
    } else if (kind === 'loop') {
      this.arc(cx, cy, s * 0.72, -60, 240, { color, w: 1.8, head: true });
    } else if (kind === 'scatter') {
      const pts = [[-0.8, -0.35], [-0.15, 0.45], [0.45, -0.45], [0.85, 0.25], [0.1, -0.05]];
      pts.forEach(([fx, fy], idx) => {
        const px = cx + fx * s, py = cy + fy * s;
        const r = idx === 4 ? 3.5 : 2.6;
        this.els.push(`<rect x="${(px - r).toFixed(1)}" y="${(py - r).toFixed(1)}" width="${(r * 2).toFixed(1)}" height="${(r * 2).toFixed(1)}" rx="1" transform="rotate(45 ${px.toFixed(1)} ${py.toFixed(1)})" fill="${idx % 2 ? color : PALETTE.bg}" stroke="${color}" stroke-width="1.3"/>`);
      });
    } else if (kind === 'network') {
      const pts = [[cx - s * 0.75, cy - s * 0.45], [cx + s * 0.7, cy - s * 0.55], [cx + s * 0.8, cy + s * 0.5], [cx - s * 0.65, cy + s * 0.55], [cx, cy]];
      [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 4], [2, 4], [3, 4]].forEach(([a, b]) =>
        this.line(pts[a][0], pts[a][1], pts[b][0], pts[b][1], { color, w: 1.2, opacity: 0.75, track: false }));
      pts.forEach(([px, py]) => this.els.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.8" fill="${color}"/>`));
    } else if (kind === 'layers') {
      [-0.55, 0, 0.55].forEach(fy => {
        const y = cy + fy * s;
        this.polygon([[cx - s * 0.85, y], [cx, y - s * 0.3], [cx + s * 0.85, y], [cx, y + s * 0.3]], { fill: PALETTE.bg, edge: color, lw: 1.3 });
      });
    }
    this.els.push('</g>');
  }

  /** Horizontal proportional segmented bar (for latency, memory, cost breakdowns). */
  propBar(x, y, w, h, segments, { rx = 5, size = 11 } = {}) {
    if (!Array.isArray(segments) || segments.length === 0) {
      this.warnings.push('propBar: empty or invalid segments list');
      return new Box(x, y, w, h);
    }
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) {
      this.warnings.push('propBar: invalid/non-finite bar dimensions');
      return new Box(x, y, w, h);
    }
    let hasInvalid = false;
    const values = [];
    segments.forEach((seg, idx) => {
      const raw = seg && seg.value;
      const v = (raw === undefined || raw === null || raw === '') ? NaN : Number(raw);
      if (!Number.isFinite(v) || v < 0) {
        this.warnings.push(`propBar: invalid/non-finite segment value at index ${idx}`);
        hasInvalid = true;
      } else {
        values.push(v);
      }
    });
    if (hasInvalid) return new Box(x, y, w, h);
    const total = values.reduce((acc, v) => acc + v, 0);
    if (!Number.isFinite(total) || total <= 0) {
      this.warnings.push('propBar: segment values sum to non-positive total');
      return new Box(x, y, w, h);
    }
    let cx = x;
    segments.forEach((seg, idx) => {
      const sw = (values[idx] / total) * w;
      const fill = seg.fill || PALETTE.blueFill;
      const edge = seg.edge || PALETTE.blueEdge;
      const color = seg.color || PALETTE.ink;
      const r = idx === 0 || idx === segments.length - 1 ? rx : 0;
      this.els.push(`<rect x="${cx.toFixed(1)}" y="${y.toFixed(1)}" width="${sw.toFixed(1)}" height="${h.toFixed(1)}" rx="${r}" fill="${fill}" stroke="${edge}" stroke-width="1"/>`);
      if (seg.label && estimateTextWidth(seg.label, size) <= sw - 8) {
        const th = size * 0.88;
        this.text(cx + 4, y + (h - th) / 2, seg.label, { size, color, bold: true, align: 'c', w: sw - 8, track: false });
      }
      cx += sw;
    });
    return new Box(x, y, w, h);
  }

  /** Swimlanes / sequence columns with dashed lifelines. */
  lanes(x, y, w, h, names, { headH = 34, gap = 16, size = 11.5 } = {}) {
    const n = names.length;
    const lw = (w - gap * (n - 1)) / n;
    return names.map((nm, i) => {
      const lx = x + i * (lw + gap);
      this.box(lx, y, lw, headH, nm, { fill: PALETTE.grayFill, edge: PALETTE.border, color: PALETTE.navy, size, bold: true, rx: 6 });
      this.line(lx + lw / 2, y + headH, lx + lw / 2, y + h, { color: PALETTE.border, w: 1.2, dash: true, track: false });
      return new Box(lx, y + headH, lw, h - headH);
    });
  }

  /** Automatic horizontal legend bar (swatches: dot | line | dash | arrow | box). */
  legend(x, y, items, { size = 11, gap = 20, color = PALETTE.sub } = {}) {
    let cx = x;
    const midY = y + size * 0.68;
    for (const it of items) {
      const col = it.color || PALETTE.blue;
      const kind = it.kind || 'dot';
      if (kind === 'dot') {
        const r = it.r ?? 5;
        this.els.push(`<circle cx="${(cx + r).toFixed(1)}" cy="${midY.toFixed(1)}" r="${r}" fill="${col}"/>`);
        cx += r * 2 + 7;
      } else if (kind === 'line' || kind === 'dash') {
        this.line(cx, midY, cx + 22, midY, { color: col, w: it.w ?? 2.2, dash: kind === 'dash', track: false });
        cx += 28;
      } else if (kind === 'arrow') {
        this.arrow([[cx, midY], [cx + 24, midY]], { color: col, w: 1.8, dash: Boolean(it.dash) });
        cx += 30;
      } else {
        this.els.push(`<rect x="${cx.toFixed(1)}" y="${(midY - 5).toFixed(1)}" width="14" height="10" rx="2.5" fill="${it.fill || PALETTE.blueFill}" stroke="${col}" stroke-width="1.2"/>`);
        cx += 20;
      }
      const tb = this.text(cx, y, it.label, { size, color });
      cx = tb.r + gap;
    }
    return cx;
  }

  // -------------------------------------------------------------------------
  // Composite Artifact / Architecture Icons (Domain-Neutral)
  // -------------------------------------------------------------------------

  /** Document / file icon with folded corner and interior text lines. */
  docIcon(x, y, w, h, label = '', { fill = PALETTE.bg, edge = PALETTE.slate, fold = 12, size = 11, color = PALETTE.ink } = {}) {
    this.polygon([[x, y], [x + w - fold, y], [x + w, y + fold], [x + w, y + h], [x, y + h]], { fill, edge, lw: 1.2 });
    this.polyline([[x + w - fold, y], [x + w - fold, y + fold], [x + w, y + fold]], { color: edge, w: 1.0, track: false });
    for (let k = 0; k < 3; k++) {
      const ly = y + fold + 9 + k * 9;
      if (ly < y + h - 22) this.line(x + 10, ly, x + w - (k === 2 ? 22 : 10), ly, { color: PALETTE.border, w: 1.4, track: false });
    }
    if (label) this.ctext(x + w / 2, y + h - 18, label, { size, color, bold: true, track: false });
    return new Box(x, y, w, h);
  }

  /** Storage / Database cylinder icon. */
  cylinder(x, y, w, h, label = '', { fill = PALETTE.blueFill, edge = PALETTE.blueEdge, ry = 8, size = 11.5, color = PALETTE.navy } = {}) {
    const bodyD = `M ${x},${y + ry} L ${x},${y + h - ry} A ${w / 2},${ry} 0 0 0 ${x + w},${y + h - ry} L ${x + w},${y + ry} Z`;
    this.path(bodyD, { fill, color: edge, w: 1.2 });
    this.ellipse(x + w / 2, y + ry, w / 2, ry, { fill: PALETTE.bg, edge, lw: 1.2 });
    if (label) {
      const lines = String(label).split('\n');
      const th = lines.length * size * 1.35;
      this.text(x + 6, y + ry + (h - ry * 2 - th) / 2, label, { size, color, bold: true, align: 'c', w: w - 12, track: false });
    }
    return new Box(x, y, w, h);
  }

  /** Structured inspector/window panel with title bar and optional highlighted row. */
  panelWindow(x, y, w, h, title, rows = [], { headFill = PALETTE.navy, hi = null, size = 11 } = {}) {
    this.box(x, y, w, h, '', { fill: PALETTE.bg, edge: PALETTE.border, rx: 7, lw: 1.2 });
    this.box(x, y, w, 24, title, { fill: headFill, edge: headFill, color: PALETTE.bg, size: 11, bold: true, rx: 6 });
    let ry = y + 32;
    const hiSet = new Set(Array.isArray(hi) ? hi : (hi !== null ? [hi] : []));
    rows.forEach((row, idx) => {
      if (hiSet.has(idx)) {
        this.els.push(`<rect x="${(x + 5).toFixed(1)}" y="${(ry - 3).toFixed(1)}" width="${(w - 10).toFixed(1)}" height="21" rx="4" fill="${PALETTE.orangeFill}" stroke="${PALETTE.orangeEdge}" stroke-width="1.2"/>`);
      }
      this.text(x + 11, ry, row, { size, color: hiSet.has(idx) ? PALETTE.orange : PALETTE.ink, bold: hiSet.has(idx), track: false });
      ry += 24;
    });
    return new Box(x, y, w, h);
  }

  // -------------------------------------------------------------------------
  // Architecture, Compute-Graph & Tensor Primitives (Shape-Carries-Meaning)
  // -------------------------------------------------------------------------

  /** Circular operator badge (+, ×, ⊙, σ, N, ⊤) distinct from generic data points. */
  opNode(cx, cy, op, {
    r = 13, fill = PALETTE.bg, edge = PALETTE.navy, color = PALETTE.navy,
    size = 14, lw = 1.6, label = '', labelPos = 'below', labelSize = 11, labelColor = PALETTE.sub
  } = {}) {
    this.els.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}" stroke="${edge}" stroke-width="${lw}"/>`);
    this.els.push(`<text x="${cx.toFixed(1)}" y="${(cy + size * 0.35).toFixed(1)}" font-family="${FONT_SANS}" font-size="${size}" font-weight="700" fill="${color}" text-anchor="middle">${escXml(op)}</text>`);
    const b = new Box(cx - r, cy - r, r * 2, r * 2);
    this._checkBounds(b, `opNode "${op}"`);
    if (label) {
      const tw = estimateTextWidth(label, labelSize);
      const ly = labelPos === 'above' ? cy - r - labelSize * 1.45 : cy + r + 5;
      this.text(cx - tw / 2, ly, label, { size: labelSize, color: labelColor, bold: true, align: 'c', w: tw });
    }
    return b;
  }

  /**
   * 2D Matrix / Tile Grid (Attention scores, Causal -∞ mask, GPU shared-memory banks, KV cache blocks).
   */
  tensorGrid(x, y, rows, cols, {
    cell = 24, gap = 2, fill = PALETTE.bg,
    activeFill = PALETTE.blueFill, activeEdge = PALETTE.blueEdge,
    maskFill = PALETTE.grayFill, maskChar = '-∞', causalMask = false,
    intensities = null, hlRow = -1, hlCol = -1, hlCells = null,
    labels = null, title = '', rowLabels = null, colLabels = null,
    size = 10.5, rx = 3
  } = {}) {
    const hlSet = new Set((hlCells || []).map(([r, c]) => `${r},${c}`));
    const totalW = cols * cell;
    const totalH = rows * cell;
    const b = new Box(x, y, totalW, totalH);
    this._checkBounds(b, `tensorGrid "${title || `${rows}x${cols}`}"`);

    if (title) {
      this.ctext(x + totalW / 2, y - Math.max(MIN_FONT_PX, size) * 1.55, title, { size: Math.max(MIN_FONT_PX, size), color: PALETTE.navy, bold: true });
    }
    if (colLabels) {
      for (let c = 0; c < Math.min(cols, colLabels.length); c++) {
        this.ctext(x + c * cell + cell / 2, y - 14, String(colLabels[c]), { size: MIN_FONT_PX, color: PALETTE.muted, mono: true, track: false });
      }
    }
    if (rowLabels) {
      for (let r = 0; r < Math.min(rows, rowLabels.length); r++) {
        this.text(x - 36, y + r * cell + (cell - MIN_FONT_PX) / 2 - 1, String(rowLabels[r]), { size: MIN_FONT_PX, color: PALETTE.muted, align: 'r', w: 30, mono: true, track: false });
      }
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = x + c * cell + gap / 2;
        const cy = y + r * cell + gap / 2;
        const cw = Math.max(4, cell - gap);
        const isMasked = causalMask && c > r;
        const isHl = !isMasked && (
          hlSet.has(`${r},${c}`) ||
          (hlRow === r && hlCol === -1) ||
          (hlCol === c && hlRow === -1) ||
          (hlRow === r && hlCol === c)
        );
        const intensity = !isMasked && intensities && intensities[r] && typeof intensities[r][c] === 'number'
          ? Math.max(0, Math.min(1, intensities[r][c]))
          : null;

        let cellFill = isMasked ? maskFill : (isHl ? activeFill : fill);
        let cellStroke = isHl ? activeEdge : PALETTE.border;
        let cellLw = isHl ? 1.5 : 0.9;
        let fillOp = '';
        if (intensity !== null) {
          cellFill = activeEdge;
          fillOp = ` fill-opacity="${(0.10 + intensity * 0.72).toFixed(2)}"`;
        }
        this.els.push(
          `<rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${cw.toFixed(1)}" height="${cw.toFixed(1)}" rx="${rx}" fill="${cellFill}"${fillOp} stroke="${cellStroke}" stroke-width="${cellLw}"/>`
        );
        if (isMasked) {
          this.els.push(
            `<rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${cw.toFixed(1)}" height="${cw.toFixed(1)}" rx="${rx}" fill="${this.hatchFill(PALETTE.border, 6)}" stroke="none"/>`
          );
        }
        const cellText = isMasked ? maskChar : (labels && labels[r] && labels[r][c] !== undefined ? String(labels[r][c]) : '');
        if (cellText) {
          const tc = isMasked ? PALETTE.muted : (intensity !== null && intensity > 0.62 ? PALETTE.bg : (isHl ? PALETTE.navy : PALETTE.ink));
          this.els.push(
            `<text x="${(cx + cw / 2).toFixed(1)}" y="${(cy + cw / 2 + size * 0.34).toFixed(1)}" font-family="${FONT_MONO}" font-size="${size}" font-weight="${isHl ? 700 : 500}" fill="${tc}" text-anchor="middle">${escXml(cellText)}</text>`
          );
        }
      }
    }
    return b;
  }

  /**
   * Dimension-encoding 1D/2D tensor slab (pairs cleanly with projectionRibbon & curvedFlow).
   * Supports optional `segments` (e.g. `['Q', 'K', 'V']` or `[{ label, ratio, fill, edge }]`).
   */
  tensorSlab(x, y, w, h, {
    fill = PALETTE.blueFill, edge = PALETTE.blueEdge, color = PALETTE.navy,
    label = '', sublabel = '', segments = null, orientation = 'v',
    rx = 5, lw = 1.3, size = 11.5, subSize = 11
  } = {}) {
    const b = new Box(x, y, w, h);
    this._checkBounds(b, `tensorSlab "${stripInlineMarks(label).slice(0, 16)}"`);

    if (Array.isArray(segments) && segments.length > 0) {
      const normSegs = segments.map(s => (typeof s === 'string' ? { label: s, ratio: 1 } : { ratio: 1, ...s }));
      const total = normSegs.reduce((acc, s) => acc + (s.ratio || 1), 0) || 1;
      let cursor = orientation === 'h' ? x : y;
      normSegs.forEach((seg, idx) => {
        const frac = (seg.ratio || 1) / total;
        const sw = orientation === 'h' ? w * frac : w;
        const sh = orientation === 'h' ? h : h * frac;
        const sx = orientation === 'h' ? cursor : x;
        const sy = orientation === 'h' ? y : cursor;
        const sr = (idx === 0 || idx === normSegs.length - 1) ? rx : 0;
        this.els.push(
          `<rect x="${sx.toFixed(1)}" y="${sy.toFixed(1)}" width="${sw.toFixed(1)}" height="${sh.toFixed(1)}" rx="${sr}" fill="${seg.fill || fill}" stroke="${seg.edge || edge}" stroke-width="${lw}"/>`
        );
        if (seg.label) {
          const th = size * 0.92;
          this.text(sx + 3, sy + (sh - th) / 2, seg.label, { size, color: seg.color || color, bold: true, align: 'c', w: Math.max(8, sw - 6), track: false });
        }
        cursor += orientation === 'h' ? sw : sh;
      });
    } else {
      this.els.push(
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx}" fill="${fill}" stroke="${edge}" stroke-width="${lw}"/>`
      );
      if (label) {
        const lines = String(label).split('\n');
        const th = (lines.length - 1) * size * 1.35 + size * 0.9;
        this.text(x + 4, y + (h - th) / 2, label, { size, color, bold: true, align: 'c', w: Math.max(8, w - 8), track: false });
      }
    }
    if (sublabel) {
      this.ctext(x + w / 2, y + h + 5, sublabel, { size: Math.max(MIN_FONT_PX, subSize), color: PALETTE.muted, mono: true });
    }
    return b;
  }

  /**
   * Light architectural stage container with compact top-left tag header.
   * Use for ML/system pipeline stages instead of misusing scatterZone ovals.
   */
  stageFrame(x, y, w, h, title = '', {
    fill = PALETTE.grayFill, fillOpacity = 0.45, edge = PALETTE.border,
    tagFill = PALETTE.bg, tagColor = PALETTE.navy, rx = 10, lw = 1.2, dash = false, size = 11
  } = {}) {
    const da = dash ? ' stroke-dasharray="5,4"' : '';
    this.els.push(
      `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx}" fill="${fill}" fill-opacity="${fillOpacity}" stroke="${edge}" stroke-width="${lw}"${da}/>`
    );
    const b = new Box(x, y, w, h);
    this._checkBounds(b, `stageFrame "${title.slice(0, 18)}"`);
    if (title) {
      const sz = Math.max(MIN_FONT_PX, size);
      const tw = estimateTextWidth(title, sz) + 16;
      const th = sz + 9;
      this.els.push(
        `<rect x="${(x + 10).toFixed(1)}" y="${(y - th / 2).toFixed(1)}" width="${tw.toFixed(1)}" height="${th.toFixed(1)}" rx="5" fill="${tagFill}" stroke="${edge}" stroke-width="1"/>`
      );
      this.text(x + 18, y - th / 2 + 4, title, { size: sz, color: tagColor, bold: true, track: true });
    }
    return b;
  }

  /**
   * Smooth cubic or rounded-orthogonal flow path with arrowhead (residual skips, fan-out/merge, pipelines).
   * Returns `{ d, pts }` so `flowPulse(flow.d)` can animate directly along the exact path.
   */
  curvedFlow(pts, {
    color = PALETTE.slate, w = 1.8, dash = false, head = true,
    radius = 12, mode = 'smooth', label = '', lsize = 11, lpos = 0.5, lside = 'above', track = true
  } = {}) {
    if (!pts || pts.length < 2) return { d: '', pts: [] };
    const hl = 8, hw = 4.2;
    const drawPts = pts.map(p => [p[0], p[1]]);
    let ux = 0, uy = 0;
    const [xb, yb] = drawPts[drawPts.length - 1];
    const [xa, ya] = drawPts[drawPts.length - 2];
    const endLen = Math.hypot(xb - xa, yb - ya) || 1;
    ux = (xb - xa) / endLen;
    uy = (yb - ya) / endLen;
    if (head) {
      drawPts[drawPts.length - 1] = [xb - ux * hl, yb - uy * hl];
    }

    let d = `M ${drawPts[0][0].toFixed(1)},${drawPts[0][1].toFixed(1)}`;
    if (mode === 'ortho' && drawPts.length >= 3) {
      for (let i = 1; i < drawPts.length - 1; i++) {
        const [px, py] = drawPts[i - 1];
        const [cx, cy] = drawPts[i];
        const [nx, ny] = drawPts[i + 1];
        const d1 = Math.hypot(cx - px, cy - py) || 1;
        const d2 = Math.hypot(nx - cx, ny - cy) || 1;
        const r = Math.min(radius, d1 / 2, d2 / 2);
        const ax = cx - ((cx - px) / d1) * r;
        const ay = cy - ((cy - py) / d1) * r;
        const bx = cx + ((nx - cx) / d2) * r;
        const by = cy + ((ny - cy) / d2) * r;
        d += ` L ${ax.toFixed(1)},${ay.toFixed(1)} Q ${cx.toFixed(1)},${cy.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}`;
      }
      const last = drawPts[drawPts.length - 1];
      d += ` L ${last[0].toFixed(1)},${last[1].toFixed(1)}`;
    } else {
      for (let i = 0; i < drawPts.length - 1; i++) {
        const [x0, y0] = drawPts[i];
        const [x1, y1] = drawPts[i + 1];
        const mx = ((x0 + x1) / 2).toFixed(1);
        d += ` C ${mx},${y0.toFixed(1)} ${mx},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
      }
    }

    const da = dash ? ' stroke-dasharray="5,4"' : '';
    this.els.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${da}/>`);
    if (head) {
      const px = -uy, py = ux;
      this.els.push(
        `<polygon points="${xb.toFixed(1)},${yb.toFixed(1)} ${(xb - ux * hl + px * hw).toFixed(1)},${(yb - uy * hl + py * hw).toFixed(1)} ${(xb - ux * hl - px * hw).toFixed(1)},${(yb - uy * hl - py * hw).toFixed(1)}" fill="${color}"/>`
      );
    }

    let ownTextIdx = -1;
    if (label) {
      ownTextIdx = this._texts.length;
      let bestIdx = 0, bestLen = -1;
      for (let i = 0; i < pts.length - 1; i++) {
        const segLen = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        if (segLen > bestLen) { bestLen = segLen; bestIdx = i; }
      }
      const [x1, y1] = pts[bestIdx], [x2, y2] = pts[bestIdx + 1];
      const mx = x1 + (x2 - x1) * lpos;
      const my = y1 + (y2 - y1) * lpos;
      const lines = String(label).split('\n');
      const tw = Math.max(...lines.map(l => estimateTextWidth(l, lsize)));
      const th = lines.length * lsize * 1.35;
      if (Math.abs(y1 - y2) <= Math.abs(x1 - x2)) {
        const ly = lside === 'below' ? my + 5 : my - th - 5;
        this.text(mx - tw / 2, ly, label, { size: lsize, color, bold: true, align: 'c', w: tw });
      } else {
        const lx = lside === 'left' ? mx - tw - 6 : mx + 6;
        this.text(lx, my - th / 2, label, { size: lsize, color, bold: true, align: lside === 'left' ? 'r' : 'l', w: tw });
      }
    }
    if (track) {
      for (let i = 0; i < pts.length - 1; i++) {
        const [sx1, sy1] = pts[i], [sx2, sy2] = pts[i + 1];
        this._segments.push({ x1: sx1, y1: sy1, x2: sx2, y2: sy2, ownTextIdx, kind: 'flow' });
      }
    }
    return { d, pts };
  }

  /**
   * SMIL <animateMotion> pulse dot along `pathD` (use for simple causal-free single loops).
   * For multi-stage pipelines or Fork/Join compute graphs, prefer `flowWave()`.
   * Automatically initializes `visibility="hidden"` + `<set>` when begin > 0 to eliminate
   * the classic SMIL (0,0) origin ghost-dot bug, and stays theme-synced via CSS var colors.
   */
  flowPulse(pathD, { color = PALETTE.blue, r = 4, dur = 2.4, begin = 0, repeatCount = 'indefinite', opacity = 0.92 } = {}) {
    if (!pathD) return;
    this._flowPulseCount++;
    const bAttr = typeof begin === 'number' ? `${begin}s` : String(begin);
    const dAttr = typeof dur === 'number' ? `${dur}s` : String(dur);
    const hideInit = begin && begin !== 0 && begin !== '0s' ? ' visibility="hidden"' : '';
    const revealSet = hideInit ? `<set attributeName="visibility" to="visible" begin="${escXml(bAttr)}"/>` : '';
    this.els.push(
      `<circle r="${r}" fill="${color}" stroke="${PALETTE.bg}" stroke-width="1.2" opacity="${opacity}" pointer-events="none"${hideInit}>` +
        revealSet +
        `<animateMotion dur="${escXml(dAttr)}" begin="${escXml(bAttr)}" repeatCount="${escXml(repeatCount)}" path="${escXml(pathD)}"/>` +
      `</circle>`
    );
  }

  /**
   * Causal DAG-scheduled SMIL flow wave across multiple `curvedFlow` paths (zero runtime JS).
   * All pulses and arrival rings share one cycle (`dur="${cycleDur}s"`, `begin="0s"`) so Fork
   * branches launch simultaneously (`after`) and Join branches converge on the exact same
   * millisecond (`join`), with zero phase drift and zero (0,0) origin ghosting.
   *
   * edges: [{ id, d, after?, join?, weight?, color?, r?, opacity?, step?, ping?, pingColor?, pingR0?, pingR1? }]
   * Returns `{ cycleDur, edges: [{ id, tStart, tEnd, u0, u1, join }] }`.
   */
  flowWave(edges, {
    cycleDur = 4.2,
    pauseStart = 0.02,
    pauseEnd = 0.12,
    r = 4.2,
    opacity = 0.95,
    pingR0 = 10,
    pingR1 = 20,
    pingFrac = 0.08
  } = {}) {
    if (!Array.isArray(edges) || edges.length === 0) return { cycleDur, edges: [] };

    const items = [];
    const byId = new Map();
    edges.forEach((raw, idx) => {
      if (!raw) return;
      const dStr = typeof raw.d === 'string' ? raw.d : (raw.d && typeof raw.d.d === 'string' ? raw.d.d : '');
      if (!dStr) return;
      const id = raw.id !== undefined && raw.id !== null && String(raw.id) !== '' ? String(raw.id) : `__wave_${idx}`;
      if (byId.has(id)) {
        this.warnings.push(`flowWave duplicate edge id: "${id}"`);
        return;
      }
      const afterList = Array.isArray(raw.after)
        ? raw.after.map(String)
        : (raw.after !== undefined && raw.after !== null && String(raw.after) !== '' ? [String(raw.after)] : []);
      const weight = Math.max(0.05, Number(raw.weight ?? 1) || 1);
      const item = {
        id,
        d: dStr,
        after: afterList,
        validDeps: [],
        join: raw.join !== undefined && raw.join !== null && String(raw.join) !== '' ? String(raw.join) : null,
        weight,
        color: raw.color || PALETTE.blue,
        r: Number(raw.r ?? r) || r,
        opacity: Number(raw.opacity ?? opacity),
        step: raw.step !== undefined && raw.step !== null && String(raw.step) !== '' ? String(raw.step) : null,
        ping: raw.ping || null,
        pingColor: raw.pingColor || raw.color || PALETTE.blue,
        pingR0: Number(raw.pingR0 ?? pingR0) || pingR0,
        pingR1: Number(raw.pingR1 ?? pingR1) || pingR1,
        tStart: 0,
        tEnd: weight,
        u0: 0,
        u1: 1
      };
      items.push(item);
      byId.set(id, item);
    });
    if (items.length === 0) return { cycleDur, edges: [] };

    // Validate dependencies and build adjacency for Kahn's topological sort
    const inDeg = new Map(items.map(it => [it.id, 0]));
    const children = new Map(items.map(it => [it.id, []]));
    for (const it of items) {
      const seenDep = new Set();
      for (const dep of it.after) {
        if (!byId.has(dep)) {
          this.warnings.push(`flowWave "${it.id}" references unknown after id: "${dep}"`);
          continue;
        }
        if (dep === it.id) {
          this.warnings.push(`flowWave cycle detected involving: "${it.id}"`);
          continue;
        }
        if (seenDep.has(dep)) continue;
        seenDep.add(dep);
        it.validDeps.push(dep);
        inDeg.set(it.id, inDeg.get(it.id) + 1);
        children.get(dep).push(it.id);
      }
    }

    const queue = [];
    for (const it of items) {
      if (inDeg.get(it.id) === 0) queue.push(it.id);
    }
    const topo = [];
    while (queue.length > 0) {
      const curId = queue.shift();
      topo.push(byId.get(curId));
      for (const nxtId of children.get(curId)) {
        const nd = inDeg.get(nxtId) - 1;
        inDeg.set(nxtId, nd);
        if (nd === 0) queue.push(nxtId);
      }
    }
    if (topo.length < items.length) {
      const inTopo = new Set(topo.map(it => it.id));
      const cyc = items.filter(it => !inTopo.has(it.id));
      this.warnings.push(`flowWave cycle detected involving: ${cyc.map(c => `"${c.id}"`).join(', ')}`);
      for (const it of cyc) topo.push(it);
    }

    // Group join sets
    const joinGroups = new Map();
    for (const it of items) {
      if (!it.join) continue;
      if (!joinGroups.has(it.join)) joinGroups.set(it.join, []);
      joinGroups.get(it.join).push(it);
    }

    // Fixed-point schedule: propagate DAG start/end, then align each join group to its max tEnd
    const maxPasses = Math.max(4, items.length + 2);
    for (let pass = 0; pass < maxPasses; pass++) {
      let changed = false;
      for (const it of topo) {
        const s = it.validDeps.length ? Math.max(...it.validDeps.map(dep => byId.get(dep).tEnd)) : 0;
        const minEnd = s + it.weight;
        if (s > it.tStart + 1e-9) { it.tStart = s; changed = true; }
        if (minEnd > it.tEnd + 1e-9) { it.tEnd = minEnd; changed = true; }
      }
      for (const group of joinGroups.values()) {
        const maxJoinEnd = Math.max(...group.map(g => g.tEnd));
        for (const g of group) {
          if (maxJoinEnd > g.tEnd + 1e-9) { g.tEnd = maxJoinEnd; changed = true; }
        }
      }
      if (!changed) break;
    }

    // Normalize into strict interior window [pStart, 1 - pEnd] so keyTimes are always strictly monotonic
    const maxEnd = Math.max(1e-6, ...items.map(it => it.tEnd));
    const pStart = Math.max(0.005, Math.min(0.2, Number(pauseStart) || 0.02));
    const pEnd = Math.max(0.005, Math.min(0.45, Number(pauseEnd) || 0.12));
    const span = Math.max(0.1, 1 - pStart - pEnd);
    const durVal = Math.max(0.2, Number(cycleDur) || 4.2);
    const durStr = `${durVal}s`;
    const fmt = v => v.toFixed(4);

    const emittedPings = new Set();
    const wrapStep = (step, inner) => (
      step
        ? `<g class="mp-focus" data-focus-step="${escXml(step)}" pointer-events="none">${inner}</g>`
        : inner
    );

    const waveFragments = [];
    for (const it of items) {
      it.u0 = pStart + (it.tStart / maxEnd) * span;
      it.u1 = pStart + (it.tEnd / maxEnd) * span;
      const eps = Math.max(0.0005, Math.min(0.006, (it.u1 - it.u0) * 0.15, it.u0 * 0.4, (1 - it.u1) * 0.4));
      const u0m = Math.max(0.0002, Math.min(it.u0 - 0.0002, it.u0 - eps));
      const u1p = Math.min(0.9998, Math.max(it.u1 + 0.0002, it.u1 + eps));
      const opVal = Math.max(0.05, Math.min(1, Number.isFinite(it.opacity) ? it.opacity : 0.95));

      let frag =
        `<circle r="${it.r}" fill="${it.color}" stroke="${PALETTE.bg}" stroke-width="1.2" opacity="0" pointer-events="none">` +
          `<animateMotion dur="${escXml(durStr)}" begin="0s" repeatCount="indefinite" calcMode="linear" keyPoints="0;0;1;1" keyTimes="0;${fmt(it.u0)};${fmt(it.u1)};1" path="${escXml(it.d)}"/>` +
          `<animate attributeName="opacity" dur="${escXml(durStr)}" begin="0s" repeatCount="indefinite" values="0;0;${opVal};${opVal};0;0" keyTimes="0;${fmt(u0m)};${fmt(it.u0)};${fmt(it.u1)};${fmt(u1p)};1"/>` +
        `</circle>`;

      if (it.ping) {
        let px = null, py = null;
        if (Array.isArray(it.ping) && it.ping.length >= 2) {
          px = Number(it.ping[0]);
          py = Number(it.ping[1]);
        } else if (typeof it.ping === 'object' && typeof it.ping.cx === 'number' && typeof it.ping.cy === 'number') {
          px = it.ping.cx;
          py = it.ping.cy;
        }
        if (Number.isFinite(px) && Number.isFinite(py)) {
          const pingKey = `${px.toFixed(1)},${py.toFixed(1)},${fmt(it.u1)},${it.step || ''}`;
          if (!emittedPings.has(pingKey)) {
            emittedPings.add(pingKey);
            const pDur = Math.max(0.02, Math.min(0.25, Number(pingFrac) || 0.08));
            const pStartU = Math.min(0.985, it.u1);
            const pEndU = Math.min(0.996, pStartU + pDur);
            const pEps = Math.max(0.0005, Math.min(0.005, pStartU * 0.4, (pEndU - pStartU) * 0.25));
            const pPreU = Math.max(0.0002, pStartU - pEps);
            frag +=
              `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${it.pingR0}" fill="none" stroke="${it.pingColor}" stroke-width="2" opacity="0" pointer-events="none">` +
                `<animate attributeName="r" dur="${escXml(durStr)}" begin="0s" repeatCount="indefinite" values="${it.pingR0};${it.pingR0};${it.pingR1};${it.pingR1}" keyTimes="0;${fmt(pStartU)};${fmt(pEndU)};1"/>` +
                `<animate attributeName="opacity" dur="${escXml(durStr)}" begin="0s" repeatCount="indefinite" values="0;0;0.72;0;0" keyTimes="0;${fmt(pPreU)};${fmt(pStartU)};${fmt(pEndU)};1"/>` +
              `</circle>`;
          }
        }
      }
      waveFragments.push(wrapStep(it.step, frag));
    }

    this.els.push(`<g class="mp-wave" pointer-events="none">${waveFragments.join('')}</g>`);
    return {
      cycleDur: durVal,
      edges: items.map(it => ({
        id: it.id,
        tStart: it.tStart,
        tEnd: it.tEnd,
        u0: it.u0,
        u1: it.u1,
        join: it.join
      }))
    };
  }

  /**
   * Curly brace (`{`) or architectural dimension span (`|---|`) annotation with centered label.
   * Supports horizontal (`side: 'above'|'below'`) and vertical (`side: 'left'|'right'`) spans.
   */
  braceSpan(x1, y1, x2, y2, label = '', {
    side = 'below', style = 'curly', depth = 10, color = PALETTE.sub,
    size = 11.5, bold = true, mono = false, w = 1.3
  } = {}) {
    const isHoriz = Math.abs(y2 - y1) <= Math.abs(x2 - x1);
    const sz = Math.max(MIN_FONT_PX, size);

    if (isHoriz) {
      const lx = Math.min(x1, x2), rx = Math.max(x1, x2);
      const y = (y1 + y2) / 2;
      const mx = (lx + rx) / 2;
      const dir = side === 'above' ? -1 : 1;
      const tipY = y + dir * depth;
      if (style === 'dim') {
        const half = Math.max(4, depth * 0.45);
        this.els.push(
          `<path d="M ${lx.toFixed(1)},${(y - half).toFixed(1)} L ${lx.toFixed(1)},${(y + half).toFixed(1)} ` +
          `M ${rx.toFixed(1)},${(y - half).toFixed(1)} L ${rx.toFixed(1)},${(y + half).toFixed(1)} ` +
          `M ${lx.toFixed(1)},${y.toFixed(1)} L ${rx.toFixed(1)},${y.toFixed(1)}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`
        );
      } else {
        const midY = y + dir * depth * 0.5;
        const c = Math.min(12, Math.max(4, (rx - lx) * 0.12));
        const d =
          `M ${lx.toFixed(1)},${y.toFixed(1)} ` +
          `Q ${lx.toFixed(1)},${midY.toFixed(1)} ${(lx + c).toFixed(1)},${midY.toFixed(1)} ` +
          `L ${(mx - c).toFixed(1)},${midY.toFixed(1)} ` +
          `Q ${mx.toFixed(1)},${midY.toFixed(1)} ${mx.toFixed(1)},${tipY.toFixed(1)} ` +
          `Q ${mx.toFixed(1)},${midY.toFixed(1)} ${(mx + c).toFixed(1)},${midY.toFixed(1)} ` +
          `L ${(rx - c).toFixed(1)},${midY.toFixed(1)} ` +
          `Q ${rx.toFixed(1)},${midY.toFixed(1)} ${rx.toFixed(1)},${y.toFixed(1)}`;
        this.els.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`);
      }
      if (label) {
        const lines = String(label).split('\n');
        const tw = Math.max(...lines.map(l => estimateTextWidth(l, sz)));
        const th = lines.length * sz * 1.35;
        const ty = side === 'above' ? tipY - th - 4 : tipY + 4;
        this.text(mx - tw / 2, ty, label, { size: sz, color, bold, mono, align: 'c', w: tw });
      }
      return new Box(lx, Math.min(y, tipY), rx - lx, Math.abs(tipY - y));
    } else {
      const ty0 = Math.min(y1, y2), by0 = Math.max(y1, y2);
      const x = (x1 + x2) / 2;
      const my = (ty0 + by0) / 2;
      const dir = side === 'left' ? -1 : 1;
      const tipX = x + dir * depth;
      if (style === 'dim') {
        const half = Math.max(4, depth * 0.45);
        this.els.push(
          `<path d="M ${(x - half).toFixed(1)},${ty0.toFixed(1)} L ${(x + half).toFixed(1)},${ty0.toFixed(1)} ` +
          `M ${(x - half).toFixed(1)},${by0.toFixed(1)} L ${(x + half).toFixed(1)},${by0.toFixed(1)} ` +
          `M ${x.toFixed(1)},${ty0.toFixed(1)} L ${x.toFixed(1)},${by0.toFixed(1)}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`
        );
      } else {
        const midX = x + dir * depth * 0.5;
        const c = Math.min(12, Math.max(4, (by0 - ty0) * 0.12));
        const d =
          `M ${x.toFixed(1)},${ty0.toFixed(1)} ` +
          `Q ${midX.toFixed(1)},${ty0.toFixed(1)} ${midX.toFixed(1)},${(ty0 + c).toFixed(1)} ` +
          `L ${midX.toFixed(1)},${(my - c).toFixed(1)} ` +
          `Q ${midX.toFixed(1)},${my.toFixed(1)} ${tipX.toFixed(1)},${my.toFixed(1)} ` +
          `Q ${midX.toFixed(1)},${my.toFixed(1)} ${midX.toFixed(1)},${(my + c).toFixed(1)} ` +
          `L ${midX.toFixed(1)},${(by0 - c).toFixed(1)} ` +
          `Q ${midX.toFixed(1)},${by0.toFixed(1)} ${x.toFixed(1)},${by0.toFixed(1)}`;
        this.els.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`);
      }
      if (label) {
        const lines = String(label).split('\n');
        const tw = Math.max(...lines.map(l => estimateTextWidth(l, sz)));
        const th = lines.length * sz * 1.35;
        const tx = side === 'left' ? tipX - tw - 6 : tipX + 6;
        this.text(tx, my - th / 2, label, { size: sz, color, bold, mono, align: side === 'left' ? 'r' : 'l', w: tw });
      }
      return new Box(Math.min(x, tipX), ty0, Math.abs(tipX - x), by0 - ty0);
    }
  }

  /**
   * Horizontal multi-track timeline / Gantt / historical parallel-development diagram.
   * tracks: [{ label, events: [{ start, end, label?, kind?: 'work'|'stall'|'warn'|'teal'|'plum', fill?, edge?, color? }] }]
   * syncs:  [{ from, to, t?, fromT?, toT?, label?, color? }]
   * Supports arbitrary numeric `domain: [minT, maxT]` (e.g. `[1540, 1690]`) or legacy `total` (`[0, total]`).
   * Returns `{ box, mapX, trackY, trackH }` for chaining `braceSpan` or `calloutNote`.
   */
  timelineTrack(x, y, w, tracks, {
    domain = null, total = null, unit = 'μs', formatTick = null, ticks = 5,
    labelW = 112, rowH = 30, rowGap = 12, headH = 26,
    syncs = [], size = 11
  } = {}) {
    const plotX = x + labelW;
    const plotW = Math.max(80, w - labelW);
    const computedMax = tracks.reduce((mx, tr) => {
      const trMax = (tr.events || []).reduce((m, ev) => Math.max(m, Number(ev.end ?? 0)), 0);
      return Math.max(mx, trMax);
    }, 1);
    const minT = Array.isArray(domain) && domain.length >= 2 ? Number(domain[0]) : 0;
    const maxT = Array.isArray(domain) && domain.length >= 2
      ? Number(domain[1])
      : (total && total > 0 ? total : computedMax);
    const spanT = Math.max(1e-9, maxT - minT);
    const mapX = t => plotX + (Math.max(0, Math.min(1, (Number(t ?? minT) - minT) / spanT))) * plotW;
    const trackY = idx => y + headH + idx * (rowH + rowGap);
    const totalH = headH + tracks.length * rowH + Math.max(0, tracks.length - 1) * rowGap;

    // Top axis ticks & light vertical grid lines
    this.line(plotX, y + headH - 4, plotX + plotW, y + headH - 4, { color: PALETTE.border, w: 1.1, track: false });
    const tickCount = Math.max(2, ticks);
    for (let k = 0; k <= tickCount; k++) {
      const tv = minT + (spanT * k) / tickCount;
      const gx = mapX(tv);
      this.line(gx, y + headH - 4, gx, y + totalH, { color: PALETTE.hair, w: 1.0, dash: k > 0, track: false });
      const tStr = formatTick
        ? String(formatTick(tv, k))
        : (Number.isInteger(tv) ? String(tv) : (Math.abs(tv - Math.round(tv)) < 1e-6 ? String(Math.round(tv)) : tv.toFixed(1)));
      const lbl = !formatTick && k === tickCount && unit ? `${tStr} ${unit}` : tStr;
      const tickW = 64;
      const tickAlign = k === tickCount ? 'r' : (k === 0 ? 'l' : 'c');
      const tx = k === 0 ? gx : (k === tickCount ? gx - tickW : gx - tickW / 2);
      this.text(tx, y + 4, lbl, { size: MIN_FONT_PX, color: PALETTE.muted, mono: true, align: tickAlign, w: tickW, track: false });
    }

    const kindStyle = kind => {
      if (kind === 'stall' || kind === 'wait') return { fill: PALETTE.grayFill, edge: PALETTE.grayEdge, color: PALETTE.muted, hatch: true };
      if (kind === 'warn' || kind === 'bottleneck') return { fill: PALETTE.orangeFill, edge: PALETTE.orangeEdge, color: PALETTE.orange, hatch: false };
      if (kind === 'teal') return { fill: PALETTE.tealFill, edge: PALETTE.tealEdge, color: PALETTE.teal, hatch: false };
      if (kind === 'plum') return { fill: PALETTE.plumFill, edge: PALETTE.plumEdge, color: PALETTE.plum, hatch: false };
      return { fill: PALETTE.blueFill, edge: PALETTE.blueEdge, color: PALETTE.navy, hatch: false };
    };

    tracks.forEach((tr, idx) => {
      const ry = trackY(idx);
      this.els.push(`<rect x="${plotX.toFixed(1)}" y="${ry.toFixed(1)}" width="${plotW.toFixed(1)}" height="${rowH.toFixed(1)}" rx="5" fill="${PALETTE.grayFill}" fill-opacity="0.38" stroke="${PALETTE.hair}" stroke-width="0.9"/>`);
      this.text(x, ry + (rowH - Math.max(MIN_FONT_PX, size)) / 2 - 1, tr.label || `T${idx + 1}`, {
        size: Math.max(MIN_FONT_PX, size), color: PALETTE.navy, bold: true, align: 'r', w: labelW - 10, track: false
      });

      const events = tr.events || [];
      events.forEach((ev, evIdx) => {
        const ex1 = mapX(ev.start);
        const ex2 = mapX(ev.end);
        const ew = Math.max(4, ex2 - ex1);
        const st = kindStyle(ev.kind || 'work');
        const fill = ev.fill || st.fill;
        const edge = ev.edge || st.edge;
        const color = ev.color || st.color;
        this.els.push(`<rect x="${ex1.toFixed(1)}" y="${(ry + 2).toFixed(1)}" width="${ew.toFixed(1)}" height="${(rowH - 4).toFixed(1)}" rx="4" fill="${fill}" stroke="${edge}" stroke-width="1.2"/>`);
        if (st.hatch || ev.hatch) {
          this.els.push(`<rect x="${ex1.toFixed(1)}" y="${(ry + 2).toFixed(1)}" width="${ew.toFixed(1)}" height="${(rowH - 4).toFixed(1)}" rx="4" fill="${this.hatchFill(edge, 6)}" stroke="none"/>`);
        }
        if (ev.label) {
          const sz = Math.max(MIN_FONT_PX, size - 0.5);
          const tw = estimateTextWidth(ev.label, sz);
          if (tw <= ew - 6) {
            this.text(ex1 + 4, ry + (rowH - sz) / 2 - 1, ev.label, { size: sz, color, bold: !st.hatch, align: 'c', w: ew - 8, track: false });
          } else {
            // Place narrow-bar label cleanly to the left or right in free lane space rather than dropping it
            const prevEnd = evIdx > 0 ? mapX(events[evIdx - 1].end) : plotX;
            const nextStart = evIdx + 1 < events.length ? mapX(events[evIdx + 1].start) : (plotX + plotW);
            const rightRoom = nextStart - ex2;
            const leftRoom = ex1 - prevEnd;
            if (rightRoom >= tw + 6) {
              this.text(ex2 + 5, ry + (rowH - sz) / 2 - 1, ev.label, { size: sz, color, bold: !st.hatch, align: 'l', w: tw });
            } else if (leftRoom >= tw + 6) {
              this.text(ex1 - tw - 5, ry + (rowH - sz) / 2 - 1, ev.label, { size: sz, color, bold: !st.hatch, align: 'r', w: tw });
            } else {
              const cx = Math.max(plotX, Math.min(plotX + plotW - tw, (ex1 + ex2) / 2 - tw / 2));
              this.text(cx, ry - sz - 3, ev.label, { size: sz, color, bold: !st.hatch, align: 'c', w: tw });
            }
          }
        }
      });
    });

    // Cross-track synchronization or causal connectors (vertical at `t` OR cross-time `fromT -> toT`)
    for (const sy of (syncs || [])) {
      const tFrom = sy.fromT ?? sy.t;
      const tTo = sy.toT ?? sy.t;
      const sx1 = mapX(tFrom);
      const sx2 = mapX(tTo);
      const yFrom = trackY(sy.from) + (sy.to >= sy.from ? rowH - 2 : 2);
      const yTo = trackY(sy.to) + (sy.to >= sy.from ? 2 : rowH - 2);
      const col = sy.color || PALETTE.orange;
      if (Math.abs(sx1 - sx2) < 1) {
        this.arrow([[sx1, yFrom], [sx2, yTo]], { color: col, w: 1.4, dash: true, label: sy.label || '', lside: sy.lside || 'right' });
      } else {
        const midY = (yFrom + yTo) / 2;
        this.arrow([[sx1, yFrom], [sx1, midY], [sx2, midY], [sx2, yTo]], {
          color: col, w: 1.4, dash: true, label: sy.label || '', lside: sy.lside || 'above'
        });
      }
    }

    const box = new Box(x, y, w, totalH);
    this._checkBounds(box, 'timelineTrack');
    return { box, mapX, trackY, trackH: rowH };
  }

  /**
   * Memory / Struct / Packet / Bitfield layout strip with byte offsets, hatched padding,
   * cache-line/sector boundary markers, and optional pointer arcs.
   * fields: [{ label, bytes, pad?: boolean, fill?, edge?, color?, sub? }]
   * pointers: [{ from, to, label?, color?, arcH?: 26, side?: 'below'|'above' }]
   * Returns `{ box, fields, mapByte }`.
   */
  memoryStrip(x, y, w, h, fields, {
    unit = 'B', totalBytes = null, lineSize = null, showOffsets = true,
    pointers = [], size = 11, rx = 5
  } = {}) {
    const sumBytes = fields.reduce((acc, f) => acc + Math.max(0.1, Number(f.bytes || 1)), 0) || 1;
    const spanBytes = totalBytes && totalBytes > 0 ? totalBytes : sumBytes;
    const mapByte = b => x + (Math.max(0, Math.min(spanBytes, Number(b || 0))) / spanBytes) * w;

    const placedFields = [];
    let curByte = 0;
    let lastTickX = -1e9;

    fields.forEach((f, idx) => {
      const bLen = Math.max(0.1, Number(f.bytes || 1));
      const startByte = curByte;
      const endByte = curByte + bLen;
      const fx = mapByte(startByte);
      const fw = Math.max(2, mapByte(endByte) - fx);
      const isPad = Boolean(f.pad);
      const fill = f.fill || (isPad ? PALETTE.grayFill : PALETTE.blueFill);
      const edge = f.edge || (isPad ? PALETTE.grayEdge : PALETTE.blueEdge);
      const color = f.color || (isPad ? PALETTE.muted : PALETTE.navy);
      const r = (idx === 0 || idx === fields.length - 1) ? rx : 0;

      this.els.push(`<rect x="${fx.toFixed(1)}" y="${y.toFixed(1)}" width="${fw.toFixed(1)}" height="${h.toFixed(1)}" rx="${r}" fill="${fill}" stroke="${edge}" stroke-width="1.2"/>`);
      if (isPad) {
        this.els.push(`<rect x="${fx.toFixed(1)}" y="${y.toFixed(1)}" width="${fw.toFixed(1)}" height="${h.toFixed(1)}" rx="${r}" fill="${this.hatchFill(edge, 6)}" stroke="none"/>`);
      }

      if (showOffsets && (fx - lastTickX >= 28 || idx === 0)) {
        const offStr = Number.isInteger(startByte) ? `${startByte}${unit}` : `${startByte.toFixed(1)}${unit}`;
        this.line(fx, y - 4, fx, y, { color: PALETTE.border, w: 1, track: false });
        this.text(fx, y - 18, offStr, { size: MIN_FONT_PX, color: PALETTE.muted, mono: true, align: 'l', w: 36, track: false });
        lastTickX = fx;
      }

      const sz = Math.max(MIN_FONT_PX, size);
      if (f.label && estimateTextWidth(f.label, sz) <= fw - 6) {
        const hasSub = Boolean(f.sub) && h >= 38;
        const ty = hasSub ? y + h * 0.24 : y + (h - sz * 0.95) / 2;
        this.text(fx + 3, ty, f.label, { size: sz, color, bold: !isPad, mono: Boolean(f.mono), align: 'c', w: fw - 6, track: false });
        if (hasSub && estimateTextWidth(f.sub, MIN_FONT_PX) <= fw - 6) {
          this.text(fx + 3, y + h * 0.58, f.sub, { size: MIN_FONT_PX, color: PALETTE.muted, mono: true, align: 'c', w: fw - 6, track: false });
        }
      }

      placedFields.push({ ...f, startByte, endByte, box: new Box(fx, y, fw, h) });
      curByte = endByte;
    });

    if (showOffsets) {
      const endX = mapByte(curByte);
      const endStr = Number.isInteger(curByte) ? `${curByte}${unit}` : `${curByte.toFixed(1)}${unit}`;
      this.line(endX, y - 4, endX, y, { color: PALETTE.border, w: 1, track: false });
      this.text(endX - 40, y - 18, endStr, { size: MIN_FONT_PX, color: PALETTE.muted, mono: true, align: 'r', w: 40, track: false });
    }

    // Cache-line / GPU sector boundary overlays
    if (lineSize && lineSize > 0) {
      for (let b = lineSize; b < spanBytes; b += lineSize) {
        const bx = mapByte(b);
        this.line(bx, y - 8, bx, y + h + 8, { color: PALETTE.orange, w: 1.8, dash: '4,3', track: false });
        this.ctext(bx, y + h + 10, `${b}${unit}`, { size: MIN_FONT_PX, color: PALETTE.orange, bold: true, mono: true, track: true });
      }
    }

    // Optional pointer arcs between fields (with slot dispersion, tangent arrowheads, and true apex labels)
    const validPtrs = (pointers || [])
      .map((ptr, idx) => ({ ptr, idx, fA: placedFields[ptr.from], fB: placedFields[ptr.to], side: ptr.side || 'below' }))
      .filter(p => p.fA && p.fB);

    const outGroups = new Map();
    const inGroups = new Map();
    for (const p of validPtrs) {
      const oKey = `${p.ptr.from}:${p.side}`;
      const iKey = `${p.ptr.to}:${p.side}`;
      if (!outGroups.has(oKey)) outGroups.set(oKey, []);
      if (!inGroups.has(iKey)) inGroups.set(iKey, []);
      outGroups.get(oKey).push(p);
      inGroups.get(iKey).push(p);
    }

    // Non-crossing outgoing order: left-going nearest-first, then self, then right-going farthest-first
    const sortOutgoing = list => list.sort((a, b) => {
      const da = a.fB.box.cx - a.fA.box.cx;
      const db = b.fB.box.cx - b.fA.box.cx;
      const ba = da < 0 ? 0 : (da === 0 ? 1 : 2);
      const bb = db < 0 ? 0 : (db === 0 ? 1 : 2);
      if (ba !== bb) return ba - bb;
      if (ba === 0) return Math.abs(da) - Math.abs(db) || ((a.ptr.arcH ?? 26) - (b.ptr.arcH ?? 26));
      if (ba === 2) return Math.abs(db) - Math.abs(da) || ((b.ptr.arcH ?? 26) - (a.ptr.arcH ?? 26));
      return a.idx - b.idx;
    });

    // Non-crossing incoming order: nearest left-coming lands left, farthest left-coming wraps outside to the right
    const sortIncoming = list => list.sort((a, b) => {
      const da = a.fA.box.cx - a.fB.box.cx;
      const db = b.fA.box.cx - b.fB.box.cx;
      const ba = da < 0 ? 0 : (da === 0 ? 1 : 2);
      const bb = db < 0 ? 0 : (db === 0 ? 1 : 2);
      if (ba !== bb) return ba - bb;
      if (ba === 0) return Math.abs(da) - Math.abs(db) || ((a.ptr.arcH ?? 26) - (b.ptr.arcH ?? 26));
      if (ba === 2) return Math.abs(db) - Math.abs(da) || ((b.ptr.arcH ?? 26) - (a.ptr.arcH ?? 26));
      return a.idx - b.idx;
    });

    const outSlot = new Map();
    for (const list of outGroups.values()) {
      sortOutgoing(list);
      list.forEach((p, slot) => outSlot.set(p, { slot, total: list.length }));
    }
    const inSlot = new Map();
    for (const list of inGroups.values()) {
      sortIncoming(list);
      list.forEach((p, slot) => inSlot.set(p, { slot, total: list.length }));
    }

    for (const item of validPtrs) {
      const { ptr, fA, fB, side } = item;
      const arcH = ptr.arcH ?? 26;
      const o = outSlot.get(item);
      const i = inSlot.get(item);
      const outUsable = Math.min(fA.box.w * 0.56, Math.max(0, fA.box.w - 16));
      const inUsable = Math.min(fB.box.w * 0.48, Math.max(0, fB.box.w - 16));
      const sx = o.total > 1 ? fA.box.cx + (o.slot / (o.total - 1) - 0.5) * outUsable : fA.box.cx;
      const ex = i.total > 1 ? fB.box.cx + (i.slot / (i.total - 1) - 0.5) * inUsable : fB.box.cx;
      const sy = side === 'above' ? fA.box.t : fA.box.b;
      const ey = side === 'above' ? fB.box.t : fB.box.b;
      const dir = side === 'above' ? -1 : 1;
      const mx = (sx + ex) / 2;
      const cy = sy + dir * arcH;
      const col = ptr.color || PALETTE.blue;

      // Quadratic Bezier tangent at t = 1 is 2 * (P2 - P1) = 2 * (ex - mx, ey - cy)
      const dx = ex - mx;
      const dy = ey - cy;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const px = -uy;
      const py = ux;
      const ah = 7.5;
      const aw = 3.8;
      // Stop stroke slightly behind tip along the P1->P2 ray so stroke never pokes through arrowhead
      const ex2 = ex - ux * (ah * 0.72);
      const ey2 = ey - uy * (ah * 0.72);
      const d = `M ${sx.toFixed(1)},${sy.toFixed(1)} Q ${mx.toFixed(1)},${cy.toFixed(1)} ${ex2.toFixed(1)},${ey2.toFixed(1)}`;
      this.path(d, { color: col, w: 1.5 });

      const bx = ex - ux * ah;
      const by = ey - uy * ah;
      const p1x = bx + px * aw, p1y = by + py * aw;
      const p2x = bx - px * aw, p2y = by - py * aw;
      this.els.push(
        `<polygon points="${ex.toFixed(1)},${ey.toFixed(1)} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}" fill="${col}"/>`
      );

      if (ptr.label) {
        // True Quadratic Bezier apex at t = 0.5 is sy + 0.5 * dir * arcH
        const midY = sy + 0.5 * dir * arcH;
        const lines = String(ptr.label).split('\n');
        const visualH = (lines.length - 1) * MIN_FONT_PX * 1.38 + MIN_FONT_PX * 0.92;
        const ly = side === 'above' ? midY - visualH - 5 : midY + 5;
        this.ctext(mx, ly, ptr.label, { size: MIN_FONT_PX, color: col, bold: true, track: true });
      }
    }

    const box = new Box(x, y, w, h);
    this._checkBounds(box, 'memoryStrip');
    return { box, fields: placedFields, mapByte };
  }

  /**
   * Calibrated 2D numeric coordinate frame (linear or log-log) with dashed grid, ticks,
   * optional zero-origin axes, plot clipping, and bound helpers:
   * `map`, `mapX`, `mapY`, `plotFn`, `plotParametric`, `shadeBetween`, `dropGuides`,
   * `transformedGrid`, `vector`.
   */
  axisFrame(x, y, w, h, {
    xDomain = [0, 10], yDomain = [0, 100], logX = false, logY = false,
    xTicks = 5, yTicks = 5, xLabel = '', yLabel = '', xUnit = '', yUnit = '',
    xFormat = null, yFormat = null, hLines = [], vLines = [], grid = true,
    originAxes = 'auto', showXTicks = true, showYTicks = true,
    pad = { l: 58, r: 18, t: 16, b: 42 }
  } = {}) {
    const pl = pad.l ?? 58, pr = pad.r ?? 18, pt = pad.t ?? 16, pb = pad.b ?? 42;
    const px = x + pl, py = y + pt;
    const pw = Math.max(40, w - pl - pr);
    const ph = Math.max(40, h - pt - pb);

    const [x0, x1] = xDomain;
    const [y0, y1] = yDomain;
    const lx0 = logX ? Math.log10(Math.max(1e-9, x0)) : x0;
    const lx1 = logX ? Math.log10(Math.max(1e-9, x1)) : x1;
    const ly0 = logY ? Math.log10(Math.max(1e-9, y0)) : y0;
    const ly1 = logY ? Math.log10(Math.max(1e-9, y1)) : y1;

    const rawMapX = vx => {
      const v = logX ? Math.log10(Math.max(1e-9, Number(vx))) : Number(vx);
      const t = (lx1 === lx0) ? 0 : (v - lx0) / (lx1 - lx0);
      return px + t * pw;
    };
    const rawMapY = vy => {
      const v = logY ? Math.log10(Math.max(1e-9, Number(vy))) : Number(vy);
      const t = (ly1 === ly0) ? 0 : (v - ly0) / (ly1 - ly0);
      return py + ph - t * ph;
    };
    const mapX = vx => {
      const v = logX ? Math.log10(Math.max(1e-9, Number(vx))) : Number(vx);
      const t = (lx1 === lx0) ? 0 : (v - lx0) / (lx1 - lx0);
      return px + Math.max(0, Math.min(1, t)) * pw;
    };
    const mapY = vy => {
      const v = logY ? Math.log10(Math.max(1e-9, Number(vy))) : Number(vy);
      const t = (ly1 === ly0) ? 0 : (v - ly0) / (ly1 - ly0);
      return py + ph - Math.max(0, Math.min(1, t)) * ph;
    };
    const map = (vx, vy) => [mapX(vx), mapY(vy)];
    const mapRaw = (vx, vy) => [rawMapX(vx), rawMapY(vy)];

    const makeTicks = (spec, d0, d1, isLog) => {
      if (Array.isArray(spec)) return spec;
      const count = Math.max(2, Number(spec) || 5);
      const arr = [];
      if (isLog) {
        const a = Math.log10(Math.max(1e-9, d0)), b = Math.log10(Math.max(1e-9, d1));
        for (let i = 0; i <= count; i++) arr.push(10 ** (a + ((b - a) * i) / count));
      } else {
        for (let i = 0; i <= count; i++) arr.push(d0 + ((d1 - d0) * i) / count);
      }
      return arr;
    };
    const fmtNum = v => {
      if (Math.abs(v) >= 1000) return `${+(v / 1000).toFixed(1)}k`;
      if (Math.abs(v - Math.round(v)) < 1e-6) return String(Math.round(v));
      return Math.abs(v) < 1 ? String(+v.toFixed(2)) : String(+v.toFixed(1));
    };

    const xt = makeTicks(xTicks, x0, x1, logX);
    const yt = makeTicks(yTicks, y0, y1, logY);

    // Subtle plot background + dashed grid
    this.els.push(`<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" fill="${PALETTE.grayFill}" fill-opacity="0.25" stroke="none"/>`);
    for (const tv of xt) {
      const gx = mapX(tv);
      if (grid) this.line(gx, py, gx, py + ph, { color: PALETTE.hair, w: 1, dash: '3,3', track: false });
      if (showXTicks) {
        this.line(gx, py + ph, gx, py + ph + 4, { color: PALETTE.border, w: 1.1, track: false });
        const lbl = xFormat ? xFormat(tv) : fmtNum(tv);
        this.text(gx - 24, py + ph + 7, lbl, { size: MIN_FONT_PX, color: PALETTE.muted, mono: true, align: 'c', w: 48, track: true, _isTick: true });
      }
    }
    for (const tv of yt) {
      const gy = mapY(tv);
      if (grid) this.line(px, gy, px + pw, gy, { color: PALETTE.hair, w: 1, dash: '3,3', track: false });
      if (showYTicks) {
        this.line(px - 4, gy, px, gy, { color: PALETTE.border, w: 1.1, track: false });
        const lbl = yFormat ? yFormat(tv) : fmtNum(tv);
        this.text(x, gy - 6, lbl, { size: MIN_FONT_PX, color: PALETTE.muted, mono: true, align: 'r', w: pl - 8, track: true, _isTick: true });
      }
    }

    // Optional zero-origin axes when 0 lies inside a linear domain
    const drawOrigin = originAxes === true || (originAxes === 'auto' && ((!logX && x0 < 0 && x1 > 0) || (!logY && y0 < 0 && y1 > 0)));
    if (drawOrigin) {
      if (!logX && x0 < 0 && x1 > 0) {
        const zx = mapX(0);
        this.line(zx, py, zx, py + ph, { color: PALETTE.border, w: 1.3, track: false });
      }
      if (!logY && y0 < 0 && y1 > 0) {
        const zy = mapY(0);
        this.line(px, zy, px + pw, zy, { color: PALETTE.border, w: 1.3, track: false });
      }
    }

    // Crisp L-shaped frame axes
    this.line(px, py, px, py + ph, { color: PALETTE.slate, w: 1.4, track: false });
    this.line(px, py + ph, px + pw, py + ph, { color: PALETTE.slate, w: 1.4, track: false });

    // Optional threshold reference lines
    for (const hl of (hLines || [])) {
      const rawVal = hl ? (hl.value ?? hl.y) : undefined;
      const numVal = (rawVal === undefined || rawVal === null || rawVal === '') ? NaN : Number(rawVal);
      const gy = Number.isFinite(numVal) ? mapY(numVal) : NaN;
      if (!Number.isFinite(numVal) || !Number.isFinite(gy)) {
        this.warnings.push('axisFrame: non-finite hLine value');
        continue;
      }
      const col = hl.color || PALETTE.orange;
      this.line(px, gy, px + pw, gy, { color: col, w: 1.3, dash: hl.dash !== false ? '5,4' : false, track: false });
      if (hl.label) {
        this.text(px + pw - 160, gy - 16, hl.label, { size: MIN_FONT_PX, color: col, bold: true, align: 'r', w: 156 });
      }
    }
    for (const vl of (vLines || [])) {
      const rawVal = vl ? (vl.value ?? vl.x) : undefined;
      const numVal = (rawVal === undefined || rawVal === null || rawVal === '') ? NaN : Number(rawVal);
      const gx = Number.isFinite(numVal) ? mapX(numVal) : NaN;
      if (!Number.isFinite(numVal) || !Number.isFinite(gx)) {
        this.warnings.push('axisFrame: non-finite vLine value');
        continue;
      }
      const col = vl.color || PALETTE.teal;
      this.line(gx, py, gx, py + ph, { color: col, w: 1.3, dash: vl.dash !== false ? '5,4' : false, track: false });
      if (vl.label) {
        this.text(gx + 6, py + 4, vl.label, { size: MIN_FONT_PX, color: col, bold: true });
      }
    }

    if (xLabel) {
      const xl = xUnit ? `${xLabel} (${xUnit})` : xLabel;
      this.ctext(px + pw / 2, py + ph + 23, xl, { size: 11.5, color: PALETTE.sub, bold: true });
    }
    if (yLabel) {
      const yl = yUnit ? `${yLabel} (${yUnit})` : yLabel;
      const ly = py + ph / 2;
      const lx = x + 13;
      this.els.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-family="${FONT_SANS}" font-size="11.5" font-weight="700" fill="${PALETTE.sub}" text-anchor="middle" transform="rotate(-90 ${lx.toFixed(1)} ${ly.toFixed(1)})">${escXml(yl)}</text>`);
    }

    const self = this;
    const withClip = (clip, fn) => (clip ? self.clipRect(px, py, pw, ph, fn) : fn());

    const plotParametric = (fn, {
      tMin = 0, tMax = 1, samples = 64, color = PALETTE.blue, w: lw = 2.4,
      dash = false, clip = true, opacity = 1
    } = {}) => {
      const pts = [];
      const n = Math.max(4, samples);
      for (let i = 0; i <= n; i++) {
        const t = tMin + ((tMax - tMin) * i) / n;
        const val = fn(t);
        if (!Array.isArray(val) || !Number.isFinite(val[0]) || !Number.isFinite(val[1])) continue;
        pts.push(mapRaw(val[0], val[1]));
      }
      if (pts.length < 2) return [];
      const d = pts.map(([ax, ay], i) => `${i === 0 ? 'M' : 'L'} ${ax.toFixed(1)},${ay.toFixed(1)}`).join(' ');
      withClip(clip, () => self.path(d, { color, w: lw, dash, opacity }));
      return pts;
    };

    const plotFn = (fn, {
      xMin = x0, xMax = x1, samples = 64, color = PALETTE.blue, w: lw = 2.4,
      dash = false, clip = true, opacity = 1,
      areaFill = null, areaTo = y0, areaOpacity = 0.28,
      label = '', labelAt = null, labelDy = -16, labelAlign = 'r'
    } = {}) => {
      const ySpan = Math.max(1e-9, Math.abs(y1 - y0));
      const yMid = (y0 + y1) / 2;
      const maxDev = 20 * ySpan;
      const maxJump = 5 * ySpan;
      const segments = [];
      let curSeg = [];
      let prevVy = null;
      const n = Math.max(4, samples);
      for (let i = 0; i <= n; i++) {
        const vx = xMin + ((xMax - xMin) * i) / n;
        const vy = fn(vx);
        const valid = Number.isFinite(vy) && Math.abs(vy - yMid) <= maxDev;
        if (!valid) {
          if (curSeg.length >= 2) segments.push(curSeg);
          curSeg = [];
          prevVy = null;
          continue;
        }
        if (prevVy !== null && Math.abs(vy - prevVy) > maxJump) {
          if (curSeg.length >= 2) segments.push(curSeg);
          curSeg = [];
        }
        curSeg.push(mapRaw(vx, vy));
        prevVy = vy;
      }
      if (curSeg.length >= 2) segments.push(curSeg);
      if (!segments.length) return [];
      const d = segments
        .map(seg => seg.map(([ax, ay], i) => `${i === 0 ? 'M' : 'L'} ${ax.toFixed(1)},${ay.toFixed(1)}`).join(' '))
        .join(' ');
      withClip(clip, () => {
        if (areaFill) {
          const baseY = rawMapY(areaTo);
          const areaD = segments.map(seg => {
            const segD = seg.map(([ax, ay], i) => `${i === 0 ? 'M' : 'L'} ${ax.toFixed(1)},${ay.toFixed(1)}`).join(' ');
            const first = seg[0], last = seg[seg.length - 1];
            return `${segD} L ${last[0].toFixed(1)},${baseY.toFixed(1)} L ${first[0].toFixed(1)},${baseY.toFixed(1)} Z`;
          }).join(' ');
          self.els.push(`<path d="${areaD}" fill="${areaFill}" opacity="${areaOpacity}" stroke="none"/>`);
        }
        self.path(d, { color, w: lw, dash, opacity });
      });
      if (label) {
        const lxVal = labelAt !== null ? labelAt : xMin + (xMax - xMin) * 0.92;
        const lyVal = fn(lxVal);
        if (Number.isFinite(lyVal)) {
          const [sx, sy] = map(lxVal, lyVal);
          const tw = estimateTextWidth(label, 11.5);
          const tx = labelAlign === 'r' ? Math.min(px + pw - tw - 2, sx - tw) : (labelAlign === 'c' ? sx - tw / 2 : sx);
          self.text(Math.max(px + 2, tx), Math.max(py + 2, Math.min(py + ph - 16, sy + labelDy)), label, {
            size: 11.5, color, bold: true, align: labelAlign, w: tw
          });
        }
      }
      return segments.flat();
    };

    const shadeBetween = (fnTop, fnBot, {
      xMin = x0, xMax = x1, samples = 48, fill = PALETTE.blueFill,
      edge = 'none', opacity = 0.45, clip = true,
      label = '', labelColor = PALETTE.blue, labelPos = null
    } = {}) => {
      const topFn = typeof fnTop === 'function' ? fnTop : () => Number(fnTop);
      const botFn = typeof fnBot === 'function' ? fnBot : () => Number(fnBot);
      const upper = [], lower = [];
      const n = Math.max(4, samples);
      for (let i = 0; i <= n; i++) {
        const vx = xMin + ((xMax - xMin) * i) / n;
        const ytVal = topFn(vx), ybVal = botFn(vx);
        if (!Number.isFinite(ytVal) || !Number.isFinite(ybVal)) continue;
        upper.push(mapRaw(vx, ytVal));
        lower.push(mapRaw(vx, ybVal));
      }
      if (upper.length < 2) return;
      const polyPts = [...upper, ...lower.reverse()];
      const ptsStr = polyPts.map(([ax, ay]) => `${ax.toFixed(1)},${ay.toFixed(1)}`).join(' ');
      withClip(clip, () => {
        self.els.push(`<polygon points="${ptsStr}" fill="${fill}" stroke="${edge}" stroke-width="${edge === 'none' ? 0 : 1.1}" opacity="${opacity}"/>`);
      });
      if (label) {
        let cx, cy;
        if (Array.isArray(labelPos)) {
          [cx, cy] = map(labelPos[0], labelPos[1]);
        } else {
          const midX = (xMin + xMax) / 2;
          const midY = (topFn(midX) + botFn(midX)) / 2;
          [cx, cy] = map(midX, midY);
        }
        const tw = estimateTextWidth(label, MIN_FONT_PX);
        self.text(cx - tw / 2, cy - 7, label, { size: MIN_FONT_PX, color: labelColor, bold: true, align: 'c', w: tw });
      }
    };

    const dropGuides = (vx, vy, {
      color = PALETTE.grayEdge, dash = '4,3', w: lw = 1.1,
      toX = true, toY = true, xLabel: xl = '', yLabel: yl = ''
    } = {}) => {
      const [sx, sy] = map(vx, vy);
      if (toX) {
        self.line(sx, sy, sx, py + ph, { color, w: lw, dash, track: false });
        if (xl) self.ctext(sx, py + ph + 7, xl, { size: MIN_FONT_PX, color, bold: true, mono: true, track: false });
      }
      if (toY) {
        self.line(px, sy, sx, sy, { color, w: lw, dash, track: false });
        if (yl) self.text(x, sy - 6, yl, { size: MIN_FONT_PX, color, bold: true, mono: true, align: 'r', w: pl - 8, track: false });
      }
    };

    const transformedGrid = (fn, {
      xRange = [Math.ceil(x0), Math.floor(x1)],
      yRange = [Math.ceil(y0), Math.floor(y1)],
      step = 1, samples = 24, color = PALETTE.blueEdge, w: lw = 1.0,
      opacity = 0.5, dash = false, clip = true
    } = {}) => {
      withClip(clip, () => {
        const s = Math.max(0.1, step);
        for (let gx = xRange[0]; gx <= xRange[1] + 1e-6; gx += s) {
          const pts = [];
          for (let i = 0; i <= samples; i++) {
            const gy = yRange[0] + ((yRange[1] - yRange[0]) * i) / samples;
            const [tx, ty] = fn(gx, gy);
            pts.push(mapRaw(tx, ty));
          }
          const d = pts.map(([ax, ay], i) => `${i === 0 ? 'M' : 'L'} ${ax.toFixed(1)},${ay.toFixed(1)}`).join(' ');
          self.path(d, { color, w: lw, dash, opacity });
        }
        for (let gy = yRange[0]; gy <= yRange[1] + 1e-6; gy += s) {
          const pts = [];
          for (let i = 0; i <= samples; i++) {
            const gx = xRange[0] + ((xRange[1] - xRange[0]) * i) / samples;
            const [tx, ty] = fn(gx, gy);
            pts.push(mapRaw(tx, ty));
          }
          const d = pts.map(([ax, ay], i) => `${i === 0 ? 'M' : 'L'} ${ax.toFixed(1)},${ay.toFixed(1)}`).join(' ');
          self.path(d, { color, w: lw, dash, opacity });
        }
      });
    };

    const dataVector = (xA, yA, xB, yB, opts = {}) => {
      const [sx1, sy1] = mapRaw(xA, yA);
      const [sx2, sy2] = mapRaw(xB, yB);
      return self.vector(sx1, sy1, sx2, sy2, opts);
    };

    const box = new Box(x, y, w, h);
    const plotBox = new Box(px, py, pw, ph);
    this._checkBounds(box, 'axisFrame');
    return {
      box, plotBox, xDomain: [x0, x1], yDomain: [y0, y1],
      map, mapRaw, mapX, mapY,
      plotFn, plotParametric, shadeBetween, dropGuides, transformedGrid, vector: dataVector
    };
  }

  /**
   * Bridge the same numeric coordinate across two coordinated `axisFrame` instances
   * (`axis: 'x'` for vertically stacked shared-X plots, `'y'` for horizontally aligned shared-Y plots).
   */
  linkValue(axA, axB, val, {
    axis = 'x', color = PALETTE.plumEdge, w = 1.3, dash = '4,3', label = '', labelSide = 'right'
  } = {}) {
    if (axis === 'y') {
      const left = axA.plotBox.l <= axB.plotBox.l ? axA : axB;
      const right = left === axA ? axB : axA;
      const y1 = left.mapY(val), y2 = right.mapY(val);
      this.line(left.plotBox.r, y1, right.box.l, y2, { color, w, dash, track: false });
      if (label) {
        const mx = (left.plotBox.r + right.box.l) / 2;
        const my = (y1 + y2) / 2;
        this.ctext(mx, labelSide === 'below' ? my + 4 : my - 16, label, { size: MIN_FONT_PX, color, bold: true });
      }
      return;
    }
    const top = axA.plotBox.t <= axB.plotBox.t ? axA : axB;
    const bot = top === axA ? axB : axA;
    const x1 = top.mapX(val), x2 = bot.mapX(val);
    this.line(x1, top.plotBox.b, x2, bot.plotBox.t, { color, w, dash, track: false });
    if (label) {
      const mx = (x1 + x2) / 2;
      const my = (top.plotBox.b + bot.plotBox.t) / 2 - 7;
      const tw = estimateTextWidth(label, MIN_FONT_PX);
      const tx = labelSide === 'left' ? mx - tw - 6 : mx + 6;
      this.text(tx, my, label, { size: MIN_FONT_PX, color, bold: true, align: labelSide === 'left' ? 'r' : 'l', w: tw });
    }
  }

  /**
   * Highlight `dstAxis`'s domain window inside `srcAxis` and draw non-intrusive dashed zoom connectors
   * linking the magnified neighborhood to `dstAxis` (stopping cleanly before `dstAxis` tick labels).
   */
  linkZoom(srcAxis, dstAxis, {
    color = PALETTE.plumEdge, fill = PALETTE.plumFill, fillOpacity = 0.2,
    w = 1.2, dash = '4,3', domain = null
  } = {}) {
    const [dx0, dx1] = (domain && domain.x) || dstAxis.xDomain;
    const [dy0, dy1] = (domain && domain.y) || dstAxis.yDomain;
    const [sx1, syTop] = srcAxis.map(dx0, dy1);
    const [sx2, syBot] = srcAxis.map(dx1, dy0);
    const rx = Math.min(sx1, sx2), ry = Math.min(syTop, syBot);
    const rw = Math.max(4, Math.abs(sx2 - sx1)), rh = Math.max(4, Math.abs(syBot - syTop));
    this.clipRect(srcAxis.plotBox.l, srcAxis.plotBox.t, srcAxis.plotBox.w, srcAxis.plotBox.h, () => {
      this.els.push(
        `<rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" ` +
        `fill="${fill}" fill-opacity="${fillOpacity}" stroke="${color}" stroke-width="${w}" stroke-dasharray="${dash}"/>`
      );
    });
    // Connect cleanly based on relative placement without crossing dstAxis's Y-tick gutter
    const horizontal = Math.abs(dstAxis.plotBox.cx - srcAxis.plotBox.cx) >= Math.abs(dstAxis.plotBox.cy - srcAxis.plotBox.cy);
    if (horizontal) {
      if (dstAxis.plotBox.l >= srcAxis.plotBox.r) {
        const dstX = dstAxis.box.l - 2;
        this.line(rx + rw, ry, dstX, dstAxis.plotBox.t, { color, w: Math.max(1, w - 0.1), dash, track: false });
        this.line(rx + rw, ry + rh, dstX, dstAxis.plotBox.b, { color, w: Math.max(1, w - 0.1), dash, track: false });
      } else {
        this.line(rx, ry, dstAxis.plotBox.r, dstAxis.plotBox.t, { color, w: Math.max(1, w - 0.1), dash, track: false });
        this.line(rx, ry + rh, dstAxis.plotBox.r, dstAxis.plotBox.b, { color, w: Math.max(1, w - 0.1), dash, track: false });
      }
    } else if (dstAxis.plotBox.t >= srcAxis.plotBox.b) {
      this.line(rx, ry + rh, dstAxis.plotBox.l, dstAxis.plotBox.t, { color, w: Math.max(1, w - 0.1), dash, track: false });
      this.line(rx + rw, ry + rh, dstAxis.plotBox.r, dstAxis.plotBox.t, { color, w: Math.max(1, w - 0.1), dash, track: false });
    } else {
      this.line(rx, ry, dstAxis.plotBox.l, dstAxis.plotBox.b, { color, w: Math.max(1, w - 0.1), dash, track: false });
      this.line(rx + rw, ry, dstAxis.plotBox.r, dstAxis.plotBox.b, { color, w: Math.max(1, w - 0.1), dash, track: false });
    }
    return new Box(rx, ry, rw, rh);
  }

  /**
   * Automatic collision-free hierarchical tree layout (AST, call graph, class/module hierarchy).
   * root: `{ label, sub?, highlight?, fill?, edge?, color?, children?: [...] }`
   * direction: `'td'` (top-down) | `'lr'` (left-right)
   * Returns `{ box, nodes }`.
   */
  treeDiagram(x, y, w, h, root, {
    direction = 'td', nodeW = 118, nodeH = 38, size = 11.5, rx = 7
  } = {}) {
    if (!root) return { box: new Box(x, y, w, h), nodes: [] };
    const isTD = direction !== 'lr';

    let maxDepth = 0;
    const countLeaves = (n, d) => {
      if (d > maxDepth) maxDepth = d;
      const kids = Array.isArray(n.children) ? n.children : [];
      if (!kids.length) return 1;
      return kids.reduce((acc, k) => acc + countLeaves(k, d + 1), 0);
    };
    const totalLeaves = Math.max(1, countLeaves(root, 0));

    // Auto-fit node dimensions gently to guarantee zero sibling overlap inside (x, y, w, h)
    const nw = isTD ? Math.min(nodeW, Math.max(58, (w / totalLeaves) - 14)) : Math.min(nodeW, Math.max(70, (w / (maxDepth + 1)) - 22));
    const nh = isTD ? Math.min(nodeH, Math.max(28, (h / (maxDepth + 1)) - 22)) : Math.min(nodeH, Math.max(26, (h / totalLeaves) - 10));
    const depthSpan = maxDepth > 0
      ? ((isTD ? (h - nh) : (w - nw)) / maxDepth)
      : 0;
    const leafSpan = totalLeaves > 1
      ? ((isTD ? (w - nw) : (h - nh)) / (totalLeaves - 1))
      : 0;

    let leafCursor = 0;
    const placed = [];
    const edges = [];

    const layout = (n, d) => {
      const kids = Array.isArray(n.children) ? n.children : [];
      let primary;
      if (!kids.length) {
        primary = totalLeaves === 1
          ? (isTD ? x + (w - nw) / 2 : y + (h - nh) / 2)
          : (isTD ? x : y) + leafCursor * leafSpan;
        leafCursor++;
      } else {
        const kidPos = kids.map(k => layout(k, d + 1));
        primary = (kidPos[0].primary + kidPos[kidPos.length - 1].primary) / 2;
        for (const kp of kidPos) edges.push([n, kp.node]);
      }
      const nx = isTD ? primary : x + d * depthSpan;
      const ny = isTD ? y + d * depthSpan : primary;
      const entry = { node: n, depth: d, primary, box: new Box(nx, ny, nw, nh) };
      placed.push(entry);
      return entry;
    };

    layout(root, 0);
    const byNode = new Map(placed.map(p => [p.node, p]));

    // Draw smooth cubic Bezier connectors first (behind nodes)
    for (const [pNode, cNode] of edges) {
      const p = byNode.get(pNode).box;
      const c = byNode.get(cNode).box;
      const isHi = Boolean(pNode.highlight && cNode.highlight);
      const col = isHi ? PALETTE.blue : PALETTE.border;
      const lw = isHi ? 2.0 : 1.3;
      let dStr;
      if (isTD) {
        const x1 = p.cx, y1 = p.b, x2 = c.cx, y2 = c.t, my = (y1 + y2) / 2;
        dStr = `M ${x1.toFixed(1)},${y1.toFixed(1)} C ${x1.toFixed(1)},${my.toFixed(1)} ${x2.toFixed(1)},${my.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
      } else {
        const x1 = p.r, y1 = p.cy, x2 = c.l, y2 = c.cy, mx = (x1 + x2) / 2;
        dStr = `M ${x1.toFixed(1)},${y1.toFixed(1)} C ${mx.toFixed(1)},${y1.toFixed(1)} ${mx.toFixed(1)},${y2.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
      }
      this.els.push(`<path d="${dStr}" fill="none" stroke="${col}" stroke-width="${lw}" stroke-linecap="round"/>`);
    }

    // Draw nodes
    const sz = Math.max(MIN_FONT_PX, size);
    for (const { node, box: nb } of placed) {
      const isHi = Boolean(node.highlight);
      const fill = node.fill || (isHi ? PALETTE.blueFill : PALETTE.bg);
      const edge = node.edge || (isHi ? PALETTE.blueEdge : PALETTE.border);
      const color = node.color || (isHi ? PALETTE.navy : PALETTE.ink);
      this.els.push(`<rect x="${nb.x.toFixed(1)}" y="${nb.y.toFixed(1)}" width="${nb.w.toFixed(1)}" height="${nb.h.toFixed(1)}" rx="${rx}" fill="${fill}" stroke="${edge}" stroke-width="${isHi ? 1.6 : 1.15}"/>`);
      const hasSub = Boolean(node.sub) && nb.h >= 36;
      const ly = hasSub ? nb.y + nb.h * 0.22 : nb.y + (nb.h - sz * 0.92) / 2;
      this.text(nb.x + 5, ly, node.label || '', { size: sz, color, bold: isHi || hasSub, align: 'c', w: nb.w - 10, track: false });
      if (hasSub) {
        this.text(nb.x + 5, nb.y + nb.h * 0.56, node.sub, { size: MIN_FONT_PX, color: PALETTE.muted, mono: true, align: 'c', w: nb.w - 10, track: false });
      }
    }

    const box = new Box(x, y, w, h);
    this._checkBounds(box, 'treeDiagram');
    return { box, nodes: placed };
  }

  // -------------------------------------------------------------------------
  // Boxes, Ribbons, Badges, Arrows (Backward-Compatible Core)
  // -------------------------------------------------------------------------
  box(x, y, w, h, str = '', {
    fill = PALETTE.bg, edge = PALETTE.grayEdge, color = PALETTE.ink,
    size = 12, bold = false, align = 'c', rx = 7, lw = 1.2, dash = false, mono = false, padX = 10
  } = {}) {
    const da = dash ? ' stroke-dasharray="5,4"' : '';
    const st = edge === 'none' ? 'none' : edge;
    this.els.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx}" fill="${fill}" stroke="${st}" stroke-width="${lw}"${da}/>`);
    const b = new Box(x, y, w, h);
    this._checkBounds(b, `box "${stripInlineMarks(str).slice(0, 16)}"`);
    if (str) {
      if (size < MIN_FONT_PX) this.warnings.push(`box text ${size}px < ${MIN_FONT_PX}px`);
      const lines = String(str).split('\n');
      const lh = size * 1.38;
      const tw = Math.max(...lines.map(l => estimateTextWidth(l, size)));
      const th = (lines.length - 1) * lh + size * 0.88;
      if (tw > w - padX + 4) this.warnings.push(`text wider than box (${tw.toFixed(0)}>${(w - padX).toFixed(0)}): "${stripInlineMarks(str).replace(/\n/g, ' ').slice(0, 24)}"`);
      if (th > h + 2) this.warnings.push(`text taller than box (${th.toFixed(0)}>${h.toFixed(0)}): "${stripInlineMarks(str).replace(/\n/g, ' ').slice(0, 24)}"`);
      this.text(x + padX / 2, y + (h - th) / 2, str, { size, color, bold, align, w: w - padX, mono, track: false });
    }
    return b;
  }

  /**
   * Draw an expansion/contraction projection ribbon (trapezoid fan) between two vertical spans
   * to visualize dimension scaling (e.g., d -> 4d, fan-out, feature projection).
   */
  projectionRibbon(x1, y1Top, y1Bot, x2, y2Top, y2Bot, { fill = PALETTE.blueFill, edge = PALETTE.blueEdge, opacity = 0.75, lw = 1.0 } = {}) {
    this.els.push(
      `<polygon points="${x1.toFixed(1)},${y1Top.toFixed(1)} ${x2.toFixed(1)},${y2Top.toFixed(1)} ${x2.toFixed(1)},${y2Bot.toFixed(1)} ${x1.toFixed(1)},${y1Bot.toFixed(1)}" fill="${fill}" stroke="${edge}" stroke-width="${lw}" opacity="${opacity}"/>`
    );
    this._ribbons.push(new Box(Math.min(x1, x2), Math.min(y1Top, y2Top), Math.abs(x2 - x1), Math.max(y1Bot, y2Bot) - Math.min(y1Top, y2Top)));
  }

  badge(cx, cy, label, { r = 11, fill = PALETTE.navy, color = PALETTE.bg } = {}) {
    this.els.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${fill}"/>`);
    this.els.push(`<text x="${cx.toFixed(1)}" y="${(cy + 4.2).toFixed(1)}" font-family="${FONT_SANS}" font-size="11.5" font-weight="700" fill="${color}" text-anchor="middle">${escXml(label)}</text>`);
  }

  arrow(pts, { color = PALETTE.slate, w = 1.8, dash = false, head = true, allowDiagonal = false, label = '', lsize = 11, lpos = 0.5, lside = 'above' } = {}) {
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
    let ownTextIdx = -1;
    if (label) {
      ownTextIdx = this._texts.length;
      let bestIdx = 0, bestLen = -1;
      for (let i = 0; i < pts.length - 1; i++) {
        const segLen = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        if (segLen > bestLen) { bestLen = segLen; bestIdx = i; }
      }
      const [x1, y1] = pts[bestIdx], [x2, y2] = pts[bestIdx + 1];
      const mx = x1 + (x2 - x1) * lpos;
      const my = y1 + (y2 - y1) * lpos;
      const lines = String(label).split('\n');
      const tw = Math.max(...lines.map(l => estimateTextWidth(l, lsize)));
      const th = lines.length * lsize * 1.35;
      if (Math.abs(y1 - y2) < 1) {
        const ly = lside === 'below' ? my + 4 : my - th - 4;
        this.text(mx - tw / 2, ly, label, { size: lsize, color, bold: true, align: 'c', w: tw });
      } else {
        const lx = lside === 'left' ? mx - tw - 6 : mx + 6;
        this.text(lx, my - th / 2, label, { size: lsize, color, bold: true, align: lside === 'left' ? 'r' : 'l', w: tw });
      }
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const [sx1, sy1] = pts[i], [sx2, sy2] = pts[i + 1];
      this._segments.push({ x1: sx1, y1: sy1, x2: sx2, y2: sy2, ownTextIdx, kind: 'arrow' });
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

  /**
   * Proportional curved flow / concentration ribbons (Sankey-style mass flow).
   * Spec: { sources: [{ id, label, value, color?, fill?, edge? }], targets: [{ id, label, value?, color?, fill?, edge? }], flows: [{ from, to, value, color?, fill?, opacity?, label? }] }
   */
  massFlow(x, y, w, h, spec, {
    orientation = 'horizontal',
    bandW = 16,
    gap = 12,
    opacity = 0.36,
    stroke = null,
    strokeW = 0.8,
    labelSize = 11,
    rx = 4
  } = {}) {
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) {
      this.warnings.push('massFlow: invalid/non-finite bounds');
      return new Box(x, y, w, h);
    }
    const sources = Array.isArray(spec?.sources) ? spec.sources : [];
    const targets = Array.isArray(spec?.targets) ? spec.targets : [];
    const flows = Array.isArray(spec?.flows) ? spec.flows : [];
    if (!sources.length || !targets.length || !flows.length) {
      this.warnings.push('massFlow: sources, targets, and flows must be non-empty');
      return new Box(x, y, w, h);
    }

    const validFlows = [];
    const outSum = new Map();
    const inSum = new Map();
    flows.forEach((f, idx) => {
      const v = (f && f.value !== undefined && f.value !== null && f.value !== '') ? Number(f.value) : NaN;
      if (!f || !f.from || !f.to || !Number.isFinite(v) || v <= 0) {
        this.warnings.push(`massFlow: invalid/non-finite flow value at index ${idx}`);
        return;
      }
      validFlows.push({ ...f, _v: v });
      outSum.set(f.from, (outSum.get(f.from) || 0) + v);
      inSum.set(f.to, (inSum.get(f.to) || 0) + v);
    });
    if (!validFlows.length) return new Box(x, y, w, h);

    const resolveNodes = (list, sumMap, role) => {
      const res = [];
      list.forEach((n, idx) => {
        const hasExplicit = n && n.value !== undefined && n.value !== null && n.value !== '';
        const v = hasExplicit ? Number(n.value) : (sumMap.get(n?.id) || 0);
        if (!n || !n.id || !Number.isFinite(v) || v <= 0) {
          this.warnings.push(`massFlow: invalid/non-finite ${role} value at index ${idx}`);
          return;
        }
        res.push({ ...n, _v: v });
      });
      return res;
    };

    const srcNodes = resolveNodes(sources, outSum, 'source');
    const tgtNodes = resolveNodes(targets, inSum, 'target');
    if (!srcNodes.length || !tgtNodes.length) return new Box(x, y, w, h);

    const isHoriz = orientation !== 'vertical';
    const srcTotal = srcNodes.reduce((a, n) => a + n._v, 0);
    const tgtTotal = tgtNodes.reduce((a, n) => a + n._v, 0);
    const maxTotal = Math.max(srcTotal, tgtTotal);
    if (!Number.isFinite(maxTotal) || maxTotal <= 0) return new Box(x, y, w, h);

    const sz = Math.max(MIN_FONT_PX, labelSize);
    if (isHoriz) {
      const maxSrcLbl = Math.max(0, ...srcNodes.map(n => n.label ? estimateTextWidth(n.label, sz) : 0));
      const maxTgtLbl = Math.max(0, ...tgtNodes.map(n => n.label ? estimateTextWidth(n.label, sz) : 0));
      const leftPad = maxSrcLbl > 0 ? Math.min(w * 0.28, maxSrcLbl + 12) : 0;
      const rightPad = maxTgtLbl > 0 ? Math.min(w * 0.28, maxTgtLbl + 12) : 0;
      const srcX = x + leftPad;
      const tgtX = x + w - rightPad - bandW;
      const availSrcH = Math.max(12, h - gap * Math.max(0, srcNodes.length - 1));
      const availTgtH = Math.max(12, h - gap * Math.max(0, tgtNodes.length - 1));
      const unitScale = Math.min(availSrcH / srcTotal, availTgtH / tgtTotal);

      const layoutSide = (nodes, bx, side) => {
        const totalDrawH = nodes.reduce((a, n) => a + n._v * unitScale, 0) + gap * Math.max(0, nodes.length - 1);
        let cy = y + (h - totalDrawH) / 2;
        const map = new Map();
        const placedLabels = [];
        for (const n of nodes) {
          const bh = Math.max(4, n._v * unitScale);
          const fill = n.fill || PALETTE.blueFill;
          const edge = n.edge || n.color || PALETTE.blueEdge;
          this.els.push(`<rect x="${bx.toFixed(1)}" y="${cy.toFixed(1)}" width="${bandW.toFixed(1)}" height="${bh.toFixed(1)}" rx="${rx}" fill="${fill}" stroke="${edge}" stroke-width="1.2"/>`);
          if (n.label) {
            const minY = y;
            const maxY = Math.max(minY, y + h - sz * 1.2);
            const rawTy = cy + (bh - sz * 1.1) / 2;
            const ty = Math.max(minY, Math.min(maxY, rawTy));
            placedLabels.push({ node: n, ty, minY, maxY });
          }
          map.set(n.id, { x: bx, y: cy, h: bh, v: n._v, cursor: cy, node: n });
          cy += bh + gap;
        }
        // Enforce minimum vertical separation between adjacent labels on the same side
        const minStep = sz * 1.35;
        for (let idx = 1; idx < placedLabels.length; idx++) {
          if (placedLabels[idx].ty < placedLabels[idx - 1].ty + minStep) {
            placedLabels[idx].ty = Math.min(placedLabels[idx].maxY, placedLabels[idx - 1].ty + minStep);
          }
        }
        for (let idx = placedLabels.length - 2; idx >= 0; idx--) {
          if (placedLabels[idx].ty > placedLabels[idx + 1].ty - minStep) {
            placedLabels[idx].ty = Math.max(placedLabels[idx].minY, placedLabels[idx + 1].ty - minStep);
          }
        }
        for (const pl of placedLabels) {
          if (side === 'left' && leftPad > 4) {
            this.text(x, pl.ty, pl.node.label, { size: sz, color: pl.node.color || PALETTE.ink, bold: true, align: 'r', w: leftPad - 8 });
          } else if (side === 'right' && rightPad > 4) {
            this.text(bx + bandW + 8, pl.ty, pl.node.label, { size: sz, color: pl.node.color || PALETTE.ink, bold: true, align: 'l', w: rightPad - 8 });
          }
        }
        return map;
      };

      const srcMap = layoutSide(srcNodes, srcX, 'left');
      const tgtMap = layoutSide(tgtNodes, tgtX, 'right');
      const x1 = srcX + bandW;
      const x2 = tgtX;
      const midX = (x1 + x2) / 2;

      for (const f of validFlows) {
        const s = srcMap.get(f.from);
        const t = tgtMap.get(f.to);
        if (!s || !t) {
          this.warnings.push(`massFlow: unknown flow endpoint "${f.from}" -> "${f.to}"`);
          continue;
        }
        const sh = (f._v / s.v) * s.h;
        const th = (f._v / t.v) * t.h;
        const sy0 = s.cursor, sy1 = sy0 + sh;
        const ty0 = t.cursor, ty1 = ty0 + th;
        s.cursor = sy1;
        t.cursor = ty1;
        if (![x1, x2, midX, sy0, sy1, ty0, ty1].every(Number.isFinite)) continue;
        const d =
          `M ${x1.toFixed(1)} ${sy0.toFixed(1)} ` +
          `C ${midX.toFixed(1)} ${sy0.toFixed(1)}, ${midX.toFixed(1)} ${ty0.toFixed(1)}, ${x2.toFixed(1)} ${ty0.toFixed(1)} ` +
          `L ${x2.toFixed(1)} ${ty1.toFixed(1)} ` +
          `C ${midX.toFixed(1)} ${ty1.toFixed(1)}, ${midX.toFixed(1)} ${sy1.toFixed(1)}, ${x1.toFixed(1)} ${sy1.toFixed(1)} Z`;
        const fill = f.fill || f.color || s.node.edge || PALETTE.blue;
        const op = Number.isFinite(Number(f.opacity)) ? Number(f.opacity) : opacity;
        const stAttr = (f.stroke || stroke) ? ` stroke="${f.stroke || stroke}" stroke-width="${strokeW}"` : '';
        this.els.push(`<path d="${d}" fill="${fill}" fill-opacity="${op.toFixed(2)}"${stAttr}/>`);
        if (f.label) {
          const ly = (sy0 + sy1 + ty0 + ty1) / 4 - sz * 0.55;
          this.ctext(midX, ly, f.label, { size: sz, color: f.color || PALETTE.navy, bold: true });
        }
      }
    } else {
      // Vertical top-to-bottom mass flow
      const topPad = sz + 8;
      const botPad = sz + 8;
      const srcY = y + topPad;
      const tgtY = y + h - botPad - bandW;
      const availSrcW = Math.max(12, w - gap * Math.max(0, srcNodes.length - 1));
      const availTgtW = Math.max(12, w - gap * Math.max(0, tgtNodes.length - 1));
      const unitScale = Math.min(availSrcW / srcTotal, availTgtW / tgtTotal);

      const layoutRowSide = (nodes, by, side) => {
        const totalDrawW = nodes.reduce((a, n) => a + n._v * unitScale, 0) + gap * Math.max(0, nodes.length - 1);
        let cx = x + (w - totalDrawW) / 2;
        const map = new Map();
        for (const n of nodes) {
          const bw = Math.max(6, n._v * unitScale);
          const fill = n.fill || PALETTE.blueFill;
          const edge = n.edge || n.color || PALETTE.blueEdge;
          this.els.push(`<rect x="${cx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bandW.toFixed(1)}" rx="${rx}" fill="${fill}" stroke="${edge}" stroke-width="1.2"/>`);
          if (n.label) {
            const ly = side === 'top' ? y : (by + bandW + 4);
            this.ctext(cx + bw / 2, ly, n.label, { size: sz, color: n.color || PALETTE.ink, bold: true });
          }
          map.set(n.id, { x: cx, y: by, w: bw, v: n._v, cursor: cx, node: n });
          cx += bw + gap;
        }
        return map;
      };

      const srcMap = layoutRowSide(srcNodes, srcY, 'top');
      const tgtMap = layoutRowSide(tgtNodes, tgtY, 'bottom');
      const y1 = srcY + bandW;
      const y2 = tgtY;
      const midY = (y1 + y2) / 2;

      for (const f of validFlows) {
        const s = srcMap.get(f.from);
        const t = tgtMap.get(f.to);
        if (!s || !t) {
          this.warnings.push(`massFlow: unknown flow endpoint "${f.from}" -> "${f.to}"`);
          continue;
        }
        const sw = (f._v / s.v) * s.w;
        const tw = (f._v / t.v) * t.w;
        const sx0 = s.cursor, sx1 = sx0 + sw;
        const tx0 = t.cursor, tx1 = tx0 + tw;
        s.cursor = sx1;
        t.cursor = tx1;
        if (![y1, y2, midY, sx0, sx1, tx0, tx1].every(Number.isFinite)) continue;
        const d =
          `M ${sx0.toFixed(1)} ${y1.toFixed(1)} ` +
          `C ${sx0.toFixed(1)} ${midY.toFixed(1)}, ${tx0.toFixed(1)} ${midY.toFixed(1)}, ${tx0.toFixed(1)} ${y2.toFixed(1)} ` +
          `L ${tx1.toFixed(1)} ${y2.toFixed(1)} ` +
          `C ${tx1.toFixed(1)} ${midY.toFixed(1)}, ${sx1.toFixed(1)} ${midY.toFixed(1)}, ${sx1.toFixed(1)} ${y1.toFixed(1)} Z`;
        const fill = f.fill || f.color || s.node.edge || PALETTE.blue;
        const op = Number.isFinite(Number(f.opacity)) ? Number(f.opacity) : opacity;
        const stAttr = (f.stroke || stroke) ? ` stroke="${f.stroke || stroke}" stroke-width="${strokeW}"` : '';
        this.els.push(`<path d="${d}" fill="${fill}" fill-opacity="${op.toFixed(2)}"${stAttr}/>`);
        if (f.label) {
          const lx = (sx0 + sx1 + tx0 + tx1) / 4;
          this.ctext(lx, midY - sz * 0.55, f.label, { size: sz, color: f.color || PALETTE.navy, bold: true });
        }
      }
    }
    return new Box(x, y, w, h);
  }

  /**
   * Zero-dependency pure-math 3D projection scene inside (x, y, w, h).
   * Buffers faces/edges/vectors/points and emits Painter-sorted SVG elements on `flush()`.
   */
  scene3D(x, y, w, h, {
    projection = 'perspective',
    yaw = 38,
    pitch = 24,
    distance = 5.5,
    fov = 45,
    bounds = [-1, 1],
    clip = true,
    lightDir = [0.45, 0.75, 0.5]
  } = {}) {
    const self = this;
    const cam = createCamera3D(x, y, w, h, { projection, yaw, pitch, distance, fov, bounds, lightDir });
    const items = [];
    const labels = [];

    const project = (px, py, pz) => cam.project(px, py, pz);

    const addLine = (a3, b3, { color = PALETTE.slate, w: sw = 1.4, dash = false, opacity = 1, arrow = false } = {}) => {
      if (!isFinitePt3(a3) || !isFinitePt3(b3)) return;
      const p1 = project(a3[0], a3[1], a3[2]);
      const p2 = project(b3[0], b3[1], b3[2]);
      if (!p1 || !p2) return;
      items.push({
        kind: 'line',
        depth: (p1.depth + p2.depth) / 2,
        p1, p2, color, sw, dash, opacity, arrow
      });
    };

    const polygon3D = (pts3D, {
      fill = PALETTE.blueFill,
      stroke = PALETTE.blueEdge,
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

    const wireframe = (vertices, edges, { color = PALETTE.slate, w: sw = 1.3, dash = false, opacity = 0.9 } = {}) => {
      if (!Array.isArray(vertices) || !Array.isArray(edges)) return;
      for (const edge of edges) {
        if (!Array.isArray(edge) || edge.length < 2) continue;
        const a = vertices[edge[0]];
        const b = vertices[edge[1]];
        addLine(a, b, { color, w: sw, dash, opacity });
      }
    };

    const axes3D = ({ len = 1.2, labels: axLabels = ['x', 'y', 'z'], origin = [0, 0, 0], color = PALETTE.sub } = {}) => {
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
          if (lp) labels.push({ x: lp.sx + 4, y: lp.sy - 7, text: lbl, color, size: 11.5, bold: true });
        }
      });
    };

    const surfaceMesh = (fn, {
      xDomain = [-1, 1],
      yDomain = [-1, 1],
      steps = 16,
      fill = PALETTE.blueFill,
      stroke = PALETTE.blueEdge,
      strokeW = 0.75,
      opacity = 0.88,
      shade = true,
      wireframe: showWire = true
    } = {}) => {
      const quads = sampleSurfaceQuads(fn, { xDomain, yDomain, steps });
      for (const quad of quads) {
        polygon3D(quad, {
          fill,
          stroke: showWire ? stroke : 'none',
          strokeW: showWire ? strokeW : 0,
          opacity,
          shade
        });
      }
    };

    const vector3D = (from, to, { color = PALETTE.orange, w: sw = 2.0, label = null, labelDx = null, labelDy = null, halo = true } = {}) => {
      if (!isFinitePt3(from) || !isFinitePt3(to)) return;
      addLine(from, to, { color, w: sw, arrow: true, opacity: 1 });
      if (label) {
        const p1 = project(from[0], from[1], from[2]);
        const p2 = project(to[0], to[1], to[2]);
        if (p2) {
          let dx = labelDx, dy = labelDy, align = 'l';
          if (dx === null || dy === null) {
            const vx = p1 ? (p2.sx - p1.sx) : 1;
            const vy = p1 ? (p2.sy - p1.sy) : -0.6;
            const L = Math.hypot(vx, vy);
            const ux = L > 1e-3 ? vx / L : 1;
            const uy = L > 1e-3 ? vy / L : -0.6;
            const pad = 10;
            if (dx === null) dx = ux * pad;
            if (dy === null) dy = uy * pad - 6;
            align = ux < -0.25 ? 'r' : (ux > 0.25 ? 'l' : 'c');
          } else {
            align = dx < -2 ? 'r' : (dx > 2 ? 'l' : 'c');
          }
          labels.push({ x: p2.sx + dx, y: p2.sy + dy, text: label, color, size: 11.5, bold: true, align, halo: halo !== false });
        }
      }
    };

    const point3D = (pt, { r = 4, fill = PALETTE.orange, stroke = PALETTE.bg, label = null, labelDx = null, labelDy = null, halo = true } = {}) => {
      if (!isFinitePt3(pt)) return;
      const p = project(pt[0], pt[1], pt[2]);
      if (!p) return;
      items.push({ kind: 'point', depth: p.depth - 0.01, p, r, fill, stroke });
      if (label) {
        const dx = labelDx !== null ? labelDx : (r + 5);
        const dy = labelDy !== null ? labelDy : -7;
        const align = dx < -2 ? 'r' : (dx > 2 ? 'l' : 'c');
        labels.push({ x: p.sx + dx, y: p.sy + dy, text: label, color: fill, size: 11, bold: true, align, halo: halo !== false });
      }
    };

    const flush = () => {
      const sorted = sortPainterItems(items);
      const emitAll = () => {
        for (const it of sorted) {
          if (it.kind === 'poly') {
            const ptsStr = it.proj.map(p => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ');
            const stAttr = it.stroke && it.stroke !== 'none'
              ? ` stroke="${it.stroke}" stroke-width="${it.strokeW}" stroke-linejoin="round"`
              : ' stroke="none"';
            self.els.push(`<polygon points="${ptsStr}" fill="${it.fill}" fill-opacity="${it.opacity.toFixed(2)}"${stAttr}/>`);
            if (it.tint) {
              const tintOp = Math.min(0.45, it.tint.alpha * it.opacity);
              self.els.push(`<polygon points="${ptsStr}" fill="${it.tint.color}" fill-opacity="${tintOp.toFixed(3)}" stroke="none"/>`);
            }
          } else if (it.kind === 'line') {
            const dashAttr = it.dash ? ` stroke-dasharray="${typeof it.dash === 'string' ? it.dash : '4,3'}"` : '';
            const dx = it.p2.sx - it.p1.sx, dy = it.p2.sy - it.p1.sy;
            const L = Math.hypot(dx, dy);
            let x2 = it.p2.sx, y2 = it.p2.sy;
            if (it.arrow && L > 6) {
              const hl = 7, hw = 3.6;
              const ux = dx / L, uy = dy / L;
              const px = -uy, py = ux;
              x2 = it.p2.sx - ux * hl;
              y2 = it.p2.sy - uy * hl;
              self.els.push(`<line x1="${it.p1.sx.toFixed(1)}" y1="${it.p1.sy.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${it.color}" stroke-width="${it.sw}" stroke-opacity="${it.opacity.toFixed(2)}" stroke-linecap="round"${dashAttr}/>`);
              self.els.push(`<polygon points="${it.p2.sx.toFixed(1)},${it.p2.sy.toFixed(1)} ${(x2 + px * hw).toFixed(1)},${(y2 + py * hw).toFixed(1)} ${(x2 - px * hw).toFixed(1)},${(y2 - py * hw).toFixed(1)}" fill="${it.color}" fill-opacity="${it.opacity.toFixed(2)}"/>`);
            } else {
              self.els.push(`<line x1="${it.p1.sx.toFixed(1)}" y1="${it.p1.sy.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${it.color}" stroke-width="${it.sw}" stroke-opacity="${it.opacity.toFixed(2)}" stroke-linecap="round"${dashAttr}/>`);
            }
          } else if (it.kind === 'point') {
            self.els.push(`<circle cx="${it.p.sx.toFixed(1)}" cy="${it.p.sy.toFixed(1)}" r="${it.r}" fill="${it.fill}" stroke="${it.stroke}" stroke-width="1.3"/>`);
          }
        }
        for (const lb of labels) {
          self.text(lb.x, lb.y, lb.text, {
            size: lb.size,
            color: lb.color,
            bold: lb.bold,
            align: lb.align || 'l',
            w: 0,
            halo: lb.halo !== false,
            track: false
          });
        }
      };
      if (clip) self.clipRect(x, y, w, h, emitAll);
      else emitAll();
      items.length = 0;
      labels.length = 0;
      return new Box(x, y, w, h);
    };

    return { project, axes3D, wireframe, polygon3D, surfaceMesh, vector3D, point3D, flush };
  }

  render() {
    for (let i = 0; i < this._texts.length; i++) {
      for (let j = i + 1; j < this._texts.length; j++) {
        if (this._texts[i].isTick && this._texts[j].isTick) continue;
        const a = this._texts[i].b, b = this._texts[j].b;
        if (a.l < b.r - 2 && b.l < a.r - 2 && a.t < b.b - 2 && b.t < a.b - 2) {
          this.warnings.push(`text overlap: "${this._texts[i].s}" x "${this._texts[j].s}"`);
        }
      }
    }
    // Check tracked texts straddling stroked ellipse borders
    for (const t of this._texts) {
      const b = t.b;
      const pts = [[b.l, b.t], [b.r, b.t], [b.l, b.b], [b.r, b.b], [b.cx, b.cy]];
      for (const e of this._strokedEllipses) {
        const ds = pts.map(([px, py]) => ((px - e.cx) / e.rx) ** 2 + ((py - e.cy) / e.ry) ** 2);
        if (Math.min(...ds) < 0.90 && Math.max(...ds) > 1.06) {
          this.warnings.push(`text crosses ellipse border: "${t.s}"`);
        }
      }
    }
    // Check projection ribbons crowding stroked ellipses (< 6px horizontal clearance)
    for (const r of this._ribbons) {
      for (const e of this._strokedEllipses) {
        const eBox = new Box(e.cx - e.rx, e.cy - e.ry, e.rx * 2, e.ry * 2);
        if (r.t < eBox.b - 4 && r.b > eBox.t + 4 && r.l < eBox.r + 6 && r.r > eBox.l - 6) {
          this.warnings.push(`ribbon too close to ellipse (leave >= 8px gap)`);
        }
      }
    }
    // Check arrow/leader line segments intersecting unrelated tracked text boxes (Liang-Barsky)
    const segHitsBox = (seg, b) => {
      const dx = seg.x2 - seg.x1;
      const dy = seg.y2 - seg.y1;
      const len = Math.hypot(dx, dy);
      if (len < 6) return false;
      // Trim 4px at both endpoints so intentional anchor proximity does not false-positive
      const padT = Math.min(0.25, 4 / len);
      let t0 = padT;
      let t1 = 1 - padT;
      const xmin = b.l + 1.5, xmax = b.r - 1.5, ymin = b.t + 1.5, ymax = b.b - 1.5;
      if (xmax <= xmin || ymax <= ymin) return false;
      const clip = (p, q) => {
        if (Math.abs(p) < 1e-9) return q >= 0;
        const r = q / p;
        if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
        else { if (r < t0) return false; if (r < t1) t1 = r; }
        return true;
      };
      return clip(-dx, seg.x1 - xmin)
        && clip(dx, xmax - seg.x1)
        && clip(-dy, seg.y1 - ymin)
        && clip(dy, ymax - seg.y1)
        && t0 <= t1;
    };
    const reportedSegHits = new Set();
    for (const seg of this._segments) {
      for (let ti = 0; ti < this._texts.length; ti++) {
        if (ti === seg.ownTextIdx) continue;
        if (segHitsBox(seg, this._texts[ti].b)) {
          const key = `${seg.kind}:${ti}`;
          if (!reportedSegHits.has(key)) {
            reportedSegHits.add(key);
            const kindLabel = seg.kind === 'line' ? 'line' : `${seg.kind} line`;
            this.warnings.push(`${kindLabel} crosses text: "${this._texts[ti].s}"`);
          }
        }
      }
    }
    if (this._flowPulseCount >= 3) {
      this.warnings.push(`prefer flowWave() over ${this._flowPulseCount} independent flowPulse() calls for multi-edge causal flow`);
    }
    const defsBlock = this.defs.length ? `<defs>${this.defs.join('')}</defs>` : '';
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${this.W}" height="${this.H}" viewBox="0 0 ${this.W} ${this.H}">` +
      defsBlock +
      `<rect width="${this.W}" height="${this.H}" fill="${PALETTE.bg}" rx="10"/>` +
      `<rect x="0.5" y="0.5" width="${this.W - 1}" height="${this.H - 1}" fill="none" stroke="${PALETTE.hair}" rx="10"/>` +
      this.els.join('') +
      `</svg>\n`;
    for (const bad of findInvalidSvgGeometry(svg)) {
      this.warnings.push(`invalid non-finite SVG attribute: ${bad}`);
    }
    const audit = auditSvgMarkup(svg, this.uiSpec);
    for (const err of audit.errors) {
      if (err.code === 'text_crosses_box' || err.code === 'text_overflows_box' || err.code === 'raw_latex_in_svg') {
        this.warnings.push(`${err.code}: ${err.message}`);
      }
    }
    for (const warn of audit.warnings) {
      if (warn.code === 'ascii_pseudo_math') {
        this.warnings.push(`${warn.code}: ${warn.message}`);
      }
    }
    return { svg, warnings: this.warnings.slice() };
  }
}

const SVG_GEOM_ATTR_RE = /\b(x|y|width|height|x1|y1|x2|y2|cx|cy|r|rx|ry|d|points|viewBox|transform)\s*=\s*(["'])([^"']*)\2/g;
const NON_FINITE_TOKEN_RE = /\b(?:NaN|Infinity|undefined)\b/;

/**
 * Scan an SVG string for geometry/transform attributes containing NaN, Infinity, or undefined.
 * Returns deduplicated `attr="value"` snippets (capped cleanly at `limit`).
 */
export function findInvalidSvgGeometry(svgText, limit = 10) {
  if (!svgText || typeof svgText !== 'string') return [];
  const found = [];
  const seen = new Set();
  for (const m of svgText.matchAll(SVG_GEOM_ATTR_RE)) {
    const attr = m[1];
    const val = m[3];
    if (!NON_FINITE_TOKEN_RE.test(val)) continue;
    const snippet = `${attr}="${val.length > 48 ? `${val.slice(0, 45)}...` : val}"`;
    if (seen.has(snippet)) continue;
    seen.add(snippet);
    found.push(snippet);
    if (found.length >= limit) break;
  }
  return found;
}

const SVG_RAW_DOLLAR_MATH_RE = /(?<!\\)\$(?!\s)[^$\n]+?(?<!\s)(?<!\\)\$/;
const SVG_RAW_TEX_CMD_RE = /\\(?:tilde|widetilde|hat|widehat|bar|overline|vec|frac|sqrt|alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega|ell|top|infty|mathbb|mathbf|mathrm|text|operatorname|cdot|times|le|leq|ge|geq|ne|neq|approx|equiv|sum|prod|int)\b/;
const SVG_ASCII_PSEUDO_MATH_RE = /\b[A-Za-z]_(?:tilde|hat|bar|prev|new|cur|final)\b/;

function decodeXmlEntities(s) {
  return String(s || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&');
}

function parseTagAttrs(attrStr) {
  const attrs = {};
  const re = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(attrStr || '')) !== null) {
    attrs[m[1]] = m[2] !== undefined ? m[2] : m[3];
  }
  return attrs;
}

function parseTranslateAttr(transform) {
  if (!transform) return { dx: 0, dy: 0 };
  let dx = 0, dy = 0;
  const re = /translate\(\s*([+-]?\d*\.?\d+(?:e[+-]?\d+)?)(?:[\s,]+([+-]?\d*\.?\d+(?:e[+-]?\d+)?))?\s*\)/gi;
  let m;
  while ((m = re.exec(transform)) !== null) {
    dx += Number(m[1]) || 0;
    dy += m[2] !== undefined ? (Number(m[2]) || 0) : 0;
  }
  return { dx, dy };
}

function estimateRenderedTextNode(innerXml, fontSize) {
  let plain = '';
  let em = 0;
  const tokenRe = /<tspan\b([^>]*)>([\s\S]*?)<\/tspan>|([^<]+)/gi;
  let m;
  while ((m = tokenRe.exec(innerXml || '')) !== null) {
    if (m[3] !== undefined) {
      const txt = decodeXmlEntities(m[3]);
      plain += txt;
      em += estimatePlainEm(txt);
    } else {
      const tAttrs = parseTagAttrs(m[1]);
      const txt = decodeXmlEntities(m[2].replace(/<[^>]+>/g, ''));
      plain += txt;
      let scale = 1;
      if (tAttrs['font-size']) {
        const fs = String(tAttrs['font-size']).trim();
        if (fs.endsWith('%')) scale = (parseFloat(fs) || 100) / 100;
        else {
          const px = parseFloat(fs);
          if (Number.isFinite(px) && fontSize > 0) scale = px / fontSize;
        }
      }
      em += estimatePlainEm(txt) * scale;
    }
  }
  return { plain, width: em * fontSize };
}

/**
 * Deterministic standalone SVG geometry, layout, and math-leak auditor.
 * Works on both `SvgCanvas.render()` outputs and arbitrary standalone `.svg` files.
 */
export function auditSvgMarkup(svgText, uiSpec = null) {
  const errors = [];
  const warnings = [];
  if (!svgText || typeof svgText !== 'string') {
    return { ok: true, errors, warnings };
  }
  const spec = uiSpec || buildProjectUiSpec();
  const clr = spec.clearance || {};
  const maxAspectDrift = Number.isFinite(Number(clr.maxViewBoxAspectDriftRatio)) ? Number(clr.maxViewBoxAspectDriftRatio) : 0.02;
  const maxBoxOverflow = Number.isFinite(Number(clr.maxTextBoxOverflowPx)) ? Number(clr.maxTextBoxOverflowPx) : 2;
  const minBoxPadX = Number.isFinite(Number(clr.minBoxInnerPaddingX)) ? Number(clr.minBoxInnerPaddingX) : 6;
  const minBorderGap = Number.isFinite(Number(clr.minTextToBoxBorderGapPx)) ? Number(clr.minTextToBoxBorderGapPx) : 5;
  const minTextGap = Number.isFinite(Number(clr.minTextToTextGapPx)) ? Number(clr.minTextToTextGapPx) : 3;

  // 1. Non-finite geometry/transform attributes
  for (const bad of findInvalidSvgGeometry(svgText)) {
    errors.push({ code: 'non_finite_svg', message: `non-finite SVG attribute: ${bad}` });
  }

  // 2. Parse root <svg> dimensions & viewBox aspect ratio
  const svgOpenMatch = svgText.match(/<svg\b([^>]*)>/i);
  const svgAttrs = svgOpenMatch ? parseTagAttrs(svgOpenMatch[1]) : {};
  let W = parseFloat(svgAttrs.width);
  let H = parseFloat(svgAttrs.height);
  let vx = 0, vy = 0, vw = NaN, vh = NaN;
  if (svgAttrs.viewBox) {
    const parts = svgAttrs.viewBox.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite)) {
      [vx, vy, vw, vh] = parts;
    }
  }
  if (Number.isFinite(W) && Number.isFinite(H) && W > 0 && H > 0 && Number.isFinite(vw) && Number.isFinite(vh) && vw > 0 && vh > 0) {
    const whRatio = W / H;
    const vbRatio = vw / vh;
    if (Math.abs(whRatio - vbRatio) / vbRatio > maxAspectDrift) {
      errors.push({
        code: 'viewbox_aspect_mismatch',
        message: `width/height ratio (${whRatio.toFixed(3)}) mismatches viewBox ratio (${vbRatio.toFixed(3)})`
      });
    }
  }
  const canvasW = Number.isFinite(vw) && vw > 0 ? vw : (Number.isFinite(W) ? W : 0);
  const canvasH = Number.isFinite(vh) && vh > 0 ? vh : (Number.isFinite(H) ? H : 0);

  // Strip <defs>...</defs>, <style>...</style>, and XML comments before walking visible elements
  const visibleXml = svgText
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');

  const boxes = [];
  const texts = [];
  const txStack = [{ dx: 0, dy: 0 }];

  const elemRe = /<text\b([^>]*)>([\s\S]*?)<\/text>|<rect\b([^>]*?)\/?>|<g\b([^>]*)>|<\/g>/gi;
  let m;
  while ((m = elemRe.exec(visibleXml)) !== null) {
    const top = txStack[txStack.length - 1];
    if (m[0].toLowerCase() === '</g>') {
      if (txStack.length > 1) txStack.pop();
      continue;
    }
    if (m[4] !== undefined) {
      const selfClosing = m[0].endsWith('/>');
      if (!selfClosing) {
        const gAttrs = parseTagAttrs(m[4]);
        const tr = parseTranslateAttr(gAttrs.transform);
        txStack.push({ dx: top.dx + tr.dx, dy: top.dy + tr.dy });
      }
      continue;
    }
    if (m[3] !== undefined) {
      const rAttrs = parseTagAttrs(m[3]);
      const tr = parseTranslateAttr(rAttrs.transform);
      const x = (parseFloat(rAttrs.x) || 0) + top.dx + tr.dx;
      const y = (parseFloat(rAttrs.y) || 0) + top.dy + tr.dy;
      const w = parseFloat(rAttrs.width);
      const h = parseFloat(rAttrs.height);
      if (!Number.isFinite(w) || !Number.isFinite(h) || w < 24 || h < 24) continue;
      // Exclude outermost canvas background/border rects
      if (canvasW > 0 && canvasH > 0 && w >= canvasW - 4 && h >= canvasH - 4) continue;
      const fill = String(rAttrs.fill || '').trim();
      const stroke = String(rAttrs.stroke || '').trim();
      const op = rAttrs.opacity !== undefined ? parseFloat(rAttrs.opacity) : 1;
      const fillOp = rAttrs['fill-opacity'] !== undefined ? parseFloat(rAttrs['fill-opacity']) : 1;
      // Exclude dot-grid patterns, very faint group frames, or huge outer dashed/transparent containers
      if (/^url\(/i.test(fill)) continue;
      if ((Number.isFinite(op) && op < 0.25) || (Number.isFinite(fillOp) && fillOp < 0.25)) continue;
      const isLargeGroupContainer = canvasW > 0 && canvasH > 0 &&
        w > canvasW * 0.42 && h > canvasH * 0.42 &&
        (fill === 'none' || Boolean(rAttrs['stroke-dasharray']) || (Number.isFinite(fillOp) && fillOp < 0.5));
      if (isLargeGroupContainer) continue;
      if (fill === 'none' && (!stroke || stroke === 'none')) continue;
      boxes.push({ x, y, w, h, r: x + w, b: y + h, area: w * h });
      continue;
    }
    if (m[1] !== undefined) {
      const tAttrs = parseTagAttrs(m[1]);
      const tr = parseTranslateAttr(tAttrs.transform);
      // Skip rotated text from axis-aligned bbox collision heuristics
      if (tAttrs.transform && /rotate\(/i.test(tAttrs.transform)) continue;
      const x = (parseFloat(tAttrs.x) || 0) + top.dx + tr.dx;
      const y = (parseFloat(tAttrs.y) || 0) + top.dy + tr.dy;
      const size = parseFloat(tAttrs['font-size']) || 12;
      const anchor = (tAttrs['text-anchor'] || 'start').trim();
      const { plain, width } = estimateRenderedTextNode(m[2], size);
      const trimmed = plain.trim();
      if (!trimmed) continue;

      const left = anchor === 'middle' ? x - width / 2 : (anchor === 'end' ? x - width : x);
      const right = left + width;
      const topY = y - size * 0.82;
      const bottomY = y + size * 0.18;
      const cx = (left + right) / 2;
      const cy = (topY + bottomY) / 2;

      texts.push({ x, y, size, anchor, plain: trimmed, width, left, right, top: topY, bottom: bottomY, cx, cy });

      // Raw unrendered $...$ or LaTeX command leak
      if (SVG_RAW_DOLLAR_MATH_RE.test(trimmed) || SVG_RAW_TEX_CMD_RE.test(trimmed)) {
        errors.push({
          code: 'raw_latex_in_svg',
          x: Number(x.toFixed(1)),
          y: Number(y.toFixed(1)),
          text: trimmed.slice(0, 48),
          message: `unrendered LaTeX in SVG <text> at (${x.toFixed(1)}, ${y.toFixed(1)}): "${trimmed.slice(0, 48)}"`
        });
      }
      // ASCII pseudo-math warning
      const pseudoMatch = trimmed.match(SVG_ASCII_PSEUDO_MATH_RE);
      if (pseudoMatch) {
        warnings.push({
          code: 'ascii_pseudo_math',
          x: Number(x.toFixed(1)),
          y: Number(y.toFixed(1)),
          text: trimmed.slice(0, 48),
          message: `ASCII pseudo-math "${pseudoMatch[0]}" in SVG <text> at (${x.toFixed(1)}, ${y.toFixed(1)}) — use native $...$ math`
        });
      }
      // ViewBox clipping check
      if (canvasW > 0 && canvasH > 0) {
        if (left < vx - 2 || topY < vy - 2 || right > vx + canvasW + 2 || bottomY > vy + canvasH + 2) {
          errors.push({
            code: 'out_of_viewbox',
            x: Number(x.toFixed(1)),
            y: Number(y.toFixed(1)),
            text: trimmed.slice(0, 40),
            message: `text clipped outside viewBox (${canvasW}x${canvasH}) at (${left.toFixed(1)}, ${topY.toFixed(1)}..${right.toFixed(1)}, ${bottomY.toFixed(1)}): "${trimmed.slice(0, 40)}"`
          });
        }
      }
    }
  }

  // 3. Text x Box (own-box overflow/padding & sibling-box border crossing/clearance)
  for (const t of texts) {
    let owner = null;
    for (const bx of boxes) {
      if (t.x >= bx.x - 2 && t.x <= bx.r + 2 && t.cy >= bx.y - 2 && t.cy <= bx.b + 2) {
        if (!owner || bx.area < owner.area) owner = bx;
      }
    }
    if (owner) {
      if (t.left < owner.x - maxBoxOverflow || t.right > owner.r + maxBoxOverflow) {
        errors.push({
          code: 'text_overflows_box',
          x: Number(t.x.toFixed(1)),
          y: Number(t.y.toFixed(1)),
          text: t.plain.slice(0, 40),
          message: `text overflows own box [${owner.x.toFixed(0)}..${owner.r.toFixed(0)}] (text ${t.left.toFixed(1)}..${t.right.toFixed(1)}): "${t.plain.slice(0, 40)}"`
        });
      } else {
        const padLeft = t.left - owner.x;
        const padRight = owner.r - t.right;
        if (padLeft < minBoxPadX || padRight < minBoxPadX) {
          warnings.push({
            code: 'tight_box_padding',
            x: Number(t.x.toFixed(1)),
            y: Number(t.y.toFixed(1)),
            text: t.plain.slice(0, 40),
            message: `tight box inner padding (${Math.min(padLeft, padRight).toFixed(1)}px < ${minBoxPadX}px): "${t.plain.slice(0, 40)}"`
          });
        }
      }
    }
    for (const bx of boxes) {
      if (bx === owner) continue;
      // Skip ancestor container rects that enclose the owner box
      if (owner && bx.x <= owner.x + 1 && bx.r >= owner.r - 1 && bx.y <= owner.y + 1 && bx.b >= owner.b - 1) continue;
      // Skip outer container rects that strictly enclose the entire text bbox
      if (t.left >= bx.x - 2 && t.right <= bx.r + 2 && t.top >= bx.y - 2 && t.bottom <= bx.b + 2) continue;
      const overlapX = Math.min(t.right, bx.r) - Math.max(t.left, bx.x);
      const overlapY = Math.min(t.bottom, bx.b) - Math.max(t.top, bx.y);
      if (overlapX >= 4 && overlapY >= 4) {
        errors.push({
          code: 'text_crosses_box',
          x: Number(t.x.toFixed(1)),
          y: Number(t.y.toFixed(1)),
          text: t.plain.slice(0, 40),
          message: `text at (${t.x.toFixed(1)}, ${t.y.toFixed(1)}) crosses sibling box [${bx.x.toFixed(0)},${bx.y.toFixed(0)} ${bx.w.toFixed(0)}x${bx.h.toFixed(0)}] by ${overlapX.toFixed(1)}px: "${t.plain.slice(0, 40)}"`
        });
      } else if (overlapY >= 4 && overlapX > -minBorderGap && overlapX < 4) {
        warnings.push({
          code: 'tight_box_border_gap',
          x: Number(t.x.toFixed(1)),
          y: Number(t.y.toFixed(1)),
          text: t.plain.slice(0, 40),
          message: `text too close to sibling box border (< ${minBorderGap}px): "${t.plain.slice(0, 40)}"`
        });
      }
    }
  }

  // 4. Text x Text overlap & tight gap
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i], b = texts[j];
      if (a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2) {
        errors.push({
          code: 'text_overlap',
          x: Number(a.x.toFixed(1)),
          y: Number(a.y.toFixed(1)),
          text: `${a.plain.slice(0, 24)} x ${b.plain.slice(0, 24)}`,
          message: `text overlap at (${a.x.toFixed(1)}, ${a.y.toFixed(1)}): "${a.plain.slice(0, 24)}" x "${b.plain.slice(0, 24)}"`
        });
      } else if (minTextGap > 0) {
        const gapX = Math.max(0, Math.max(a.left - b.right, b.left - a.right));
        const gapY = Math.max(0, Math.max(a.top - b.bottom, b.top - a.bottom));
        if (gapX === 0 && gapY > 0 && gapY < minTextGap) {
          warnings.push({
            code: 'tight_text_gap',
            x: Number(a.x.toFixed(1)),
            y: Number(a.y.toFixed(1)),
            text: `${a.plain.slice(0, 20)} / ${b.plain.slice(0, 20)}`,
            message: `tight vertical text gap (${gapY.toFixed(1)}px < ${minTextGap}px): "${a.plain.slice(0, 20)}" / "${b.plain.slice(0, 20)}"`
          });
        }
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

