// Small maths helpers shared by the simulation and the renderer.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const hyp = (x, z) => Math.sqrt(x * x + z * z);
export const d2 = (ax, az, bx, bz) => { const x = ax - bx, z = az - bz; return x * x + z * z; };
/** signed shortest turn from angle a to angle b */
export const angd = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };
/** move v towards t by at most s */
export const toward = (v, t, s) => v < t ? Math.min(v + s, t) : Math.max(v - s, t);
export const turnTo = (a, b, s) => { const d = angd(a, b); return Math.abs(d) <= s ? b : a + Math.sign(d) * s; };

/** seeded random numbers (mulberry32) */
export class RNG {
  constructor(seed) { this.s = seed >>> 0 || 1; }
  f() { let t = this.s += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  r(a, b) { return a + (b - a) * this.f(); }
  i(n) { return this.f() * n | 0; }
  pick(a) { return a[this.f() * a.length | 0]; }
  chance(p) { return this.f() < p; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.i(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
}

/** seeded 2D gradient noise, about -1..1 */
export class Noise {
  constructor(seed) {
    const r = new RNG(seed * 7919 + 13), p = new Uint8Array(512), g = new Float32Array(512);
    const base = Array.from({ length: 256 }, (_, i) => i); r.shuffle(base);
    for (let i = 0; i < 512; i++) p[i] = base[i & 255];
    for (let i = 0; i < 256; i++) { const a = r.f() * TAU; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); }
    this.p = p; this.g = g;
  }
  n(x, y) {
    const p = this.p, g = this.g;
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, X = xi & 255, Y = yi & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = p[p[X] + Y] * 2, b = p[p[X + 1] + Y] * 2, c = p[p[X] + Y + 1] * 2, d = p[p[X + 1] + Y + 1] * 2;
    const n0 = g[a] * fx + g[a + 1] * fy, n1 = g[b] * (fx - 1) + g[b + 1] * fy;
    const n2 = g[c] * fx + g[c + 1] * (fy - 1), n3 = g[d] * (fx - 1) + g[d + 1] * (fy - 1);
    const q = n0 + (n1 - n0) * u; return (q + (n2 + (n3 - n2) * u - q) * v) * 1.5;
  }
  fbm(x, y, o) { let s = 0, a = .5, f = 1; for (let i = 0; i < o; i++) { s += a * this.n(x * f + i * 17.3, y * f - i * 9.1); a *= .5; f *= 2.03; } return s; }
  ridge(x, y, o) { let s = 0, a = .5, f = 1; for (let i = 0; i < o; i++) { const v = 1 - Math.abs(this.n(x * f + i * 31.7, y * f + i * 11.9)); s += a * v * v; a *= .5; f *= 2.07; } return s; }
}

/** distance from a point to a polyline [[x,z],...]; writes along-line position to out.t (metres) */
export function polyDist(pts, x, z, out) {
  let best = 1e18, bt = 0, acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1e-6;
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), ex = a[0] + dx * t - x, ez = a[1] + dz * t - z, d = ex * ex + ez * ez, l = Math.sqrt(l2);
    if (d < best) { best = d; bt = acc + t * l; }
    acc += l;
  }
  if (out) { out.t = bt; out.len = acc; }
  return Math.sqrt(best);
}

/** smooth a polyline with Catmull-Rom, one point about every `step` metres */
export function spline(p, step) {
  const o = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    const n = Math.max(1, Math.round(hyp(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t, q = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3);
      o.push([q(0), q(1)]);
    }
  }
  o.push(p[p.length - 1].slice(0, 2)); return o;
}
export const fmt = n => Math.round(n).toLocaleString('en-US');
export const mmss = s => { s = Math.max(0, s | 0); const h = s / 3600 | 0, m = (s / 60 | 0) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
