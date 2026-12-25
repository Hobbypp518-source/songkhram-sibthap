// The war itself: units, structures, fighting, economy, sectors. No drawing; runs in Node too.
import { TAU, clamp, lerp, hyp, angd, toward, turnTo, RNG } from './util.js';
import { nation, NF, MILITIA, UNITS, BLD, WPN, SWAP, DM, TECH, SECT, DIFF, NATIONS } from './data.js';
import { World, WS, CS, N, F_VEH, F_INF, F_SHIP, F_ROAD, F_WOOD, F_BRIDGE, F_BLD, F_NOBLD } from './map.js';
import { Nav, WALL } from './nav.js';
import { AI } from './ai.js';
import { airMixin } from './air.js';
import { powerMixin } from './powers.js';
import { saveMixin } from './save.js';

export const DT = 1 / 20;
const HW = Math.ceil(WS / 40), HS = 40;
let NID = 1;
export const newId = v => { if (v && v >= NID) NID = v + 1; return v || NID++; };

/** one weapon mounted on something */
class Gun { constructor(w) { this.w = w; this.cd = Math.random() * w.cd * .5; this.left = 0; this.sd = 0; this.tgt = null; this.best = null; this.bs = 0; this.ammo = w.ammo || 0; } }

class Unit {
  constructor(id, T, S, f, x, z, yaw) {
    this.id = id; this.T = T; this.S = S; this.f = f; this.isB = false; this.dead = false;
    this.x = x; this.z = z; this.y = 0; this.px = x; this.pz = z; this.py = 0; this.yaw = yaw; this.pyaw = yaw; this.v = 0; this.vx = 0; this.vz = 0; this.r = S.r;
    this.hp = S.hp; this.max = S.hp; this.xp = 0; this.rank = 0; this.kills = 0;
    this.o = { k: 'idle' }; this.q = []; this.path = null; this.pi = 0; this.pend = null; this.gx = x; this.gz = z; this.halt = 0; this.gs = 0;
    this.W = S.w.map(w => new Gun(w)); this.rmax = 0; for (const g of this.W) this.rmax = Math.max(this.rmax, g.w.rng);
    this.tur = yaw; this.ptur = yaw; this.tg = null; this.foe = null; this.th = Math.random() * .4; this.stance = 0;
    this.ch = null; this.chT = 0; this.hx = x; this.hz = z; this.stuck = 0; this.lx = x; this.lz = z; this.rep = 0; this.repT = 0;
    this.sup = 0; this.dig = 0; this.stillT = 0; this.wood = 0; this.garr = null; this.inn = null; this.cargo = null; this.drop = 0;
    this.seen = new Float32Array(NF + 1).fill(-99); this.hitT = -99; this.hitBy = null; this.fireT = -99; this.tEmp = 0; this.tBlitz = 0; this.tAegis = 0; this.aps = 0;
    this.load = 0; this.wait = 0; this.home = null; this.pad = -1; this.st = ''; this.stT = 0; this.fuel = 0; this.pit = 0; this.rol = 0; this.man = null; this.grp = null; this.rt = null; this.squad = 0;
  }
}

class Bld {
  constructor(id, T, S, f, x, z, rot) {
    this.id = id; this.T = T; this.S = S; this.f = f; this.isB = true; this.dead = false; this.x = x; this.z = z; this.y = 0; this.rot = rot; this.yaw = rot * Math.PI / 2;
    const sw = rot & 1; this.w = (sw ? S.d : S.w) * CS; this.d = (sw ? S.w : S.d) * CS; this.r = Math.min(this.w, this.d) * .5; this.R = hyp(this.w, this.d) * .5;
    this.hp = S.hp; this.max = S.hp; this.prog = 1; this.q = []; this.rally = null; this.cells = null; this.was = null;
    this.W = (S.wpn || []).map(w => new Gun(w)); this.tur = this.yaw; this.ptur = this.yaw; this.rmax = 0; for (const g of this.W) this.rmax = Math.max(this.rmax, g.w.rng);
    this.gar = []; this.th = Math.random(); this.known = 1 << f; this.seen = null; this.hitT = -99; this.hitBy = null; this.fireT = -99; this.tEmp = 0; this.tAegis = 0; this.charge = 0; this.res = null; this.resT = 0; this.pads = S.pads ? new Array(S.pads).fill(null) : null; this.inn = null; this.sup = 0; this.rank = 0; this.kills = 0; this.tg = null; this.v = 0;
  }
}

/** units one building can make at the same time; share of the listed time a unit takes */
const MAXQ = 40, FAST = .5, POPCAP = 250;
const TRUCE_AT = 600, TRUCE_LEN = 300;
export class Sim {
  constructor(opt = {}) {
    this.opt = Object.assign({ seed: 7, human: -1, mode: 'ffa', diff: 1, pop: 1, dom: 1, rich: 1, truce: 1 }, opt); this.trOn = 0; this.peace = 0; this.truceAt = this.opt.truce ? TRUCE_AT : 0;
    this.world = opt.world || new World(this.opt.seed).all();
    this.world.wall = new Uint8Array(N * N); this.wmap = new Map(); this.nav = new Nav(this.world); this.rng = new RNG(this.opt.seed * 31 + 5);
    this.t = 0; this.tick = 0; this.units = []; this.blds = []; this.proj = []; this.late = []; this.ev = []; this.log = []; this.scans = []; this.over = null; this.won = 0; this.help = []; this.dom = { f: -1, t: 0 }; this.hist = [];
    this.head = new Int32Array(HW * HW); this.next = new Int32Array(4096); this.bhead = new Int32Array(HW * HW); this.bnext = new Int32Array(2048); this.bdirty = true;
    this.Q1 = []; this.Q2 = []; this.Q3 = []; this.Q4 = []; this.pq = [];
    this.rel = new Uint8Array((NF + 1) * (NF + 1));                        // 0 war, 1 truce, 2 alliance
    this.F = []; for (let i = 0; i <= NF; i++) this.F.push(this.newFaction(i));
    this.sect = this.world.sectors.map(s => ({ s, id: s.id, x: s.x, z: s.z, r: s.r, type: s.type, D: SECT[s.type], n: s.n, own: -1, cap: 0, cf: -1, hot: 0, cont: 0 }));
    this.dumps = this.world.dumps.map(d => ({ ...d })); this.civ = this.world.blds;
    this.teams(); for (let i = 0; i < NF; i++) { this.F[i].base = this.world.bases[i]; this.F[i].has = {}; this.F[i].ai = new AI(this, this.F[i]); } this.F[MILITIA].has = {}; if (!opt.blank) this.setup();
  }

  newFaction(i) {
    const D = nation(i), F = { i, D, alive: i < NF, human: i === this.opt.human, money: 5000 * this.opt.rich, oil: 700 * this.opt.rich, make: 0, use: 0, pw: 1, pop: 0, popMax: 60, cp: 2, cpx: 0, tech: new Set(), S: null, B: null, blds: [], n: {}, bn: {}, tier: 1, inc: 0, oinc: 0, cd: {}, fr: [i], att: new Float32Array(NF + 1), stat: { kill: 0, loss: 0, bk: 0, bl: 0, cap: 0, earn: 0, made: 0, val: 0 }, sectN: 0, sectV: 0, hq: null, ai: null, prop: {}, hot: null, name: D.n, boost: 1 };
    this.stats(F); return F;
  }

  /** unit, weapon and structure numbers of one nation after its bonuses and research */
  stats(F) {
    const m = F.D.mods || {}, tx = [...F.tech].map(t => TECH[t].fx);
    const mul = (key, c) => { let v = (m[key] && m[key][c]) || 1; for (const t of tx) if (t[key] && t[key][c]) v *= t[key][c]; return v; };
    let sg = m.sight || 1, sc = 1; for (const t of tx) { if (t.sight) sg *= t.sight; if (t.sca) sc *= t.sca; }
    const gun = (k, c) => { const w = { ...WPN[k], id: k }; w.dmg *= mul('dmg', c); w.rng *= mul('rng', c); w.cd /= (m.rof && m.rof[c]) || 1; if (w.sca) w.sca *= sc; w.min = w.min || 0; w.n = w.n || 1; w.sd = w.sd || .1; w.spl = w.spl || 0; w.sup = w.sup || 0; return w; };
    const S = {}, B = {};
    for (const id in UNITS) {
      const u = UNITS[id], c = u.cat === 'sup' ? 'veh' : u.cat, s = { ...u };
      s.hp = Math.round(u.hp * mul('hp', c)); s.spd = u.spd * mul('spd', c); s.sight = u.sight * sg; s.t = u.t * FAST * ((m.time && m.time[c]) || 1) / (F.human ? DIFF[this.opt.diff].make : 1);
      s.cost = Math.round(u.cost * ((m.cost && m.cost[c]) || 1) * ((m.only && m.only[id]) || 1) / 10) * 10; s.name = F.D.names[id] || u.n;
      s.w = ((SWAP[F.D.id] && SWAP[F.D.id][id]) || u.w).map(k => gun(k, c)); s.acc = u.acc || 20; s.turn = u.turn || 6; s.pr = u.cat === 'sup' ? .7 : 1; s.g = c; S[id] = s;
    }
    for (const id in BLD) { const b = BLD[id], s = { ...b, arm: b.def ? 'def' : 'bld', mv: 1, cat: 'bld' }; s.cost = Math.round(b.cost * ((m.cost && m.cost.bld) || 1) / 10) * 10; s.sight = b.sight * sg; s.wpn = (b.wpn || []).map(k => gun(k, 'def')); s.name = id === 'aasite' && F.D.names.aasite ? 'ฐานยิง ' + F.D.names.aasite : b.n; s.pr = b.wall ? .03 : b.def ? 1 : .32; B[id] = s; }
    F.S = S; F.B = B; F.incK = 1; F.vet = 0; F.aps = 0; F.cdK = m.pcd || 1; F.capK = m.cap || 1; F.xpK = m.xp || 1; F.repK = m.rep || 1; F.cpK = m.cp || 1; F.townK = m.town || 1; F.resK = m.res || 1;
    for (const t of tx) { if (t.inc) F.incK *= t.inc; if (t.vet) F.vet = 1; if (t.aps) F.aps = 1; }
    if (F.ai || this.units) for (const u of this.units || []) if (u.f === F.i) this.rearm(u);
  }
  rearm(u) { const S = this.F[u.f].S[u.T], k = u.hp / u.max; u.S = S; u.max = S.hp * (1 + u.rank * .1); u.hp = u.max * k; u.rmax = 0; S.w.forEach((w, i) => { if (u.W[i]) u.W[i].w = w; else u.W[i] = new Gun(w); u.rmax = Math.max(u.rmax, w.rng); }); }

  teams() {
    const m = this.opt.mode, h = this.opt.human, R = (a, b, v) => { this.rel[a * (NF + 1) + b] = v; this.rel[b * (NF + 1) + a] = v; };
    this.fixed = m !== 'ffa' && m !== 'watch';
    const side = i => m === 'team' ? (i >= 8 || i <= 2 ? 0 : 1) : m === 'pairs' ? i >> 1 : m === 'solo' ? (i === h ? 0 : 1) : i;
    for (let a = 0; a < NF; a++) for (let b = a + 1; b < NF; b++) if (side(a) === side(b)) R(a, b, 2);
    this.friends();
  }
  friends() { for (let a = 0; a <= NF; a++) { const fr = [a]; for (let b = 0; b < NF; b++) if (a !== b && a < NF && this.rel[a * (NF + 1) + b] === 2) fr.push(b); this.F[a].fr = fr; } }
  setRel(a, b, v) { this.rel[a * (NF + 1) + b] = v; this.rel[b * (NF + 1) + a] = v; this.friends(); }
  /** the world government stops all fighting for a while */
  truceStep() {
    const t = this.t; if (!this.trOn) { if (!this.truceAt) return; if (!this.trW && t > this.truceAt - 30) { this.trW = 1; this.say(-1, 'gov', 'รัฐบาลโลกเตรียมประกาศพักรบ\nอีก 30 วินาทีทุกชาติต้องหยุดยิง'); } if (t < this.truceAt || this.proj.some(p => p.w.id === 'pnuke')) return;
      this.trOn = 1; this.trW = 0; this.peace = t + TRUCE_LEN; this.say(-1, 'gov', 'ประกาศจากรัฐบาลโลก: พักรบ 5 นาที\nทุกชาติหยุดยิง สร้างฐานและเตรียมกองทัพได้ตามปกติ');
      for (const u of this.units) { u.wb = null; u.tg = null; u.ch = null; for (const g of u.W) { g.tgt = null; g.left = 0; } if (u.o.k === 'attack' || u.o.k === 'fire') { u.q.length = 0; this.start(u, { k: 'stop' }); } } for (const F of this.F) if (F.ai && (!F.human || F.auto)) F.ai.standDown(t); return; }
    if (!this.trW && t > this.peace - 60) { this.trW = 1; this.say(-1, 'gov', 'อีก 1 นาทีจะหมดเวลาพักรบ\nเตรียมกองทัพให้พร้อม'); } if (t < this.peace) return;
    this.trOn = 0; this.trW = 0; this.truceAt = this.opt.truce > 1 ? t + TRUCE_AT : 0; this.say(-1, 'gov', 'หมดเวลาพักรบ\nสงครามเริ่มต่อแล้ว ลุยได้เลย');
  }
  hos(a, b) { return !this.trOn && a !== b && this.rel[a * (NF + 1) + b] === 0; }
  ally(a, b) { return a === b || this.rel[a * (NF + 1) + b] === 2; }

