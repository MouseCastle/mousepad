/**
 * mousepad · Zero-Dependency Offline TeX Math Renderer ($...$, $$...$$)
 */
import { escHtml } from './highlight.mjs';

const TEX_SYMBOLS = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ',
  tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
  Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  top: '⊤', bot: '⊥', cdot: '·', times: '×', odot: '⊙', oplus: '⊕', otimes: '⊗',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', ll: '≪', gg: '≫', neq: '≠', ne: '≠',
  approx: '≈', equiv: '≡', sim: '∼', propto: '∝', infty: '∞',
  in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', supset: '⊃', cup: '∪', cap: '∩',
  to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftarrow: '⇐', leftrightarrow: '↔', mapsto: '↦',
  mid: '∣', nmid: '∤', vert: '|', Vert: '‖', parallel: '∥', perp: '⊥',
  land: '∧', wedge: '∧', lor: '∨', vee: '∨', implies: '⇒', iff: '⇔',
  colon: ':', langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉',
  setminus: '∖', emptyset: '∅', varnothing: '∅', deg: '°', angle: '∠', triangle: '△', dagger: '†',
  dots: '…', ldots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱',
  pm: '±', mp: '∓', partial: '∂', nabla: '∇', forall: '∀', exists: '∃', neg: '¬',
  star: '⋆', circ: '∘', bullet: '•', prime: '′', ell: 'ℓ',
  sum: '<span class="m-bigop">∑</span>',
  prod: '<span class="m-bigop">∏</span>',
  int: '<span class="m-bigop">∫</span>'
};

const TEX_BIN_REL_CMDS = new Set([
  'times', 'cdot', 'odot', 'oplus', 'otimes', 'pm', 'mp', 'circ', 'star', 'cup', 'cap',
  'le', 'leq', 'ge', 'geq', 'll', 'gg', 'neq', 'ne', 'approx', 'equiv', 'sim', 'propto',
  'in', 'notin', 'subset', 'subseteq', 'supset',
  'to', 'rightarrow', 'leftarrow', 'Rightarrow', 'Leftarrow', 'leftrightarrow', 'mapsto',
  'mid', 'nmid', 'land', 'wedge', 'lor', 'vee', 'implies', 'iff', 'setminus'
]);

const TEX_OPS = new Set([
  'max', 'min', 'exp', 'log', 'ln', 'sin', 'cos', 'tan', 'arg', 'lim', 'sup', 'inf',
  'det', 'dim', 'ker', 'Pr', 'softmax', 'argmax', 'argmin', 'Var', 'Cov',
  'std', 'rank', 'tr', 'diag', 'sign', 'sgn', 'mod', 'gcd', 'lcm'
]);

