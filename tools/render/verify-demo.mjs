#!/usr/bin/env node
/**
 * mousepad · Zero-Dependency Headless Interactive Demo Verifier
 *
 * Executes compiled or hand-written `demos/*.html` inside a lightweight `node:vm`
 * Mock DOM + CanvasRenderingContext2D harness (< 50 ms per demo, zero browser required)
 * and deterministically verifies:
 *   1. Initial mount & first frame (0 exceptions, drawCalls > 0, 0 NaN/Infinity args,
 *      0 literal "NaN"/"undefined" in Canvas/DOM, 0 raw LaTeX leaks in Canvas fillText)
 *   2. Exhaustive control sweep (range sliders min/mid/max, select options, buttons,
 *      Light <-> Dark theme toggle) with dead-control detection (0 FP on reset buttons)
 *   3. Last-frame Canvas text overlap & clipping checks
 */
import vm from 'vm';

const RAW_DOLLAR_MATH_RE = /(?<!\\)\$(?!\s)[^$\n]+?(?<!\s)(?<!\\)\$/;
const RAW_TEX_CMD_RE = /\\(?:tilde|widetilde|hat|widehat|bar|overline|vec|frac|sqrt|alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|ell|top|infty|mathbb|mathbf|mathrm|text|cdot|times|le|leq|ge|geq|ne|neq|approx|equiv|sum|prod|int)\b/;
const LITERAL_NAN_RE = /\b(?:NaN|undefined)\b/;
const RESET_BTN_RE = /reset|초기화|원래|기본|초기/i;

function decodeHtmlEntities(s) {
  return String(s || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseAttrs(attrStr) {
  const attrs = {};
  const re = /([A-Za-z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(attrStr || '')) !== null) {
    const key = m[1].toLowerCase();
    const val = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : ''));
    attrs[key] = decodeHtmlEntities(val);
  }
  return attrs;
}

function estimateCanvasTextWidth(str, fontSize) {
  let em = 0;
  for (const ch of String(str || '')) {
    const o = ch.codePointAt(0);
    if ((o >= 0x0300 && o <= 0x036F) || (o >= 0x20D0 && o <= 0x20FF)) continue;
    if ((o >= 0xAC00 && o <= 0xD7A3) || (o >= 0x3000 && o <= 0x9FFF)) em += 0.94;
    else if (ch === ' ') em += 0.28;
    else if ((o >= 65 && o <= 90) || 'mwMW@%'.includes(ch)) em += 0.64;
    else em += 0.54;
  }
  return em * fontSize;
}

function parseFontSizePx(fontStr) {
  const m = String(fontStr || '').match(/(\d+(?:\.\d+)?)\s*px/i);
  return m ? parseFloat(m[1]) : 12;
}

