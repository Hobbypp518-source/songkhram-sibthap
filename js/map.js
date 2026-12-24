// World generator: a 6.1 km continent with ten homelands, natural borders, roads, towns and sectors.
// Pure data, no drawing: the same code runs in Node for tests.
import { TAU, clamp, lerp, smooth, hyp, angd, RNG, Noise, polyDist, spline } from './util.js';
import { NF, SECT } from './data.js';

export const WS = 6144, CS = 8, N = WS / CS, HC = WS / 2;       // world size, cell size, cells per side, centre
const HN = N + 1;
// flags of a nav cell
export const F_VEH = 1, F_INF = 2, F_SHIP = 4, F_ROAD = 8, F_WOOD = 16, F_BRIDGE = 32, F_BLD = 64, F_NOBLD = 128;

/* climate of each tenth of the ring: snow, desert, tropic, temperate */
const CLIM = [[1, 0, 0], [.75, 0, 0], [0, 0, .1], [0, .15, .1], [0, 1, 0], [0, 0, 1], [0, .8, .1], [0, .1, .1], [.05, 0, 0], [.6, 0, 0]];
/* the ten borders between neighbours: g gulf, m mountains, r river, f open country */
const BORDER = ['m', 'g', 'r', 'm', 'g', 'r', 'm', 'g', 'm', 'r'];
const TOWN = ['ซาเวียร์', 'ปาลมารา', 'เวสทรา', 'คิริน', 'โนวาเกรด', 'ศรีวารี', 'อัลมาซา', 'บรันเดิน', 'ทาคามิ', 'ซานตาเรีย', 'เมืองกลาง', 'ดูราน', 'ฮาเวนพอร์ต', 'มูราฟ', 'จันทราบุรี', 'เอเดิลไวส์', 'กาซาร์', 'ลินเดน', 'ฮวาหยาง', 'มอนเตรา'];

export class World {
  constructor(seed = 7, opt = {}) {
    this.seed = seed; this.rng = new RNG(seed); this.ns = new Noise(seed);
    this.H = new Float32Array(HN * HN);
    this.flag = new Uint8Array(N * N);
    this.wood = new Uint8Array(N * N);        // tree density 0..255
    this.bh = new Uint8Array(N * N);          // height of the building on a cell, metres
    this.field = new Uint8Array(N * N);       // farm field pattern id
    this.urban = new Uint8Array(N * N);       // 0..255 town ground
    this.deck = new Float32Array(N * N).fill(-999); // bridge deck height
    this.bases = []; this.sectors = []; this.roads = []; this.bridges = []; this.blds = []; this.dumps = []; this.rivers = []; this.ranges = []; this.gulfs = [];
  }

  /** run every stage, yielding between them so that a page can show progress */
  *build() {
    this.sites(); yield ['วางตำแหน่งสิบทัพ', .08];
    this.relief(); yield ['ปั้นภูเขาและชายฝั่ง', .34];
    this.sectorSpots(); this.flatten(); yield ['ปรับพื้นที่เมืองและฐาน', .44];
    this.layRoads(); yield ['ตัดถนนและสร้างสะพาน', .6];
    this.passes(); this.forest(); yield ['ปลูกป่าและไร่นา', .74];
    this.towns(); yield ['สร้างเมือง', .88];
    this.finish(); yield ['เปิดแผนที่', 1];
  }
  all() { for (const _ of this.build()); return this; }

  /* ---------- where things go ---------- */
  sites() {
    const r = this.rng; this.rot = 0;
    for (let i = 0; i < NF; i++) {
      const a = Math.PI - i / NF * TAU + r.r(-.05, .05), rad = 2090 + r.r(-110, 90);       // index 0 in the north, then clockwise
      this.bases.push({ i, a, x: HC + Math.sin(a) * rad, z: HC + Math.cos(a) * rad, h: 0 });
    }
    // natural borders
    for (let i = 0; i < NF; i++) {
      const a = this.bases[i], b = this.bases[(i + 1) % NF], m = a.a + angd(a.a, b.a) / 2, t = BORDER[(i + this.seed) % NF];
      const P = (rad, off) => [HC + Math.sin(m) * rad + Math.cos(m) * off, HC + Math.cos(m) * rad - Math.sin(m) * off];
      const pts = []; const inner = t === 'g' ? 1330 : t === 'r' ? 900 : 1500, outer = t === 'm' ? 2620 : 3300, amp = t === 'm' ? 70 : t === 'g' ? 55 : 95, ph = r.r(0, TAU);
      for (let q = inner; q <= outer; q += 130) pts.push(P(q, Math.sin(q * .0052 + ph) * amp * smooth(inner, inner + 300, q)));
      const line = spline(pts, 24);
      if (t === 'g') this.gulfs.push({ line, w0: 70, w1: 190, i });
      else if (t === 'r') this.rivers.push({ line, w0: 14, w1: 34, i });
      else if (t === 'm') this.ranges.push({ line, w: r.r(150, 185), h: r.r(120, 165), i, pass: r.r(500, 640) });
    }
    // four islands in the corners of the sea
    this.isles = ['เกาะมังกร', 'เกาะพยัคฆ์', 'เกาะครุฑ', 'เกาะพญานาค'].map((n, k) => ({ n, x: HC + (k & 1 ? 1 : -1) * (2440 + r.r(-60, 60)), z: HC + (k & 2 ? 1 : -1) * (2440 + r.r(-60, 60)), r: r.r(215, 265) }));
    // five mountain knots around the inner plain, off the main roads
    for (let k = 0; k < 5; k++) {
      const i = (k * 2 + 1) % NF, a = this.bases[i].a + r.r(-.08, .08), q = 760 + r.r(-40, 60), l = r.r(110, 190), tilt = a + Math.PI / 2 + r.r(-.5, .5);
      const cx = HC + Math.sin(a) * q, cz = HC + Math.cos(a) * q;
      this.ranges.push({ line: spline([[cx - Math.sin(tilt) * l, cz - Math.cos(tilt) * l], [cx, cz], [cx + Math.sin(tilt) * l, cz + Math.cos(tilt) * l]], 24), w: r.r(95, 125), h: r.r(65, 105), i: -1 });
    }
  }