  /* ---------- opening positions ---------- */
  setup() {
    const w = this.world;
    for (let i = 0; i < NF; i++) {
      const b = w.bases[i], F = this.F[i], fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), rot = Math.round(b.yaw / (Math.PI / 2)) & 3;
      F.hq = this.addBld('hq', i, b.x, b.z, rot, 1, true);
      const near = (T, a, q) => { const p = this.spot(i, T, b.x + Math.sin(b.yaw + a) * q, b.z + Math.cos(b.yaw + a) * q, 130, rot); return p && this.addBld(T, i, p[0], p[1], rot, 1, true); };
      near('power', 2.6, 85); near('barracks', .75, 95);
      const d = this.dumps.filter(d => d.base === i).sort((p, q) => hyp(p.x - b.x, p.z - b.z) - hyp(q.x - b.x, q.z - b.z))[0], a = Math.atan2(d.x - b.x, d.z - b.z) - b.yaw; near('supply', a, 125);
      const S = (T, u, v) => this.spawn(T, i, b.x + fx * v + fz * u, b.z + fz * v - fx * u, b.yaw);
      S('truck', -52, 20); S('truck', 52, 20);
      S('rifle', -22, 66); S('rifle', 0, 70); S('rifle', 22, 66); S('at', -40, 58); S('engi', 40, 58); S('scout', -40, 78); S('ifv', 30, 82); S('mbt', -12, 86); S('mbt', 12, 86);
    }
    // militia that guard the neutral sectors
    const r = this.rng;
    for (const s of this.sect) {
      const put = (T, k = 1) => { while (k--) { const a = r.f() * TAU, q = r.r(12, s.r * .8), p = this.nav.free(UNITS[T].mv, s.x + Math.sin(a) * q, s.z + Math.cos(a) * q, 0, 12); if (p) { const u = this.spawn(T, MILITIA, p[0], p[1], a); u.stance = 1; u.hx = u.x; u.hz = u.z; } } };
      if (s.type === 'metro') { put('rifle', 5); put('at', 3); put('ifv', 2); put('mbt', 2); put('mortar', 1); }
      else if (s.type === 'town') { put('rifle', 1); put('at', 1); if (r.f() < .5) put('scout', 1); }
      else if (s.type === 'airport' || s.type === 'fort' || s.type === 'arms') { put('rifle', 2); put('at', 1); if (r.f() < .5) put('ifv', 1); }
      else put('rifle', 1);
    }
    this.hash(); this.garrisonMilitia(); this.econ();
  }
  garrisonMilitia() {
    for (const u of this.units) if (u.f === MILITIA && u.S.cat === 'inf' && this.rng.f() < .55) { const b = this.civ.filter(b => b.hp > 0 && b.sec >= 0 && this.garCap(b) && !(b.gar && b.gar.length) && hyp(b.x - u.x, b.z - u.z) < 60)[0]; if (b) this.enter(u, b); }
  }

  /* ---------- lists and lookups ---------- */
  hash() {
    const h = this.head, nx = this.next, U = this.units; h.fill(-1);
    for (let i = 0; i < U.length; i++) { const u = U[i]; if (u.inn || u.dead) continue; const k = clamp(u.z / HS | 0, 0, HW - 1) * HW + clamp(u.x / HS | 0, 0, HW - 1); nx[i] = h[k]; h[k] = i; }
    if (this.bdirty) { this.bdirty = false; const g = this.bhead, m = this.bnext, B = this.blds; g.fill(-1); for (let i = 0; i < B.length; i++) { const b = B[i]; const k = clamp(b.z / HS | 0, 0, HW - 1) * HW + clamp(b.x / HS | 0, 0, HW - 1); m[i] = g[k]; g[k] = i; } }
  }
  near(x, z, r, out) {
    const i0 = Math.max(0, (x - r) / HS | 0), i1 = Math.min(HW - 1, (x + r) / HS | 0), j0 = Math.max(0, (z - r) / HS | 0), j1 = Math.min(HW - 1, (z + r) / HS | 0), h = this.head, nx = this.next, U = this.units, rr = r * r; let n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { let k = h[j * HW + i]; while (k >= 0) { const u = U[k]; if (u) { const dx = u.x - x, dz = u.z - z; if (dx * dx + dz * dz <= rr && !u.dead && !u.inn) out[n++] = u; } k = nx[k]; } }
    return n;
  }
  nearB(x, z, r, out) {
    const q = r + 48, i0 = Math.max(0, (x - q) / HS | 0), i1 = Math.min(HW - 1, (x + q) / HS | 0), j0 = Math.max(0, (z - q) / HS | 0), j1 = Math.min(HW - 1, (z + q) / HS | 0), h = this.bhead, nx = this.bnext, U = this.blds; let n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { let k = h[j * HW + i]; while (k >= 0) { const u = U[k]; if (u && !u.dead) { const dx = u.x - x, dz = u.z - z, m = r + u.r; if (dx * dx + dz * dz <= m * m) out[n++] = u; } k = nx[k]; } }
    return n;
  }
  get(id) { for (const u of this.units) if (u.id === id) return u; for (const b of this.blds) if (b.id === id) return b; return null; }

  spawn(T, f, x, z, yaw = 0, o = {}) {
    const F = this.F[f], u = new Unit(newId(o.id), T, F.S[T], f, x, z, yaw); u.y = u.py = this.world.g(x, z) + (u.S.mv > 2 ? u.S.alt : 0); F.n[T] = (F.n[T] || 0) + 1; F.pop += u.S.pop; F.stat.made++;
    if (F.vet && u.S.w.length) this.promote(u, 1, true); this.units.push(u); this.world.g(x, z); return u;
  }

  /* ---------- structures ---------- */
  /** cells under a structure */
  cellsAt(T, x, z, rot) { const b = BLD[T], sw = rot & 1, w = sw ? b.d : b.w, d = sw ? b.w : b.d, i0 = Math.round(x / CS - w / 2), j0 = Math.round(z / CS - d / 2), o = []; for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) o.push((j0 + j) * N + i0 + i); o.i0 = i0; o.j0 = j0; o.w = w; o.d = d; return o; }
  snap(T, x, z, rot) { const b = BLD[T], sw = rot & 1, w = sw ? b.d : b.w, d = sw ? b.w : b.d; return [(Math.round(x / CS - w / 2) + w / 2) * CS, (Math.round(z / CS - d / 2) + d / 2) * CS]; }
  /** why a structure cannot stand here, or '' */
  canPlace(f, T, x, z, rot, free) {
    const w = this.world, Fl = w.flag, D = BLD[T], WL = w.wall, cs = this.cellsAt(T, x, z, rot); if (cs.i0 < 4 || cs.j0 < 4 || cs.i0 + cs.w > N - 4 || cs.j0 + cs.d > N - 4) return 'นอกแผนที่';
    let wet = 0;
    for (const k of cs) { const q = Fl[k]; if (q & (D.wall ? F_BLD | F_BRIDGE : F_BLD | F_ROAD | F_BRIDGE)) return 'พื้นที่ไม่ว่าง'; if (!(q & F_VEH)) { if (D.shore && w.H[(k / N | 0) * (N + 1) + k % N] < 1) { wet++; continue; } return 'พื้นที่ลาดชันหรือเป็นน้ำ'; } }
    if (D.shore) { if (wet < 2 || wet > cs.length * .6) return 'ต้องสร้างคร่อมแนวชายฝั่ง'; const p = this.nav.free(2, x, z, 1, 9); if (!p) return 'น้ำตื้นเกินไป'; }
    if (!D.def) for (let j = -1; j <= cs.d; j++) for (let i = -1; i <= cs.w; i++) if ((i < 0 || j < 0 || i === cs.w || j === cs.d) && Fl[(cs.j0 + j) * N + cs.i0 + i] & F_BLD && !WL[(cs.j0 + j) * N + cs.i0 + i]) return 'ชิดสิ่งก่อสร้างอื่นเกินไป';
    for (const s of this.sect) if (hyp(s.x - x, s.z - z) < 24) return 'ใกล้ธงยึดพื้นที่เกินไป';
    for (const s of this.dumps) if (hyp(s.x - x, s.z - z) < 30) return 'ใกล้คลังเสบียงเกินไป';
    if (free) return '';
    return this.inZone(f, T, x, z) ? '' : 'อยู่นอกเขตก่อสร้าง';
  }
  inZone(f, T, x, z) {
    const D = BLD[T];
    for (const b of this.F[f].blds) { if (b.prog < 1) continue; const d = hyp(b.x - x, b.z - z); if (d < (b.T === 'hq' ? 275 : b.T === 'fob' ? 200 : b.S.def ? 0 : D.shore ? 190 : 115)) return true; }
    if (D.def || T === 'depot' || T === 'power' || T === 'repair' || D.shore) for (const s of this.sect) if (s.own === f && hyp(s.x - x, s.z - z) < s.r + (D.shore ? 170 : 75)) return true;
    return false;
  }
  /** look for room near a point */
  spot(f, T, x, z, rad, rot, free) {
    let best = null, bd = 1e9; const [sx, sz] = this.snap(T, x, z, rot);
    for (let j = -rad; j <= rad; j += 16) for (let i = -rad; i <= rad; i += 16) { const d = i * i + j * j; if (d > rad * rad || d >= bd) continue; if (!this.canPlace(f, T, sx + i, sz + j, rot, free)) { bd = d; best = [sx + i, sz + j]; } }
    return best;
  }
  addBld(T, f, x, z, rot = 0, prog = 0, quiet) {
    const F = this.F[f], w = this.world;[x, z] = this.snap(T, x, z, rot);
    const b = new Bld(newId(), T, F.B[T], f, x, z, rot), cs = this.cellsAt(T, x, z, rot); b.cells = Array.from(cs); b.was = b.cells.map(k => w.flag[k]); b.y = 0;
    if (b.S.wall) { const k = cs[0]; b.y = w.g(x, z); w.flag[k] |= F_BLD | F_NOBLD; if (w.wood[k]) { w.wood[k] = 0; w.flag[k] &= ~F_WOOD; this.ev.push({ e: 'tree', k }); } w.wall[k] = 1; this.wmap.set(k, b); this.nav.refresh(cs.i0, cs.j0, cs.i0 + 1, cs.j0 + 1); b.prog = prog; if (prog < 1) b.hp = b.max * .15; this.blds.push(b); F.blds.push(b); this.bdirty = true; if (prog >= 1) this.finished(b, true); return b; }
    let h = 0; for (const k of cs) h += w.H[(k / N | 0) * (N + 1) + k % N]; h /= cs.length; if (b.S.shore) h = 2.4; b.y = h;
    // level the ground a little so that nothing floats
    if (!b.S.shore) { const HN = N + 1; for (let j = -1; j <= cs.d + 1; j++) for (let i = -1; i <= cs.w + 1; i++) { const k = (cs.j0 + j) * HN + cs.i0 + i, inn = i >= 0 && j >= 0 && i <= cs.w && j <= cs.d; w.H[k] = inn ? h : lerp(w.H[k], h, .5); } this.ground = [cs.i0 - 2, cs.j0 - 2, cs.i0 + cs.w + 2, cs.j0 + cs.d + 2]; this.ev.push({ e: 'ground', b: this.ground }); }
    for (const k of cs) { w.flag[k] = (w.flag[k] | F_BLD | F_NOBLD) & ~(F_VEH | F_INF | F_SHIP | F_WOOD); if (w.wood[k]) { w.wood[k] = 0; this.ev.push({ e: 'tree', k }); } w.bh[k] = T === 'airfield' ? 0 : b.S.def ? 2 : 7; w.field[k] = 0; }
    if (T === 'airfield') b.open = 1;
    this.nav.refresh(cs.i0, cs.j0, cs.i0 + cs.w, cs.j0 + cs.d);
    b.prog = prog; if (prog < 1) b.hp = b.max * .15; this.blds.push(b); F.blds.push(b); this.bdirty = true;
    if (prog >= 1) this.finished(b, quiet); else this.ev.push({ e: 'site', b });
    return b;
  }
  finished(b, quiet) {
    const F = this.F[b.f]; b.prog = 1; F.bn[b.T] = (F.bn[b.T] || 0) + 1; this.recount(F);
    if (b.S.dome) b.charge = b.S.cap; if (b.S.wall) return; if (!quiet) { this.ev.push({ e: 'built', b }); if (b.S.free) for (const T of b.S.free) this.birth(b, T); this.say(F.i, 'built', b.S.name + ' สร้างเสร็จแล้ว', b); }
  }
  /** squares of a straight wall between two points, joined side to side */
  wallLine(x0, z0, x1, z1) {
    let i = clamp(x0 / CS | 0, 4, N - 5), j = clamp(z0 / CS | 0, 4, N - 5); const a = clamp(x1 / CS | 0, 4, N - 5), b = clamp(z1 / CS | 0, 4, N - 5), dx = Math.abs(a - i), dz = Math.abs(b - j), sx = Math.sign(a - i), sz = Math.sign(b - j), L = [[i, j]]; let p = 0, q = 0;
    while ((p < dx || q < dz) && L.length < 140) { if ((p + .5) / (dx || 1e-9) < (q + .5) / (dz || 1e-9) && p < dx || q >= dz) { i += sx; p++; } else { j += sz; q++; } L.push([i, j]); } return L.map(c => [(c[0] + .5) * CS, (c[1] + .5) * CS]);
  }
  /** a rectangle around everything that stands near the headquarters */
  wallRing(f) {
    const F = this.F[f], h = F.hq && !F.hq.dead ? F.hq : null; if (!h) return []; let x0 = h.x - 60, x1 = h.x + 60, z0 = h.z - 60, z1 = h.z + 60; for (const b of F.blds) if (!b.S.wall && hyp(b.x - h.x, b.z - h.z) < 235) { x0 = Math.min(x0, b.x - b.w / 2 - 22); x1 = Math.max(x1, b.x + b.w / 2 + 22); z0 = Math.min(z0, b.z - b.d / 2 - 22); z1 = Math.max(z1, b.z + b.d / 2 + 22); }
    const m = 192; x0 = Math.max(x0, h.x - m); x1 = Math.min(x1, h.x + m); z0 = Math.max(z0, h.z - m); z1 = Math.min(z1, h.z + m); const o = []; for (const s of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) { const L = this.wallLine(...s); L.pop(); o.push(...L); } return o;
  }
  /** which squares are still free, and what they cost */
  wallPlan(f, L) { const c = this.F[f].B.wall.cost, G = L.map(p => !this.canPlace(f, 'wall', p[0], p[1], 0)), n = G.filter(Boolean).length; return { L, G, n, cost: n * c, can: Math.min(n, this.F[f].money / c | 0) }; }
  buildWalls(f, L) { let n = 0, why = ''; for (const p of L) { const w = this.build(f, 'wall', p[0], p[1], 0); if (!w) n++; else { why = w; if (w === 'งบประมาณไม่พอ') break; } } return [n, n && why !== 'งบประมาณไม่พอ' ? '' : why]; }
  wallAt(k, u) { const b = this.wmap.get(k); return b && !b.dead && b.prog >= 1 && !this.ally(b.f, u.f) ? b : null; }
  /** order a new structure; pays at once */
  build(f, T, x, z, rot = 0) {
    const F = this.F[f], S = F.B[T], why = this.canPlace(f, T, x, z, rot); if (why) return why; const lock = this.locked(F, S, T); if (lock) return lock; if (F.money < S.cost) return 'งบประมาณไม่พอ';
    F.money -= S.cost; this.addBld(T, f, x, z, rot, 0); return '';
  }
  locked(F, S, T) {
    if (S.tier > F.tier) return S.tier === 2 ? 'ต้องมีสถานีเรดาร์ก่อน' : 'ต้องมีศูนย์วิจัยก่อน';
    if (S.need && !F.bn[S.need]) return 'ต้องมี' + BLD[S.need].n + 'ก่อน';
    if (S.from && !F.bn[S.from]) return 'ต้องมี' + BLD[S.from].n + 'ก่อน';
    if (S.max) { let n = 0; if (UNITS[T]) { n = F.n[T] || 0; for (const b of F.blds) for (const q of b.q) if (q.T === T) n++; } else for (const b of F.blds) if (b.T === T) n++; if (n >= S.max) return 'มีครบจำนวนสูงสุดแล้ว'; }
    return '';
  }
  price(F, T) { const S = F.S[T]; let k = 1; if (S.cat === 'air' && F.has.airport) k *= .9; if (S.cat === 'ship' && F.has.port) k *= .9; if ((S.g === 'veh' || S.g === 'art') && F.has.arms) k *= .92; return Math.round(S.cost * k / 10) * 10; }
  /** queue a unit; returns '' or the reason why not */
  train(f, T, at) {
    const F = this.F[f], S = F.S[T], lock = this.locked(F, S, T); if (lock) return lock; const c = this.price(F, T); if (F.money < c) return 'งบประมาณไม่พอ'; if (F.oil < S.oil) return 'น้ำมันไม่พอ';
    let b = at && at.T === S.from && at.prog >= 1 ? at : null; if (!b) for (const q of F.blds) if (q.T === S.from && q.prog >= 1 && q.q.length < MAXQ && (!b || q.q.length < b.q.length)) b = q; if (!b || b.q.length >= MAXQ) return 'โรงงานกำลังผลิตเต็มที่แล้ว';
    // say at once when there is no room, and keep the money
    let pop = 0, jets = 0; for (const o of F.blds) for (const p of o.q) { pop += F.S[p.T].pop; if (F.S[p.T].jet) jets++; }
    if (S.jet && jets >= this.padsFree(f)) return 'ที่จอดเครื่องบินเต็ม สร้างฐานบินเพิ่มก่อน';
    if (F.pop + pop + S.pop > F.popMax) return F.popMax >= (POPCAP * this.opt.pop | 0) ? `กำลังพลเต็มเพดาน ${F.pop + pop}/${F.popMax} แล้ว` : `กำลังพลเต็ม ${F.pop + pop}/${F.popMax} สร้างค่ายพักกำลังพลหรือยึดเมืองเพิ่ม`;
    F.money -= c; F.oil -= S.oil; b.q.push({ T, t: 0, c, o: S.oil }); return '';
  }
  qt(b) { let s = 0; for (const q of b.q) s += this.F[b.f].S[q.T].t - q.t; return s; }
  cancel(b, i) { const q = b.q.splice(i, 1)[0]; if (q) { this.F[b.f].money += q.c; this.F[b.f].oil += q.o; } }
  sell(b) { if (b.T === 'hq' || b.dead) return; const F = this.F[b.f]; F.money += b.S.cost * .5 * b.hp / b.max; for (const q of b.q) { F.money += q.c; F.oil += q.o; } b.q = []; this.ev.push({ e: 'sell', b }); this.unbuild(b); }
  research(b, id) { const F = this.F[b.f], T = TECH[id], c = Math.round(T.cost * F.resK * (F.has.lab ? .85 : 1) / 10) * 10; if (b.res) return 'กำลังวิจัยอยู่'; if (F.tech.has(id) || F.blds.some(q => q.res === id)) return 'วิจัยแล้ว'; if ((T.tier || 2) > F.tier) return 'ยังไม่ปลดล็อก'; if (F.money < c) return 'งบประมาณไม่พอ'; F.money -= c; b.res = id; b.resT = 0; return ''; }

  recount(F) {
    F.make = 0; F.use = 0; F.popMax = 75; F.tier = 1; F.fobs = 0; F.has = {};
    for (const b of F.blds) { if (b.prog < 1) continue; const p = b.S.pw || 0; if (p > 0) F.make += p; else F.use -= p; if (b.S.pop) F.popMax += b.S.pop; if (b.S.gives) F.tier = Math.max(F.tier, b.S.gives); if (b.T === 'fob') F.fobs++; }
    if (F.tier === 3 && !F.bn.radar) F.tier = 1;
    for (const s of this.sect) if (s.own === F.i) { F.has[s.type] = (F.has[s.type] || 0) + 1; F.popMax += s.D.pop || 0; F.make += s.D.pw || 0; }
    F.popMax = Math.min(POPCAP, F.popMax + (F.D.mods.pop || 0)) * this.opt.pop | 0; F.pw = F.make >= F.use ? 1 : Math.max(.35, F.make / F.use);
  }
  unbuild(b) {
    if (b.dead) return; b.dead = true; const F = this.F[b.f], w = this.world, i = F.blds.indexOf(b); if (i >= 0) F.blds.splice(i, 1); if (b.prog >= 1) F.bn[b.T]--;
    if (b.S.wall) { const k = b.cells[0]; w.flag[k] = b.was[0] & ~F_WOOD; w.wall[k] = 0; this.wmap.delete(k); this.nav.refresh(k % N, k / N | 0, k % N, k / N | 0); this.bdirty = true; return; }
    b.cells.forEach((k, n) => { const o = b.was[n]; w.flag[k] = o & ~F_WOOD; w.bh[k] = 0; }); const c = b.cells, i0 = Math.min(...c.map(k => k % N)), i1 = Math.max(...c.map(k => k % N)), j0 = c[0] / N | 0, j1 = c[c.length - 1] / N | 0; this.nav.refresh(i0, j0, i1, j1);
    for (const u of b.gar.slice()) this.leave(u, .5); this.bdirty = true; this.recount(F);
    if (b.pads) for (const u of b.pads) if (u && !u.dead && u.st === 'park') this.kill(u, b.hitBy);
  }

  bstep(b, dt) {
    const F = this.F[b.f], now = this.t;
    if (b.prog < 1) {
      if (b.S.wall || F.sites < 2 + F.fobs) { if (!b.S.wall) F.sites++; b.prog += dt / b.S.t * (F.pw < 1 ? .7 : 1) * F.boost; b.hp = Math.min(b.max, b.hp + b.max * .85 * dt / b.S.t); if (b.prog >= 1) this.finished(b); } return;
    }
    if (b.S.wall || b.tEmp > now) return;
    if (b.S.dome && b.charge < b.S.cap) b.charge = Math.min(b.S.cap, b.charge + dt * .5 * F.pw);
    if (b.S.eng && F.alive && (F.n.engi || 0) < 3 * (F.bn.engdep || 1)) { b.et = (b.et || 0) + dt; if (b.et > 25) { b.et = 0; this.birth(b, 'engi'); } }
    b.th -= dt;
    if (b.th <= 0) {
      b.th = b.W.length ? .45 : 1; this.watch(b); if (b.W.length) this.scan(b);
      if (now - b.hitT > 14 && b.hp < b.max) b.hp = Math.min(b.max, b.hp + b.max * .012 * b.th * F.repK);
      if (b.S.aura || b.T === 'hq') this.aura(b);
    }
    if (b.W.length) this.fight(b, dt * (F.pw < 1 && b.S.pw < 0 ? .5 : 1));
    // everything that was ordered is built side by side; only the population limit makes a unit wait
    if (b.q.length) {
      b.full = 0; let rs = -1; for (let i = 0; i < b.q.length; i++) {
        const q = b.q[i], S = F.S[q.T];
        if (q.t === 0) { if (rs < 0) { rs = 0; for (const o of F.blds) for (const p of o.q) if (p.t > 0 && p.t < F.S[p.T].t) rs += F.S[p.T].pop; } if (F.pop + rs + S.pop > F.popMax) { b.full = 1; continue; } rs += S.pop; }
        q.t += dt * F.pw * F.boost; if (q.t >= S.t) { if (F.pop + S.pop <= F.popMax && this.birth(b, q.T)) { b.q.splice(i--, 1); if (rs >= 0) rs -= S.pop; } else q.t = S.t; }
      }
    }
    if (b.res) { b.resT += dt * F.pw * F.boost; if (b.resT >= TECH[b.res].t) { F.tech.add(b.res); this.stats(F); for (const q of F.blds) q.S = F.B[q.T]; this.say(F.i, 'tech', 'วิจัยสำเร็จ: ' + TECH[b.res].n, b); b.res = null; } }
    if (b.S.silo) { if (b.charge < b.S.silo) { b.charge += dt * F.pw; if (b.charge >= b.S.silo) { this.say(F.i, 'silo', 'ขีปนาวุธนิวเคลียร์พร้อมยิง', b); this.ev.push({ e: 'siloready', b }); } } }
  }
  aura(b) {
    const n = this.near(b.x, b.z, b.T === 'hq' ? 120 : b.S.aura, this.Q3), k = (b.T === 'hq' ? .018 : b.T === 'fob' ? .025 : .06) * this.F[b.f].repK;
    for (let i = 0; i < n; i++) { const u = this.Q3[i]; if (this.ally(u.f, b.f) && u.hp < u.max && this.t - u.hitT > 4 && (u.S.mv < 3 || b.T !== 'hq')) u.hp = Math.min(u.max, u.hp + u.max * k); }
  }
  /** a finished unit leaves its factory */
  birth(b, T) {
    const F = this.F[b.f], S = F.S[T]; let x, z, yaw = b.yaw;
    if (S.jet) { const h = this.freePad(b.f, b); if (!h) return null; const u = this.spawn(T, b.f, b.x, b.z, yaw); this.park(u, h[0], h[1]); this.ev.push({ e: 'born', u, b }); return u; }
    const fx = Math.sin(yaw), fz = Math.cos(yaw), q = (b.rot & 1 ? b.w : b.d) / 2 + 9 + S.r; x = b.x + fx * q; z = b.z + fz * q;
    if (S.mv === 2) { const p = this.nav.free(2, b.x + fx * 60, b.z + fz * 60, 1, 24) || this.nav.free(2, b.x, b.z, 1, 40); if (!p) return null; x = p[0]; z = p[1]; }
    else if (S.mv < 2) { const p = this.nav.free(S.mv, x + (Math.random() - .5) * 14, z + (Math.random() - .5) * 8, 0, 20); if (!p) return null; x = p[0]; z = p[1]; }
    else { x = b.x; z = b.z; }
    const u = this.spawn(T, b.f, x, z, yaw); this.ev.push({ e: 'born', u, b });
    if (T === 'truck') u.o = { k: 'harv' };
    else if (b.rally) this.order([u], b.rally.k || 'move', b.rally.x, b.rally.z);
    else if (S.mv < 2) { const a = yaw + (Math.random() - .5) * 1.6, p = this.nav.free(S.mv, b.x + Math.sin(a) * (q + 22 + Math.random() * 22), b.z + Math.cos(a) * (q + 22 + Math.random() * 22), 0, 16); if (p) this.order([u], 'move', p[0], p[1]); }
    if (b.S.eng) { u.grp = { kind: 'fix' }; u.hx = u.x; u.hz = u.z; return u; } if (F.ai) F.ai.born(u); if (F.human) this.say(b.f, 'ready', S.name + ' พร้อมรบ', u); return u;
  }

  /* ---------- economy ---------- */
  econ() {
    for (let i = 0; i < NF; i++) {
      const F = this.F[i]; if (!F.alive) continue; this.recount(F);
      let m = 13, o = 1.8, cp = .02, val = 0; for (const s of this.sect) if (s.own === i) { m += s.D.inc * (s.type === 'town' || s.type === 'metro' ? F.townK : 1); o += s.D.oil; cp += s.D.cp ? .02 : .0015; }
      for (const b of F.blds) if ((b.S.incp || b.S.oilp) && b.prog >= 1 && !(b.tEmp > this.t)) { m += (b.S.incp || 0) * F.pw; o += (b.S.oilp || 0) * F.pw; }
      const k = F.incK * F.boost; m *= k; o *= k; F.money += m; F.oil += o; F.inc = lerp(F.inc || m, m + (F.haul || 0), .08); F.haul = 0; F.oinc = o; F.stat.earn += m;
      F.cp = Math.min(20, F.cp + cp * F.cpK);
    }
    for (const F of this.F) F.stat.val = 0; for (const u of this.units) this.F[u.f].stat.val += u.S.cost * u.hp / u.max;
    for (const F of this.F) { F.sectN = 0; F.sectV = 0; } let tv = 0; for (const s of this.sect) { const v = s.D.val; tv += v; if (s.own >= 0) { this.F[s.own].sectN++; this.F[s.own].sectV += v; } } this.sectTot = tv;
    if (this.tick % 200 === 0) this.hist.push(this.F.slice(0, NF).map(F => F.alive ? Math.round(F.stat.val) : 0));
    this.victory();
  }
  pay(F, v) { v *= F.incK * F.boost; F.money += v; F.haul = (F.haul || 0) + v * .9; F.stat.earn += v; }

  /** enemies still stand, so the war can go on after a victory by territory */
  get more() { const h = this.opt.human; return h >= 0 && this.F[h].alive && this.F.some(F => F.i < NF && F.alive && !this.ally(h, F.i)); }
  /** may this war be saved? not once it is lost or nobody is left to fight */
  get canSave() { return !this.over || this.over.win && this.more; }
  /** fight on after a victory by territory; that victory is not announced twice */
  goOn() { if (!this.over || !this.over.win || !this.more) return false; this.over = null; this.won = 1; return true; }
  victory() {
    if (this.over) return; const h = this.opt.human, live = this.F.slice(0, NF).filter(F => F.alive);
    if (h >= 0 && !this.F[h].alive) { this.over = { win: false, why: 'กองบัญชาการของคุณถูกทำลาย', f: -1 }; return; }
    if (live.length && live.every(F => this.ally(live[0].i, F.i))) { this.over = { win: h < 0 || this.ally(h, live[0].i), why: 'กำจัดศัตรูทั้งหมด', f: live[0].i }; return; }
    if (!this.opt.dom || this.trOn || this.won) return;
    // holding most of the continent for three minutes also wins
    let top = -1, tv = 0; for (const F of live) { let v = 0; for (const b of F.fr) v += this.F[b].sectV; if (v > tv) { tv = v; top = F.i; } }
    if (tv >= this.sectTot * .62) { if (this.dom.f < 0 || !this.ally(this.dom.f, top)) { this.dom = { f: top, t: 0 }; this.say(-1, 'dom', nation(top).n + ' ครองทวีปเกินครึ่ง ถ้าไม่มีใครหยุดได้ใน 3 นาทีจะชนะสงคราม', null, top); } this.dom.t++; if (this.dom.t >= 180) this.over = { win: h < 0 || this.ally(h, top), why: 'ครองพื้นที่เกิน 60% ของทวีปนาน 3 นาที', f: top }; }
    else if (this.dom.f >= 0) { this.say(-1, 'dom', 'การครองทวีปของ' + nation(this.dom.f).n + 'ถูกทำลายแล้ว', null, this.dom.f); this.dom = { f: -1, t: 0 }; }
  }

  /** message for one player (or all with -1) */
  say(f, k, text, at, who) { const h = this.opt.human; if (f >= 0 && f !== h && !(h < 0 && k === 'big')) return; this.log.push({ t: this.t, k, text, x: at ? at.x : -1, z: at ? at.z : -1, who: who === undefined ? -1 : who }); if (this.log.length > 60) this.log.shift(); this.ev.push({ e: 'say', k, text, x: at ? at.x : -1, z: at ? at.z : -1, who: who === undefined ? -1 : who }); }

  /* ---------- sectors ---------- */
  sectors(dt) {
    if (this.trOn) return;
    for (const s of this.sect) {
      const n = this.near(s.x, s.z, s.r, this.Q3); let own = 0, best = -1, bw = 0; const wt = this._wt || (this._wt = new Float32Array(NF + 1)); wt.fill(0);
      for (let i = 0; i < n; i++) { const u = this.Q3[i]; if (u.S.mv > 1 || u.drop > 0 || !u.S.cap) continue; wt[u.f] += u.S.cap; }
      // allies add up for the strongest of them
      for (let f = 0; f <= NF; f++) if (wt[f] > bw) { bw = wt[f]; best = f; }
      s.cont = 0; if (best < 0) { if (s.cf >= 0 || s.cap > 0) { s.cap = Math.max(0, s.cap - dt * .03); if (!s.cap) s.cf = -1; } continue; }
      let foes = 0; for (let f = 0; f <= NF; f++) if (wt[f] > 0 && f !== best && this.hos(f, best)) foes = 1;
      if (s.own >= 0) own = wt[s.own] > 0;
      if (foes) { s.cont = 1; s.hot = this.t; continue; }
      if (best === MILITIA) { if (s.own < 0) s.cap = Math.max(0, s.cap - dt * .06); continue; }
      if (s.own >= 0 && this.ally(s.own, best) || own) { s.cap = Math.max(0, s.cap - dt * .1); continue; }
      if (s.own >= 0 && !this.hos(s.own, best)) continue;                         // truce
      s.hot = this.t; if (s.cf !== best) { if (s.cf >= 0 && s.cap > 0) { s.cap = Math.max(0, s.cap - dt * .12); if (s.cap > 0) continue; } s.cf = best; if (s.own >= 0) this.say(s.own, 'capwarn', s.n + ' กำลังถูก' + nation(best).n + 'ยึด', s, best); }
      s.cap += dt * Math.min(bw, 9) * .034 * this.F[best].capK * (s.own >= 0 ? .62 : 1);
      if (s.cap >= 1) this.take(s, best);
    }
  }
  take(s, f) {
    const old = s.own, F = this.F[f]; s.own = f; s.cap = 0; s.cf = -1; F.stat.cap++; F.cp = Math.min(20, F.cp + .6 * F.cpK); this.recount(F); if (old >= 0) { this.recount(this.F[old]); this.angry(old, f, 12); }
    this.ev.push({ e: 'cap', s, f, old }); this.say(f, 'cap', 'ยึด' + s.n + 'สำเร็จ', s, f); if (old >= 0) this.say(old, 'lost', 'เสีย' + s.n + 'ให้' + nation(f).n, s, f);
    // structures the loser built here lose their link; nearby defences of the loser stay and fight
  }
  angry(a, b, v) { if (a < NF && b < NF && a !== b) { const F = this.F[a]; F.att[b] = clamp(F.att[b] - v, -100, 100); } }

  /* ---------- seeing ---------- */
  see(e, f) { const fr = this.F[f].fr; for (let i = 0; i < fr.length; i++) e.seen[fr[i]] = this.t; }
  spotR(S, e) { let r = S.sight; if (e.S.stealth && this.t - e.fireT > 2.5) r *= .36; else if (e.S.cat === 'inf' && (e.wood || e.garr) && this.t - e.fireT > 2) r *= .62; return r; }
  /** structures only look around */
  sonar(u) { const n = this.near(u.x, u.z, 330, this.Q3); for (let i = 0; i < n; i++) { const e = this.Q3[i]; if (e.S.mv === 2 && e.S.stealth && this.hos(u.f, e.f)) { e.sonar = this.t + 2; this.see(e, u.f); } } }
  watch(b) {
    const n = this.near(b.x, b.z, b.S.sight, this.Q3), f = b.f; for (let i = 0; i < n; i++) { const e = this.Q3[i]; if (this.hos(f, e.f)) { const d = hyp(e.x - b.x, e.z - b.z); if (d <= this.spotR(b.S, e)) this.see(e, f); } }
  }
  /** can a direct shot pass over the ground and the houses between two points? */
  los(u, t) {
    const w = this.world, x0 = u.x, z0 = u.z, dx = t.x - x0, dz = t.z - z0, d = Math.sqrt(dx * dx + dz * dz); if (d < 16 || t.S.mv > 2 || u.S.mv > 2) return true;
    const y0 = w.g(x0, z0) + (u.garr ? Math.min(20, (u.garr.h || 6) * .6) : u.isB ? 5 : 2.4), y1 = w.g(t.x, t.z) + (t.garr ? Math.min(16, (t.garr.h || 6) * .5) : t.isB ? 5 : 1.9);
    const a = u.garr || u.isB ? 22 : 7, b = t.garr || t.isB ? Math.max(20, (t.R || 14) + 6) : 7, H = w.bh;
    for (let q = a; q < d - b; q += 9) { const k = q / d, x = x0 + dx * k, z = z0 + dz * k, c = (z / CS | 0) * N + (x / CS | 0); if (w.h(x, z) + H[c] > y0 + (y1 - y0) * k) return false; }
    return true;
  }
  scan(u) {
    const S = u.S, f = u.f, now = this.t, W = u.W, R = Math.max(S.sight, u.rmax), Q = this.Q1, n = this.near(u.x, u.z, R, Q), nw = W.length;
    for (let k = 0; k < nw; k++) { W[k].best = null; W[k].bs = 0; }
    let foe = null, fd = 1e9, air = 0; for (let k = 0; k < nw; k++) if (W[k].w.air) air = 1; const gnd = nw && W[0].w.air !== 2;
    for (let i = 0; i < n; i++) {
      const e = Q[i]; if (e.f === f || !this.hos(f, e.f) || e.drop > 1.5) continue; const dx = e.x - u.x, dz = e.z - u.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d <= this.spotR(S, e)) this.see(e, f); else if (now - e.seen[f] > 1.6) continue;
      if (e.T === 'truck' && f === MILITIA) continue;
      const fly = e.S.mv > 2; if (d < fd && (fly ? air : gnd)) { fd = d; foe = e; }
      for (let k = 0; k < nw; k++) this.rate(u, W[k], e, d);
    }
    u.foe = foe; u.fd = fd;
    if (nw && gnd && f !== MILITIA) {
      const m = this.nearB(u.x, u.z, R, this.Q2);
      for (let i = 0; i < m; i++) { const e = this.Q2[i]; if (e.f === f || !this.hos(f, e.f)) continue; const d = Math.max(0, hyp(e.x - u.x, e.z - u.z) - e.r); if (d < S.sight) e.known |= this.mask(f); else if (!(e.known >> f & 1)) continue; if (!foe && d < R) { foe = u.foe = e; u.fd = d; } for (let k = 0; k < nw; k++) this.rate(u, W[k], e, d); }
    }
    u.tg = null; for (let k = 0; k < nw; k++) { const g = W[k]; if (g.left <= 0 || !g.best) g.tgt = g.best; if (!u.tg) u.tg = g.best; }
  }
  mask(f) { let m = 0; for (const q of this.F[f].fr) m |= 1 << q; return m; }
  usable(w, e) {
    const S = e.S, fly = S.mv > 2 && !(e.st === 'park'); if (fly ? !w.air : w.air === 2) return 0; if (w.only === 'hard' && S.arm === 'inf' || w.only === 'inf' && S.arm !== 'inf') return 0; if (S.mv === 2 && S.stealth && w.dt !== 'tp' && w.k !== 'bomb' && this.t - e.fireT > 8 && !(e.sonar > this.t)) return 0;
    const m = DM[w.dt][S.arm]; return m < .045 ? 0 : m;
  }
  rate(u, g, e, d) {
    const w = g.w; if (d > w.rng || d < w.min) return; if (w.ammo && g.ammo <= 0) return; const m = this.usable(w, e); if (!m) return;
    let s = m * (1.35 - d / w.rng * .5) * e.S.pr; if (w.air === 1 && w.gk && e.S.mv > 2) s *= 2.4; if (e.tg === u) s *= 1.2; if (e.hp < e.max * .35) s *= 1.25; if (g.tgt === e) s *= 1.25; if (w.art) { s *= e.isB ? 2.2 : e.v < 2 ? 1.6 : .7; } if (e.garr) s *= .8;
    if (s <= g.bs) return; if ((w.k === 'gun' || w.k === 'shell' || w.k === 'msl') && !w.art && !this.los(u, e)) return;
    g.bs = s; g.best = e;
  }

  /* ---------- orders ---------- */
  /** give an order to many units; add = queue it behind the present one */
  order(us, k, x, z, t = null, add = false) {
    us = us.filter(u => !u.dead && !u.isB); if (!us.length) return;
    if (add) { for (const u of us) { if (u.o.k === 'idle' && !u.q.length) this.start(u, { k, x, z, t }); else u.q.push({ k, x, z, t }); } return; }
    for (const u of us) { u.q.length = 0; u.ch = null; u.halt = 0; if (u.pend) { u.pend.dead = true; u.pend = null; } }
    if (k === 'retreat') { const J = us.filter(u => u.S.mv === 4); for (const u of J) if (u.st !== 'park') this.start(u, { k, x: u.x, z: u.z }); else u.o = { k: 'idle' }; us = us.filter(u => u.S.mv !== 4); if (!us.length) return; let cx = 0, cz = 0; for (const u of us) { cx += u.x; cz += u.z; } const b = this.shelter({ x: cx / us.length, z: cz / us.length, f: us[0].f }); x = b.x; z = b.z; }
    if ((k === 'move' || k === 'amove' || k === 'patrol' || k === 'retreat') && us.length > 1) this.march(us, k, x, z); else for (const u of us) this.start(u, { k, x, z, t });
  }
  /** group move: one path, everybody gets a slot in the formation */
  march(us, k, x, z) {
    const by = [[], [], []]; let cx = 0, cz = 0; for (const u of us) { cx += u.x; cz += u.z; } cx /= us.length; cz /= us.length;
    const a = Math.atan2(x - cx, z - cz), c = Math.cos(a), s = Math.sin(a), rank = u => u.S.arm === 'heavy' ? 0 : u.S.cat === 'veh' ? 1 : u.S.cat === 'inf' ? 2 : 3;
    const L = us.slice().sort((p, q) => rank(p) - rank(q)), cols = Math.max(2, Math.min(10, Math.round(Math.sqrt(L.length * 2.1)))); let slow = 1e9; for (const u of L) if (u.S.mv < 3) slow = Math.min(slow, u.S.spd);
    L.forEach((u, i) => {
      const gap = u.S.mv === 2 ? 38 : 13.5, row = i / cols | 0, n = Math.min(cols, L.length - row * cols), col = (i % cols) - (n - 1) / 2, ox = col * gap, oz = -row * gap;
      u.o = { k, x: clamp(x + ox * c + oz * s, 20, WS - 20), z: clamp(z - ox * s + oz * c, 20, WS - 20), gx: x, gz: z }; if (k === 'patrol') { u.o.x0 = u.x; u.o.z0 = u.z; } u.gs = k === 'amove' ? Math.max(slow * 1.12, u.S.spd * .7) : k === 'move' && us[0].f === this.opt.human ? Math.max(slow * 1.2, u.S.spd * .85) : 0; if (u.garr) this.leave(u);
      if (u.S.mv < 3) by[u.S.mv].push(u); else { this.wake(u); u.gx = u.o.x; u.gz = u.o.z; }
    });
    by.forEach((G, m) => {
      if (!G.length) return; let mx = 0, mz = 0; for (const u of G) { mx += u.x; mz += u.z; } mx /= G.length; mz /= G.length;
      let ld = G[0], bd = 1e18; for (const u of G) { const d = (u.x - mx) ** 2 + (u.z - mz) ** 2; if (d < bd) { bd = d; ld = u; } }
      const tok = G.map(u => u.o), req = this.nav.ask(m, ld.x, ld.z, x, z, p => {
        G.forEach((u, i) => {
          if (u.dead || u.o !== tok[i]) return; u.pend = null; if (!p) { this.go(u, u.o.x, u.o.z); return; }
          // join the shared path at the furthest point that can be reached directly
          let j = -1; const n = p.length / 2; if (hyp(u.x - ld.x, u.z - ld.z) < 170) for (let q = 0; q < Math.min(5, n); q++) if (this.nav.clear(m, u.x, u.z, p[q * 2], p[q * 2 + 1])) j = q;
          if (j < 0) { this.go(u, u.o.x, u.o.z); return; }
          const P = [], lat = ((i % 3) - 1) * (m === 2 ? 26 : 5.5);
          for (let q = j; q < n - 1; q++) { let px = p[q * 2], pz = p[q * 2 + 1]; const nx = p[q * 2 + 2] - px, nz = p[q * 2 + 3] - pz, l = hyp(nx, nz) || 1, ax = px + nz / l * lat, az = pz - nx / l * lat; if (lat && this.nav.pass(m, ax, az)) { px = ax; pz = az; } P.push(px, pz); }
          const e = this.nav.free(m, u.o.x, u.o.z, this.nav.comp(m, u.x, u.z), 30) || [p[n * 2 - 2], p[n * 2 - 1]], lx = P.length ? P[P.length - 2] : u.x, lz = P.length ? P[P.length - 1] : u.z;
          if (!this.nav.clear(m, lx, lz, e[0], e[1])) P.push(p[n * 2 - 2], p[n * 2 - 1]); P.push(e[0], e[1]); u.path = P; u.pi = 0; u.gx = e[0]; u.gz = e[1]; u.stuck = 0;
        });
      }); for (const u of G) { u.path = null; u.pend = null; u.wp = req; }
    });
  }
  start(u, o) {
    u.o = o; u.ch = null; u.halt = 0; u.gs = 0; if (u.garr && o.k !== 'hold' && o.k !== 'idle' && o.k !== 'attack' && o.k !== 'fire') this.leave(u);
    if (o.k === 'stop') { u.o = { k: 'idle' }; u.path = null; if (u.pend) { u.pend.dead = true; u.pend = null; } u.hx = u.x; u.hz = u.z; if (u.S.mv === 3) { u.gx = u.x; u.gz = u.z; } return; }
    if (o.k === 'hold') { u.path = null; u.hx = u.x; u.hz = u.z; if (u.S.mv === 3) { u.gx = u.x; u.gz = u.z; } return; }
    if (o.k === 'patrol') { o.x0 = u.x; o.z0 = u.z; }
    if (o.k === 'retreat') { const b = this.shelter(u); o.x = b.x + (Math.random() - .5) * 50; o.z = b.z + (Math.random() - .5) * 50; }
    if (u.S.mv === 4) { this.wake(u); return; }
    if (o.k === 'move' || o.k === 'amove' || o.k === 'patrol' || o.k === 'retreat' || o.k === 'unload' || o.k === 'deploy') this.go(u, o.x, o.z);
  }
  /** nearest place to be repaired */
  shelter(u) { let b = null, bd = 1e18; for (const q of this.blds) if (this.ally(q.f, u.f) && q.prog >= 1 && (q.S.aura || q.T === 'hq')) { const d = (q.x - u.x) ** 2 + (q.z - u.z) ** 2 * 1 + (q.T === 'hq' ? 9e4 : 0); if (d < bd) { bd = d; b = q; } } return b || { x: u.x, z: u.z }; }
  /** travel to a point */
  go(u, x, z) {
    u.gx = x; u.gz = z; u.halt = 0; if (u.S.mv > 2) return; if (u.pend) u.pend.dead = true;
    const o = u.o, tok = this.tick; u.pend = this.nav.ask(u.S.mv, u.x, u.z, x, z, p => { u.pend = null; if (u.dead || u.o !== o) return; if (!p) { u.path = null; u.nop = (u.nop || 0) + 1; if (o.k !== 'attack') this.done(u); return; } u.nop = 0; u.path = p; u.pi = 0; u.stuck = 0; u.gx = p[p.length - 2]; u.gz = p[p.length - 1]; }, u.f === this.opt.human);
  }
  done(u) {
    const o = u.o; if (o.k === 'patrol' && !u.q.length) { const x = o.x0, z = o.z0; o.x0 = o.x; o.z0 = o.z; o.x = x; o.z = z; this.go(u, x, z); return; }
    if ((o.k === 'move' || o.k === 'amove' || o.k === 'retreat') && u.S.mv < 3 && hyp(u.x - o.x, u.z - o.z) > 170 && (o.try = (o.try || 0) + 1) < 7) { u.nop = 0; u.ghost = this.t + 5; this.go(u, o.x, o.z); return; }
    if (o.k === 'unload') this.unload(u); if (o.k === 'deploy') { this.deploy(u); if (u.dead) return; }
    u.path = null; u.hx = u.x; u.hz = u.z; u.gs = 0; u.ch = null; const n = u.q.shift(); if (n) this.start(u, n); else u.o = { k: 'idle' };
  }
  valid(t, f) { return t && !t.dead && !t.inn && (t.isB || t.seen === null || this.t - t.seen[f] < 3.5); }

  think(u) {
    const S = u.S, o = u.o, now = this.t; u.wood = S.mv < 2 && this.world.flag[this.world.cell(u.x, u.z)] & F_WOOD ? 1 : 0;
    if (S.mv === 2) this.sonar(u); if (u.W.length) this.scan(u); if (S.mv === 3 && u.f === this.opt.human && o.k === 'idle' && u.stance < 2 && u.T !== 'trans' && !u.tg && u.hp > u.max * .5) this.sortie(u, u.hx, u.hz, 1300); if (S.mv === 4) { this.jetThink(u); return; } if (u.T === 'truck') { this.truck(u); return; }
    if (S.rep && (o.k === 'idle' || o.k === 'repair')) this.mend(u);
    if (u.wb) { const b = u.wb; if (b.dead || !this.hos(u.f, b.f) || hyp(b.x - u.x, b.z - u.z) > 26 + u.r) { u.wb = null; u.halt = 0; } else if (!u.tg || u.tg.isB) { let ok = 0; for (const g of u.W) if (this.usable(g.w, b)) { g.tgt = b; ok = 1; } if (ok) { u.tg = b; u.halt = 1; u.stuck = 0; if (o.k === 'move' || o.k === 'retreat' || o.k === 'attack') return; } else u.wb = null; } }
    const main = u.tg;
    switch (o.k) {
      case 'idle': case 'hold': {
        if (o.k === 'hold' || u.stance === 2 || u.garr) break;
        if (main) { u.halt = 1; break; } u.halt = 0;
        const foe = u.foe;
        if (foe && !u.rt && S.w.length && S.cat !== 'sup' && u.T !== 'engi' && !(S.w[0].art)) { const lim = u.stance === 1 ? 26 : 75, d = hyp(foe.x - u.hx, foe.z - u.hz); if (d < u.rmax + lim && this.canHit(u, foe)) { if (u.ch !== foe || now > u.chT) { u.ch = foe; u.chT = now + 2.2; this.go(u, foe.x, foe.z); } break; } }
        // comrades close by are under fire: idle troops of the player go and help, then return
        if (u.f === this.opt.human && u.stance === 0 && u.T !== 'engi' && S.mv < 2 && S.w.length && S.cat !== 'sup' && !S.w[0].art) {
          const h = this.help.find(h => now - h.t < 4 && !h.e.dead && hyp(h.x - u.hx, h.z - u.hz) < 200 && hyp(h.e.x - u.hx, h.e.z - u.hz) < 300 && this.canHit(u, h.e)); if (h) { if (u.ch !== h.e || now > u.chT) { u.ch = h.e; u.chT = now + 3; this.go(u, h.e.x, h.e.z); } break; }
        }
        if (u.ch) { u.ch = null; if (hyp(u.x - u.hx, u.z - u.hz) > 14) this.go(u, u.hx, u.hz); }
        else if (now - u.hitT < 1 && u.hitBy && !u.hitBy.dead && u.stance === 0 && S.cat !== 'sup' && u.hitBy.S.mv < 3 && hyp(u.hitBy.x - u.hx, u.hitBy.z - u.hz) < u.rmax + 110 && this.canHit(u, u.hitBy)) { u.ch = u.hitBy; u.chT = now + 3; this.go(u, u.hitBy.x, u.hitBy.z); }
        break;
      }
      case 'amove': case 'patrol': {
        if (main && (main === u.wb || this.holds(u, main)) && !(main.isB && !main.S.def && u.T !== 'mbt' && o.k === 'patrol')) { u.halt = 1; u.ch = null; break; }
        const foe = u.foe; if (foe && foe.S.mv < 3 && S.mv !== 3 && !S.w[0].art && u.fd < u.rmax * 1.35 && this.canHit(u, foe)) { if (u.ch !== foe && now > u.chT) { u.ch = foe; u.chT = now + 6; this.go(u, foe.x, foe.z); break; } if (u.ch === foe && now < u.chT) { u.halt = 0; break; } }
        if (u.ch) { u.ch = null; this.go(u, o.x, o.z); } u.halt = 0;
        if (S.mv < 3 && !u.path && !u.pend && !(u.wp && !u.wp.dead && this.nav.cur === u.wp) && !this.nav.q.includes(u.wp)) { if (hyp(u.x - o.x, u.z - o.z) < 20 || u.nop > 2) this.done(u); else this.go(u, o.x, o.z); }
        break;
      }
      case 'attack': {
        const t = o.t; if (this.trOn || !this.valid(t, u.f) || !this.canHit(u, t)) { this.done(u); break; }
        let ok = false; for (const g of u.W) { if (!this.usable(g.w, t)) continue; const d = Math.max(0, hyp(t.x - u.x, t.z - u.z) - (t.isB ? t.r : 0)); if (d <= g.w.rng && d >= g.w.min && (g.w.art || g.w.k === 'arc' || this.los(u, t))) { g.tgt = t; ok = true; } }
        if (ok) u.tg = t; if (ok && !(S.mv === 2 && u.W[0].w.k !== 'torp' && hyp(t.x - u.x, t.z - u.z) > u.W[0].w.rng * .85)) u.halt = 1; else if (!u.garr) { u.halt = 0; const d = hyp(t.x - u.x, t.z - u.z); if (d < u.W[0].w.min) { const a = Math.atan2(u.x - t.x, u.z - t.z); if (!u.path && !u.pend) this.go(u, u.x + Math.sin(a) * 60, u.z + Math.cos(a) * 60); } else if (S.mv === 3) { u.gx = t.x; u.gz = t.z; } else if (now > u.chT || !u.path && !u.pend) { u.chT = now + 2.4; this.go(u, t.x, t.z); } }
        break;
      }
      case 'fire': {                                                     // shell a point on the ground
        const g = u.W[0], d = hyp(o.x - u.x, o.z - u.z); if (d <= g.w.rng && d >= g.w.min) { u.halt = 1; g.tgt = o.p || (o.p = { x: o.x, z: o.z, y: 0, spot: 1, S: { mv: 1, arm: 'bld', pr: 1 }, r: 0, dead: false }); u.tg = g.tgt; } else { u.halt = 0; if (!u.path && !u.pend) { const a = Math.atan2(u.x - o.x, u.z - o.z), q = d > g.w.rng ? g.w.rng * .92 : g.w.min * 1.15; this.go(u, o.x + Math.sin(a) * q, o.z + Math.cos(a) * q); } }
        break;
      }
      case 'guard': {
        const t = o.t; if (!t || t.dead) { this.done(u); break; } if (main && hyp(u.x - t.x, u.z - t.z) < 90) { u.halt = 1; break; } u.halt = 0; if (hyp(u.x - t.x, u.z - t.z) > 26 + u.r + (t.R || t.r)) { if (S.mv === 3 || now > u.chT) { u.chT = now + 1.6; this.go(u, t.x + Math.sin(u.id) * 20, t.z + Math.cos(u.id) * 20); } } break;
      }
      case 'load': {
        const t = o.t; if (!t || t.dead || !this.room(t) || !this.ally(t.f, u.f)) { this.done(u); break; } if (hyp(u.x - t.x, u.z - t.z) < u.r + t.r + 9) { this.board(u, t); break; } if (now > u.chT) { u.chT = now + 1.5; this.go(u, t.x, t.z); } break;
      }
      case 'enter': {
        const t = o.t; if (!t || t.hp <= 0 || t.dead || !this.canEnter(u, t)) { this.done(u); break; } const R = t.R || hyp(t.w, t.d) / 2; if (hyp(u.x - t.x, u.z - t.z) < R + 13) { this.enter(u, t); break; } if (now > u.chT) { u.chT = now + 3; this.go(u, t.x, t.z); } break;
      }
      case 'repair': if (!u.rt) this.done(u); break;
      case 'move': if (S.mv < 3 && S.cat !== 'sup' && u.stance < 2) {           // under way to somewhere: answer foes ahead, but keep going when leaving them behind
        if (main && (!main.isB || main.S.def && !main.S.wall) && this.holds(u, main)) { const ax = u.gx - u.x, az = u.gz - u.z, bx = main.x - u.x, bz = main.z - u.z, l = hyp(ax, az) * hyp(bx, bz) || 1; if ((ax * bx + az * bz) / l > -.2 || hyp(ax, az) < 40) { u.halt = 1; break; } } u.halt = 0; }
      // falls through
      case 'retreat': case 'unload': case 'deploy': if (S.mv < 3 && !u.path && !u.pend && this.nav.cur !== u.wp && !this.nav.q.includes(u.wp)) { if (hyp(u.x - u.gx, u.z - u.gz) < 14 || u.nop > 2) this.done(u); else this.go(u, u.gx, u.gz); } break;
    }
    // notice when a mover makes no headway
    if (u.path && !u.halt) { const m = hyp(u.x - u.lx, u.z - u.lz); if (m < S.spd * .1) { if (++u.stuck > 5) { u.stuck = 0; const d = hyp(u.x - u.gx, u.z - u.gz); if (d > 120 && u.rep >= 2 && (o.k === 'move' || o.k === 'amove' || o.k === 'retreat')) { u.rep = 0; u.ghost = this.t + 5; this.go(u, u.gx, u.gz); } else if (d < 34 || ++u.rep > 5) { u.rep = 0; u.path = null; if (o.k !== 'attack') this.done(u); } else this.go(u, u.gx, u.gz); } } else { u.stuck = 0; if (m > S.spd * .3) u.rep = 0; } } u.lx = u.x; u.lz = u.z;
    // digging in
    if (S.cat === 'inf') { if (!u.path && !u.garr && u.v < .5) { u.stillT += .42; if (u.stillT > 10) u.dig = Math.min(1, u.dig + .06); } else { u.stillT = 0; u.dig = 0; } }
  }
  /** is this target worth stopping for on the way to an order's goal? Long guns first come within reach of the goal, and nobody stops for aircraft passing over */
  holds(u, t) {
    const w = u.W[0].w, D = hyp(u.o.x - u.x, u.o.z - u.z), d = hyp(t.x - u.x, t.z - u.z); if (t.S.mv > 2 && t.st !== 'park') return D < 60 || w.air === 2 && (this.t * .2 + u.id * .37) % 1 < .3;
    if (u.S.mv === 2) return d < w.rng * .85; if (w.art || w.k === 'arc') return D < w.rng * .8 || d < w.rng * .4; return true;
  }
  canHit(u, t) { for (const g of u.W) if (this.usable(g.w, t)) return true; return false; }

  /** engineers look for something to repair */
  mend(u) {
    let t = u.o.k === 'repair' ? u.o.t : null; if (t && (t.dead || t.hp >= t.max || t.prog < 1)) { t = null; u.o.t = null; }
    if (!t && u.o.k === 'idle' && u.stance < 2) { let bd = 62 * 62; const n = this.near(u.x, u.z, 60, this.Q3); for (let i = 0; i < n; i++) { const e = this.Q3[i]; if (e !== u && this.ally(e.f, u.f) && e.S.cat !== 'inf' && e.S.mv < 3 && e.hp < e.max * .98) { const d = (e.x - u.x) ** 2 + (e.z - u.z) ** 2; if (d < bd) { bd = d; t = e; } } } if (!t) { const m = this.nearB(u.x, u.z, 60, this.Q2); for (let i = 0; i < m; i++) { const e = this.Q2[i]; if (this.ally(e.f, u.f) && e.prog >= 1 && e.hp < e.max * .98) { t = e; break; } } } }
    if (!t && u.o.k === 'idle' && u.stance < 2) {                       // sappers of the engineer depot look after the whole base
      let D = null, bd = 420; for (const b of this.F[u.f].blds) if (b.S.eng && b.prog >= 1) { const d = hyp(b.x - u.x, b.z - u.z); if (d < bd) { bd = d; D = b; } }
      if (D) { let bs = 0; for (const e of this.F[u.f].blds) { if (e.prog < 1 || e.hp > e.max * .97 || hyp(e.x - D.x, e.z - D.z) > D.S.eng) continue; const s = (1.05 - e.hp / e.max) * (e.S.wall ? .3 : e.T === 'hq' ? 2 : 1) / (1 + hyp(e.x - u.x, e.z - u.z) / 260) / (this.t - (e.rpT || -9) < 1.2 && e.rpU !== u.id ? 1.8 : 1); if (s > bs) { bs = s; t = e; } } if (t) { t.rpT = this.t; t.rpU = u.id; } else if (bd > 60 && !u.path && !u.pend && this.t > u.chT) { u.chT = this.t + 4; this.go(u, D.x + Math.sin(D.yaw + u.id) * 26, D.z + Math.cos(D.yaw + u.id) * 26); u.hx = u.gx; u.hz = u.gz; } }
    }
    u.rt = t; if (t) { const d = hyp(t.x - u.x, t.z - u.z) - (t.isB ? t.R : t.r); if (d > 12 && this.t > u.chT) { u.chT = this.t + 2; this.go(u, t.x, t.z); } else if (d <= 12) { u.halt = 1; } } else if (u.o.k === 'repair') this.done(u);
  }

  /* ---------- trucks ---------- */
  truck(u) {
    const o = u.o, F = this.F[u.f]; if (o.k === 'idle' && now0(this, u) > 1.5) u.o = { k: 'harv' }; if (u.o.k !== 'harv') { if (!u.path && !u.pend) this.done(u); return; }
    if (u.wait > 0) return; let base = null, bd = 1e18; for (const b of F.blds) if (b.T === 'supply' && b.prog >= 1) { const d = (b.x - u.x) ** 2 + (b.z - u.z) ** 2; if (d < bd) { bd = d; base = b; } } if (!base) return;
    if (u.load > 0) { const d = Math.sqrt(bd); if (d < base.R + 15) { u.path = null; u.wait = 1.4; u.act = 2; } else if (!u.path && !u.pend) this.go(u, base.x + Math.sin(base.yaw) * (base.d / 2 + 10), base.z + Math.cos(base.yaw) * (base.d / 2 + 10)); return; }
    let D = u.dump; if (!D || D.amt <= 0) { D = null; let b = 1e18; for (const d of this.dumps) if (d.amt > 0) { const q = hyp(d.x - base.x, d.z - base.z) + (d.base >= 0 && d.base !== u.f ? 1500 : 0); if (q < b && q < 1400) { b = q; D = d; } } u.dump = D; if (!D) return; }
    if (hyp(D.x - u.x, D.z - u.z) < 19) { u.path = null; u.wait = 3.2; u.act = 1; } else if (!u.path && !u.pend) { const a = u.id * 2.4; this.go(u, D.x + Math.sin(a) * 12, D.z + Math.cos(a) * 12); }
  }
  truckStep(u, dt) { u.wait -= dt; if (u.wait <= 0) { u.wait = 0; if (u.act === 1 && u.dump) { u.load = Math.min(260, u.dump.amt); u.dump.amt -= u.load; } else if (u.act === 2) { this.pay(this.F[u.f], u.load); if (u.f === this.opt.human) this.ev.push({ e: 'pay', x: u.x, z: u.z, v: Math.round(u.load * this.F[u.f].incK) }); u.load = 0; } u.act = 0; u.th = 0; } }

  /* ---------- riding and garrisons ---------- */
  room(t) { return t.S.carry && (t.cargo ? t.cargo.length : 0) < t.S.carry; }
  board(u, t) { if (!t.cargo) t.cargo = []; t.cargo.push(u); u.inn = t; u.o = { k: 'idle' }; u.q.length = 0; u.path = null; u.sup = 0; this.ev.push({ e: 'board', u, t }); }
  unload(t) { if (!t.cargo) return; for (const u of t.cargo) { const a = Math.random() * TAU, p = this.nav.free(0, t.x + Math.sin(a) * 11, t.z + Math.cos(a) * 11, 0, 14); u.inn = null; u.x = u.px = u.hx = p ? p[0] : t.x; u.z = u.pz = u.hz = p ? p[1] : t.z; u.y = u.py = this.world.g(u.x, u.z); u.o = { k: 'idle' }; u.lx = u.x; u.lz = u.z; if (t.S.mv === 3) u.drop = .8; } t.cargo = null; this.ev.push({ e: 'unload', t }); }
  garCap(b) { if (b.isB) return b.S.hold || 0; return { house: 1, shop: 1, block: 2, tower: 3, hall: 1, btow: 1, land: 2 }[b.t] || 0; }
  canEnter(u, b) { if (u.S.cat !== 'inf') return false; if (b.isB && (!this.ally(b.f, u.f) || b.prog < 1)) return false; const g = b.gar || (b.gar = []); return g.length < this.garCap(b) && (!g.length || this.ally(g[0].f, u.f)); }
  enter(u, b) { if (!this.canEnter(u, b)) return; b.gar.push(u); u.garr = b; u.x = u.px = b.x; u.z = u.pz = b.z; u.path = null; u.o = { k: 'hold' }; u.q.length = 0; u.y = this.world.g(b.x, b.z); this.ev.push({ e: 'garr', b }); }
  leave(u, hurt = 0) { const b = u.garr; if (!b) return; const i = b.gar.indexOf(u); if (i >= 0) b.gar.splice(i, 1); u.garr = null; const a = Math.random() * TAU, R = (b.R || hyp(b.w, b.d) / 2) + 4, p = this.nav.free(0, b.x + Math.sin(a) * R, b.z + Math.cos(a) * R, 0, 16); if (p) { u.x = u.px = p[0]; u.z = u.pz = p[1]; } u.hx = u.x; u.hz = u.z; if (hurt) { u.hp -= u.max * hurt; if (u.hp <= 0) this.kill(u, b.hitBy || null); } this.ev.push({ e: 'garr', b }); }
  deploy(u) {
    const p = this.spot(u.f, 'fob', u.x, u.z, 48, Math.round(u.yaw / (Math.PI / 2)) & 3, true); if (!p) { this.say(u.f, 'bad', 'พื้นที่ตรงนี้กางฐานหน้าไม่ได้', u); return; }
    this.remove(u); this.addBld('fob', u.f, p[0], p[1], Math.round(u.yaw / (Math.PI / 2)) & 3, 0);
  }
  remove(u) { if (u.dead) return; u.dead = true; const F = this.F[u.f]; F.n[u.T]--; F.pop -= u.S.pop; if (u.pend) u.pend.dead = true; if (u.garr) { const i = u.garr.gar.indexOf(u); if (i >= 0) u.garr.gar.splice(i, 1); u.garr = null; } if (u.home && u.home.pads) { const i = u.home.pads.indexOf(u); if (i >= 0) u.home.pads[i] = null; } }

  /* ---------- driving and walking ---------- */
  drive(u, dt) {
    const S = u.S, w = this.world, m = S.mv; if (u.garr) { u.v = 0; return; }
    let want = 0, tx = 0, tz = 0, last = 0, d = 0; const now = this.t;
    if (u.path && !u.halt && !u.wait) {
      const P = u.path, n = P.length / 2; tx = P[u.pi * 2] - u.x; tz = P[u.pi * 2 + 1] - u.z; d = Math.sqrt(tx * tx + tz * tz); last = u.pi >= n - 1 ? 1 : 0;
      if (d < (last ? (m === 2 ? 10 : 3) : u.r + (m === 2 ? 16 : 4.5))) { if (last) { u.path = null; if (u.ch) u.chT = 0; else if (u.o.k !== 'attack' && u.o.k !== 'guard' && u.o.k !== 'load' && u.o.k !== 'enter' && u.o.k !== 'harv' && u.o.k !== 'idle' && u.o.k !== 'repair') this.done(u); } else u.pi++; } else want = 1;
    }
    const c = w.cell(u.x, u.z), fl = w.flag[c]; let sp = S.spd; if (u.gs && u.gs < sp) sp = u.gs;
    if (m === 1) { if (fl & F_ROAD) sp *= 1.3; else if (fl & F_WOOD) sp *= .5; } else if (m === 0) { if (fl & F_WOOD) sp *= .85; if (u.sup > .55) sp *= .4; if (u.o.k === 'retreat') sp *= 1.25; }
    if (u.hp < u.max * .3 && m) sp *= .72; if (u.tBlitz > now) sp *= 1.45;
    // far from any fighting everybody hurries; the pace drops again as soon as shots fall or a foe is near
    if (want && !u.foe && now - u.hitT > 6 && now - u.fireT > 6 && (n0(u) > 60)) sp *= (m === 0 ? 1.6 : m === 1 ? 1.4 : 1.25) * (u.f !== this.opt.human ? 1 : m === 0 ? DIFF[this.opt.diff].foot : DIFF[this.opt.diff].car);
    let fx = 0, fz = 0;
    if (m === 0) {                                                                                       // squads turn on the spot
      const v = want ? sp : 0; u.v = toward(u.v, v, 22 * dt); if (want) { u.yaw = turnTo(u.yaw, Math.atan2(tx, tz), 7 * dt); fx = tx / d * u.v; fz = tz / d * u.v; } else if (u.tg && !u.tg.spot) u.yaw = turnTo(u.yaw, Math.atan2(u.tg.x - u.x, u.tg.z - u.z), 5 * dt);
    } else {
      let v = 0; if (want) { let a = Math.atan2(tx, tz), da = angd(u.yaw, a), back = 0; if (last && d < 30 && Math.abs(da) > 2.1 && m === 1) { back = 1; da = angd(u.yaw + Math.PI, a); } u.yaw += clamp(da, -S.turn * dt, S.turn * dt); const al = Math.max(m === 2 ? .35 : S.arm === 'heavy' ? 0 : .22, Math.cos(da)); v = sp * al * (last ? clamp(d / (m === 2 ? 60 : 14), .25, 1) : 1); if (back) v *= -.6; }
      else if (u.tg && !S.w[0].tur && S.w.length) { const da = angd(u.yaw, Math.atan2(u.tg.x - u.x, u.tg.z - u.z)); u.yaw += clamp(da, -S.turn * dt, S.turn * dt); }
      u.v = toward(u.v, v, S.acc * dt * (Math.abs(v) < Math.abs(u.v) ? 2 : 1)); fx = Math.sin(u.yaw) * u.v; fz = Math.cos(u.yaw) * u.v;
    }
    this.shove(u, fx, fz, dt, want);
  }
  canGo(C, k, u, want) { if (C[k] !== WALL) return C[k] > 0; const b = this.wallAt(k, u); if (b && want) u.wb = b; return !b; }
  /** move by a velocity while neighbours, houses and water push back */
  shove(u, fx, fz, dt, want) {
    const S = u.S, w = this.world, m = S.mv, c = w.cell(u.x, u.z), fl = w.flag[c];
    const rr = u.r + (m === 2 ? 18 : 6), n = this.near(u.x, u.z, rr + 4, this.Q4); let sx = 0, sz = 0;
    for (let i = 0; i < n; i++) {
      const e = this.Q4[i]; if (e === u || e.S.mv > 2 || e.garr || e.drop > 0 || u.ghost > this.t && !this.hos(u.f, e.f)) continue; const R = u.r + e.r + (m === 0 && e.S.mv === 0 ? -1.5 : 0), dx = u.x - e.x, dz = u.z - e.z; let q = dx * dx + dz * dz; if (q >= R * R) continue; q = Math.sqrt(q);
      if (m && e.S.mv === 0) { if (S.arm === 'heavy' && u.v > 4 && this.hos(u.f, e.f) && q < R * .55) this.hurt(e, 26 * dt, null, u); if (!this.hos(u.f, e.f)) continue; }
      const k = (R - q) * (e.S.mv > m ? 1 : e.v > .5 || !want ? .55 : .3), ix = q > .01 ? dx / q : Math.sin(u.id), iz = q > .01 ? dz / q : Math.cos(u.id); sx += ix * k; sz += iz * k;
    }
    const cl = m === 2 ? 5 : 9; sx = clamp(sx * 5, -cl, cl); sz = clamp(sz * 5, -cl, cl);
    let nx = u.x + (fx + sx) * dt, nz = u.z + (fz + sz) * dt; const C = this.nav.cost[m];
    if (!this.canGo(C, w.cell(nx, nz), u, want)) {
      if (!this.canGo(C, c, u, 0)) { const p = this.nav.free(m, u.x, u.z, 0, 20); if (p) { const a = p[0] - u.x, b = p[1] - u.z, l = hyp(a, b) || 1, k = Math.min(l, 12 * dt + l * .08); nx = u.x + a / l * k; nz = u.z + b / l * k; } }
      else if (this.canGo(C, w.cell(nx, u.z), u, 0)) { nz = u.z; u.v *= .96; } else if (this.canGo(C, w.cell(u.x, nz), u, 0)) { nx = u.x; u.v *= .96; } else { nx = u.x; nz = u.z; u.v *= .7; }
    }
    if (m === 1 && S.arm === 'heavy' || m === 1 && fl & F_WOOD) { const k = w.cell(nx, nz); if (w.wood[k] && Math.abs(u.v) > 2) { w.wood[k] = 0; w.flag[k] &= ~F_WOOD; this.ev.push({ e: 'tree', k, x: u.x, z: u.z }); } }
    u.x = nx; u.z = nz; u.y = m === 2 ? (S.stealth ? -1.2 : 0) : w.g(nx, nz);
  }

  /* ---------- shooting ---------- */
  fight(u, dt) {
    const W = u.W, n = W.length; if (!n || this.trOn) return; const now = this.t, mov = Math.abs(u.v) > 1.2 && u.S.mv < 3, pin = u.sup > .55 ? .55 : 1;
    // the turret follows the first weapon
    const mt = W[0].tgt || (n > 1 ? W[1].tgt : null); let aim = true;
    if (W[0].w.tur) { const a = mt && !mt.dead ? Math.atan2(mt.x - u.x, mt.z - u.z) : u.isB ? u.tur : u.yaw; const rt = (u.S.arm === 'heavy' ? 1.5 : u.isB ? 2 : 2.4) * dt, da = angd(u.tur, a); if (mt || Math.abs(da) > .02) u.tur += clamp(da, -rt, rt); aim = Math.abs(angd(u.tur, a)) < .14; }
    for (let i = 0; i < n; i++) {
      const g = W[i], w = g.w; if (g.cd > 0) g.cd -= dt * pin; let t = g.tgt;
      if (g.left > 0) { g.sd -= dt; if (g.sd <= 0) { if (t && t.dead) t = g.tgt = null; if (!t) { g.left = 0; continue; } g.sd += w.sd; g.left--; this.shoot(u, g, t); } continue; }
      if (g.cd > 0 || !t) continue; if (t.dead || t.inn || !t.spot && !t.isB && now - t.seen[u.f] > 2.2) { g.tgt = null; continue; } if (mov && !w.mv) continue; if (i === 0 && !aim) continue; if (u.stance === 2 && u.o.k !== 'attack' && u.o.k !== 'fire') continue;
      const dx = t.x - u.x, dz = t.z - u.z, d = Math.max(0, Math.sqrt(dx * dx + dz * dz) - (t.isB ? t.r : 0)); if (d > w.rng * 1.03 || d < w.min) { g.tgt = null; continue; }
      if (!w.tur && u.S.mv === 1 && Math.abs(angd(u.yaw, Math.atan2(dx, dz))) > .3) continue; if (u.S.mv === 3 && !w.tur && Math.abs(angd(u.yaw, Math.atan2(dx, dz))) > .5) continue;
      if (w.ammo) { if (g.ammo <= 0) continue; g.ammo--; } g.cd = w.cd * (.92 + Math.random() * .16) * (u.S.men ? 1 : 1); g.left = w.n - 1; g.sd = w.sd; this.shoot(u, g, t);
    }
  }
  men(u) { return u.S.men ? Math.max(1, Math.ceil(u.hp / u.max * u.S.men - .001)) : 1; }
  shoot(u, g, t, at) {
    if (this.trOn) return null;
    const w = g.w, now = this.t; u.fireT = now; const gx = t ? t.x : at.x, gz = t ? t.z : at.z, dx = gx - u.x, dz = gz - u.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
    let acc = w.acc, dmg = w.dmg * (1 + u.rank * .1) * (u.tBlitz > now ? 1.25 : 1); if (u.man) { acc = 2; dmg *= 1.3; } if (w.gk && !(t && t.S.mv > 2)) dmg *= w.gk; if (w.per) dmg *= this.men(u); else if (u.S.men && w.k !== 'arc' && this.men(u) < u.S.men * .5) dmg *= .6;
    if (u.S.mv < 2 && Math.abs(u.v) > 1.2) acc *= .75; if (u.sup > .55) acc *= .7; if (t && !t.isB && !t.spot && Math.abs(t.v) > 9 && w.k !== 'msl') acc *= .82; if (t && t.wood) acc *= .85; if (u.garr) acc = Math.min(1, acc * 1.1); acc += u.rank * .02;
    const hit = at ? true : Math.random() < acc; let ex = gx, ez = gz; const sc = w.sca ? w.sca * (.5 + d / w.rng * .8) : hit ? (t && t.isB ? t.r * .5 : .6) : 3 + d * .05, a = Math.random() * TAU, q = Math.sqrt(Math.random()) * sc; ex += Math.sin(a) * q; ez += Math.cos(a) * q;
    if (w.k === 'arc' || w.k === 'rkt') if (t && !t.isB && !t.spot && t.v > 2 && !w.art) { const T = d / w.v * .7; ex += Math.sin(t.yaw) * t.v * T; ez += Math.cos(t.yaw) * t.v * T; }
    const fly = t && t.S.mv > 2 && t.st !== 'park', ey = fly ? t.y : this.world.g(ex, ez) + (t && t.garr ? 5 : t && t.isB ? 4 : 1.4), T = (w.k === 'arc' ? Math.max(1.2, d / w.v) : w.k === 'bomb' ? 1.5 : Math.max(.03, d / w.v));
    const p = { k: w.k, w, f: u.f, src: u, tgt: hit && t && !t.spot && (w.k === 'gun' || w.k === 'shell' || w.k === 'msl' || w.k === 'torp') ? t : null, dmg, x0: u.x, y0: u.y, z0: u.z, x1: ex, y1: ey, z1: ez, t: 0, T, d, i: u.W.indexOf(g), id: newId() };
    this.proj.push(p); this.ev.push({ e: 'fire', u, p, w, i: p.i }); if (t && t.sup !== undefined && w.sup && t.S.cat === 'inf') t.sup = Math.min(1, t.sup + w.sup * (hit ? 1 : .6));
    return p;
  }

  shots(dt) {
    const P = this.proj; let n = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; p.t += dt; const t = p.tgt; if (t && (p.k === 'msl' || p.k === 'torp')) { if (!t.dead) { p.x1 = t.x; p.z1 = t.z; p.y1 = t.S.mv > 2 ? t.y : t.y + (t.isB ? 4 : 1.4); } else p.tgt = null; }
      if (p.hi && !p.ck && p.t > p.T - Math.min(.9, p.T * .4)) { p.ck = 1; if (this.icept(p)) continue; }
      if (p.t < p.T) { P[n++] = p; continue; } { const K = p.w.id === 'pnuke' && p.f < NF ? this.F[p.f].stat : null, a = K ? K.bk : 0, c = K ? K.kill : 0; this.land(p); if (K) this.say(p.f, 'nukeres', `นิวเคลียร์ระเบิดแล้ว\nทำลายสิ่งก่อสร้าง ${K.bk - a} หลัง และข้าศึก ${K.kill - c} หน่วย`, { x: p.x1, z: p.z1 }, p.f); }
    }
    P.length = n;
  }
  land(p) {
    const w = p.w; let t = p.tgt; if (t && t.dead) t = null;
    if (t && w.k === 'msl' && t.T === 'mbt' && this.F[t.f].aps && this.t > t.aps) { t.aps = this.t + 14; this.ev.push({ e: 'aps', u: t, x: p.x0, z: p.z0 }); return; }
    if (t) this.hurt(t, p.dmg, w.dt, p.src, p.x0, p.z0, p.f);
    const x = p.x1, z = p.z1, y = p.y1, sea = this.world.h(x, z) < -.4 && !(this.world.flag[this.world.cell(x, z)] & F_BRIDGE); this.ev.push({ e: 'hit', x, y, z, sz: w.sz, k: w.k, dt: w.dt, t, sea: sea && !(t && t.S.mv > 2), src: p.src });
    if (w.spl > 2.5) this.splash(x, z, y, w.spl, p.dmg, w.dt, p.src, p.f, t, w.sup);
  }
  splash(x, z, y, r, dmg, dt, src, f, skip, sup = 0) {
    const air = y > this.world.g(x, z) + 14, n = this.near(x, z, r + 6, this.Q3), L = this.Q3.slice(0, n);
    for (const e of L) { if (e === skip) continue; if ((e.S.mv > 2 && e.st !== 'park') !== air) continue; if (e.garr) continue; const d = Math.max(0, hyp(e.x - x, e.z - z) - e.r * .6); if (d > r) continue; let k = 1 - d / r * .75; if (e.f !== f && !this.hos(e.f, f)) continue; if (e.f === f) k *= .22; this.hurt(e, dmg * k, dt, src, x, z, f); if (e.S.cat === 'inf') e.sup = Math.min(1, e.sup + sup * k); }
    if (air) return; const m = this.nearB(x, z, r, this.Q2), B = this.Q2.slice(0, m); for (const e of B) { if (e === skip || !this.hos(e.f, f)) continue; const d = Math.max(0, hyp(e.x - x, e.z - z) - e.r * 1.1); if (d < r) this.hurt(e, dmg * (1 - d / r * .7), dt, src, x, z, f); }
    this.civHit(x, z, r, dmg * (dt === 'th' ? 1.3 : dt === 'he' ? 1 : .5), src);
  }
  civHit(x, z, r, dmg, src) {
    // town houses crumble as well
    const w = this.world, i0 = Math.max(0, (x - r) / CS | 0), i1 = Math.min(N - 1, (x + r) / CS | 0), j0 = Math.max(0, (z - r) / CS | 0), j1 = Math.min(N - 1, (z + r) / CS | 0); let any = 0; for (let j = j0; j <= j1 && !any; j++) for (let i = i0; i <= i1; i++) if (w.bh[j * N + i]) { any = 1; break; } if (!any) return;
    if (!this.cgrid) { this.cgrid = new Map(); for (const b of this.civ) { const k = (b.z / 64 | 0) * 1000 + (b.x / 64 | 0); let L = this.cgrid.get(k); if (!L) this.cgrid.set(k, L = []); L.push(b); } }
    for (let j = (z - r - 30) / 64 | 0; j <= (z + r + 30) / 64; j++) for (let i = (x - r - 30) / 64 | 0; i <= (x + r + 30) / 64; i++) { const L = this.cgrid.get(j * 1000 + i); if (L) for (const b of L) { if (b.hp <= 0) continue; const d = Math.max(0, hyp(b.x - x, b.z - z) - Math.min(b.w, b.d) * .5); if (d < r) this.hurtCiv(b, dmg * (1 - d / r * .7), src); } }
  }
  hurtCiv(b, v, src) { if (b.hp <= 0) return; b.hp -= v; b.hitBy = src; if (b.hp <= 0) this.razeCiv(b); }
  razeCiv(b) { const w = this.world; b.hp = 0; for (const k of b.cells) { w.flag[k] = (w.flag[k] & ~F_BLD) | F_VEH | F_INF; w.bh[k] = 0; } const c = b.cells; if (c.length) { let i0 = 1e9, i1 = 0, j0 = 1e9, j1 = 0; for (const k of c) { const i = k % N, j = k / N | 0; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; } this.nav.refresh(i0, j0, i1, j1); } if (b.gar) for (const u of b.gar.slice()) this.leave(u, .5); this.ev.push({ e: 'raze', b }); }

  /** damage after armour, facing, cover and shields */
  hurt(e, v, dt, src, sx, sz, f = src ? src.f : -1) {
    if (this.trOn && f >= 0 && f !== e.f) return; if (e.S.wall && src && src.S && src.S.cat === 'inf') v *= 4;
    for (const q of this.scans) if (q.f === f && q.f !== e.f && hyp(e.x - q.x, e.z - q.z) < q.r) { v *= 1.25; break; }
    if (e.dead) return; const S = e.S, now = this.t; let k = dt ? DM[dt][e.st === 'park' ? 'light' : S.arm] : 1; if (!k) return;
    if (S.arm === 'heavy' && sx !== undefined && dt !== 'he') { const a = Math.abs(angd(e.yaw, Math.atan2(sx - e.x, sz - e.z))); k *= a < .9 ? .85 : a < 2.2 ? 1.12 : 1.55; }
    if (S.cat === 'inf') { if (e.garr) { const b = e.garr; if (b.isB) this.hurt(b, v * .7, dt, src, sx, sz, f); else this.hurtCiv(b, v * k * .8, src); if (e.dead) return; k *= .34; } else { if (e.wood) k *= .68; if (e.dig) k *= 1 - .32 * e.dig; if (e.sup > .55) k *= .82; } }
    if (e.f === this.opt.human && f !== e.f) k /= DIFF[this.opt.diff].hum || 1; if (e.tAegis > now) k *= .25; if (e.rank) k *= 1 - e.rank * .05; v *= k; e.hp -= v; const was = e.hitT; e.hitT = now; if (e.f === this.opt.human && src && src !== e && !src.isB && src.S.mv < 3 && f !== e.f && now - was > 1) { this.help.unshift({ x: e.x, z: e.z, t: now, e: src }); if (this.help.length > 8) this.help.length = 8; } if (src && src !== e) { e.hitBy = src; if (src.xp !== undefined) this.gain(src, v / e.max * S.cost * .5); }
    if (f >= 0 && f < NF && e.f < NF) { if (this.hos(e.f, f)) { this.angry(e.f, f, v / 900); const F = this.F[e.f]; if (F.ai && (e.isB || S.cat === 'sup')) F.ai.alarm(e, f); if (e.f === this.opt.human && now - was > 12 && (e.isB || S.cat === 'sup')) this.warn(e, f); } }
    if (e.hp <= 0) this.kill(e, src, f);
  }
  warn(e, f) { if (this.t - (this.wT || -99) < 9) return; this.wT = this.t; this.say(e.f, e.isB ? 'base' : 'under', (e.isB ? e.S.name : e.S.name) + ' ถูก' + nation(f).n + 'โจมตี', e, f); }
  gain(u, v) { if (u.dead || u.isB || u.rank >= 3) return; u.xp += v * this.F[u.f].xpK; const need = u.S.cost * [1, 2.6, 5.5][u.rank]; if (u.xp >= need) this.promote(u, u.rank + 1); }
  promote(u, r, quiet) { u.rank = r; const k = u.hp / u.max; u.max = u.S.hp * (1 + r * .1); u.hp = Math.min(u.max, u.max * k + u.max * .2); if (!quiet) this.ev.push({ e: 'rank', u }); }

  kill(e, src, f = src ? src.f : -1) {
    if (e.dead) return; const F = this.F[e.f], K = f >= 0 ? this.F[f] : null; e.hp = 0;
    if (K && K !== F) { const c = e.S.cost || 3000; K.cp = Math.min(20, K.cp + c / 2600 * K.cpK * (e.f === MILITIA ? .4 : 1)); if (e.isB) { K.stat.bk++; K.money += c * .1; } else K.stat.kill++; if (src && src.kills !== undefined) src.kills++; this.angry(e.f, f, c / 700); }
    if (e.isB) { F.stat.bl++; this.ev.push({ e: 'bdie', b: e, src }); if (!e.S.wall) this.say(e.f, 'bdie', e.S.name + ' ถูกทำลาย', e, f); this.unbuild(e); if (e.T === 'hq' || e.T === 'fob') this.headless(F, f); return; }
    F.stat.loss++; if (e.cargo) { for (const u of e.cargo.slice()) { if (e.S.mv > 2) { u.inn = null; this.remove(u); F.stat.loss++; } } if (e.S.mv < 3) { const c = e.cargo.slice(); this.unload(e); for (const u of c) { u.hp *= .55; } } e.cargo = null; }
    this.ev.push({ e: 'die', u: e, src }); this.remove(e); if (F.human && this.t - (this.dT || -99) > 14 && e.S.cost > 700) { this.dT = this.t; this.say(e.f, 'unitlost', 'เสีย ' + e.S.name, e, f); }
  }
  /** headquarters fell: move it to a forward base or collapse */
  headless(F, by) {
    if (!F.alive) return; let hq = F.blds.find(b => b.T === 'hq'); if (hq) return; hq = F.blds.find(b => b.T === 'fob' && b.prog >= 1); if (hq) { F.hq = hq; this.say(F.i, 'big', 'ย้ายกองบัญชาการไปที่ฐานหน้าแล้ว', hq); return; }
    if (F.n.mcv > 0 && F.n.mcv) { const m = this.units.find(u => u.f === F.i && u.T === 'mcv' && !u.dead); if (m) { this.say(F.i, 'big', 'กองบัญชาการแตก รีบกางรถบัญชาการเคลื่อนที่ภายใน 60 วินาที', m); F.last = this.t + 60; return; } } this.collapse(F, by);
  }
  collapse(F, by) {
    if (!F.alive) return; F.alive = false; const K = by >= 0 && by < NF ? this.F[by] : null;
    this.say(-1, 'fall', F.D.n + ' พ่ายแพ้สงครามแล้ว' + (K ? ' โดยฝีมือของ' + K.D.n : ''), F.hq, F.i); this.ev.push({ e: 'fall', f: F.i, by }); if (K) { K.money += 1500 + F.money * .4; K.cp = Math.min(20, K.cp + 4); }
    for (const b of F.blds.slice()) this.late.push({ t: this.t + .4 + Math.random() * 5, k: 'boomb', b });
    for (const u of this.units) if (u.f === F.i && !u.dead) { if (u.S.mv > 1 || this.rng.f() < .5) this.late.push({ t: this.t + Math.random() * 6, k: 'boomu', u }); else this.turn(u, MILITIA); }
    for (const s of this.sect) if (s.own === F.i) { s.own = -1; s.cap = 0; this.ev.push({ e: 'cap', s, f: -1, old: F.i }); } for (const G of this.F) if (G !== F && this.rel[F.i * (NF + 1) + G.i]) this.setRel(F.i, G.i, 0);
  }
  turn(u, f) { const F = this.F[u.f], G = this.F[f]; F.n[u.T]--; F.pop -= u.S.pop; G.n[u.T] = (G.n[u.T] || 0) + 1; G.pop += u.S.pop; u.f = f; u.grp = null; this.rearm(u); u.o = { k: 'idle' }; u.q.length = 0; u.path = null; u.stance = 1; u.hx = u.x; u.hz = u.z; u.seen.fill(-99); }

  /* ---------- one tick ---------- */
  ustep(u, dt) {
    if (u.dead) return; u.px = u.x; u.py = u.y; u.pz = u.z; u.pyaw = u.yaw; u.ptur = u.tur; if (u.inn) { u.x = u.inn.x; u.z = u.inn.z; u.y = u.inn.y; return; }
    if (u.drop > 0) { u.drop -= dt; const g = this.world.g(u.x, u.z); u.y = g + Math.max(0, u.drop) * 9; if (u.drop <= 0) { u.y = g; this.ev.push({ e: 'landed', u }); } return; }
    if (u.sup > 0) u.sup = Math.max(0, u.sup - dt * .13); if (u.tEmp > this.t) { u.v = toward(u.v, 0, 20 * dt); if (u.S.mv === 3) { this.heli(u, dt * .2); } else if (u.S.mv === 4) this.jet(u, dt); return; }
    if (u.wait > 0) this.truckStep(u, dt);
    if (u.man) { this.manual(u, dt); return; }
    u.th -= dt; if (u.th <= 0) { u.th = .36 + Math.random() * .12; this.think(u); if (u.dead) return; }
    if (u.S.mv === 4) this.jet(u, dt); else if (u.S.mv === 3) this.heli(u, dt); else this.drive(u, dt);
    if (u.rt && !u.rt.dead) { const t = u.rt, d = hyp(t.x - u.x, t.z - u.z) - (t.isB ? t.R : t.r); if (d <= 14 && t.hp < t.max) { t.hp = Math.min(t.max, t.hp + u.S.rep * dt * this.F[u.f].repK * (t.isB ? 3 : 1)); if (Math.random() < dt * 2.5) this.ev.push({ e: 'weld', x: (u.x + t.x) / 2, z: (u.z + t.z) / 2, y: u.y + 1.5 }); } }
    this.fight(u, dt); if (u.rank === 3 && this.t - u.hitT > 6 && u.hp < u.max) u.hp = Math.min(u.max, u.hp + u.max * .006 * dt);
  }
  step(dt = DT) {
    this.t += dt; this.tick++; this.hash(); const T = this.tick, me = this.opt.human;
    // the player sees the whole map
    if (me >= 0) { for (const u of this.units) u.seen[me] = this.t; if (T % 5 === 1) for (const b of this.blds) b.known |= 1 << me; }
    if (T % 20 === 0) { this.econ(); this.truceStep(); } for (const F of this.F) F.sites = 0;
    const B = this.blds; for (let i = 0; i < B.length; i++) if (!B[i].dead) this.bstep(B[i], dt);
    const U = this.units; for (let i = 0; i < U.length; i++) this.ustep(U[i], dt);
    this.shots(dt); this.laters(dt); if (T % 5 === 0) { this.sectors(dt * 5); if (T % 10 === 0) this.scouts(); }
    this.nav.tick(this.navK || 3600);
    if (this.opt.ai !== 0) { const F = this.F[T % NF]; if (F.alive && F.ai && (!F.human || F.auto)) F.ai.tick(this.t); if (F.last && this.t > F.last && F.alive) { F.last = 0; if (!F.blds.some(b => b.T === 'hq' || b.T === 'fob')) this.collapse(F, -1); } }
    let n = 0; for (let i = 0; i < U.length; i++) if (!U[i].dead) U[n++] = U[i]; U.length = n; n = 0; let c = 0; for (let i = 0; i < B.length; i++) if (!B[i].dead) B[n++] = B[i]; else c = 1; B.length = n; if (c) this.bdirty = true;
  }
  /** satellites and radio towers */
  scouts() {
    for (let i = this.scans.length - 1; i >= 0; i--) { const s = this.scans[i]; if (this.t > s.until) { this.scans.splice(i, 1); continue; } this.reveal(s.f, s.x, s.z, s.r); }
    for (const s of this.sect) if (s.own >= 0) this.reveal(s.own, s.x, s.z, s.D.sight || s.r + 50);
  }
  reveal(f, x, z, r) { const n = this.near(x, z, r, this.Q3); for (let i = 0; i < n; i++) if (this.hos(f, this.Q3[i].f)) this.see(this.Q3[i], f); const m = this.nearB(x, z, r, this.Q2), k = this.mask(f); for (let i = 0; i < m; i++) this.Q2[i].known |= k; }
}
const n0 = u => hyp(u.gx - u.x, u.gz - u.z);
const now0 = (s, u) => { if (!u.idT) u.idT = s.t; const d = s.t - u.idT; if (d > 1.5) u.idT = 0; return d; };
Object.assign(Sim.prototype, airMixin, powerMixin, saveMixin);
export { Gun, Unit, Bld };