function createMockCanvasContext(canvas, state) {
  const stack = [];
  let cur = {
    tx: 0, ty: 0, sx: 1, sy: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    globalAlpha: 1,
    lineDash: []
  };

  const recordNonFinite = (method, vals) => {
    for (const v of vals) {
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        state.nonFinite.push({
          phase: state.phase,
          canvasId: canvas.id || 'canvas',
          method,
          args: vals.map(x => String(x)).join(', ')
        });
        return true;
      }
    }
    return false;
  };

  const sig = (op, parts = []) => {
    state.drawCalls++;
    state.stepDrawCalls++;
    if (state.stepSig.length < 4000) {
      state.stepSig.push(`${op}:${parts.map(p => (typeof p === 'number' && Number.isFinite(p) ? p.toFixed(1) : String(p))).join(',')}`);
    }
  };

  const makeGrad = () => ({ addColorStop() {} });

  const ctx = {
    get font() { return cur.font; },
    set font(v) { cur.font = String(v || '12px sans-serif'); },
    get textAlign() { return cur.textAlign; },
    set textAlign(v) { cur.textAlign = String(v || 'left'); },
    get textBaseline() { return cur.textBaseline; },
    set textBaseline(v) { cur.textBaseline = String(v || 'alphabetic'); },
    get fillStyle() { return cur.fillStyle; },
    set fillStyle(v) {
      if (v === undefined || v === null || (typeof v === 'string' && (v.trim() === '' || v.trim() === 'undefined'))) {
        state.invalidStyles.push({ phase: state.phase, canvasId: canvas.id || 'canvas', prop: 'fillStyle', value: String(v) });
        return;
      }
      cur.fillStyle = v;
    },
    get strokeStyle() { return cur.strokeStyle; },
    set strokeStyle(v) {
      if (v === undefined || v === null || (typeof v === 'string' && (v.trim() === '' || v.trim() === 'undefined'))) {
        state.invalidStyles.push({ phase: state.phase, canvasId: canvas.id || 'canvas', prop: 'strokeStyle', value: String(v) });
        return;
      }
      cur.strokeStyle = v;
    },
    get lineWidth() { return cur.lineWidth; },
    set lineWidth(v) { cur.lineWidth = Number(v); },
    get globalAlpha() { return cur.globalAlpha; },
    set globalAlpha(v) { cur.globalAlpha = Number(v); },
    lineCap: 'butt',
    lineJoin: 'miter',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,

    save() { stack.push({ ...cur, lineDash: cur.lineDash.slice() }); },
    restore() { if (stack.length) cur = stack.pop(); },
    setTransform(a, b, c, d, e, f) {
      if (typeof a === 'number') {
        recordNonFinite('setTransform', [a, b, c, d, e, f]);
        cur.sx = a || 1;
        cur.sy = d || 1;
        cur.tx = e || 0;
        cur.ty = f || 0;
      }
    },
    resetTransform() { cur.sx = 1; cur.sy = 1; cur.tx = 0; cur.ty = 0; },
    transform(a, b, c, d, e, f) {
      recordNonFinite('transform', [a, b, c, d, e, f]);
      cur.tx += e || 0;
      cur.ty += f || 0;
    },
    translate(x, y) {
      recordNonFinite('translate', [x, y]);
      cur.tx += (x || 0) * cur.sx;
      cur.ty += (y || 0) * cur.sy;
    },
    scale(x, y) {
      recordNonFinite('scale', [x, y]);
      cur.sx *= x;
      cur.sy *= y;
    },
    rotate(a) { recordNonFinite('rotate', [a]); },
    setLineDash(arr) { cur.lineDash = Array.isArray(arr) ? arr.slice() : []; },
    getLineDash() { return cur.lineDash.slice(); },

    clearRect(x, y, w, h) {
      recordNonFinite('clearRect', [x, y, w, h]);
      if (w >= (canvas.width || 300) * 0.5 && h >= (canvas.height || 150) * 0.5) {
        canvas._frameTexts = [];
      }
    },
    fillRect(x, y, w, h) {
      recordNonFinite('fillRect', [x, y, w, h]);
      sig('fR', [x, y, w, h, typeof cur.fillStyle === 'string' ? cur.fillStyle : 'g']);
    },
    strokeRect(x, y, w, h) {
      recordNonFinite('strokeRect', [x, y, w, h]);
      sig('sR', [x, y, w, h]);
    },
    beginPath() {},
    closePath() {},
    moveTo(x, y) { recordNonFinite('moveTo', [x, y]); sig('M', [x, y]); },
    lineTo(x, y) { recordNonFinite('lineTo', [x, y]); sig('L', [x, y]); },
    arc(x, y, r, s, e) { recordNonFinite('arc', [x, y, r, s, e]); sig('A', [x, y, r]); },
    arcTo(x1, y1, x2, y2, r) { recordNonFinite('arcTo', [x1, y1, x2, y2, r]); sig('AT', [x1, y1, x2, y2, r]); },
    ellipse(x, y, rx, ry, rot, s, e) { recordNonFinite('ellipse', [x, y, rx, ry, rot, s, e]); sig('E', [x, y, rx, ry]); },
    rect(x, y, w, h) { recordNonFinite('rect', [x, y, w, h]); sig('R', [x, y, w, h]); },
    roundRect(x, y, w, h, r = 0) {
      const rVal = Array.isArray(r) ? (r[0] || 0) : (Number(r) || 0);
      recordNonFinite('roundRect', [x, y, w, h, rVal]);
      sig('RR', [x, y, w, h]);
    },
    quadraticCurveTo(cpx, cpy, x, y) { recordNonFinite('quadraticCurveTo', [cpx, cpy, x, y]); sig('Q', [x, y]); },
    bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y) { recordNonFinite('bezierCurveTo', [cp1x, cp1y, cp2x, cp2y, x, y]); sig('C', [x, y]); },
    fill() { sig('F', [typeof cur.fillStyle === 'string' ? cur.fillStyle : 'g']); },
    stroke() { sig('S', [typeof cur.strokeStyle === 'string' ? cur.strokeStyle : 'g']); },
    clip() {},
    drawImage() { sig('I', []); },
    createLinearGradient(x0, y0, x1, y1) { recordNonFinite('createLinearGradient', [x0, y0, x1, y1]); return makeGrad(); },
    createRadialGradient(x0, y0, r0, x1, y1, r1) { recordNonFinite('createRadialGradient', [x0, y0, r0, x1, y1, r1]); return makeGrad(); },
    measureText(str) {
      const sz = parseFontSizePx(cur.font);
      return { width: estimateCanvasTextWidth(str, sz) };
    },
    strokeText(str, x, y) {
      recordNonFinite('strokeText', [x, y]);
      sig('sT', [String(str).slice(0, 20), x, y]);
    },
    fillText(str, x, y) {
      recordNonFinite('fillText', [x, y]);
      const text = String(str ?? '');
      sig('fT', [text.slice(0, 24), x, y]);
      if (LITERAL_NAN_RE.test(text)) {
        state.canvasNanTexts.push({ phase: state.phase, canvasId: canvas.id || 'canvas', text: text.slice(0, 48), x, y });
      }
      if (RAW_DOLLAR_MATH_RE.test(text) || RAW_TEX_CMD_RE.test(text)) {
        state.canvasRawLatex.push({ phase: state.phase, canvasId: canvas.id || 'canvas', text: text.slice(0, 48), x, y });
      }
      const trimmed = text.trim();
      if (!trimmed || !Number.isFinite(x) || !Number.isFinite(y)) return;
      const sz = parseFontSizePx(cur.font);
      const w = estimateCanvasTextWidth(trimmed, sz);
      const gx = x * cur.sx + cur.tx;
      const gy = y * cur.sy + cur.ty;
      const align = cur.textAlign;
      const left = align === 'center' ? gx - w / 2 : ((align === 'right' || align === 'end') ? gx - w : gx);
      const right = left + w;
      let top = gy - sz * 0.82;
      if (cur.textBaseline === 'top' || cur.textBaseline === 'hanging') top = gy;
      else if (cur.textBaseline === 'middle') top = gy - sz * 0.5;
      const bottom = top + sz;
      canvas._frameTexts.push({ text: trimmed, x: gx, y: gy, left, right, top, bottom, size: sz });
    }
  };
  return ctx;
}

