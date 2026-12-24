// Path finding on the 8 m grid. One search runs at a time and can be spread over many ticks.
import { clamp } from './util.js';
import { WS, CS, N, F_VEH, F_INF, F_SHIP, F_ROAD, F_WOOD, F_BLD, F_BRIDGE } from './map.js';

const NN = N * N, K = 8, M = N / K, MM = M * M;          // K fine cells per side of a coarse tile
const BIT = [F_INF, F_VEH, F_SHIP];
const DX = [1, 0, -1, 0, 1, 1, -1, -1], DZ = [0, 1, 0, -1, 1, -1, 1, -1], DL = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];

/** cost of a base wall: a path may lead through it, but only its owner can simply drive on */
export const WALL = 90;

export class Nav {
  constructor(world) {
    this.w = world; this.cost = [0, 1, 2].map(() => new Uint8Array(NN)); this.link = [0, 1, 2].map(() => new Uint8Array(MM));
    this.g = new Float32Array(NN); this.dir = new Uint8Array(NN); this.st = new Uint32Array(NN); this.cl = new Uint32Array(NN); this.gen = 0;
    this.hk = new Int32Array(1 << 18); this.hf = new Float32Array(1 << 18); this.hn = 0;
    this.cg = new Float32Array(MM); this.cp = new Int16Array(MM); this.cs = new Uint32Array(MM); this.cgen = 0; this.corr = new Uint32Array(MM);
    this.q = []; this.cur = null; this.stat = { n: 0, exp: 0, fail: 0 };
    this.refresh(0, 0, N - 1, N - 1);
  }