const TEX_BB = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', E: '𝔼', P: 'ℙ', F: '𝔽' };
const TEX_SIZE_CMDS = new Set(['left', 'right', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr']);

function readTexGroup(src, start) {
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

export function parseTex(src, opts = null) {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }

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

      if (cmd === '!') continue;
      if (cmd === ',' || cmd === ';' || cmd === ':' || cmd === ' ') { out += '<span class="m-sp"></span>'; continue; }
      if (cmd === 'quad') { out += '<span class="m-quad"></span>'; continue; }
      if (cmd === 'qquad') { out += '<span class="m-qquad"></span>'; continue; }
      if (cmd === '\\') { out += '<br/>'; continue; }
      if (cmd === '|') { out += '‖'; continue; }
      if (cmd === '{' || cmd === '}' || cmd === '%' || cmd === '_' || cmd === '&' || cmd === '$') {
        out += escHtml(cmd);
        continue;
      }
      if (TEX_SIZE_CMDS.has(cmd)) {
        while (i < src.length && /\s/.test(src[i])) i++;
        if (i < src.length) {
          if (src[i] === '.') { i++; continue; }
          if (src[i] === '\\') {
            const nxt = src[i + 1] || '';
            if (nxt === '{' || nxt === '}') { out += `<span class="m-delim">${nxt}</span>`; i += 2; continue; }
            if (nxt === '|') { out += '<span class="m-delim">‖</span>'; i += 2; continue; }
            if (/[A-Za-z]/.test(nxt)) {
              let k = i + 1;
              while (k < src.length && /[A-Za-z]/.test(src[k])) k++;
              const dCmd = src.slice(i + 1, k);
              if (TEX_SYMBOLS[dCmd]) {
                out += `<span class="m-delim">${TEX_SYMBOLS[dCmd]}</span>`;
                i = k;
                continue;
              }
            }
          } else {
            out += `<span class="m-delim">${escHtml(src[i])}</span>`;
            i++;
            continue;
          }
        }
        continue;
      }
      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
        const num = readTexGroup(src, i);
        const den = readTexGroup(src, num.next);
        i = den.next;
        out += `<span class="m-frac"><span class="m-num">${parseTex(num.content, opts)}</span><span class="m-den">${parseTex(den.content, opts)}</span></span>`;
        continue;
      }
      if (cmd === 'binom' || cmd === 'dbinom' || cmd === 'tbinom') {
        const top = readTexGroup(src, i);
        const bot = readTexGroup(src, top.next);
        i = bot.next;
        out += `<span class="m-binom"><span class="m-delim">(</span><span class="m-binom-stack"><span class="m-binom-top">${parseTex(top.content, opts)}</span><span class="m-binom-bot">${parseTex(bot.content, opts)}</span></span><span class="m-delim">)</span></span>`;
        continue;
      }
      if (cmd === 'sqrt') {
        const arg = readTexGroup(src, i);
        i = arg.next;
        const radSvg = '<svg class="m-rad-svg" viewBox="0 0 12 20" preserveAspectRatio="none" aria-hidden="true"><path d="M 0.8 11.4 L 3.1 10.4 L 5.6 18.8 L 11.8 0.7 L 12 0.7" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
        out += `<span class="m-sqrt-wrap"><span class="m-rad" aria-hidden="true">${radSvg}</span><span class="m-sqrt">${parseTex(arg.content, opts)}</span></span>`;
        continue;
      }
      if (cmd === 'underbrace' || cmd === 'overbrace') {
        const body = readTexGroup(src, i);
        i = body.next;
        let label = '';
        while (i < src.length && /\s/.test(src[i])) i++;
        if ((cmd === 'underbrace' && src[i] === '_') || (cmd === 'overbrace' && src[i] === '^')) {
          const lb = readTexGroup(src, i + 1);
          label = parseTex(lb.content, opts);
          i = lb.next;
        }
        out += `<span class="m-under"><span class="m-under-body">${parseTex(body.content, opts)}</span><span class="m-under-brace" aria-hidden="true"></span>${label ? `<span class="m-under-label">${label}</span>` : ''}</span>`;
        continue;
      }
      if (cmd === 'text' || cmd === 'textrm' || cmd === 'mathrm' || cmd === 'operatorname') {
        const arg = readTexGroup(src, i);
        i = arg.next;
        out += `<span class="m-text">${escHtml(arg.content)}</span>`;
        continue;
      }
      if (cmd === 'mathbf' || cmd === 'boldsymbol' || cmd === 'bm') {
        const arg = readTexGroup(src, i);
        i = arg.next;
        out += `<strong class="m-bf">${parseTex(arg.content, opts)}</strong>`;
        continue;
      }
      if (cmd === 'mathbb') {
        const arg = readTexGroup(src, i);
        i = arg.next;
        out += `<span class="m-bb">${escHtml(arg.content.split('').map(c => TEX_BB[c] || c).join(''))}</span>`;
        continue;
      }
      if (cmd === 'hat' || cmd === 'bar' || cmd === 'tilde' || cmd === 'vec') {
        const arg = readTexGroup(src, i);
        i = arg.next;
        const accent = cmd === 'hat' ? '̂' : cmd === 'bar' ? '̄' : cmd === 'tilde' ? '̃' : '⃗';
        out += `${parseTex(arg.content, opts)}${accent}`;
        continue;
      }
      if (TEX_OPS.has(cmd)) { out += `<span class="m-op">${escHtml(cmd)}</span>`; continue; }
      if (TEX_SYMBOLS[cmd]) {
        out += TEX_BIN_REL_CMDS.has(cmd)
          ? `<span class="m-bin">${TEX_SYMBOLS[cmd]}</span>`
          : TEX_SYMBOLS[cmd];
        continue;
      }
      if (opts && typeof opts.onUnknownCmd === 'function') {
        opts.onUnknownCmd(cmd);
      }
      out += `<span class="m-op">${escHtml(cmd)}</span>`;
      continue;
    }

    if (ch === '{') {
      const grp = readTexGroup(src, i);
      i = grp.next;
      out += parseTex(grp.content, opts);
      continue;
    }

    if (ch === '^' || ch === '_') {
      let sup = null, sub = null;
      while (i < src.length) {
        while (i < src.length && /\s/.test(src[i])) i++;
        if (src[i] === '^' && sup === null) {
          const g = readTexGroup(src, i + 1);
          sup = parseTex(g.content, opts);
          i = g.next;
        } else if (src[i] === '_' && sub === null) {
          const g = readTexGroup(src, i + 1);
          sub = parseTex(g.content, opts);
          i = g.next;
        } else {
          break;
        }
      }
      if (sup !== null && sub !== null) {
        out += `<span class="m-scripts"><sup>${sup}</sup><sub>${sub}</sub></span>`;
      } else if (sup !== null) {
        out += `<sup>${sup}</sup>`;
      } else if (sub !== null) {
        out += `<sub>${sub}</sub>`;
      }
      continue;
    }

    if (ch === '\'') { out += '′'; i++; continue; }
    if (ch === '-') { out += '<span class="m-bin">−</span>'; i++; continue; }
    if (ch === '+' || ch === '=' || ch === '<' || ch === '>') {
      out += `<span class="m-bin">${escHtml(ch)}</span>`;
      i++;
      continue;
    }
    if (ch === ',') { out += ',<span class="m-comma"></span>'; i++; continue; }
    if (/[A-Za-z]/.test(ch)) { out += `<var>${ch}</var>`; i++; continue; }
    out += escHtml(ch);
    i++;
  }
  return out;
}

export function renderTex(tex, isDisplay = false, opts = null) {
  const inner = parseTex(tex.trim(), opts);
  return isDisplay
    ? `<div class="math-block" role="math">${inner}</div>`
    : `<span class="math-inline">${inner}</span>`;
}

export function findUnknownTexCommands(tex) {
  const unknown = [];
  const seen = new Set();
  parseTex(String(tex || '').trim(), {
    onUnknownCmd(cmd) {
      if (!seen.has(cmd)) {
        seen.add(cmd);
        unknown.push(cmd);
      }
    }
  });
  return unknown;
}