function createMockElement(tagName, attrs = {}, textContent = '', state = null) {
  const tag = String(tagName || 'div').toUpperCase();
  const listeners = new Map();
  const attrMap = new Map(Object.entries(attrs));
  const classSet = new Set(String(attrs.class || '').trim().split(/\s+/).filter(Boolean));
  const dataset = {};
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      dataset[camel] = v;
    }
  }

  let _text = String(textContent || '');
  let _innerHTML = _text;
  let _value = attrs.value !== undefined ? String(attrs.value) : '';
  let _checked = 'checked' in attrs;
  let _width = Number(attrs.width) || (tag === 'CANVAS' ? 640 : 0);
  let _height = Number(attrs.height) || (tag === 'CANVAS' ? 360 : 0);
  let _ctx = null;

  const el = {
    tagName: tag,
    nodeName: tag,
    id: attrs.id || '',
    type: (attrs.type || (tag === 'BUTTON' ? 'button' : '')).toLowerCase(),
    name: attrs.name || '',
    min: attrs.min !== undefined ? String(attrs.min) : '',
    max: attrs.max !== undefined ? String(attrs.max) : '',
    step: attrs.step !== undefined ? String(attrs.step) : '',
    disabled: 'disabled' in attrs,
    children: [],
    options: [],
    selectedIndex: 0,
    parentElement: null,
    style: {},
    dataset,
    _frameTexts: [],
    _listeners: listeners,
    classList: {
      add(...cs) { cs.forEach(c => classSet.add(c)); },
      remove(...cs) { cs.forEach(c => classSet.delete(c)); },
      contains(c) { return classSet.has(c); },
      toggle(c, force) {
        const has = classSet.has(c);
        const next = force !== undefined ? Boolean(force) : !has;
        if (next) classSet.add(c); else classSet.delete(c);
        return next;
      }
    },
    get className() { return Array.from(classSet).join(' '); },
    set className(v) {
      classSet.clear();
      String(v || '').trim().split(/\s+/).filter(Boolean).forEach(c => classSet.add(c));
    },
    get textContent() { return _text; },
    set textContent(v) { _text = String(v ?? ''); _innerHTML = _text; },
    get innerText() { return _text; },
    set innerText(v) { _text = String(v ?? ''); _innerHTML = _text; },
    get innerHTML() { return _innerHTML; },
    set innerHTML(v) {
      _innerHTML = String(v ?? '');
      _text = _innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    },
    get value() { return _value; },
    set value(v) { _value = String(v ?? ''); },
    get checked() { return _checked; },
    set checked(v) { _checked = Boolean(v); },
    get width() { return _width; },
    set width(v) { _width = Number(v) || 0; },
    get height() { return _height; },
    set height(v) { _height = Number(v) || 0; },
    get clientWidth() { return _width || 640; },
    get clientHeight() { return _height || 360; },
    getAttribute(k) {
      const lk = String(k).toLowerCase();
      if (lk === 'class') return el.className;
      if (lk === 'id') return el.id || null;
      return attrMap.has(lk) ? attrMap.get(lk) : null;
    },
    setAttribute(k, v) {
      const lk = String(k).toLowerCase();
      const sv = String(v ?? '');
      attrMap.set(lk, sv);
      if (lk === 'id') el.id = sv;
      if (lk === 'class') el.className = sv;
      if (lk.startsWith('data-')) {
        const camel = lk.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        dataset[camel] = sv;
      }
    },
    removeAttribute(k) { attrMap.delete(String(k).toLowerCase()); },
    hasAttribute(k) { return attrMap.has(String(k).toLowerCase()); },
    addEventListener(ev, fn) {
      if (typeof fn !== 'function') return;
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    removeEventListener(ev, fn) {
      const arr = listeners.get(ev);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatchEvent(evObj) {
      const ev = typeof evObj === 'string' ? { type: evObj } : { ...evObj };
      ev.target = ev.target || el;
      ev.currentTarget = el;
      ev.preventDefault = ev.preventDefault || (() => {});
      ev.stopPropagation = ev.stopPropagation || (() => {});
      const arr = listeners.get(ev.type) || [];
      for (const fn of arr.slice()) {
        fn.call(el, ev);
      }
      return true;
    },
    click() { el.dispatchEvent({ type: 'click' }); },
    focus() {},
    blur() {},
    setPointerCapture() {},
    releasePointerCapture() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: _width || 640, height: _height || 360, right: _width || 640, bottom: _height || 360 }; },
    getContext(kind) {
      if (tag !== 'CANVAS' || kind !== '2d') return null;
      if (!_ctx) _ctx = createMockCanvasContext(el, state);
      return _ctx;
    },
    closest(sel) {
      return matchesSelector(el, sel) ? el : null;
    },
    querySelector(sel) {
      return queryElements(state ? state.allElements : [], sel)[0] || null;
    },
    querySelectorAll(sel) {
      return queryElements(state ? state.allElements : [], sel);
    },
    appendChild(child) {
      if (child) {
        child.parentElement = el;
        el.children.push(child);
        if (state && !state.allElements.includes(child)) state.allElements.push(child);
      }
      return child;
    },
    remove() {}
  };
  return el;
}

