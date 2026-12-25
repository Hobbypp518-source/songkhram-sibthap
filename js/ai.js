// A computer commander: builds a base, trains an army, picks targets, uses support powers, talks to the neighbours.
import { TAU, clamp, hyp, angd, d2 } from './util.js';
import { NF, MILITIA, UNITS, BLD, TECH, POWERS, DIFF, nation, SECT } from './data.js';
import { WS } from './map.js';

const IW = 48, IS = WS / IW;
/** who has how much where, on 128 m tiles, shared by all commanders */
export function intel(s) {
  const I = s.intel || (s.intel = { t: -9, g: Array.from({ length: NF + 1 }, () => new Float32Array(IW * IW)), aa: Array.from({ length: NF + 1 }, () => new Float32Array(IW * IW)), b: Array.from({ length: NF + 1 }, () => new Float32Array(IW * IW)), air: new Float32Array(NF + 1), arm: new Float32Array(NF + 1), inf: new Float32Array(NF + 1), tot: new Float32Array(NF + 1) });
  if (s.t - I.t < 1.9) return I; I.t = s.t; for (const k of ['g', 'aa', 'b']) for (const a of I[k]) a.fill(0); I.air.fill(0); I.arm.fill(0); I.inf.fill(0); I.tot.fill(0);
  const c = (x, z) => clamp(z / IS | 0, 0, IW - 1) * IW + clamp(x / IS | 0, 0, IW - 1);
  for (const u of s.units) { if (u.dead || u.inn) continue; const v = u.S.cost * (.35 + .65 * u.hp / u.max) * (1 + u.rank * .15), k = c(u.x, u.z), S = u.S; if (!S.w.length) { I.b[u.f][k] += v; continue; } I.tot[u.f] += v; if (S.mv > 2) I.air[u.f] += v; else if (S.arm === 'inf') I.inf[u.f] += v; else I.arm[u.f] += v; if (S.mv < 3) I.g[u.f][k] += v; if (u.T === 'aa' || u.T === 'shorad' || u.T === 'fighter' || u.T === 'frigate') I.aa[u.f][k] += v; }
  for (const b of s.blds) { if (b.prog < 1 || b.S.wall) continue; const k = c(b.x, b.z); if (b.S.def) I.g[b.f][k] += b.S.cost * 1.5 || 900; else I.b[b.f][k] += b.S.cost || 4000; if (b.T === 'aasite' || b.T === 'aagun') I.aa[b.f][k] += b.S.cost * 1.6; }
  return I;
}
const sum = (A, x, z, r = 1) => { const i = clamp(x / IS | 0, 0, IW - 1), j = clamp(z / IS | 0, 0, IW - 1); let s = 0; for (let b = Math.max(0, j - r); b <= Math.min(IW - 1, j + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(IW - 1, i + r); a++) s += A[b * IW + a]; return s; };

export class AI {
  constructor(sim, F) {
    this.s = sim; this.F = F; this.i = F.i; this.p = { agg: 1, inf: 1, veh: 1, art: 1, air: 1, ship: 1, def: 1, ...F.D.ai }; this.D = DIFF[sim.opt.diff]; if (!F.human) F.boost = this.D.inc;
    const r = Math.random; this.tE = 1 + r() * 2; this.tM = 2 + r() * 2; this.tP = 30 + r() * 20; this.tD = 60 + r() * 60; this.G = []; this.pool = []; this.threat = null; this.sites = {}; this.no = {}; this.wave = 0; this.gid = 1; this.air = [];
    this.temper = .85 + r() * .3; this.men = this.D.res; this.menT = 0;
  }
  save() { return { w: this.wave, r: Math.min(9999, Math.round(this.men)) }; }
  load(d) { this.wave = d.w || 0; this.men = Math.min(this.D.res, d.r === undefined ? this.D.res * .4 : d.r); this.menT = this.s.t; this.pool = []; this.G = []; }
  on() { return !this.F.human || this.F.auto; }
  born(u) { if (this.on() && u.S.w.length) this.pool.push(u); }
  /** a general truce begins: armies go home */
  standDown(now) { for (const g of this.G) if (g.kind === 'army' && g.st === 'go') { g.st = 'back'; g.t0 = now; g.tgt = null; this.s.order(g.us, 'retreat', this.rx, this.rz); } this.threat = null; }
  /** somebody hits our things */
  alarm(e, f) { if (!this.on()) return; const now = this.s.t; if (this.threat && now - this.threat.t < 6 && this.threat.big && !e.isB) return; this.threat = { x: e.x, z: e.z, t: now, f, big: e.isB }; if (f < NF && now - (this.F.hotT || 0) > 1) { this.F.hot = f; this.F.hotT = now; } }

  tick(now) {
    if (now > this.tE) { this.tE = now + this.D.think * (1 + Math.random() * .4); this.economy(now); }
    if (now > this.tM) { this.tM = now + 1.6 + this.D.think * .6; this.military(now); }
    if (now > this.tP) { this.tP = now + 7 + this.D.think * 5 + Math.random() * 6; this.powers(now); }
    if (now > this.tD) { this.tD = now + 16 + Math.random() * 12; if (!this.s.fixed) this.talk(now); }
  }

  /* ---------- base ---------- */
  count(T) { let n = 0; for (const b of this.F.blds) if (b.T === T) n++; return n; }
  economy(now) {
    const s = this.s, F = this.F, B = F.B, I = intel(s); if (!F.hq || F.hq.dead) return; const sites = F.blds.reduce((n, b) => n + (b.prog < 1), 0), n = T => this.count(T), min = now / 60, p = this.p;
    let foeAir = 0; for (let f = 0; f < NF; f++) if (s.hos(this.i, f)) foeAir += I.air[f]; this.foeAir = foeAir;
    let use = 0, make = 0; for (const b of F.blds) { const w = b.S.pw || 0; if (w > 0) make += w; else use -= w; } for (const t of s.sect) if (t.own === this.i) make += t.D.pw || 0;
    // what the base needs next, in order
    const want = []; const W = (T, c) => { if (c && !(this.no[T] > now) && !s.locked(F, B[T], T)) want.push(T); };
    W('power', make < use + 7); W('supply', !n('supply')); W('barracks', !n('barracks')); W('factory', !n('factory')); W('power', make < use + 12 && F.money > 1400);
    W('radar', !n('radar') && min > 1.5); W('depot', F.popMax - F.pop < 12 && F.popMax < 190 * s.opt.pop && F.money > 500);
    W('repair', !n('repair') && min > 3); W('airfield', !n('airfield') && F.tier > 1 && min > 4 / p.air);
    W('lab', !n('lab') && F.tier > 1 && min > 6.5); W('factory', n('factory') < (F.inc > 30 ? 2 : 1) + (F.inc > 60 && p.veh > 1.1 ? 1 : 0) && min > 5); W('supply', n('supply') < 2 && F.n.truck >= 8 && min > 9); W('barracks', n('barracks') < 2 && (p.inf > 1.2 || F.money > 5000) && min > 6);
    W('airfield', n('airfield') < 2 && p.air > 1.2 && min > 12 && F.money > 3500); W('naval', !n('naval') && min > 7 / p.ship && F.money > 2200);
    const def = n('bunker') + n('atsite') + n('aagun') + n('aasite') + n('arty') + n('gunsite') + n('morsite') + n('gatsite') + n('rktsite'), wd = (min * .62 + (this.threat && now - this.threat.t < 60 ? 2 : 0)) * p.def; if (def < Math.min(16, wd) && F.money > 700) { const k = def % 5, aaN = n('aagun') + n('aasite') * 2, aw = foeAir > 1500 ? 2 + foeAir / 6000 : min > 6 ? 1 : 0; W(aaN < aw ? (F.tier > 1 && aaN > 1 ? 'aasite' : 'aagun') : k === 0 ? 'bunker' : k === 3 ? (F.tier > 1 && Math.random() < .5 ? 'gatsite' : 'morsite') : k === 4 && F.tier > 1 && p.art >= 1 ? (Math.random() < .5 ? 'arty' : 'rktsite') : k === 2 ? 'gunsite' : 'atsite', 1); }
    W('refinery', F.oil < 450 && n('refinery') < (min > 8 ? 3 : 1) && min > 2.5 && F.money > 1100); W('industry', n('industry') < (min > 10 ? 2 : 1) && min > 4 && F.money > 1900);
    W('engdep', !n('engdep') && min > 5 && F.money > 1500); W('dome', n('dome') < (min > 16 ? 2 : 1) && min > 8 && F.money > 2600);
    W('silo', this.s.opt.diff > 1 && F.tier > 2 && F.money > 9000 && min > 16 && !n('silo') && p.agg > 1);
    let hold = 0; if (want.length && sites < 2 + (F.fobs || 0)) { const T = want[0], c = B[T].cost; if (F.money >= c) this.place(T); else if (T === 'power' || T === 'factory' || T === 'supply' || T === 'radar' || T === 'barracks') hold = c; else hold = c * .5; }
    // trucks first, then research, then the army
    const tr = Math.min(8, 2 + min * 1.1 | 0); if (n('supply') && (F.n.truck || 0) + F.blds.reduce((a, b) => a + b.q.filter(q => q.T === 'truck').length, 0) < tr && F.money > 450) s.train(this.i, 'truck');
    if (F.bn.lab && F.money > 2600) { const lab = F.blds.find(b => b.T === 'lab' && b.prog >= 1 && !b.res); if (lab) { const L = Object.keys(TECH).filter(t => !F.tech.has(t) && (TECH[t].tier || 2) <= F.tier); if (L.length) s.research(lab, L[Math.random() * L.length | 0]); } }
    // the army is bought one unit at a time, always from the branch that lags furthest behind the plan
    // keep the number of units playable, above all while everybody saves up in a truce
    // a computer nation cannot turn hoarded money into a new army at once: recruits come at a steady rate
    this.men = Math.min(this.D.res, this.men + (now - this.menT) * this.D.men / 60); this.menT = now; const lim = F.human ? F.popMax : F.popMax * this.D.cap;
    const full = s.units.length > 820 * s.opt.pop && F.pop > 45 || s.trOn && F.pop > F.popMax * .62;
    for (let k = 0; k < 6 && !full; k++) {
      let nx = this.next; if (nx && (now - nx.t > 40 || s.locked(F, F.S[nx.T], nx.T))) nx = null; if (!nx) nx = this.plan(I, now); this.next = nx; if (!nx) break;
      const S = F.S[nx.T], c = s.price(F, nx.T); if (F.pop + S.pop > lim) { this.next = null; break; } if (!F.human && this.men < S.pop) break; if (F.oil < S.oil) { this.dry = now + 25; this.next = null; continue; }
      if (F.money - c < hold * (S.cat === 'inf' ? .5 : .8)) break; if (!s.train(this.i, nx.T) && !F.human) this.men -= S.pop; this.next = null;
    }
    // rich commanders open a forward base
    const m = s.units.find(u => u.f === this.i && u.T === 'mcv' && u.o.k === 'idle'); if (m) { let b = null, bs = 0; for (const t of s.sect) if (t.own === this.i && !t.s.isle) { const q = hyp(t.x - F.hq.x, t.z - F.hq.z); if (q > bs && q < 2200) { bs = q; b = t; } } if (b) { const q = s.spot(this.i, 'fob', b.x, b.z, 130, 0, true); if (q) s.order([m], 'deploy', q[0], q[1]); else s.order([m], 'deploy', b.x + 90, b.z); } else s.order([m], 'deploy', F.hq.x, F.hq.z + 90); }
  }
  /** which branch comes next, and which unit of it */
  plan(I, now) {
    const F = this.F, p = this.p, min = now / 60, v = { inf: 300, veh: 300, air: 500, ship: 900 }, mk = {}, dry = this.dry > now; for (const T in F.n) { const S = F.S[T], c = S.cat === 'art' ? 'veh' : S.cat; if (v[c] !== undefined) v[c] += F.n[T] * S.cost; }
    for (const b of F.blds) if (b.prog >= 1 && b.S.mk) { for (const q of b.q) if (q.T !== 'truck') v[b.S.mk] += F.S[q.T].cost; if (b.q.length < 2) mk[b.S.mk] = 1; }
    const w = { inf: .34 * p.inf * (min < 4 ? 1.7 : 1) * (dry ? 3 : 1), veh: .5 * p.veh, air: (this.s.opt.diff > 1 ? .22 : .15) * p.air, ship: .1 * p.ship }; let b = null, bs = 0; for (const k in w) if (mk[k] && !(dry && k !== 'inf')) { const q = w[k] / v[k]; if (q > bs) { bs = q; b = k; } }
    if (!b) return null; const T = this.choose(b, I); return T ? { T, t: now } : null;
  }
  /** choose a unit for a kind of factory, weighing taste against what is missing */
  choose(mk, I) {
    const F = this.F, p = this.p, n = F.n, t = F.tier, min = this.s.t / 60, L = []; const add = (T, w) => { if (w <= 0) return; const S = F.S[T]; if (S.tier > t) return; if (S.max && (n[T] || 0) >= S.max) return; L.push([T, w / (1 + (n[T] || 0) * .55 * S.pop)]); };
    const air = clamp(this.foeAir / 3500, 0, 3); let arm = 0, inf = 1; for (let f = 0; f < NF; f++) if (this.s.hos(this.i, f)) { arm += I.arm[f]; inf += I.inf[f]; } const ra = clamp(arm / inf, .5, 3);
    if (mk === 'inf') { add('rifle', min < 5 ? 6 : 3 * p.inf); add('at', 1.5 * ra * (min < 2 ? .4 : 1)); add('aa', .35 + air * 1.1); add('mortar', .8 * p.art); add('engi', (n.engi || 0) < 2 ? 2 : .2); add('sniper', .5); add('sf', 1.4); }
    else if (mk === 'veh') { add('scout', (n.scout || 0) < 2 ? 1.4 : .1); add('ifv', 2.6); add('mbt', 5.5 * p.veh); add('spg', 2 * p.art); add('mlrs', 1.7 * p.art); add('shorad', .5 + air * 1.2); add('mcv', min > 9 && F.money > 5000 && !(F.fobs) && !(n.mcv) ? 3 : 0); }
    else if (mk === 'air') { const pads = this.s.padsFree(this.i); add('drone', .9); add('heli', 2.4 * p.air); if (pads > 0) { add('fighter', (1.2 + air) * p.air); add('strike', 2.2 * p.air); } }
    else if (mk === 'ship') { if ((n.boat || 0) + (n.frigate || 0) + (n.sub || 0) > 3 + p.ship * 2) return null; add('boat', 2); add('frigate', 2.4 * p.ship); add('sub', p.ship); }
    let q = 0; for (const l of L) q += l[1]; if (!q) return null; q *= Math.random(); for (const l of L) if ((q -= l[1]) <= 0) return l[0]; return null;
  }
  place(T) {
    const s = this.s, F = this.F, b = F.hq, yaw = F.base.yaw, D = BLD[T], rnd = Math.random; let rot = Math.round(yaw / (Math.PI / 2)) & 3;
    const go = (x, z, rad) => { const p = s.spot(this.i, T, x, z, rad, rot); if (!p) return false; return !s.build(this.i, T, p[0], p[1], rot); };
    if (D.def) {
      const near = T === 'dome' ? [] : s.sect.filter(q => q.own === this.i && !q.s.isle); if (rnd() < .45 && near.length) { const q = near.sort((a, c) => c.hot - a.hot)[rnd() < .6 ? 0 : rnd() * near.length | 0], a = rnd() * TAU; if (go(q.x + Math.sin(a) * 42, q.z + Math.cos(a) * 42, 40)) return; }
      let a = yaw + (rnd() - .5) * 2.2; if (this.threat && s.t - this.threat.t < 90) a = Math.atan2(this.threat.x - b.x, this.threat.z - b.z) + (rnd() - .5) * .5; const q = T === 'dome' ? 50 + rnd() * 50 : T === 'aagun' || T === 'aasite' || T === 'rktsite' ? 90 + rnd() * 80 : 165 + rnd() * 60; if (go(b.x + Math.sin(a) * q, b.z + Math.cos(a) * q, 56)) return; this.no[T] = s.t + 12; return;
    }
    if (T === 'supply') { const d = s.dumps.filter(d => d.amt > 5000).sort((p, q) => d2(p.x, p.z, b.x, b.z) - d2(q.x, q.z, b.x, b.z))[this.count('supply') ? 1 : 0]; if (d) { const a = Math.atan2(d.x - b.x, d.z - b.z); if (go(b.x + Math.sin(a) * 165, b.z + Math.cos(a) * 165, 80)) return; } }
    if (T === 'naval') { for (let k = 0; k < 26; k++) { const a = rnd() * TAU, q = 60 + rnd() * 330, x = b.x + Math.sin(a) * q, z = b.z + Math.cos(a) * q, h = s.world.h(x, z); if (h > 1.5 || h < -3) continue; for (rot = 0; rot < 4; rot++) if (go(x, z, 32)) return; } for (const t of s.sect) if (t.own === this.i && t.type === 'port') for (rot = 0; rot < 4; rot++) if (go(t.x, t.z, 150)) return; this.no[T] = s.t + 90; return; }
    const front = T === 'barracks' || T === 'factory' || T === 'repair', big = T === 'airfield';
    for (let k = 0; k < 9; k++) { const a = yaw + (front ? (rnd() - .5) * 2 : Math.PI + (rnd() - .5) * 3.4), q = (big ? 130 : 95) + rnd() * 105; if (big) rot = rnd() * 4 | 0; if (go(b.x + Math.sin(a) * q, b.z + Math.cos(a) * q, 48)) return; } this.no[T] = s.t + 25;
  }

  /* ---------- armies ---------- */
  group(kind, us) { const g = { id: this.gid++, kind, us, st: 'form', tgt: null, t0: this.s.t, str0: 0, x: 0, z: 0 }; for (const u of us) u.grp = g; this.G.push(g); return g; }
  val(us) { let v = 0; for (const u of us) v += u.S.cost * (.3 + .7 * u.hp / u.max) * (1 + u.rank * .15); return v; }
  foeAt(A, x, z, r) { let v = 0; for (let f = 0; f <= NF; f++) if (this.s.hos(this.i, f)) v += sum(A[f], x, z, r); return v; }

  military(now) {
    const s = this.s, F = this.F, I = intel(s), hq = F.hq; if (!hq || hq.dead) return; const min = now / 60;
    // after loading a save the units have no groups
    if (!this.G.length && !this.pool.length) for (const u of s.units) if (u.f === this.i && u.S.w.length && !u.grp && !u.inn) this.pool.push(u);
    for (const g of this.G) { g.us = g.us.filter(u => !u.dead && u.f === this.i); if (g.us.length) { let x = 0, z = 0; for (const u of g.us) { x += u.x; z += u.z; } g.x = x / g.us.length; g.z = z / g.us.length; g.str = this.val(g.us); } } this.G = this.G.filter(g => g.us.length);
    const Y = F.base.yaw, rx = hq.x + Math.sin(Y) * 175, rz = hq.z + Math.cos(Y) * 175; this.rx = rx; this.rz = rz;
    const caps = this.G.filter(g => g.kind === 'cap'), free = s.sect.filter(q => q.own < 0 && !q.s.isle).length, capW = Math.min(4, 1 + free / 6 + (min < 6 ? .5 : 0)) * (this.D.think > 2 ? .6 : 1);
    let form = this.G.find(g => g.kind === 'army' && g.st === 'form'); const fly = this.G.find(g => g.kind === 'air') || null, nav = this.G.find(g => g.kind === 'navy') || null;
    const pool = this.pool.filter(u => !u.dead && u.f === this.i && !u.grp); this.pool = [];
    for (const u of pool) {
      const S = u.S; if (S.jet) { u.grp = { kind: 'jet' }; continue; } if (S.mv === 2) { if (nav && nav.us.length) { nav.us.push(u); u.grp = nav; } else this.group('navy', [u]); continue; } if (S.mv === 3) { if (fly && fly.us.length) { fly.us.push(u); u.grp = fly; } else this.group('air', [u]); continue; } if (u.T === 'mcv') { u.grp = { kind: 'x' }; continue; }
      const light = u.T === 'rifle' || u.T === 'engi' || u.T === 'scout' || u.T === 'ifv'; if (light || min < 3 && u.T === 'mbt') { const g = caps.find(g => g.us.length < (min < 3 ? 4 : 3) && !(u.T === 'mbt' && g.us.some(q => q.T === 'mbt'))); if (g) { g.us.push(u); u.grp = g; continue; } if (caps.length < capW && u.T !== 'scout') { caps.push(this.group('cap', [u])); continue; } }
      if (!form) form = this.group('army', []); form.us.push(u); u.grp = form; if (form.str === undefined) { form.x = u.x; form.z = u.z; } const a = Math.random() * TAU, q = 20 + Math.random() * 55; s.order([u], 'amove', rx + Math.sin(a) * q, rz + Math.cos(a) * q);
    }
    for (const g of caps) this.capTeam(g, I, now);
    this.defend(I, now);
    if (form && !s.trOn) { form.str = this.val(form.us); const need = (3600 + Math.min(15000, min * 950)) * this.temper / this.p.agg, wait = now - form.t0; if (form.str > need || form.us.length > 34 || wait > 150 && form.str > need * .55) { form.st = 'go'; form.str0 = form.str; form.stage = 0; form.tgt = null; this.wave++; } }
    for (const g of this.G) if (g.kind === 'army' && g.st !== 'form' && !(s.trOn && g.st === 'go')) this.army(g, I, now);
    if (fly) this.flight(fly, I, now); if (nav) this.fleet(nav, I, now); this.jets(I, now);
  }
  defend(I, now) {
    const th = this.threat, s = this.s; if (!th || now - th.t > 9 || th.done === th.t && now - (th.at || 0) < 7) return; const foe = this.foeAt(I.g, th.x, th.z, 1); let have = this.F.D.i ? 0 : sum(I.g[this.i], th.x, th.z, 1); th.done = th.t; th.at = now;
    const L = this.G.filter(g => (g.kind === 'army' && (g.st === 'form' || hyp(g.x - th.x, g.z - th.z) < 700) || g.kind === 'cap' && hyp(g.x - th.x, g.z - th.z) < 350 || g.kind === 'air') && !g.fight).sort((a, b) => hyp(a.x - th.x, a.z - th.z) - hyp(b.x - th.x, b.z - th.z));
    for (const g of L) { if (have > foe * 1.6 + 500) break; s.order(g.us.filter(u => !u.S.w[0].art), 'amove', th.x, th.z); g.us.filter(u => u.S.w[0].art && hyp(u.x - th.x, u.z - th.z) > 480).length && s.order(g.us.filter(u => u.S.w[0].art), 'amove', (th.x * 1.2 + this.F.hq.x) / 2.2, (th.z * 1.2 + this.F.hq.z) / 2.2); have += g.str || 0; g.busy = now + 14; if (g.st === 'go') g.re = 1; }
  }
  /** how much we want a sector */
  want(q, x, z, str, I, now) {
    const s = this.s, F = this.F; if (q.s.isle) return 0; if (q.own >= 0 && !s.hos(this.i, q.own)) return 0; const hq = F.hq, d = Math.min(hyp(q.x - x, q.z - z), hyp(q.x - hq.x, q.z - hq.z) * 1.15), foe = this.foeAt(I.g, q.x, q.z, 1), w = clamp(str / (foe + 700), .12, 2.2);
    let v = SECT[q.type].val * w / (1 + d / 620); if (q.type === 'oil' && F.oil < 250) v *= 1.6; if (q.own >= 0) v *= (1.15 - F.att[q.own] / 170) * (q.own === F.hot ? 1.3 : 1); for (const g of this.G) if (g.tgt && g.tgt.q === q) v *= g.kind === 'cap' ? .25 : .5; if (now - (q['no' + this.i] || -99) < 120) v *= .25; return v;
  }
  capTeam(g, I, now) {
    const s = this.s; if (g.busy > now) return; const t = g.tgt; if (g.st === 'form' && g.us.length < 2 && now - g.t0 < 22 && s.t > 25) return;
    if (t && (s.ally(t.q.own, this.i) || now - g.t0 > 170)) { if (now - g.t0 > 170) t.q['no' + this.i] = now; g.tgt = null; }
    if (g.tgt) { for (const u of g.us) if (u.o.k === 'idle' && hyp(u.x - g.tgt.q.x, u.z - g.tgt.q.z) > g.tgt.q.r * .8) s.order([u], 'amove', g.tgt.q.x + (Math.random() - .5) * 30, g.tgt.q.z + (Math.random() - .5) * 30); return; }
    let b = null, bs = .1; for (const q of s.sect) { const v = this.want(q, g.x, g.z, g.str || 400, I, now) * (.8 + Math.random() * .4); if (v > bs) { bs = v; b = q; } } if (!b) { if (g.us.length) { let f = this.G.find(h => h.kind === 'army' && h.st === 'form'); if (!f) f = this.group('army', []); for (const u of g.us) { f.us.push(u); u.grp = f; } s.order(g.us, 'amove', this.rx, this.rz); g.us = []; } return; }
    g.tgt = { q: b, x: b.x, z: b.z }; g.st = 'go'; g.t0 = now; s.order(g.us, 'amove', b.x, b.z);
  }
  army(g, I, now) {
    const s = this.s, F = this.F, hq = F.hq; if (g.busy > now) return; if (g.re) { g.re = 0; g.tgt = null; g.stage = 0; }
    const foe = this.foeAt(I.g, g.x, g.z, 1), str = g.str; g.fight = foe > 400;
    // beaten: fall back, mend and join the next wave
    if (g.st === 'back') { if (now - g.t0 > 55 || hyp(g.x - this.rx, g.z - this.rz) < 130) { let f = this.G.find(h => h.kind === 'army' && h.st === 'form'); if (f) { for (const u of g.us) { f.us.push(u); u.grp = f; } g.us = []; } else { g.st = 'form'; g.t0 = now; } } return; }
    if (str < g.str0 * .33 || foe > str * 2.6 && foe > 2500) { g.st = 'back'; g.t0 = now; s.order(g.us, 'retreat', this.rx, this.rz); if (g.tgt && g.tgt.q) g.tgt.q['no' + this.i] = now; return; }
    const t = g.tgt; if (t) { const done = t.q ? s.ally(t.q.own, this.i) || t.q.own >= 0 && !s.hos(this.i, t.q.own) : t.b.dead || !s.hos(this.i, t.b.f); if (done || now - g.t0 > 260) { g.tgt = null; g.stage = 0; if (done && t.q && Math.random() < .5) { const u = g.us.find(u => u.S.cat === 'inf' && u.T !== 'sf'); if (u && g.us.length > 5) { g.us.splice(g.us.indexOf(u), 1); u.grp = { kind: 'gar' }; const b = s.civ.find(b => b.hp > 0 && b.sec === t.q.id && s.garCap(b) && s.canEnter(u, b) && hyp(b.x - t.q.x, b.z - t.q.z) < 85); if (b) s.order([u], 'enter', b.x, b.z, b); } } } }
    if (!g.tgt) {
      let b = null, bs = 0; for (const q of s.sect) { const v = this.want(q, g.x, g.z, str, I, now) * (.75 + Math.random() * .5) * 1.4; if (v > bs) { bs = v; b = { q, x: q.x, z: q.z }; } }
      // or go for the throat
      for (let f = 0; f < NF; f++) { const E = s.F[f]; if (!E.alive || !s.hos(this.i, f) || !E.hq || E.hq.dead) continue; const d = hyp(E.hq.x - hq.x, E.hq.z - hq.z), def = sum(I.g[f], E.hq.x, E.hq.z, 2) + 1500, v = clamp(str / def, 0, 1.8) * (str > def * .85 ? 1 : .25) * 3.4 / (1 + d / 1100) * (1 - F.att[f] / 150) * this.p.agg * (.7 + Math.random() * .6) * clamp((now - 240) / 400, 0, 1) * (f === s.opt.human ? [.5, .75, 1, 1.1][s.opt.diff] : 1); if (v > bs) { bs = v; const L = E.blds.filter(q => q.prog >= 1 && !q.S.wall), q = L.sort((p, q) => hyp(p.x - g.x, p.z - g.z) - hyp(q.x - g.x, q.z - g.z))[0] || E.hq; b = { b: Math.random() < .5 ? E.hq : q, x: q.x, z: q.z, base: 1 }; } }
      if (!b) { g.st = 'form'; g.t0 = now; return; } g.tgt = b; g.t0 = now; g.stage = 0; const d = hyp(b.x - g.x, b.z - g.z); if (d > 420) { const k = (d - 270) / d, p = s.nav.free(1, g.x + (b.x - g.x) * k, g.z + (b.z - g.z) * k, s.nav.comp(1, g.x, g.z)); if (p) { g.sx = p[0]; g.sz = p[1]; s.order(g.us, 'amove', p[0], p[1]); return; } } g.stage = 1; this.assault(g); return;
    }
    if (g.stage === 0) { let near = 0; for (const u of g.us) if (hyp(u.x - g.sx, u.z - g.sz) < 120) near++; if (near > g.us.length * .66 || now - g.t0 > 110) { g.stage = 1; g.t0 = now; this.assault(g); } else for (const u of g.us) if (u.o.k === 'idle' && hyp(u.x - g.sx, u.z - g.sz) > 140) s.order([u], 'amove', g.sx, g.sz); return; }
    if (now - (g.push || 0) > 16) { g.push = now; const idle = g.us.filter(u => u.o.k === 'idle' && !u.tg); if (idle.length) this.assault(g, idle); const hurt = g.us.filter(u => u.hp < u.max * .28 && u.S.cat !== 'inf' && u.o.k !== 'retreat'); if (hurt.length && F.bn.repair) { s.order(hurt, 'retreat', 0, 0); } }
  }
  assault(g, us = g.us) {
    const t = g.tgt, s = this.s; if (!t) return; if (t.b && !t.b.dead) { t.x = t.b.x; t.z = t.b.z; } const art = us.filter(u => u.S.w[0].art || u.T === 'mortar'), aa = us.filter(u => u.S.w[0].air === 2 || u.T === 'shorad'), inf = us.filter(u => !art.includes(u) && !aa.includes(u)), a = Math.atan2(g.x - t.x, g.z - t.z);
    if (inf.length) s.order(inf, 'amove', t.x, t.z); if (aa.length) s.order(aa, 'amove', t.x + Math.sin(a) * 60, t.z + Math.cos(a) * 60); if (art.length) { const q = art.some(u => u.T === 'spg') ? 330 : art.some(u => u.T === 'mlrs') ? 300 : 130; s.order(art, 'amove', t.x + Math.sin(a) * q, t.z + Math.cos(a) * q); }
  }
  flight(g, I, now) {
    const s = this.s, F = this.F, hq = F.hq; if (g.busy > now) return; const weak = g.us.filter(u => u.hp < u.max * .4 && u.o.k !== 'retreat'); if (weak.length) s.order(weak, 'retreat', 0, 0); if (now < (g.next || 0)) return; g.next = now + 9 + Math.random() * 7; const us = g.us.filter(u => u.hp > u.max * .5 && u.o.k !== 'retreat'); if (us.length < 2 && now < 700) return;
    let b = -1, bs = 60; const army = this.G.find(h => h.kind === 'army' && h.st === 'go'); for (let j = 2; j < IW - 2; j++) for (let i = 2; i < IW - 2; i++) { const k = j * IW + i, x = (i + .5) * IS, z = (j + .5) * IS, d = hyp(x - hq.x, z - hq.z); if (d > 2300) continue; let v = 0, aa = 0; for (let f = 0; f <= NF; f++) if (s.hos(this.i, f)) { v += I.g[f][k] * .8 + I.b[f][k] * .5; aa += I.aa[f][k] + (I.aa[f][k - 1] + I.aa[f][k + 1] + I.aa[f][k - IW] + I.aa[f][k + IW]) * .5; } if (v < 300) continue; let q = Math.min(v, 5000) / (1 + d / 800) - aa * 1.5; if (army && hyp(x - army.x, z - army.z) < 420) q *= 1.9; if (this.threat && now - this.threat.t < 20 && hyp(x - this.threat.x, z - this.threat.z) < 250) q *= 2.2; if (q > bs) { bs = q; b = k; } }
    if (b >= 0) { const x = (b % IW + .5) * IS, z = ((b / IW | 0) + .5) * IS; s.order(us, 'amove', x, z); } else if (army) s.order(us, 'amove', army.x, army.z); else if (hyp(g.x - hq.x, g.z - hq.z) > 260) s.order(us, 'move', this.rx, this.rz);
  }
  jets(I, now) {
    const s = this.s, F = this.F, J = s.units.filter(u => u.f === this.i && u.S.jet && !u.dead && u.st === 'park' && u.stT <= 0 && u.o.k === 'idle' && s.armed(u)); if (!J.length) return; const bomb = J.filter(u => u.T === 'strike'), ftr = J.filter(u => u.T === 'fighter');
    if (bomb.length && now > (this.nb || 0)) {
      this.nb = now + 8 + this.D.think * 8; let t = null, bs = 0; const hq = F.hq; for (const b of s.blds) { if (!s.hos(this.i, b.f) || b.dead || b.S.wall) continue; const d = hyp(b.x - hq.x, b.z - hq.z); if (d > 3300) continue; const aa = sum(I.aa[b.f], b.x, b.z, 1), v = (b.S.def ? 1.6 : 1) * Math.max(900, b.S.cost || 3500) * (b.hp < b.max * .5 ? 1.5 : 1) * (1 - F.att[b.f] / 150) / (1 + d / 1500) / (1 + aa / 1700) * (.6 + Math.random() * .8); if (v > bs) { bs = v; t = b; } } for (const u of s.units) { if (!s.hos(this.i, u.f) || u.f === MILITIA || u.S.mv > 2 || u.S.cost < 900 || now - u.seen[this.i] > 2) continue; const v = u.S.cost * 1.3 * Math.random(); if (v > bs) { bs = v; t = u; } } if (t) s.order(bomb.slice(0, 1 + (bomb.length > 2 ? 2 : bomb.length - 1)), 'attack', t.x, t.z, t);
    }
    if (ftr.length && this.foeAir > 800 && now > (this.nf || 0)) { this.nf = now + 25; const army = this.G.find(h => h.kind === 'army' && h.st === 'go'), x = army ? army.x : F.hq.x, z = army ? army.z : F.hq.z; s.order(ftr.slice(0, 2), 'patrol', x + 120, z); }
  }
  fleet(g, I, now) {
    const s = this.s; if (now < (g.next || 0)) return; g.next = now + 24 + Math.random() * 14; if (g.us.length < 2 && now - g.t0 < 160) return; let b = null, bs = 0; const look = (x, z, v) => { const p = s.nav.free(2, x, z, 1, 30); if (!p) return; const d = hyp(p[0] - g.x, p[1] - g.z), q = v / (1 + d / 1300) * (.6 + Math.random() * .8); if (q > bs) { bs = q; b = p; } };
    for (const q of s.sect) if (q.own >= 0 && s.hos(this.i, q.own)) look(q.x, q.z, 1.2); for (const F of s.F) if (F.alive && F.i < NF && s.hos(this.i, F.i)) { const n = F.blds.find(b => b.T === 'naval'); if (n) look(n.x, n.z, 2.6); if (F.hq && !F.hq.dead) look(F.hq.x, F.hq.z, 1.6); } for (const u of s.units) if (u.S.mv === 2 && s.hos(this.i, u.f)) { look(u.x, u.z, 2); break; } if (b) s.order(g.us.filter(u => u.hp > u.max * .3), 'amove', b[0], b[1]);
  }

  /* ---------- support powers ---------- */
  powers(now) {
    const s = this.s, F = this.F, I = intel(s); if (!F.hq || F.hq.dead) return; const silo = F.blds.find(b => b.S.silo && b.prog >= 1 && b.charge >= b.S.silo); if (silo) { let t = null, bs = 0; for (const E of s.F) if (E.alive && E.i < NF && s.hos(this.i, E.i) && E.hq && !E.hq.dead) { const v = sum(I.b[E.i], E.hq.x, E.hq.z, 1) * (1 - F.att[E.i] / 120) * (.6 + Math.random()); if (v > bs) { bs = v; t = E.hq; } } if (t) s.launch(silo, t.x, t.z); }
    if (F.cp < 2) return; const ok = id => !s.powerWhy(this.i, id); if (F.money < 700 && ok('drop')) { s.usePower(this.i, 'drop', F.hq.x, F.hq.z); return; }
    const army = this.G.find(g => g.kind === 'army' && g.st === 'go' && g.fight); if (army && ok('fix')) { let l = 0; for (const u of army.us) l += (1 - u.hp / u.max) * u.S.cost; if (l > 2200) { s.usePower(this.i, 'fix', army.x, army.z); return; } }
    // the juiciest enemy tile near one of our armies, or anywhere
    let b = -1, bs = 0; for (let k = 0; k < IW * IW; k++) { let v = 0; for (let f = 0; f < NF; f++) if (s.hos(this.i, f)) { const e = I.g[f][k], c = I.b[f][k]; if (e + c < 600) continue; v += e * 1.1 + c * .7; } if (v < 1600) continue; const x = (k % IW + .5) * IS, z = ((k / IW | 0) + .5) * IS; if (army && hyp(x - army.x, z - army.z) < 330) v *= 2; else if (hyp(x - F.hq.x, z - F.hq.z) > 2600) v *= .4; if (this.threat && now - this.threat.t < 15 && hyp(x - this.threat.x, z - this.threat.z) < 200) v *= 2; v *= .6 + Math.random() * .8; if (v > bs) { bs = v; b = k; } }
    if (F.D.up === 'blitz' && ok('uniq') && army) { s.usePower(this.i, 'uniq', army.x, army.z); return; } if (F.D.up === 'aegis' && ok('uniq') && army) { s.usePower(this.i, 'uniq', army.x, army.z); return; }
    if (ok('para') && Math.random() < .4) { const q = s.sect.filter(q => q.own !== this.i && (q.own < 0 || s.hos(this.i, q.own)) && this.foeAt(I.g, q.x, q.z, 1) < 700).sort((p, c) => (c.s.isle || 0) - (p.s.isle || 0) + (Math.random() - .5))[0]; if (q) { s.usePower(this.i, 'para', q.x, q.z); return; } }
    if (b < 0) return; let x = (b % IW + .5) * IS, z = ((b / IW | 0) + .5) * IS, n = s.near(x, z, 100, s.Q3), cx = 0, cz = 0, m = 0; for (let i = 0; i < n; i++) if (s.hos(this.i, s.Q3[i].f)) { cx += s.Q3[i].x; cz += s.Q3[i].z; m++; } if (!m) { n = s.nearB(x, z, 90, s.Q2); for (let i = 0; i < n; i++) if (s.hos(this.i, s.Q2[i].f)) { cx += s.Q2[i].x; cz += s.Q2[i].z; m++; } } if (m) { x = cx / m; z = cz / m; }
    const opt = ['uniq', 'cruise', 'air', 'arty', 'emp'].filter(id => ok(id) && !(id === 'uniq' && (F.D.up === 'aegis' || F.D.up === 'blitz')) && !(id === 'emp' && !army)); if (opt.length && (F.cp > 7 || Math.random() < .6)) s.usePower(this.i, opt[Math.random() < .7 ? 0 : Math.random() * opt.length | 0], x, z);
  }

  /* ---------- diplomacy ---------- */
  power(f) { const I = intel(this.s), F = this.s.F[f]; return I.tot[f] + F.sectN * 900 + F.blds.reduce((n, b) => n + (b.S.wall ? 0 : 260), 0); }
  /** would we accept? kind: 1 truce, 2 alliance */
  weigh(f, kind, gift = 0) {
    const s = this.s, F = this.F, E = s.F[f]; if (!E.alive) return -99; let a = F.att[f] + (E.D.mods.dip || 0) + gift / 60; const mine = this.power(this.i), his = this.power(f); let top = 0, tf = -1; for (let q = 0; q < NF; q++) if (s.F[q].alive) { const p = this.power(q); if (p > top) { top = p; tf = q; } }
    if (tf === f) a -= 26; else if (tf !== this.i && s.hos(this.i, tf)) a += 16; let wars = 0; for (let q = 0; q < NF; q++) if (q !== this.i && s.F[q].alive && s.hos(this.i, q) && F.att[q] < -12) wars++; a += wars * 7; if (his > mine * 1.3) a += 14; if (his < mine * .6) a -= 14; a -= (this.p.agg - 1) * 40; if (kind === 2) { a -= 34; if (F.fr.length > 2 || E.fr.length > 2) a -= 80; } return a;
  }
  talk(now) {
    const s = this.s, F = this.F, me = this.i; for (let f = 0; f < NF; f++) if (f !== me) { F.att[f] += (F.att[f] < 0 ? 1.6 : -.5); for (let q = 0; q < NF; q++) if (q !== f && q !== me && s.F[q].alive && s.hos(me, q) && s.hos(f, q) && F.att[q] < -30) F.att[f] = Math.min(60, F.att[f] + .6); }
    F.truce = F.truce || {}; for (const k in F.truce) if (s.t > F.truce[k]) { const f = +k; delete F.truce[k]; if (s.rel[me * (NF + 1) + f] === 1) { s.setRel(me, f, 0); this.tell(f, 'สัญญาสงบศึกระหว่าง' + F.D.n + 'กับ' + nation(f).n + 'หมดอายุแล้ว'); } }
    // break an alliance that no longer pays
    for (const f of F.fr.slice()) if (f !== me) { const live = s.F.filter(q => q.i < NF && q.alive); if (this.weigh(f, 2) < -45 || live.every(q => s.ally(me, q.i))) { if (Math.random() < .5) { s.setRel(me, f, 1); F.truce[f] = s.t + 60; this.tell(f, F.D.n + 'ถอนตัวจากพันธมิตรกับ' + nation(f).n); s.angry(f, me, 25); } } }
    if (now < 150) return; const L = []; for (let f = 0; f < NF; f++) if (f !== me && s.F[f].alive && s.rel[me * (NF + 1) + f] < 2) L.push([f, this.weigh(f, s.rel[me * (NF + 1) + f] + 1)]); L.sort((a, b) => b[1] - a[1]); if (!L.length || L[0][1] < 8 || Math.random() < .55) return; const [f] = L[0], kind = s.rel[me * (NF + 1) + f] + 1, E = s.F[f];
    if (E.human && !E.auto) { if (now - (F.offT || -999) > 240) { F.offT = now; s.ev.push({ e: 'offer', f: me, kind }); } return; } if (E.ai.weigh(me, kind) > 4) this.pact(f, kind);
  }
  tell(f, text) { const h = this.s.opt.human; this.s.say(-1, 'dip', text, null, this.i); }
  pact(f, kind) { const s = this.s, A = this.F, B = s.F[f]; s.setRel(this.i, f, kind); if (kind === 1) { A.truce = A.truce || {}; A.truce[f] = s.t + 330; } else if (A.truce) delete A.truce[f]; A.att[f] = Math.max(A.att[f], kind === 2 ? 30 : 5); B.att[this.i] = Math.max(B.att[this.i], kind === 2 ? 30 : 5); this.tell(f, A.D.n + (kind === 2 ? 'กับ' + B.D.n + 'จับมือเป็นพันธมิตร' : 'กับ' + B.D.n + 'ลงนามสงบศึก')); for (const u of s.units) if ((u.f === this.i || u.f === f) && u.o.k === 'attack' && u.o.t && !s.hos(u.f, u.o.t.f)) s.done(u); }
}