  /** shoreline radius at an angle */
  coast(a) {
    const n = this.ns, v = 2700 + n.fbm(Math.sin(a) * 1.9 + 5, Math.cos(a) * 1.9 + 9, 4) * 560;
    return clamp(v, 2470, 2890);
  }

  /* ---------- heights ---------- */
  relief() {
    const H = this.H, ns = this.ns;
    // slow fields on a coarse grid, then interpolated
    const M = 129, st = WS / (M - 1), mt = new Float32Array(M * M), low = new Float32Array(M * M), gf = new Float32Array(M * M).fill(9999), co = new Float32Array(M * M);
    const out = {};
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const x = i * st, z = j * st, k = j * M + i;
      const dx = x - HC, dz = z - HC, rad = hyp(dx, dz), a = Math.atan2(dx, dz);
      co[k] = this.coast(a) - rad;
      for (const q of this.isles) co[k] = Math.max(co[k], q.r - hyp(q.x - x, q.z - z));
      low[k] = ns.fbm(x * .00125 + 3, z * .00125 + 8, 3);
      let m = 0;
      for (const g of this.ranges) { const d = polyDist(g.line, x, z, out), e = Math.min(out.t, out.len - out.t); let v = (1 - smooth(g.w * .25, g.w * 1.5, d)) * g.h * (.55 + .45 * smooth(0, 160, e)); if (g.i >= 0) v *= .12 + .88 * smooth(35, 175, Math.abs(out.t - g.pass)); if (v > m) m = v; }
      mt[k] = m;
    }
    const lerpG = (G, x, z) => { const fx = clamp(x / st, 0, M - 1.001), fz = clamp(z / st, 0, M - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * M + i; return (G[k] * (1 - u) + G[k + 1] * u) * (1 - v) + (G[k + M] * (1 - u) + G[k + M + 1] * u) * v; };
    for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) {
      const x = i * CS, z = j * CS, k = j * HN + i;
      const c = lerpG(co, x, z) + ns.n(x * .008, z * .008) * 34;
      const lo = lerpG(low, x, z), m = lerpG(mt, x, z);
      let h;
      if (c < 0) h = -16 * smooth(0, -260, c) - .8 * smooth(0, -30, c);
      else {
        h = 3.2 * smooth(0, 70, c) + (5.5 + lo * 11) * smooth(40, 480, c);
        h += ns.fbm(x * .0065, z * .0065, 3) * 3.4 * smooth(30, 200, c);
        // gentle hills, kept walkable
        const hill = smooth(.12, .62, ns.n(x * .0021 + 40, z * .0021 - 20)); h += hill * 17 * smooth(100, 420, c);
        if (m > 1) { const rg = ns.ridge(x * .0044, z * .0044, 4); h += m * (.28 + .95 * rg) * smooth(10, 150, c); }
        if (h < 1.6) h = 1.6 * smooth(0, 40, c) + h * .1;
      }
      H[k] = h;
    }
    const carve = (line, wf, dep, bank) => {
      // cells near the line only
      const seen = new Uint8Array(HN * HN);
      for (const p of line) {
        const R = 40 + bank + 200, i0 = Math.max(0, (p[0] - R) / CS | 0), i1 = Math.min(N, (p[0] + R) / CS | 0), j0 = Math.max(0, (p[1] - R) / CS | 0), j1 = Math.min(N, (p[1] + R) / CS | 0);
        if (this._skip && this._skip++ % 4) continue;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const k = j * HN + i; if (seen[k]) continue; seen[k] = 1;
          const d = polyDist(line, i * CS, j * CS, out) + ns.n(i * CS * .012, j * CS * .012) * 11, w = wf(out.t / out.len);
          if (d < w + bank) { const e = d - w; const y = e < 0 ? -dep * smooth(0, -w * .5, e) - .7 : lerp(-.7, H[k], smooth(0, bank, e)); if (y < H[k]) H[k] = y; }
        }
      }
    };
    this._skip = 1;
    for (const g of this.gulfs) carve(g.line, t => lerp(g.w0, g.w1, t) * .5 * smooth(-.04, .08, t) + 12, 11, 105);
    for (const g of this.rivers) carve(g.line, t => lerp(g.w0, g.w1, t) * smooth(-.03, .06, t), 3.6, 46);
    this._skip = 0;
  }

  h(x, z) {
    const fx = clamp(x / CS, 0, N - .001), fz = clamp(z / CS, 0, N - .001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * HN + i, H = this.H;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + HN] * (1 - u) + H[k + HN + 1] * u) * v;
  }
  /** ground height for something standing there, bridges included */
  g(x, z) {
    const k = (clamp(z, 0, WS - 1) / CS | 0) * N + (clamp(x, 0, WS - 1) / CS | 0);
    if (this.flag[k] & F_BRIDGE) return this.deck[k];
    return this.h(x, z);
  }
  cell(x, z) { return (clamp(z, 0, WS - 1) / CS | 0) * N + (clamp(x, 0, WS - 1) / CS | 0); }
  slope(x, z) { const a = this.h(x + 6, z) - this.h(x - 6, z), b = this.h(x, z + 6) - this.h(x, z - 6); return Math.sqrt(a * a + b * b) / 12; }

  /* ---------- sectors ---------- */
  sectorSpots() {
    const r = this.rng, S = this.sectors; let tn = 0;
    const names = r.shuffle(TOWN.slice());
    const ok = (x, z, rad, gap) => {
      for (let a = 0; a < 8; a++) if (this.h(x + Math.sin(a * .785) * rad, z + Math.cos(a * .785) * rad) < 1.4) return false;
      if (this.h(x, z) < 1.4 || this.h(x, z) > 62) return false;
      for (const s of S) if (hyp(s.x - x, s.z - z) < gap) return false;
      for (const b of this.bases) if (hyp(b.x - x, b.z - z) < 430) return false;
      return true;
    };
    const put = (type, x, z, rad = 60, spread = 160, gap = 330) => {
      let best = null, bs = 1e9;
      for (let t = 0; t < 60; t++) {
        const s = t ? spread * Math.sqrt(t / 60) : 0, a = r.f() * TAU, px = x + Math.sin(a) * s, pz = z + Math.cos(a) * s;
        if (!ok(px, pz, rad, gap)) continue;
        const q = this.slope(px, pz) * 60 + s * .05 + Math.abs(this.h(px, pz) - 14) * .3; if (q < bs) { bs = q; best = [px, pz]; }
      }
      if (!best) return null;
      const nm = type === 'town' ? 'เมือง' + names[tn++ % names.length] : SECT[type].n;
      const s = { id: S.length, type, n: nm, x: best[0], z: best[1], rad, r: SECT[type].r, h: 0 }; S.push(s); return s;
    };
    const P = (a, q) => [HC + Math.sin(a) * q, HC + Math.cos(a) * q];
    // the capital in the middle has three districts
    const m0 = put('metro', HC, HC, 130, 30, 10); m0.n = 'มหานครกลาง'; m0.big = 1;
    const a0 = r.f() * TAU;
    const ap = put('airport', ...P(a0, 400), 90, 90, 250); if (ap) ap.n = 'ท่าอากาศยานนานาชาติ';
    const ar = put('arms', ...P(a0 + 2.1, 390), 70, 90, 250); if (ar) ar.n = 'เขตอุตสาหกรรมกลาง';
    const ft = put('fort', ...P(a0 + 4.2, 400), 70, 90, 250); if (ft) ft.n = 'ป้อมปราการหลวง';
    const kinds = r.shuffle(['oil', 'mine', 'oil', 'radar', 'oil', 'plant', 'mine', 'fort', 'arms', 'oil']);
    for (let i = 0; i < NF; i++) {
      const b = this.bases[i], nx = this.bases[(i + 1) % NF], mid = b.a + angd(b.a, nx.a) / 2;
      put('town', ...P(b.a + r.r(-.07, .07), 1240), 95, 170, 330);                 // the town in front of each base
      put(kinds[i], ...P(mid, 1080 + r.r(-60, 60)), 60, 190, 300);                 // the inner prize between two neighbours
      put(['oil', 'mine'][i % 2], ...P(b.a + angd(b.a, nx.a) * .30, 1690), 55, 170, 290); // a resource on the way to the border
    }
    // ports on the coast and a few far corners
    let ports = 0;
    for (let k = 0; k < NF && ports < 5; k++) {
      const i = (k * 3 + 1) % NF, b = this.bases[i], nx = this.bases[(i + 1) % NF], a = b.a + angd(b.a, nx.a) * (i % 2 ? .3 : .72);
      let q = 2850; while (q > 1500 && this.h(...P(a, q)) < 2.2) q -= 10;
      const p = P(a, q - 62), s = put('port', p[0], p[1], 34, 60, 300);
      if (s) { ports++; s.sea = a; s.n = 'ท่าเรือ' + names[tn++ % names.length]; }
    }
    this.isles.forEach((q, k) => { const s = put(['fort', 'oil', 'radar', 'oil'][k], q.x, q.z, 60, 40, 100); if (s) { s.n = q.n; s.isle = 1; } });
    for (const s of S) { s.h = Math.max(3.4, this.h(s.x, s.z)); s.links = []; }
    for (const b of this.bases) {
      // move a base off steep or low ground
      let best = [b.x, b.z], bs = 1e9;
      for (let t = 0; t < 40; t++) { const a = r.f() * TAU, s = t ? 170 * Math.sqrt(t / 40) : 0, x = b.x + Math.sin(a) * s, z = b.z + Math.cos(a) * s; let q = s * .03; for (let k = 0; k < 8; k++) { const h = this.h(x + Math.sin(k * .785) * 190, z + Math.cos(k * .785) * 190); q += h < 2 ? 40 : h > 34 ? 12 : Math.abs(h - 12) * .3; } if (q < bs) { bs = q; best = [x, z]; } }
      b.x = best[0]; b.z = best[1]; b.h = clamp(this.h(b.x, b.z), 6, 24);
      b.yaw = Math.atan2(HC - b.x, HC - b.z);
      // two supply dumps per base, more in the field
      for (let k = 0; k < 2; k++) {
        const s = k ? 1 : -1; let px, pz, t = 0;
        do { const a = b.yaw + s * r.r(1.05, 1.75), q = r.r(225, 265); px = b.x + Math.sin(a) * q; pz = b.z + Math.cos(a) * q; } while (++t < 20 && (this.h(px, pz) < 2.5 || this.slope(px, pz) > .4));
        this.dumps.push({ x: px, z: pz, amt: 60000, max: 60000, base: b.i });
      }
    }
    for (const s of S) if (s.type === 'town' || s.type === 'arms') { const a = r.f() * TAU; this.dumps.push({ x: s.x + Math.sin(a) * 125, z: s.z + Math.cos(a) * 125, amt: 40000, max: 40000, base: -1 }); }
  }

  /** level the ground under bases, towns and dumps */
  flatten() {
    const H = this.H, pad = (x, z, r0, r1, h, raise) => {
      const i0 = Math.max(0, (x - r1) / CS | 0), i1 = Math.min(N, (x + r1) / CS | 0), j0 = Math.max(0, (z - r1) / CS | 0), j1 = Math.min(N, (z + r1) / CS | 0);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const d = hyp(i * CS - x, j * CS - z); if (d > r1) continue;
        const k = j * HN + i, t = 1 - smooth(r0, r1, d); if (H[k] < .5 && !raise) continue;
        H[k] = lerp(H[k], h + (H[k] - h) * .05, t);
      }
    };
    for (const b of this.bases) pad(b.x, b.z, 235, 420, b.h, 0);
    for (const s of this.sectors) pad(s.x, s.z, s.rad + 12, s.rad + (s.type === 'port' ? 55 : 130), s.h, 0);
    for (const d of this.dumps) pad(d.x, d.z, 16, 60, Math.max(3, this.h(d.x, d.z)), 0);
  }

  /* ---------- roads ---------- */
  layRoads() {
    const B = this.bases, S = this.sectors, C = 32, M = WS / C, node = [];
    for (const b of B) node.push({ x: b.x + Math.sin(b.yaw) * 60, z: b.z + Math.cos(b.yaw) * 60, b });
    for (const s of S) node.push({ x: s.x, z: s.z, s });
    // cost grid
    const hh = new Float32Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) hh[j * M + i] = this.h((i + .5) * C, (j + .5) * C);
    const used = new Uint8Array(M * M);
    const g = new Float32Array(M * M), from = new Int32Array(M * M);
    const astar = (a, b, own) => {
      g.fill(1e9); from.fill(-1);
      const s = (a.z / C | 0) * M + (a.x / C | 0), e = (b.z / C | 0) * M + (b.x / C | 0), ex = e % M, ez = e / M | 0;
      const heap = [[0, s]]; g[s] = 0;
      const push = v => { let i = heap.push(v) - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= v[0]) break; heap[i] = heap[p]; i = p; } heap[i] = v; };
      const pop = () => { const t = heap[0], v = heap.pop(); if (heap.length) { let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= v[0]) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return t; };
      while (heap.length) {
        const [f, k] = pop(); if (k === e) break; const x = k % M, z = k / M | 0; if (f > g[k] + hyp(x - ex, z - ez) * .45 + 1e-3) continue;
        for (let dz = -1; dz < 2; dz++) for (let dx = -1; dx < 2; dx++) {
          if (!dx && !dz) continue; const nx = x + dx, nz = z + dz; if (nx < 1 || nz < 1 || nx > M - 2 || nz > M - 2) continue;
          const q = nz * M + nx, l = dx && dz ? 1.414 : 1, sl = Math.abs(hh[q] - hh[k]) / (C * l);
          let c = l * (1 + sl * sl * 130 + (hh[q] > 40 ? 3 : 0)); if (hh[q] < 1) c = l * (own ? 2.6 : 5.5); if (used[q]) c *= own ? .85 : .45;
          for (const s of S) if (s.type === 'airport' && s !== b.s && s !== a.s && hyp(s.x - (nx + .5) * C, s.z - (nz + .5) * C) < 100) c += 6;
          const ng = g[k] + c; if (ng < g[q]) { g[q] = ng; from[q] = k; push([ng + hyp(nx - ex, nz - ez) * .45, q]); }
        }
      }
      const p = []; let k = e; while (k >= 0) { p.push([(k % M + .5) * C, ((k / M | 0) + .5) * C]); used[k] = 1; k = from[k]; }
      p.reverse(); p[0] = [a.x, a.z]; p[p.length - 1] = [b.x, b.z]; return p;
    };
    const done = new Set(), link = (a, b, w, own) => {
      if (!a || !b || a === b) return; const i = node.indexOf(a), j = node.indexOf(b), key = Math.min(i, j) + '_' + Math.max(i, j); if (done.has(key)) return; done.add(key);
      let p = astar(a, b, own); if (p.length < 2) return;
      // thin the points before smoothing
      const q = [p[0]]; for (let i = 2; i < p.length - 1; i += 2) q.push([(p[i - 1][0] + p[i][0] + p[i + 1][0]) / 3, (p[i - 1][1] + p[i][1] + p[i + 1][1]) / 3]); q.push(p[p.length - 1]);
      this.roads.push({ pts: spline(q, 8), w, a: i, b: j }); if (a.s && b.s) { a.s.links.push(b.s.id); b.s.links.push(a.s.id); }
    };
    const near = (n, f, k = 1) => node.filter(m => m !== n && f(m)).sort((p, q) => hyp(p.x - n.x, p.z - n.z) - hyp(q.x - n.x, q.z - n.z)).slice(0, k);
    const metro = node.find(n => n.s && n.s.type === 'metro');
    const towns = node.filter(n => n.s && n.s.type === 'town');
    for (const n of node) if (n.b) for (const t of near(n, m => m.s && m.s.type === 'town', 1)) link(n, t, 6);
    for (const t of towns) link(t, metro, 6);
    towns.sort((a, b) => Math.atan2(a.x - HC, a.z - HC) - Math.atan2(b.x - HC, b.z - HC));
    towns.forEach((t, i) => link(t, towns[(i + 1) % towns.length], 6));
    for (let i = 0; i < NF; i++) link(node[i], node[(i + 1) % NF], 5, 1);              // the ring road between the homelands
    for (const n of node) if (n.s && !n.s.isle && n.s.type !== 'town' && n.s.type !== 'metro') for (const t of near(n, m => (!m.b || n.s.type === 'port') && !(m.s && m.s.isle), 1)) link(n, t, 4.5);
    // grade the ground along the roads and find the water crossings
    const H = this.H;
    for (const rd of this.roads) {
      const p = rd.pts, n = p.length, y = new Float32Array(n);
      for (let i = 0; i < n; i++) y[i] = this.h(p[i][0], p[i][1]);
      // bridges: runs of wet points, extended to the banks
      let i = 0; const br = [];
      while (i < n) { if (y[i] < 1.1) { let a = i, b = i; while (b < n - 1 && y[b + 1] < 1.1) b++; a = Math.max(0, a - 4); let e = Math.min(n - 1, b + 4); if (br.length && a - br[br.length - 1][1] < 7) br[br.length - 1][1] = e; else br.push([a, e]); i = b + 1; } else i++; }
      for (const [a, b] of br) { const d = Math.max(5.2, y[a] + .3, y[b] + .3); for (let k = a; k <= b; k++) y[k] = d; }
      const wet = new Uint8Array(n); for (const [a, b] of br) for (let k = a; k <= b; k++) wet[k] = 1;
      for (let t = 0; t < 34; t++) { let pv = y[0]; for (let k = 1; k < n - 1; k++) { const o = y[k]; if (!wet[k]) y[k] = (pv + o * 2 + y[k + 1]) / 4; pv = o; } }
      rd.y = y; rd.wet = wet;
      for (const [a, b] of br) this.bridges.push({ pts: p.slice(a, b + 1), y: y[a], w: rd.w + 1.6 });
    }
    // write road heights into the terrain
    const acc = new Float32Array(HN * HN), wgt = new Float32Array(HN * HN), R = 34;
    for (const rd of this.roads) for (let i = 0; i < rd.pts.length; i++) {
      if (rd.wet[i]) continue; const [x, z] = rd.pts[i], y = rd.y[i];
      const i0 = Math.max(0, Math.ceil((x - R) / CS)), i1 = Math.min(N, (x + R) / CS | 0), j0 = Math.max(0, Math.ceil((z - R) / CS)), j1 = Math.min(N, (z + R) / CS | 0);
      for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) { const d = hyp(q * CS - x, j * CS - z); if (d > R) continue; const w = Math.pow(1 - d / R, 2) + 1e-4, k = j * HN + q; acc[k] += y * w; if (w > wgt[k]) wgt[k] = w; acc[k] += 0; this._w ? this._w[k] += w : (this._w = new Float32Array(HN * HN), this._w[k] = w); }
    }
    for (let k = 0; k < H.length; k++) if (wgt[k] > 0 && H[k] > -.4) { const t = smooth(0, .4, wgt[k]); H[k] = lerp(H[k], acc[k] / this._w[k], t); }
    this._w = null;
    // the road surface follows the finished ground
    for (const rd of this.roads) for (let i = 0; i < rd.pts.length; i++) if (!rd.wet[i]) rd.y[i] = this.h(rd.pts[i][0], rd.pts[i][1]);
    for (const b of this.bridges) { const a = b.pts[0], e = b.pts[b.pts.length - 1]; b.a = a; b.b = e; b.len = hyp(a[0] - e[0], a[1] - e[1]); }
  }

  /* ---------- passability ---------- */
  passes() {
    const F = this.flag, H = this.H;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * HN + i, a = H[k], b = H[k + 1], c = H[k + HN], d = H[k + HN + 1], lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d), av = (a + b + c + d) / 4, sl = (hi - lo) / CS;
      let f = 0; if (lo > -.55 && av > .1) { if (sl < .62) f |= F_VEH; if (sl < 1.02) f |= F_INF; } if (hi < -2.6) f |= F_SHIP; if (sl > .3 || av < 1) f |= F_NOBLD;
      if (i < 3 || j < 3 || i > N - 4 || j > N - 4) f = 0; F[j * N + i] = f;
    }
    // ships keep a cell away from the shore
    const s = F.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (s[k] & F_SHIP && !(s[k - 1] & s[k + 1] & s[k - N] & s[k + N] & F_SHIP)) F[k] &= ~F_SHIP; }
    const mark = (x, z, w, fn) => { const r = Math.ceil(w / CS), ci = x / CS | 0, cj = z / CS | 0; for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) { if (i < 0 || j < 0 || i >= N || j >= N) continue; if (hyp((i + .5) * CS - x, (j + .5) * CS - z) <= w + 2) fn(j * N + i); } };
    for (const rd of this.roads) for (let i = 0; i < rd.pts.length; i++) if (!rd.wet[i]) mark(rd.pts[i][0], rd.pts[i][1], rd.w, k => { F[k] |= F_ROAD | F_VEH | F_INF | F_NOBLD; F[k] &= ~F_SHIP; });
    for (const b of this.bridges) {
      const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], l = Math.max(1, hyp(dx, dz)); b.ux = dx / l; b.uz = dz / l;
      for (const p of spline(b.pts, 3)) mark(p[0], p[1], b.w + 2, k => { F[k] = (F[k] & ~F_WOOD) | F_VEH | F_INF | F_BRIDGE | F_ROAD | F_NOBLD; this.deck[k] = b.y; });
    }
  }

  climate(x, z) {
    // blend the ring climates by angle, fading to temperate in the middle
    const dx = x - HC, dz = z - HC, rad = hyp(dx, dz), a = Math.atan2(dx, dz), w = this.ns.fbm(x * .0011, z * .0011, 3) * .55;
    let t = ((Math.PI - a) / TAU * NF + w + NF * 2) % NF; const i = t | 0, u = smooth(.25, .75, t - i), p = CLIM[i], q = CLIM[(i + 1) % NF];
    const f = smooth(520, 1250, rad + w * 260); return [lerp(p[0], q[0], u) * f, lerp(p[1], q[1], u) * f, lerp(p[2], q[2], u) * f];
  }

  forest() {
    const F = this.flag, W = this.wood, ns = this.ns, rng = this.rng;
    const M = N / 4; this.clim = new Float32Array(M * M * 3);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const c = this.climate((i + .5) * 32, (j + .5) * 32); this.clim.set(c, (j * M + i) * 3); }
    // keep-out circles
    const keep = []; for (const b of this.bases) keep.push([b.x, b.z, 265]); for (const s of this.sectors) keep.push([s.x, s.z, s.rad + 22]); for (const d of this.dumps) keep.push([d.x, d.z, 34]);
    const no = new Uint8Array(N * N);
    for (const [x, z, r] of keep) for (let j = Math.max(0, (z - r) / CS | 0); j <= Math.min(N - 1, (z + r) / CS | 0); j++) for (let i = Math.max(0, (x - r) / CS | 0); i <= Math.min(N - 1, (x + r) / CS | 0); i++) if (hyp((i + .5) * CS - x, (j + .5) * CS - z) < r) no[j * N + i] = 1;
    for (let k = 0; k < N * N; k++) if (F[k] & F_ROAD) { const i = k % N, j = k / N | 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const q = (j + b) * N + i + a; if (q >= 0 && q < N * N) no[q] = 1; } }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i; if (no[k] || !(F[k] & F_INF)) continue;
      const x = (i + .5) * CS, z = (j + .5) * CS, c = (j >> 2) * M + (i >> 2), sn = this.clim[c * 3], ds = this.clim[c * 3 + 1], tr = this.clim[c * 3 + 2];
      const h = this.H[j * HN + i]; if (h < 2.4) continue;
      let v = ns.fbm(x * .0042 + 70, z * .0042 + 30, 3) + .13 + tr * .22 - ds * .52 + sn * .06; if (h > 62) v -= (h - 62) * .012;
      if (v > .2) { const q = clamp((v - .2) * 520, 40, 255); W[k] = q; if (q > 74) F[k] |= F_WOOD | F_NOBLD; }
      else if (v > .05 && rng.f() < .05 * (1 - ds * .6)) W[k] = 14 + rng.i(16);
    }
    // farmland around the towns
    const FD = this.field;
    for (const s of this.sectors) if (s.type === 'town') {
      const rot = rng.r(0, TAU), c = Math.cos(rot), sn = Math.sin(rot), R = 360, sd = rng.i(999);
      for (let j = Math.max(0, (s.z - R) / CS | 0); j <= Math.min(N - 1, (s.z + R) / CS | 0); j++) for (let i = Math.max(0, (s.x - R) / CS | 0); i <= Math.min(N - 1, (s.x + R) / CS | 0); i++) {
        const x = (i + .5) * CS - s.x, z = (j + .5) * CS - s.z, d = hyp(x, z), k = j * N + i; if (d > R || d < s.rad + 10 || W[k] || F[k] & (F_ROAD | F_WOOD) || !(F[k] & F_VEH) || this.H[j * HN + i] < 2.5) continue;
        const a = (x * c + z * sn) / 84, b = (-x * sn + z * c) / 56 + 100, ca = Math.floor(a + 100), cb = Math.floor(b), hsh = (ca * 73 + cb * 151 + sd) * 2654435761 >>> 0;
        if (hsh % 100 > 74 - d * .1) continue; FD[k] = 1 + (hsh >>> 8) % 6;
      }
    }
  }

  /* ---------- towns ---------- */
  towns() {
    const rng = this.rng, F = this.flag, S = this.sectors;
    /* occupy cells under an oriented box; returns false when something is in the way */
    const cellsOf = (x, z, w, d, rot) => { const o = [], c = Math.cos(rot), s = Math.sin(rot), R = hyp(w, d) / 2 + CS; for (let j = Math.floor((z - R) / CS); j <= (z + R) / CS; j++) for (let i = Math.floor((x - R) / CS); i <= (x + R) / CS; i++) { const px = (i + .5) * CS - x, pz = (j + .5) * CS - z, lx = px * c - pz * s, lz = px * s + pz * c; if (Math.abs(lx) <= w / 2 + 1.5 && Math.abs(lz) <= d / 2 + 1.5) o.push(j * N + i); } return o; };
    const put = (t, x, z, w, d, h, rot, sec, v, force) => {
      const cs = cellsOf(x, z, w, d, rot); if (!force) for (const k of cs) if (F[k] & (F_ROAD | F_BLD | F_BRIDGE) || !(F[k] & F_VEH)) return null;
      const hp = Math.round((w * d * .9 + h * 16) * (t === 'tower' ? 1.4 : 1)), b = { id: this.blds.length, t, x, z, y: this.h(x, z), w, d, h, rot, hp, max: hp, sec, v: v === undefined ? rng.i(8) : v, cells: cs };
      for (const k of cs) { F[k] = (F[k] | F_BLD | F_NOBLD) & ~(F_VEH | F_INF); this.bh[k] = Math.min(250, h); } this.blds.push(b); return b;
    };
    this.putBld = put; this.streets = [];
    const street = (x0, z0, x1, z1, w, sec) => {
      const l = hyp(x1 - x0, z1 - z0), n = Math.max(2, Math.ceil(l / 8)), pts = [], y = [];
      for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); pts.push([x, z]); y.push(this.h(x, z)); for (let a = -1; a < 2; a++) { const k = this.cell(x + a * (z1 - z0) / l * w * .5, z - a * (x1 - x0) / l * w * .5); if (F[k] & F_VEH) F[k] |= F_ROAD | F_NOBLD; } }
      this.streets.push({ pts, y, w, st: 1, sec });
    };
    const urban = (x, z, r, v) => { for (let j = Math.max(0, (z - r) / CS | 0); j <= Math.min(N - 1, (z + r) / CS | 0); j++) for (let i = Math.max(0, (x - r) / CS | 0); i <= Math.min(N - 1, (x + r) / CS | 0); i++) { const d = hyp((i + .5) * CS - x, (j + .5) * CS - z) + this.ns.n(i * .3, j * .3) * 14; if (d < r) { const k = j * N + i; this.urban[k] = Math.max(this.urban[k], v * (1 - smooth(r * .7, r, d))); this.wood[k] = 0; F[k] &= ~F_WOOD; this.field[k] = 0; } } };
    for (const s of S) {
      const cl = this.climate(s.x, s.z), sty = cl[1] > .5 ? 1 : cl[2] > .5 ? 2 : cl[0] > .5 ? 3 : 0; s.sty = sty;
      // line the street grid up with the road through the town
      const rd = this.roads.find(q => q.pts.some(p => hyp(p[0] - s.x, p[1] - s.z) < 14)); let rot = 0;
      if (rd) { let i = rd.pts.findIndex(p => hyp(p[0] - s.x, p[1] - s.z) < 14); const a = rd.pts[Math.max(0, i - 8)], b = rd.pts[Math.min(rd.pts.length - 1, i + 8)]; rot = Math.atan2(b[0] - a[0], b[1] - a[1]); }
      s.rot = rot; const c = Math.cos(rot), sn = Math.sin(rot), L = (u, v) => [s.x + u * c + v * sn, s.z - u * sn + v * c];
      if (s.type === 'town' || s.type === 'metro') {
        const big = s.type === 'metro', n = big ? 4 : 2, bw = big ? 62 : 54, bd = big ? 62 : 46, R = big ? 285 : 128; urban(s.x, s.z, R + 30, 255);
        // the country roads stop at the ring street; inside, only the grid counts
        for (const k of this.disc(s.x, s.z, R - 2)) if (F[k] & F_ROAD && !(F[k] & F_BRIDGE)) F[k] &= ~(F_ROAD | F_NOBLD); s.ring = R;
        { const p = []; for (let a = 0; a <= 64; a++) { const t = a / 64 * TAU; p.push([s.x + Math.sin(t) * R, s.z + Math.cos(t) * R]); } const y = p.map(q => this.h(q[0], q[1])); for (const q of p) for (const k of this.disc(q[0], q[1], 7)) if (F[k] & F_VEH) F[k] |= F_ROAD | F_NOBLD; this.streets.push({ pts: p, y, w: big ? 6 : 5, st: 1, sec: s.id }); }
        // plaza at the flag, streets round the blocks
        for (let a = -n; a <= n; a++) { const u = a * bw, e = Math.sqrt(Math.max(0, R * R - u * u)); if (e > 30) street(...L(u, -e), ...L(u, e), big ? 5.5 : 4.4, s.id); const v = a * bd, e2 = Math.sqrt(Math.max(0, R * R - v * v)); if (e2 > 30) street(...L(-e2, v), ...L(e2, v), big ? 5.5 : 4.4, s.id); }
        for (let a = -n; a < n; a++) for (let b = -n; b < n; b++) {
          const cu = (a + .5) * bw, cv = (b + .5) * bd, q = hyp(cu, cv), green = (n, sp) => { for (let t = 0; t < n; t++) { const p = L(cu + rng.r(-sp, sp), cv + rng.r(-sp, sp)); if (hyp(p[0] - s.x, p[1] - s.z) > 20 && hyp(p[0] - s.x, p[1] - s.z) < R - 9) { const k = this.cell(...p); if (!(F[k] & F_ROAD)) this.wood[k] = 26 + rng.i(40); } } for (const k of this.disc(...L(cu, cv), 17)) if (!(F[k] & F_ROAD)) this.urban[k] = 70; }; if (q > R - 14) { green(5, 17); continue; }
          if (q < (big ? 48 : 36)) { green(big ? 7 : 6, big ? 19 : 15); continue; }
          const iw = bw - 20, id = bd - 20;
          if (big) {
            const tall = 1 - smooth(60, 230, q);
            if (rng.f() < .1) { green(9, 19); continue; }
            if (tall > .35 && rng.f() < .72) { const w = rng.r(24, 34), h = 34 + tall * rng.r(26, 92); put('tower', ...L(cu, cv), w, rng.r(24, 34), h, rot, s.id); }
            else if (rng.f() < .6) { put('block', ...L(cu - iw * .27, cv), iw * .42, id * .95, rng.r(14, 30), rot, s.id); put('block', ...L(cu + iw * .27, cv), iw * .42, id * .95, rng.r(14, 34), rot, s.id); }
            else for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put('shop', ...L(cu + u * iw * .26, cv + v * id * .26), iw * .44, id * .44, rng.r(9, 16), rot, s.id);
          } else {
            const near = q < 75, k = rng.f();
            if (near && k < .4) put('block', ...L(cu, cv), iw * .82, id * .8, rng.r(12, 20), rot, s.id);
            else if (k < .75) for (const u of [-1, 1]) put('shop', ...L(cu + u * iw * .27, cv), iw * .44, id * .8, rng.r(7, 11.5), rot, s.id);
            else for (const u of [-1, 1]) for (const v of [-1, 1]) if (rng.f() < .85) put('house', ...L(cu + u * iw * .28, cv + v * id * .27), 12, 9, 5.4, rot + (rng.f() < .5 ? 0 : Math.PI / 2), s.id);
          }
        }
        // loose houses at the edge
        if (!big) for (let t = 0; t < 26; t++) { const a = rng.r(0, TAU), q = rng.r(R + 4, R + 70), x = s.x + Math.sin(a) * q, z = s.z + Math.cos(a) * q; if (this.slope(x, z) < .2 && this.h(x, z) > 2.5) put(rng.f() < .2 ? 'barn' : 'house', x, z, 12, 9, 5.4, rng.r(0, TAU), s.id); }
        if (big) put('land', ...L(-bw * .5, bd * 1.5), 30, 30, 96, rot, s.id, 0, 1);
      } else if (s.type === 'oil') {
        urban(s.x, s.z, 62, 120); for (const [u, v] of [[-30, -22], [30, -22], [-32, 24]]) put('pump', ...L(u, v), 10, 10, 9, rot, s.id, 0); put('tank', ...L(30, 26), 15, 15, 9, rot, s.id, 0); put('shed', ...L(0, 42), 18, 9, 5, rot, s.id, 0);
      } else if (s.type === 'mine') {
        urban(s.x, s.z, 64, 150); put('mill', ...L(-30, 14), 20, 26, 22, rot, s.id, 0); put('shed', ...L(28, 26), 22, 13, 7, rot, s.id, 1); put('heap', ...L(32, -24), 22, 22, 9, rot, s.id, 0);
      } else if (s.type === 'plant') {
        urban(s.x, s.z, 70, 200); put('cool', ...L(-32, 22), 24, 24, 34, rot, s.id, 0); put('cool', ...L(-32, -18), 24, 24, 34, rot, s.id, 0); put('hall', ...L(28, 18), 26, 34, 14, rot, s.id, 0);
      } else if (s.type === 'airport') {
        urban(s.x, s.z, 100, 170); s.run = { x: L(52, 0)[0], z: L(52, 0)[1], rot, l: 190 }; put('term', ...L(-46, 0), 18, 54, 11, rot, s.id, 0); put('ctrl', ...L(-46, 46), 9, 9, 26, rot, s.id, 0); put('hang', ...L(-44, -52), 22, 26, 12, rot, s.id, 0);
      } else if (s.type === 'port') {
        urban(s.x, s.z, 66, 200); const a = Math.atan2(s.x - HC, s.z - HC), cc = Math.cos(a), ss = Math.sin(a), Q = (u, v) => [s.x + u * cc + v * ss, s.z - u * ss + v * cc]; s.rot = a;
        put('hang', ...Q(-30, -28), 24, 17, 10, a, s.id, 1); put('hang', ...Q(24, -32), 24, 17, 10, a, s.id, 1); put('cont', ...Q(-30, 4), 24, 12, 8, a, s.id, 0); put('cont', ...Q(32, 2), 24, 12, 8, a, s.id, 1); put('crane', ...Q(-22, 34), 10, 10, 34, a, s.id, 0); put('crane', ...Q(24, 34), 10, 10, 34, a, s.id, 0);
      } else if (s.type === 'radar') {
        urban(s.x, s.z, 50, 110); put('dish', ...L(-22, 16), 14, 14, 18, rot, s.id, 0); put('dish', ...L(24, 12), 14, 14, 18, rot, s.id, 1); put('mast', ...L(0, 30), 8, 8, 42, rot, s.id, 0); put('shed', ...L(22, -20), 16, 10, 5, rot, s.id, 0);
      } else if (s.type === 'arms') {
        urban(s.x, s.z, 78, 210); put('mill', ...L(-34, 20), 26, 34, 18, rot, s.id, 1); put('hall', ...L(32, 22), 24, 36, 13, rot, s.id, 0); put('hall', ...L(34, -28), 26, 18, 11, rot, s.id, 0); put('stack', ...L(-34, -22), 8, 8, 40, rot, s.id, 0);
      } else if (s.type === 'fort') {
        urban(s.x, s.z, 74, 140); for (const [u, v] of [[-40, -34], [40, -34], [-40, 34], [40, 34]]) put('btow', ...L(u, v), 9, 9, 12, rot, s.id, 0); put('hall', ...L(-26, 0), 15, 32, 7, rot, s.id, 1); put('hall', ...L(28, 0), 15, 32, 7, rot, s.id, 1);
      }
      F[this.cell(s.x, s.z)] |= F_NOBLD;
    }
    // lone farms along the country roads
    for (const rd of this.roads) for (let i = 30; i < rd.pts.length - 30; i += 26 + rng.i(40)) { const p = rd.pts[i], q = rd.pts[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], l = hyp(dx, dz) || 1, sd = rng.f() < .5 ? 1 : -1, off = 22 + rng.r(0, 9), x = p[0] - dz / l * sd * off, z = p[1] + dx / l * sd * off; if (rd.wet[i] || this.slope(x, z) > .16 || this.h(x, z) < 3) continue; if (this.bases.some(b => hyp(b.x - x, b.z - z) < 290) || S.some(b => hyp(b.x - x, b.z - z) < b.rad + 60)) continue; put(rng.f() < .35 ? 'barn' : 'house', x, z, 12, 9, 5.4, Math.atan2(dx, dz) + (sd > 0 ? Math.PI / 2 : -Math.PI / 2), -1); }
  }

  /* ---------- last touches ---------- */
  finish() {
    const F = this.flag, S = this.sectors;
    // a clear plaza round every flag
    for (const s of S) { for (const k of this.disc(s.x, s.z, 13)) if (!(F[k] & F_BLD)) { F[k] &= ~F_WOOD; this.wood[k] = 0; } }
    this.comp = [this.regions(F_INF), this.regions(F_VEH), this.regions(F_SHIP)];
    // nearest sector or base of each 64 m tile, for territory colours
    const T = 96, tw = WS / T; this.terr = new Uint8Array(T * T).fill(255); this.T = T;
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const x = (i + .5) * tw, z = (j + .5) * tw; if (this.h(x, z) < .3) continue; let b = 1e9, w = 255; for (const s of S) { const d = hyp(s.x - x, s.z - z) * (s.big ? .8 : 1); if (d < b) { b = d; w = s.id; } } for (const s of this.bases) { const d = hyp(s.x - x, s.z - z) * .75; if (d < b) { b = d; w = 200 + s.i; } } this.terr[j * T + i] = w; }
  }
  *disc(x, z, r) { for (let j = Math.max(0, (z - r) / CS | 0); j <= Math.min(N - 1, (z + r) / CS | 0); j++) for (let i = Math.max(0, (x - r) / CS | 0); i <= Math.min(N - 1, (x + r) / CS | 0); i++) if (hyp((i + .5) * CS - x, (j + .5) * CS - z) <= r) yield j * N + i; }

  /** label connected areas for one movement class; 0 means blocked */
  regions(bit) {
    const F = this.flag, L = new Uint16Array(N * N), q = new Int32Array(N * N); let n = 0;
    const open = k => F[k] & bit || (F[k] & F_BLD && bit !== F_SHIP);     // buildings come and go, so count them as open
    for (let s = 0; s < N * N; s++) {
      if (L[s] || !open(s)) continue; n++; let a = 0, b = 0; q[b++] = s; L[s] = n;
      while (a < b) { const k = q[a++], x = k % N; if (x > 0 && !L[k - 1] && open(k - 1)) { L[k - 1] = n; q[b++] = k - 1; } if (x < N - 1 && !L[k + 1] && open(k + 1)) { L[k + 1] = n; q[b++] = k + 1; } if (k >= N && !L[k - N] && open(k - N)) { L[k - N] = n; q[b++] = k - N; } if (k < N * N - N && !L[k + N] && open(k + N)) { L[k + N] = n; q[b++] = k + N; } }
    }
    return L;
  }
}