function matchesSimpleSelector(el, rawSel) {
  let sel = rawSel.trim();
  if (!sel) return false;
  if (sel === '*') return true;
  // Support descendant combinator conservatively by matching the rightmost simple selector
  if (/\s/.test(sel)) {
    const parts = sel.split(/\s+/).filter(Boolean);
    sel = parts[parts.length - 1];
  }
  const attrChecks = [];
  sel = sel.replace(/\[([^\]=]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g, (_, k, v1, v2, v3) => {
    attrChecks.push({ key: k.trim().toLowerCase(), val: v1 ?? v2 ?? v3 ?? null });
    return '';
  });
  let tagMatch = null;
  let idMatch = null;
  const classes = [];
  const tokenRe = /(#[^.#]+)|(\.[^.#]+)|([A-Za-z0-9_-]+)/g;
  let m;
  while ((m = tokenRe.exec(sel)) !== null) {
    if (m[1]) idMatch = m[1].slice(1);
    else if (m[2]) classes.push(m[2].slice(1));
    else if (m[3]) tagMatch = m[3].toUpperCase();
  }
  if (tagMatch && el.tagName !== tagMatch) return false;
  if (idMatch && el.id !== idMatch) return false;
  for (const c of classes) {
    if (!el.classList.contains(c)) return false;
  }
  for (const ac of attrChecks) {
    const actual = el.getAttribute(ac.key);
    if (ac.val === null) {
      if (actual === null) return false;
    } else if (actual !== ac.val) {
      return false;
    }
  }
  return true;
}

function matchesSelector(el, selectorList) {
  return String(selectorList || '').split(',').some(s => matchesSimpleSelector(el, s));
}

function queryElements(allElements, selectorList) {
  return allElements.filter(el => matchesSelector(el, selectorList));
}

function parseHtmlToMockElements(htmlText, state) {
  // Strip <script> and <style> before parsing DOM elements
  const bodyMatch = htmlText.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const bodyHtml = (bodyMatch ? bodyMatch[1] : htmlText)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');

  const elements = [];
  const byId = new Map();

  const register = el => {
    elements.push(el);
    if (el.id) byId.set(el.id, el);
    return el;
  };

  // Parse <select ...>...</select> first so child <option>s attach cleanly
  const selectPlaceholderRe = /<select\b([^>]*)>([\s\S]*?)<\/select>/gi;
  const cleanedHtml = bodyHtml.replace(selectPlaceholderRe, (_, attrStr, inner) => {
    const attrs = parseAttrs(attrStr);
    const selEl = createMockElement('select', attrs, '', state);
    const optRe = /<option\b([^>]*)>([\s\S]*?)<\/option>/gi;
    let om;
    let firstVal = '';
    let selectedVal = null;
    while ((om = optRe.exec(inner)) !== null) {
      const oAttrs = parseAttrs(om[1]);
      const oText = decodeHtmlEntities(om[2].replace(/<[^>]+>/g, '').trim());
      const oVal = oAttrs.value !== undefined ? oAttrs.value : oText;
      const optEl = createMockElement('option', { ...oAttrs, value: oVal }, oText, state);
      selEl.options.push(optEl);
      selEl.children.push(optEl);
      if (firstVal === '' && selEl.options.length === 1) firstVal = oVal;
      if ('selected' in oAttrs) {
        selectedVal = oVal;
        selEl.selectedIndex = selEl.options.length - 1;
      }
    }
    selEl.value = selectedVal !== null ? selectedVal : firstVal;
    register(selEl);
    return '';
  });

  // Scan every opening tag sequentially (without consuming children) so nested <canvas>, <button>, <input>, <span id="..."> are always captured
  const openTagRe = /<(input|button|canvas|span|output|strong|code|p|div|section|article|label|h[1-6]|td|th|a)\b([^>]*)>/gi;
  let m;
  while ((m = openTagRe.exec(cleanedHtml)) !== null) {
    const tag = m[1].toLowerCase();
    const rawAttr = m[2] || '';
    const isVoid = tag === 'input' || /\/\s*$/.test(rawAttr);
    const attrs = parseAttrs(rawAttr.replace(/\/\s*$/, ''));
    if (tag !== 'input' && tag !== 'button' && tag !== 'canvas' && !attrs.id && !attrs.class) continue;
    if (attrs.id && byId.has(attrs.id)) continue;
    let innerText = '';
    if (!isVoid) {
      const closeRe = new RegExp(`</${tag}\\s*>`, 'i');
      const rest = cleanedHtml.slice(m.index + m[0].length);
      const cm = closeRe.exec(rest);
      if (cm) {
        innerText = decodeHtmlEntities(rest.slice(0, cm.index).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
      }
    }
    register(createMockElement(tag, attrs, innerText, state));
  }

  // Guarantee mpDemoRoot exists
  if (!byId.has('mpDemoRoot')) {
    register(createMockElement('div', { id: 'mpDemoRoot', class: 'wrap' }, '', state));
  }

  return { elements, byId };
}

/**
 * Verify a standalone or compiled interactive demo HTML file headlessly using `node:vm`.
 */
export function verifyDemoHtml(htmlText, label = 'demo.html', uiSpec = null) {
  const errors = [];
  const warnings = [];
  if (!htmlText || typeof htmlText !== 'string') {
    return { ok: false, label, errors: [{ code: 'empty_html', message: 'Empty demo HTML' }], warnings, stats: { drawCalls: 0, controlsTested: 0 } };
  }
  const minTextGap = Number.isFinite(Number(uiSpec?.clearance?.minTextToTextGapPx))
    ? Number(uiSpec.clearance.minTextToTextGapPx)
    : 3;

  const state = {
    phase: 'mount',
    drawCalls: 0,
    stepDrawCalls: 0,
    stepSig: [],
    nonFinite: [],
    invalidStyles: [],
    canvasNanTexts: [],
    canvasRawLatex: [],
    allElements: []
  };

  const { elements, byId } = parseHtmlToMockElements(htmlText, state);
  state.allElements = elements;

  const docEl = createMockElement('html', { 'data-theme': 'light' }, '', state);
  const storage = new Map();
  const winListeners = new Map();
  const rafQueue = [];

  const mockDocument = {
    documentElement: docEl,
    body: byId.get('mpDemoRoot') || createMockElement('body', {}, '', state),
    getElementById(id) { return byId.get(id) || null; },
    querySelector(sel) { return queryElements(elements, sel)[0] || null; },
    querySelectorAll(sel) { return queryElements(elements, sel); },
    createElement(tag) { return createMockElement(tag, {}, '', state); },
    addEventListener(ev, fn) {
      if (!winListeners.has(`doc:${ev}`)) winListeners.set(`doc:${ev}`, []);
      winListeners.get(`doc:${ev}`).push(fn);
    },
    removeEventListener() {}
  };

  const mockWindow = {
    devicePixelRatio: 1,
    innerWidth: 1280,
    innerHeight: 800,
    parent: null,
    document: mockDocument,
    localStorage: {
      getItem(k) { return storage.has(k) ? storage.get(k) : null; },
      setItem(k, v) { storage.set(String(k), String(v)); },
      removeItem(k) { storage.delete(String(k)); }
    },
    getComputedStyle() {
      const dark = docEl.getAttribute('data-theme') === 'dark';
      return {
        getPropertyValue(name) {
          if (name === '--bg') return dark ? '#0b1120' : '#f8fafc';
          if (name === '--fg') return dark ? '#f1f5f9' : '#0f172a';
          return '';
        }
      };
    },
    addEventListener(ev, fn) {
      if (typeof fn !== 'function') return;
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    },
    removeEventListener() {},
    dispatchEvent(evObj) {
      const ev = typeof evObj === 'string' ? { type: evObj } : { ...evObj };
      for (const fn of (winListeners.get(ev.type) || []).slice()) fn(ev);
      return true;
    },
    requestAnimationFrame(cb) {
      if (typeof cb === 'function' && rafQueue.length < 4) rafQueue.push(cb);
      return rafQueue.length;
    },
    cancelAnimationFrame() {},
    setTimeout() { return 1; },
    clearTimeout() {},
    setInterval() { return 1; },
    clearInterval() {},
    performance: { now: () => 16.67 }
  };
  mockWindow.window = mockWindow;
  mockWindow.self = mockWindow;
  mockWindow.parent = mockWindow;

  const sandbox = {
    window: mockWindow,
    self: mockWindow,
    globalThis: mockWindow,
    document: mockDocument,
    localStorage: mockWindow.localStorage,
    getComputedStyle: mockWindow.getComputedStyle,
    requestAnimationFrame: mockWindow.requestAnimationFrame,
    cancelAnimationFrame: mockWindow.cancelAnimationFrame,
    setTimeout: mockWindow.setTimeout,
    clearTimeout: mockWindow.clearTimeout,
    setInterval: mockWindow.setInterval,
    clearInterval: mockWindow.clearInterval,
    performance: mockWindow.performance,
    navigator: { clipboard: { writeText: async () => {} } },
    Event: class Event { constructor(type) { this.type = type; } },
    CustomEvent: class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } },
    Math, Number, String, Boolean, Array, Object, JSON, Date, RegExp, Map, Set,
    Float32Array, Float64Array, Int32Array, Uint8Array, Uint32Array,
    parseInt, parseFloat, isNaN, isFinite,
    console: { log() {}, warn() {}, error() {}, info() {} }
  };
  const ctx = vm.createContext(sandbox);

  // Extract and run all inline <script> blocks
  const scripts = [...htmlText.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
  for (let i = 0; i < scripts.length; i++) {
    try {
      vm.runInContext(scripts[i], ctx, { filename: `${label}#script-${i}`, timeout: 2000 });
    } catch (err) {
      errors.push({
        code: 'runtime_error',
        phase: 'mount',
        message: `runtime exception on mount (${label}): ${err && err.message ? err.message : String(err)}`
      });
    }
  }

  // Run one queued rAF tick if no draw occurred yet (supports createActiveLoop demos)
  if (state.drawCalls === 0 && rafQueue.length > 0) {
    const fn = rafQueue.shift();
    try { fn(16.67); } catch (err) {
      errors.push({ code: 'runtime_error', phase: 'raf', message: `runtime exception in rAF: ${err.message}` });
    }
  }

  const canvases = elements.filter(el => el.tagName === 'CANVAS');
  if (canvases.length > 0 && state.drawCalls === 0) {
    errors.push({
      code: 'empty_canvas',
      phase: 'mount',
      message: `canvas mounted with 0 draw calls (${canvases.map(c => c.id || 'canvas').join(', ')})`
    });
  }

  const getDomSnapshot = () => elements
    .map(el => `${el.id || el.tagName}:${el.textContent}|${el.value}|${el.checked ? '1' : '0'}`)
    .join('\n');

  const checkDomNaN = phase => {
    for (const el of elements) {
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
      if (LITERAL_NAN_RE.test(el.textContent)) {
        errors.push({
          code: 'dom_literal_nan',
          phase,
          controlId: el.id || el.tagName,
          message: `literal NaN/undefined in DOM (${el.id || el.tagName}) during ${phase}: "${el.textContent.slice(0, 48)}"`
        });
      }
    }
  };

  checkDomNaN('mount');

  // Control Sweep
  let controlsTested = 0;
  let stateMutated = false;

  const ranges = elements.filter(el => el.tagName === 'INPUT' && el.type === 'range' && !el.disabled);
  const selects = elements.filter(el => el.tagName === 'SELECT' && !el.disabled);
  const allButtons = elements.filter(el => el.tagName === 'BUTTON' && !el.disabled && el.id !== 'mpDemoThemeBtn');
  const normalButtons = allButtons.filter(b => !RESET_BTN_RE.test(`${b.id} ${b.textContent}`));
  const resetButtons = allButtons.filter(b => RESET_BTN_RE.test(`${b.id} ${b.textContent}`));

  const runInteraction = (phase, fn) => {
    state.phase = phase;
    state.stepDrawCalls = 0;
    state.stepSig = [];
    const beforeDom = getDomSnapshot();
    try {
      fn();
    } catch (err) {
      errors.push({
        code: 'runtime_error',
        phase,
        message: `runtime exception during ${phase}: ${err && err.message ? err.message : String(err)}`
      });
      return { changed: false, canvasSig: '', afterDom: beforeDom };
    }
    const afterDom = getDomSnapshot();
    const canvasSig = state.stepSig.join(';');
    const changed = afterDom !== beforeDom || (state.stepDrawCalls > 0 && canvasSig !== '');
    checkDomNaN(phase);
    return { changed, canvasSig, afterDom };
  };

  // 1. Range sliders: test min, mid, max
  for (const r of ranges) {
    controlsTested++;
    const cid = r.id || r.name || 'range';
    const min = Number.isFinite(parseFloat(r.min)) ? parseFloat(r.min) : 0;
    const max = Number.isFinite(parseFloat(r.max)) ? parseFloat(r.max) : 100;
    const mid = Number(((min + max) / 2).toFixed(4));
    const vals = Array.from(new Set([min, mid, max]));
    const seenSigs = new Set();
    let domChanged = false;
    const initDom = getDomSnapshot();

    for (const v of vals) {
      const res = runInteraction(`range:${cid}=${v}`, () => {
        r.value = String(v);
        r.dispatchEvent({ type: 'input' });
        r.dispatchEvent({ type: 'change' });
      });
      if (res.canvasSig) seenSigs.add(res.canvasSig);
      if (res.afterDom !== initDom) domChanged = true;
    }
    if (!domChanged && seenSigs.size <= 1) {
      errors.push({
        code: 'dead_control',
        controlId: cid,
        message: `dead range control "${cid}": sweeping [${vals.join(', ')}] produced no Canvas or DOM change`
      });
    } else {
      stateMutated = true;
    }
  }

  // 2. Selects: test every <option>
  for (const s of selects) {
    controlsTested++;
    const cid = s.id || s.name || 'select';
    if (s.options.length <= 1) continue;
    const seenSigs = new Set();
    let domChanged = false;
    const initDom = getDomSnapshot();

    for (let oi = 0; oi < s.options.length; oi++) {
      const val = s.options[oi].value;
      const res = runInteraction(`select:${cid}=${val}`, () => {
        s.selectedIndex = oi;
        s.value = val;
        s.dispatchEvent({ type: 'change' });
        s.dispatchEvent({ type: 'input' });
      });
      if (res.canvasSig) seenSigs.add(res.canvasSig);
      if (res.afterDom !== initDom) domChanged = true;
    }
    if (!domChanged && seenSigs.size <= 1) {
      errors.push({
        code: 'dead_control',
        controlId: cid,
        message: `dead select control "${cid}": iterating ${s.options.length} options produced no Canvas or DOM change`
      });
    } else {
      stateMutated = true;
    }
  }

  // 3. Normal buttons
  for (const b of normalButtons) {
    controlsTested++;
    const cid = b.id || b.textContent.slice(0, 20) || 'button';
    const res = runInteraction(`button:${cid}`, () => {
      b.click();
    });
    if (!res.changed) {
      errors.push({
        code: 'dead_control',
        controlId: cid,
        message: `dead button "${cid}": click produced no Canvas or DOM change`
      });
    } else {
      stateMutated = true;
    }
  }

  // 4. Reset buttons (tested after state has been mutated by prior controls to avoid 0-change FP)
  for (const b of resetButtons) {
    controlsTested++;
    const cid = b.id || b.textContent.slice(0, 20) || 'reset';
    const res = runInteraction(`reset:${cid}`, () => {
      b.click();
    });
    if (stateMutated && !res.changed) {
      errors.push({
        code: 'dead_control',
        controlId: cid,
        message: `dead reset button "${cid}": click after state change produced no Canvas or DOM change`
      });
    }
  }

  // 5. Light <-> Dark theme toggle
  runInteraction('theme:dark', () => {
    mockWindow.dispatchEvent({ type: 'message', data: { type: 'mousepad-theme', theme: 'dark' } });
  });
  runInteraction('theme:light', () => {
    mockWindow.dispatchEvent({ type: 'message', data: { type: 'mousepad-theme', theme: 'light' } });
  });
  const themeBtn = byId.get('mpDemoThemeBtn');
  if (themeBtn) {
    runInteraction('theme:button', () => { themeBtn.click(); themeBtn.click(); });
  }

  // Collect Canvas non-finite, invalid styles, literal NaN, and raw LaTeX findings (deduplicated)
  const seenNF = new Set();
  for (const nf of state.nonFinite) {
    const k = `${nf.canvasId}:${nf.method}:${nf.phase}`;
    if (seenNF.has(k)) continue;
    seenNF.add(k);
    errors.push({
      code: 'canvas_non_finite',
      phase: nf.phase,
      controlId: nf.canvasId,
      message: `non-finite Canvas2D ${nf.method}(${nf.args}) on ${nf.canvasId} during ${nf.phase}`
    });
  }
  const seenIS = new Set();
  for (const st of state.invalidStyles) {
    const k = `${st.canvasId}:${st.prop}:${st.phase}:${st.value}`;
    if (seenIS.has(k)) continue;
    seenIS.add(k);
    errors.push({
      code: 'invalid_canvas_style',
      phase: st.phase,
      controlId: st.canvasId,
      message: `invalid Canvas2D ${st.prop} (${st.value}) on ${st.canvasId} during ${st.phase} — check readPalette() key name`
    });
  }
  const seenCN = new Set();
  for (const cn of state.canvasNanTexts) {
    const k = `${cn.canvasId}:${cn.text}`;
    if (seenCN.has(k)) continue;
    seenCN.add(k);
    errors.push({
      code: 'canvas_literal_nan',
      phase: cn.phase,
      controlId: cn.canvasId,
      message: `literal NaN/undefined in fillText on ${cn.canvasId} at (${cn.x}, ${cn.y}): "${cn.text}"`
    });
  }
  const seenRL = new Set();
  for (const rl of state.canvasRawLatex) {
    const k = `${rl.canvasId}:${rl.text}`;
    if (seenRL.has(k)) continue;
    seenRL.add(k);
    errors.push({
      code: 'raw_latex_in_canvas',
      phase: rl.phase,
      controlId: rl.canvasId,
      message: `unrendered LaTeX in fillText on ${rl.canvasId} at (${rl.x}, ${rl.y}): "${rl.text}"`
    });
  }

  // Last-frame Canvas text overlap & clipping
  for (const c of canvases) {
    const fts = c._frameTexts || [];
    const cw = c.width || 640;
    const ch = c.height || 360;
    for (let i = 0; i < fts.length; i++) {
      const a = fts[i];
      if (a.left < -8 || a.top < -8 || a.right > cw + 8 || a.bottom > ch + 8) {
        errors.push({
          code: 'canvas_text_clipped',
          controlId: c.id || 'canvas',
          x: Number(a.x.toFixed(1)),
          y: Number(a.y.toFixed(1)),
          message: `canvas text clipped outside ${cw}x${ch} on ${c.id || 'canvas'} at (${a.x.toFixed(1)}, ${a.y.toFixed(1)}): "${a.text.slice(0, 32)}"`
        });
      }
      for (let j = i + 1; j < fts.length; j++) {
        const b = fts[j];
        if (a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2) {
          errors.push({
            code: 'canvas_text_overlap',
            controlId: c.id || 'canvas',
            x: Number(a.x.toFixed(1)),
            y: Number(a.y.toFixed(1)),
            message: `canvas text overlap on ${c.id || 'canvas'} at (${a.x.toFixed(1)}, ${a.y.toFixed(1)}): "${a.text.slice(0, 24)}" x "${b.text.slice(0, 24)}"`
          });
        } else if (minTextGap > 0) {
          const gapX = Math.max(0, Math.max(a.left - b.right, b.left - a.right));
          const gapY = Math.max(0, Math.max(a.top - b.bottom, b.top - a.bottom));
          if (gapX === 0 && gapY > 0 && gapY < minTextGap) {
            warnings.push({
              code: 'tight_canvas_text_gap',
              controlId: c.id || 'canvas',
              x: Number(a.x.toFixed(1)),
              y: Number(a.y.toFixed(1)),
              message: `tight canvas text gap (${gapY.toFixed(1)}px < ${minTextGap}px) on ${c.id || 'canvas'}: "${a.text.slice(0, 20)}" / "${b.text.slice(0, 20)}"`
            });
          }
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    label,
    errors,
    warnings,
    stats: {
      drawCalls: state.drawCalls,
      controlsTested,
      canvases: canvases.length
    }
  };
}