  /** recompute costs after the ground or the buildings changed */
  refresh(i0, j0, i1, j1) {
    const F = this.w.flag, WL = this.w.wall, H = this.w.H, HN = N + 1;
    i0 = Math.max(1, i0 - 1); j0 = Math.max(1, j0 - 1); i1 = Math.min(N - 2, i1 + 1); j1 = Math.min(N - 2, j1 + 1);
    for (let c = 0; c < 3; c++) {
      const C = this.cost[c], b = BIT[c];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * N + i, f = F[k]; if (c < 2 && WL && WL[k]) { C[k] = WALL; continue; } if (!(f & b)) { C[k] = 0; continue; }
        let v = 10;
        if (c < 2) {
          if (f & F_ROAD) v = c ? 6 : 8; else { const h = j * HN + i, sl = Math.abs(H[h] - H[h + HN + 1]) + Math.abs(H[h + 1] - H[h + HN]); v += Math.min(14, sl * 1.4); if (f & F_WOOD) v += c ? 15 : 3; }
        }
        if (!(F[k - 1] & F[k + 1] & F[k - N] & F[k + N] & b)) v += f & F_BRIDGE ? 1 : 5;      // keep off walls and shores
        C[k] = v;
      }
    }
    const a0 = Math.max(0, (i0 / K | 0) - 1), b0 = Math.max(0, (j0 / K | 0) - 1), a1 = Math.min(M - 1, i1 / K | 0), b1 = Math.min(M - 1, j1 / K | 0);
    for (let c = 0; c < 3; c++) {
      const C = this.cost[c], L = this.link[c];
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
        let l = 0;
        if (a < M - 1) for (let t = 0; t < K; t++) { const k = (b * K + t) * N + a * K + K - 1; if (C[k] && C[k + 1]) { l |= 1; break; } }
        if (b < M - 1) for (let t = 0; t < K; t++) { const k = (b * K + K - 1) * N + a * K + t; if (C[k] && C[k + N]) { l |= 2; break; } }
        for (let t = 0; t < K * K; t++) if (C[(b * K + (t >> 3)) * N + a * K + (t & 7)]) { l |= 4; break; }
        L[b * M + a] = l;
      }
    }
  }
  pass(c, x, z) { return this.cost[c][this.w.cell(x, z)] > 0; }

  /** nearest passable point, in the same connected area as `comp` when that is given */
  free(c, x, z, comp, maxr = 60) {
    const C = this.cost[c], L = this.w.comp[c], ci = clamp(x / CS | 0, 1, N - 2), cj = clamp(z / CS | 0, 1, N - 2);
    const ok = k => C[k] && C[k] !== WALL && (!comp || L[k] === comp);
    if (ok(cj * N + ci)) return [x, z];
    for (let r = 1; r < maxr; r++) {
      let best = -1, bd = 1e9;
      for (let t = -r; t <= r; t++) for (const [i, j] of [[ci + t, cj - r], [ci + t, cj + r], [ci - r, cj + t], [ci + r, cj + t]]) {
        if (i < 1 || j < 1 || i > N - 2 || j > N - 2) continue; const k = j * N + i; if (!ok(k)) continue;
        const dx = (i + .5) * CS - x, dz = (j + .5) * CS - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = k; }
      }
      if (best >= 0) return [(best % N + .5) * CS, ((best / N | 0) + .5) * CS];
    }
    return null;
  }
  comp(c, x, z) { const k = this.w.cell(x, z), L = this.w.comp[c]; if (L[k]) return L[k]; const p = this.free(c, x, z, 0, 12); return p ? L[this.w.cell(p[0], p[1])] : 0; }

  /** can class c walk straight from a to b? */
  clear(c, x0, z0, x1, z1) {
    const C = this.cost[c], dx = x1 - x0, dz = z1 - z0, n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 4) || 1;
    for (let i = 1; i <= n; i++) { const t = i / n, x = x0 + dx * t, z = z0 + dz * t; if (!C[(z / CS | 0) * N + (x / CS | 0)]) return false; }
    return true;
  }
  lineCost(c, x0, z0, x1, z1) {
    const C = this.cost[c], dx = x1 - x0, dz = z1 - z0, l = Math.sqrt(dx * dx + dz * dz), n = Math.ceil(l / 5) || 1; let s = 0;
    for (let i = 1; i <= n; i++) { const t = (i - .5) / n, v = C[((z0 + dz * t) / CS | 0) * N + ((x0 + dx * t) / CS | 0)]; if (!v) return 1e9; s += v; }
    return s / n * l / CS * .1;
  }

  /** ask for a path; cb gets a flat [x,z,x,z,...] array or null */
  ask(c, x0, z0, x1, z1, cb, front) { const r = { c, x0, z0, x1, z1, cb, dead: false }; front ? this.q.unshift(r) : this.q.push(r); return r; }

  tick(budget) {
    while (budget > 0) {
      if (!this.cur) {
        const r = this.q.shift(); if (!r) return; if (r.dead) continue;
        budget -= 60; if (!this.begin(r)) continue;
      }
      const used = this.run(budget); budget -= used;
      if (this.fin) { const r = this.cur; this.cur = null; this.end(r); }
    }
  }

  begin(r) {
    const { c } = r, w = this.w, L = w.comp[c];
    const a = this.free(c, r.x0, r.z0, 0, 10); if (!a) { r.cb(null); return false; }
    const cp = L[w.cell(a[0], a[1])], b = this.free(c, r.x1, r.z1, cp); if (!b) { r.cb(null); return false; }
    r.gx = b[0]; r.gz = b[1];
    if (this.lineCost(c, a[0], a[1], b[0], b[1]) < 1e8 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 90) { this.stat.n++; r.cb([b[0], b[1]]); return false; }
    const s = w.cell(a[0], a[1]), e = w.cell(b[0], b[1]); r.s = s; r.e = e; r.lim = 0; r.sx = a[0]; r.sz = a[1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 260) r.lim = this.coarse(c, s, e) ? 1 : 0;
    this.start(r); return true;
  }
  start(r) { this.cur = r; this.fin = 0; this.gen++; this.hn = 0; this.g[r.s] = 0; this.st[r.s] = this.gen; this.dir[r.s] = 9; this.push(r.s, 0); this.ex = r.e % N; this.ez = r.e / N | 0; this.cnt = 0; }

  push(k, f) { let i = this.hn++; const hk = this.hk, hf = this.hf; if (i >= hk.length) { this.hn--; return; } while (i) { const p = i - 1 >> 1; if (hf[p] <= f) break; hk[i] = hk[p]; hf[i] = hf[p]; i = p; } hk[i] = k; hf[i] = f; }
  pop() {
    const hk = this.hk, hf = this.hf, t = hk[0], n = --this.hn; if (n) { const k = hk[n], f = hf[n]; let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && hf[c + 1] < hf[c]) c++; if (hf[c] >= f) break; hk[i] = hk[c]; hf[i] = hf[c]; i = c; } hk[i] = k; hf[i] = f; }
    return t;
  }

  /** route over 64 m tiles; marks a corridor for the fine search */
  coarse(c, s, e) {
    const L = this.link[c], C = this.cost[c], g = this.cg, pr = this.cp, gen = ++this.cgen, S = this.cs;
    const sa = (s % N) / K | 0, sb = (s / N | 0) / K | 0, ea = (e % N) / K | 0, eb = (e / N | 0) / K | 0, a0 = sb * M + sa, e0 = eb * M + ea;
    const mid = t => { const v = C[((t / M | 0) * K + 4) * N + (t % M) * K + 4]; return v ? v / 10 : 1.7; };
    this.hn = 0; g[a0] = 0; S[a0] = gen; pr[a0] = -1; this.push(a0, 0); let ok = false;
    while (this.hn) {
      const t = this.pop(); if (t === e0) { ok = true; break; } const a = t % M, b = t / M | 0;
      for (let d = 0; d < 4; d++) {
        const na = a + DX[d], nb = b + DZ[d]; if (na < 0 || nb < 0 || na >= M || nb >= M) continue; const q = nb * M + na;
        const open = d === 0 ? L[t] & 1 : d === 1 ? L[t] & 2 : d === 2 ? L[q] & 1 : L[q] & 2; if (!open) continue;
        const ng = g[t] + (mid(t) + mid(q)) * .5; if (S[q] === gen && ng >= g[q]) continue; g[q] = ng; S[q] = gen; pr[q] = t; this.push(q, ng + Math.hypot(na - ea, nb - eb) * .7);
      }
    }
    if (!ok) return false;
    for (let t = e0; t >= 0; t = pr[t]) { const a = t % M, b = t / M | 0; for (let y = Math.max(0, b - 1); y <= Math.min(M - 1, b + 1); y++) for (let x = Math.max(0, a - 1); x <= Math.min(M - 1, a + 1); x++) this.corr[y * M + x] = gen; if (t === a0) break; }
    return true;
  }

  run(max) {
    const r = this.cur, C = this.cost[r.c], g = this.g, st = this.st, cl = this.cl, dir = this.dir, gen = this.gen, e = r.e, ex = this.ex, ez = this.ez, corr = this.corr, cg = this.cgen, lim = r.lim, hs = r.c === 1 ? .078 : .092;
    let n = 0;
    while (this.hn && n < max) {
      const k = this.pop(); if (cl[k] === gen) continue; cl[k] = gen; n++;
      if (k === e) { this.fin = 1; break; }
      const x = k % N, z = k / N | 0, gk = g[k];
      for (let d = 0; d < 8; d++) {
        const q = k + DX[d] + DZ[d] * N, v = C[q]; if (!v || cl[q] === gen) continue;
        if (d > 3 && (!C[k + DX[d]] || !C[k + DZ[d] * N])) continue;
        const nx = x + DX[d], nz = z + DZ[d]; if (lim && corr[(nz >> 3) * M + (nx >> 3)] !== cg) continue;
        const ng = gk + DL[d] * (v + C[k]) * .05; if (st[q] === gen && ng >= g[q]) continue;
        st[q] = gen; g[q] = ng; dir[q] = d; const hx = Math.abs(nx - ex), hz = Math.abs(nz - ez);
        this.push(q, ng + (hx > hz ? hx + hz * .414 : hz + hx * .414) * hs * 10);
      }
    }
    this.cnt += n; this.stat.exp += n;
    if (!this.fin && !this.hn) this.fin = 2;                 // nothing left to look at
    return n + 1;
  }

  end(r) {
    if (r.dead) return;
    if (this.fin === 2) {
      if (r.lim) { r.lim = 0; this.start(r); return; }     // the corridor was wrong, search everything once
      this.stat.fail++; r.cb(null); return;
    }
    this.stat.n++;
    const P = [], g = this.g, dir = this.dir; let k = r.e;
    while (k !== r.s) { P.push(k); const d = dir[k]; k -= DX[d] + DZ[d] * N; if (P.length > 6000) break; }
    P.push(r.s); P.reverse();
    // pull the string tight, but only where the short cut is not dearer (roads stay roads)
    const out = [], X = k => (k % N + .5) * CS, Z = k => ((k / N | 0) + .5) * CS; let a = 0;
    while (a < P.length - 1) {
      let b = a + 1, hi = Math.min(P.length - 1, a + 44), step = 2;
      for (let i = a + 2; i <= hi; i += step) { const c = this.lineCost(r.c, X(P[a]), Z(P[a]), X(P[i]), Z(P[i])); if (c <= (g[P[i]] - g[P[a]]) * 1.07 + .5) { b = i; if (i - a > 12) step = 4; } else if (c > 1e8 || i - b > 6) break; }
      a = b; out.push(X(P[a]), Z(P[a]));
    }
    if (out.length > 1) { out[out.length - 2] = r.gx; out[out.length - 1] = r.gz; }
    r.cb(out);
  }
}
