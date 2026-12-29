/**
 * mousepad · Zero-Dependency Pure-Math 3D Projection & Painter Sorting Core
 * Shared by Node/SVG (`svg-primitives.mjs`) and Browser Canvas 2D (`canvas-primitives.js`).
 */

function norm3(v) {
  const len = Math.hypot(v[0], v[1], v[2]);
  return len > 1e-12 ? [v[0] / len, v[1] / len, v[2] / len] : [0, 0, 1];
}

function sub3(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function isFinitePt3(pt) {
  return Array.isArray(pt) && pt.length >= 3 &&
    Number.isFinite(pt[0]) && Number.isFinite(pt[1]) && Number.isFinite(pt[2]);
}

/**
 * Create a pure-math 3D camera projecting world coordinates into viewport `(x, y, w, h)`.
 * Uses a right-handed Z-up convention (x right-front, y left-front, z up) rotated by `yaw` (deg) and `pitch` (deg).
 */
export function createCamera3D(x, y, w, h, {
  projection = 'perspective',
  yaw = 38,
  pitch = 24,
  distance = 5.5,
  fov = 45,
  bounds = [-1, 1],
  lightDir = [0.45, 0.75, 0.5]
} = {}) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const span = Math.max(1e-6, Math.abs((bounds?.[1] ?? 1) - (bounds?.[0] ?? -1)));
  const scaleBase = Math.min(w, h) * 0.44 / (span * 0.5);
  const yawRad = (Number(yaw) || 0) * Math.PI / 180;
  const pitchRad = (Number(pitch) || 0) * Math.PI / 180;
  const dist = Math.max(1.5, Number.isFinite(Number(distance)) ? Number(distance) : 5.5);
  const fovRad = Math.max(10, Math.min(120, Number.isFinite(Number(fov)) ? Number(fov) : 45)) * Math.PI / 180;
  const focal = (Math.min(w, h) * 0.5) / Math.tan(fovRad / 2);

  const cosY = Math.cos(yawRad), sinY = Math.sin(yawRad);
  const cosP = Math.cos(pitchRad), sinP = Math.sin(pitchRad);
  const light = norm3(isFinitePt3(lightDir) ? lightDir : [0.45, 0.75, 0.5]);

  function toCamera(px, py, pz) {
    // Rotate around Z by yaw, then tilt by pitch so Z points up on screen
    const rx = px * cosY - py * sinY;
    const ry = px * sinY + py * cosY;
    const rz = pz;
    const camX = rx;
    const camY = rz * cosP - ry * sinP;
    const camZ = ry * cosP + rz * sinP; // positive = closer to viewer
    return { camX, camY, camZ };
  }

  function project(px, py, pz) {
    if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)) return null;
    const { camX, camY, camZ } = toCamera(px, py, pz);
    const depth = dist - camZ; // larger = farther from camera
    if (projection === 'orthographic') {
      const sx = cx + camX * scaleBase;
      const sy = cy - camY * scaleBase;
      if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(depth)) return null;
      return { sx, sy, depth };
    }
    if (depth <= 0.15) return null;
    const perspScale = (focal / depth) * (2 / span);
    const sx = cx + camX * perspScale;
    const sy = cy - camY * perspScale;
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(depth)) return null;
    return { sx, sy, depth };
  }

  /**
   * Theme-safe Lambert flat-shading overlay tint.
   * Works identically over CSS-variable fills (`var(--blue-fill)`) and hex fills in both Light and Dark themes.
   */
  function computeShadeTint(pts3D) {
    if (!Array.isArray(pts3D) || pts3D.length < 3) return null;
    const e1 = sub3(pts3D[1], pts3D[0]);
    const e2 = sub3(pts3D[2], pts3D[0]);
    const n = norm3(cross3(e1, e2));
    const ndl = Math.abs(dot3(n, light)); // two-sided Lambertian [0..1]
    const delta = (ndl - 0.55) * 0.42;
    if (Math.abs(delta) < 0.015) return null;
    if (delta > 0) {
      return { color: '#FFFFFF', alpha: Math.min(0.28, delta) };
    }
    return { color: '#000000', alpha: Math.min(0.32, -delta) };
  }

  return { project, computeShadeTint, cx, cy, bounds };
}

/**
 * Evaluate `z = fn(x, y)` or parametric `fn(u, v) -> [x, y, z]` into finite quad faces.
 */
export function sampleSurfaceQuads(fn, {
  xDomain = [-1, 1],
  yDomain = [-1, 1],
  steps = 16
} = {}) {
  if (typeof fn !== 'function') return [];
  const n = Math.max(2, Math.min(64, Math.floor(Number(steps) || 16)));
  const [x0, x1] = xDomain;
  const [y0, y1] = yDomain;
  if (![x0, x1, y0, y1].every(Number.isFinite)) return [];

  const grid = Array.from({ length: n + 1 }, () => new Array(n + 1).fill(null));
  for (let i = 0; i <= n; i++) {
    const u = x0 + (x1 - x0) * (i / n);
    for (let j = 0; j <= n; j++) {
      const v = y0 + (y1 - y0) * (j / n);
      let out;
      try { out = fn(u, v); } catch { out = null; }
      if (Array.isArray(out) && isFinitePt3(out)) {
        grid[i][j] = [out[0], out[1], out[2]];
      } else if (typeof out === 'number' && Number.isFinite(out)) {
        grid[i][j] = [u, v, out];
      }
    }
  }

  const quads = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const p00 = grid[i][j];
      const p10 = grid[i + 1][j];
      const p11 = grid[i + 1][j + 1];
      const p01 = grid[i][j + 1];
      if (p00 && p10 && p11 && p01) {
        quads.push([p00, p10, p11, p01]);
      }
    }
  }
  return quads;
}

/**
 * Stable back-to-front Painter's sort (largest depth drawn first).
 */
export function sortPainterItems(items) {
  return items
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => (b.item.depth - a.item.depth) || (a.idx - b.idx))
    .map(w => w.item);
}
