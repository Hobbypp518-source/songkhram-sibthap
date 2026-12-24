// A little modelling kit: boxes, prisms, tubes, lofts and wings with paint codes and moving parts.
import * as THREE from 'three';
import { TAU, clamp } from './util.js';

/** paint codes: what the shader does with a surface */
export const PT = { CAMO: 0, TEAM: 1, DARK: 2, GLASS: 3, LIGHT: 4, RAW: 5, METAL: 6, CONC: 7, FLAME: 8, FLAG: 9, WIN: 10, SKIN: 11 };
/** moving parts */
export const MV = { NONE: 0, TURRET: 1, GUN: 2, ROTOR: 3, TAIL: 4, WHEEL: 5, RADAR: 6, TRADAR: 7, LEGL: 8, LEGR: 9, ARMS: 10, PUMP: 11 };
const hex = h => typeof h === 'number' ? [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255] : h;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

const ld = (p, q, r) => { const u = sub(r, q), l = Math.hypot(...u); return l < 1e-5 ? 9 : Math.hypot(...cross(sub(p, q), u)) / l; };
export class Geo {
  constructor(hi = true) { this.hi = hi; this.P = []; this.N = []; this.C = []; this.V = []; this.T = []; this.E = []; this.m = null; this.st = []; this.c = [.5, .5, .5]; this.k = 5; this.pt = 0; this.pv = [0, 0, 0]; this.tc = [0, 0]; this.top = 0; }
  /** set paint: code and, for raw colours, a hex value */
  p(k, h) { this.k = k; if (h !== undefined) this.c = hex(h); return this; }
  raw(h) { return this.p(PT.RAW, h); }
  /** following pieces belong to a moving part with this pivot */
  on(pt = 0, x = 0, y = 0, z = 0) { this.pt = pt; this.pv = [x, y, z]; return this; }
  turret(x, z) { this.tc = [x, z]; return this; }
  push(x, y, z, rx = 0, ry = 0, rz = 0, s = 1) {
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz), R = [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, cx * sz, cx * cz, -sx, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx].map(v => v * s); const o = this.m; this.st.push(o); let M = { R, t: [x, y, z] };
    if (o) { const A = o.R, B = R, r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]); M = { R: r, t: this.xf([x, y, z]) }; } this.m = M; return this;
  }
  pop() { this.m = this.st.pop() || null; return this; }
  xf(p) { const m = this.m; if (!m) return p; const R = m.R, t = m.t; return [R[0] * p[0] + R[1] * p[1] + R[2] * p[2] + t[0], R[3] * p[0] + R[4] * p[1] + R[5] * p[2] + t[1], R[6] * p[0] + R[7] * p[1] + R[8] * p[2] + t[2]]; }
  nf(n) { const m = this.m; if (!m) return n; const R = m.R; return norm([R[0] * n[0] + R[1] * n[1] + R[2] * n[2], R[3] * n[0] + R[4] * n[1] + R[5] * n[2], R[6] * n[0] + R[7] * n[1] + R[8] * n[2]]); }
  /** real: which of the sides bc, ca, ab are true edges of the shape; e: ready distances to four edges for each corner */
  tri(a, b, c, na, nb, nc, col, real, e) {
    a = this.xf(a); b = this.xf(b); c = this.xf(c); if (e) this.E.push(...e[0], ...e[1], ...e[2]); else if (real) { const h = [ld(a, b, c), ld(b, c, a), ld(c, a, b)]; for (let i = 0; i < 3; i++) { for (let k = 0; k < 3; k++) this.E.push(real[k] ? (i === k ? h[k] : 0) : 9); this.E.push(9); } } else for (let i = 0; i < 12; i++) this.E.push(9); if (!na) { na = nb = nc = norm(cross(sub(b, a), sub(c, a))); } else { na = this.nf(na); nb = this.nf(nb); nc = this.nf(nc); }
    for (const [p, n] of [[a, na], [b, nb], [c, nc]]) { this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); const q = col || this.c; this.C.push(q[0], q[1], q[2], this.k); this.V.push(this.pv[0], this.pv[1], this.pv[2], this.pt); this.T.push(this.tc[0], this.tc[1]); if (p[1] > this.top) this.top = p[1]; }
  }
  quad(a, b, c, d) { const Q = [a, b, c, d].map(p => this.xf(p)), e = Q.map(p => [0, 1, 2, 3].map(i => ld(p, Q[i], Q[(i + 1) & 3]))); this.tri(a, b, c, 0, 0, 0, 0, 0, [e[0], e[1], e[2]]); this.tri(a, c, d, 0, 0, 0, 0, 0, [e[0], e[2], e[3]]); }
  /** box centred on x,z standing on y; tx,tz shrink the top, ox,oz shift it */
  box(w, h, d, x = 0, y = 0, z = 0, tx = 1, tz = tx, ox = 0, oz = 0) {
    const a = w / 2, b = d / 2, A = a * tx, B = b * tz, p = [[x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b], [x - a, y, z + b]], q = [[x + ox + A, y + h, z + oz + B], [x + ox + A, y + h, z + oz - B], [x + ox - A, y + h, z + oz - B], [x + ox - A, y + h, z + oz + B]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) & 3; this.quad(p[i], p[j], q[j], q[i]); } this.quad(q[0], q[1], q[2], q[3]); if (y > .3) this.quad(p[3], p[2], p[1], p[0]); return this;
  }
  /** footprint polygon [[x,z]..] raised from y to y+h; the top can shrink towards (ox,oz) */
  poly(pts, y, h, s = 1, ox = 0, oz = 0, bot = false) {
    let ar = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; ar += a[0] * b[1] - b[0] * a[1]; } if (ar < 0) pts = pts.slice().reverse(); const n = pts.length, lo = pts.map(p => [p[0], y, p[1]]), hi = pts.map(p => [ox + (p[0] - ox) * s, y + h, oz + (p[1] - oz) * s]);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(lo[j], lo[i], hi[i], hi[j]); } for (let i = 1; i < n - 1; i++) { this.tri(hi[0], hi[i + 1], hi[i], 0, 0, 0, 0, [1, i === 1, i === n - 2]); if (bot) this.tri(lo[0], lo[i], lo[i + 1]); } return this;
  }
  /** half outline mirrored to both sides */
  mir(half, y, h, s = 1, oz = 0, bot = true) { const a = half.map(p => [p[0], p[1]]), b = half.slice().reverse().map(p => [-p[0], p[1]]); return this.poly(a.concat(b), y, h, s, 0, oz, bot); }
  /** side view [[z,y]..] pulled out over width w around x; ws narrows the upper points */
  side(pts, w, x = 0, nar) {
    let ar = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; ar += a[0] * b[1] - b[0] * a[1]; } if (ar > 0) pts = pts.slice().reverse(); const n = pts.length, f = nar || (() => 1), L = pts.map(p => [x + w / 2 * f(p), p[1], p[0]]), R = pts.map(p => [x - w / 2 * f(p), p[1], p[0]]);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(L[i], R[i], R[j], L[j]); } for (let i = 1; i < n - 1; i++) { this.tri(L[0], L[i], L[i + 1], 0, 0, 0, 0, [1, i === n - 2, i === 1]); this.tri(R[0], R[i + 1], R[i], 0, 0, 0, 0, [1, i === 1, i === n - 2]); } return this;
  }
  /** tube from a point along an axis */
  cyl(r0, r1, len, x, y, z, ax = 'y', seg = 10, cap = 3) {
    if (!this.hi) seg = Math.max(4, Math.round(seg * .5)); const P = (a, r, t) => { const c = Math.cos(a) * r, s = Math.sin(a) * r; return ax === 'y' ? [x + s, y + t, z + c] : ax === 'z' ? [x + c, y + s, z + t] : [x + t, y + c, z + s]; }, Q = a => { const c = Math.cos(a), s = Math.sin(a); return ax === 'y' ? [s, 0, c] : ax === 'z' ? [c, s, 0] : [0, c, s]; }, e = ax === 'y' ? [0, 1, 0] : ax === 'z' ? [0, 0, 1] : [1, 0, 0], ne = e.map(v => -v);
    for (let i = 0; i < seg; i++) { const a = i / seg * TAU, b = (i + 1) / seg * TAU, na = Q(a), nb = Q(b); if (r0 > 0) this.tri(P(a, r0, 0), P(b, r0, 0), P(b, r1, len), na, nb, nb); if (r1 > 0) this.tri(P(a, r0, 0), P(b, r1, len), P(a, r1, len), na, nb, na); const c0 = P(0, 0, 0), c1 = P(0, 0, len); if (cap & 1 && r0 > .02) this.tri(c0, P(b, r0, 0), P(a, r0, 0), ne, ne, ne); if (cap & 2 && r1 > .02) this.tri(c1, P(a, r1, len), P(b, r1, len), e, e, e); } return this;
  }
  ball(rx, ry, rz, x, y, z, seg = 10, half = false) {
    if (!this.hi) seg = Math.max(5, Math.round(seg * .6)); const v = Math.max(3, seg >> 1), P = (i, j) => { const a = i / seg * TAU, b = half ? j / v * Math.PI / 2 : (j / v - .5) * Math.PI, c = Math.cos(b); return [Math.sin(a) * c, Math.sin(b), Math.cos(a) * c]; }, W = p => [x + p[0] * rx, y + p[1] * ry, z + p[2] * rz], Nn = p => norm([p[0] / rx, p[1] / ry, p[2] / rz]);
    for (let j = 0; j < v; j++) for (let i = 0; i < seg; i++) { const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1); if (j || half) this.tri(W(a), W(b), W(c), Nn(a), Nn(b), Nn(c)); if (j < v - 1) this.tri(W(a), W(c), W(d), Nn(a), Nn(c), Nn(d)); } return this;
  }
  /** skin over cross sections. ring: {z,y,w,h,hb,e,x}: half sizes, e = squareness */
  loft(R, seg = 12, cap = 3) {
    if (!this.hi) seg = Math.max(6, seg >> 1); const pt = (r, i) => { const a = i / seg * TAU, c = Math.cos(a), s = Math.sin(a), e = 2 / (r.e || 2), w = Math.sign(c) * Math.pow(Math.abs(c), e), h = Math.sign(s) * Math.pow(Math.abs(s), e); return [(r.x || 0) + w * r.w, (r.y || 0) + h * (s < 0 && r.hb !== undefined ? r.hb : r.h), r.z]; }, Gd = R.map(r => Array.from({ length: seg }, (_, i) => pt(r, i))), n = R.length;
    const Nn = Gd.map((g, k) => g.map((p, i) => { const a = Gd[Math.max(0, k - 1)][i], b = Gd[Math.min(n - 1, k + 1)][i], c = g[(i + seg - 1) % seg], d = g[(i + 1) % seg]; const v = norm(cross(sub(d, c), sub(b, a))); return R[1].z > R[0].z ? v : v.map(q => -q); }));
    const up = R[1].z > R[0].z; for (let k = 0; k < n - 1; k++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg, a = Gd[k][i], b = Gd[k][j], c = Gd[k + 1][j], d = Gd[k + 1][i]; if (up) { this.tri(a, b, c, Nn[k][i], Nn[k][j], Nn[k + 1][j]); this.tri(a, c, d, Nn[k][i], Nn[k + 1][j], Nn[k + 1][i]); } else { this.tri(a, c, b, Nn[k][i], Nn[k + 1][j], Nn[k][j]); this.tri(a, d, c, Nn[k][i], Nn[k + 1][i], Nn[k + 1][j]); } }
    for (const [k, f] of [[0, cap & 1], [n - 1, cap & 2]]) if (f && R[k].w > .03) { const c = [R[k].x || 0, R[k].y || 0, R[k].z], back = (k === 0) === up; for (let i = 0; i < seg; i++) { const a = Gd[k][i], b = Gd[k][(i + 1) % seg]; back ? this.tri(c, b, a) : this.tri(c, a, b); } } return this;
  }
  /** thin plate: outline [[x,z]..], mirrored to the other side; dih lifts the tips */
  wing(pts, y, th = .12, dih = 0, both = true) {
    for (const s of both ? [1, -1] : [1]) { const Y = p => y + p[0] * dih, n = pts.length, A = pts.map(p => [p[0] * s, Y(p) + th / 2, p[1]]), B = pts.map(p => [p[0] * s, Y(p) - th / 2, p[1]]); let ar = 0; for (let i = 0; i < n; i++) { const a = A[i], b = A[(i + 1) % n]; ar += a[0] * b[2] - b[0] * a[2]; } const f = ar > 0; for (let i = 1; i < n - 1; i++) { f ? this.tri(A[0], A[i + 1], A[i]) : this.tri(A[0], A[i], A[i + 1]); f ? this.tri(B[0], B[i], B[i + 1]) : this.tri(B[0], B[i + 1], B[i]); } if (this.hi) for (let i = 0; i < n; i++) { const j = (i + 1) % n; f ? this.quad(A[i], A[j], B[j], B[i]) : this.quad(A[j], A[i], B[i], B[j]); } } return this;
  }
  /** upright fin: outline [[z,y]..] at x, leaning out by cant */
  fin(pts, x, th = .12, cant = 0) { const y0 = Math.min(...pts.map(p => p[1])), X = p => x + (p[1] - y0) * cant, n = pts.length, A = pts.map(p => [X(p) + th / 2, p[1], p[0]]), B = pts.map(p => [X(p) - th / 2, p[1], p[0]]); let ar = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; ar += a[0] * b[1] - b[0] * a[1]; } const f = ar > 0; for (let i = 1; i < n - 1; i++) { f ? this.tri(A[0], A[i], A[i + 1]) : this.tri(A[0], A[i + 1], A[i]); f ? this.tri(B[0], B[i + 1], B[i]) : this.tri(B[0], B[i], B[i + 1]); } if (this.hi) for (let i = 0; i < n; i++) { const j = (i + 1) % n; f ? this.quad(A[j], A[i], B[i], B[j]) : this.quad(A[i], A[j], B[j], B[i]); } return this; }
  get tris() { return this.P.length / 9; }
  build(inst = true) {
    const g = inst ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(), n = this.P.length / 3, nn = new Int8Array(n * 4), cc = new Uint8Array(n * 4), vv = new Int16Array(n * 4), tt = new Int16Array(n * 2), ee = new Int16Array(n * 4); for (let i = 0; i < n * 4; i++) ee[i] = Math.min(32767, this.E[i] * 400);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { nn[i * 4 + k] = clamp(this.N[i * 3 + k], -1, 1) * 127; cc[i * 4 + k] = clamp(this.C[i * 4 + k], 0, 1) * 255; vv[i * 4 + k] = clamp(this.V[i * 4 + k] * 327, -32767, 32767); } cc[i * 4 + 3] = this.C[i * 4 + 3] * 16; vv[i * 4 + 3] = this.V[i * 4 + 3]; tt[i * 2] = clamp(this.T[i * 2] * 327, -32767, 32767); tt[i * 2 + 1] = clamp(this.T[i * 2 + 1] * 327, -32767, 32767); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(cc, 4, true)); g.setAttribute('aV', new THREE.BufferAttribute(vv, 4)); g.setAttribute('aE', new THREE.BufferAttribute(ee, 4)); g.setAttribute('aT', new THREE.BufferAttribute(tt, 2)); g.userData = { top: this.top, tris: this.tris }; return g;
  }
}
