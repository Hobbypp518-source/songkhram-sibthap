// Saving and restoring a war as plain JSON. The world itself is rebuilt from its seed.
import { MILITIA, NF, TECH } from './data.js';

const R = (v, n = 10) => Math.round(v * n) / n;
const ord = o => { const q = { k: o.k }; for (const k of ['x', 'z', 'x0', 'z0', 'auto']) if (o[k] !== undefined) q[k] = typeof o[k] === 'number' ? R(o[k]) : o[k]; if (o.t) q.t = o.t.id === undefined ? undefined : (o.t.isB || o.t.S ? o.t.id : 'c' + o.t.id); return q; };

export const saveMixin = {
  save() {
    const o = { ...this.opt }; delete o.world; delete o.blank;
    return {
      v: 1, opt: o, t: this.t, tr: [this.trOn, R(this.peace), R(this.truceAt), this.trW || 0], rel: Array.from(this.rel), dom: this.dom, won: this.won || this.over && this.over.win ? 1 : 0, hist: this.hist.slice(-400),
      F: this.F.map(F => ({ m: R(F.money), o: R(F.oil), cp: R(F.cp, 100), tech: [...F.tech], cd: Object.fromEntries(Object.entries(F.cd).map(([k, v]) => [k, R(v - this.t)])), att: Array.from(F.att, v => R(v)), al: F.alive ? 1 : 0, st: F.stat, bo: F.boost, tr: F.truce || {}, ai: F.ai ? F.ai.save() : null })),
      B: this.blds.filter(b => !b.dead).map(b => ({ i: b.id, T: b.T, f: b.f, x: b.x, z: b.z, r: b.rot, hp: R(b.hp), p: R(b.prog, 1000), q: b.q.map(q => [q.T, R(q.t), q.c, q.o]), ra: b.rally, k: b.known, c: R(b.charge), re: b.res, rt: R(b.resT) })),
      U: this.units.filter(u => !u.dead).map(u => ({ i: u.id, T: u.T, f: u.f, x: R(u.x), z: R(u.z), y: R(u.yaw, 100), hp: R(u.hp), r: u.rank, xp: R(u.xp), k: u.kills, s: u.stance, o: ord(u.o), q: u.q.length ? u.q.map(ord) : undefined, g: u.garr ? (u.garr.isB ? u.garr.id : 'c' + u.garr.id) : undefined, n: u.inn ? u.inn.id : undefined, l: u.load || undefined, st: u.st || undefined, h: u.home ? (u.home.sec !== undefined ? 's' + u.home.sec : u.home.id) : undefined, p: u.pad >= 0 ? u.pad : undefined, a: u.S.jet ? u.W.map(g => g.ammo) : undefined, sq: u.squad || undefined, hx: R(u.hx), hz: R(u.hz) })),
      S: this.sect.map(s => [s.own, R(s.cap, 100), s.cf]), D: this.dumps.map(d => Math.round(d.amt)), C: this.civ.filter(b => b.hp < b.max).map(b => [b.id, Math.round(b.hp)]),
    };
  },
  restore(d) {
    this.t = d.t; if (d.tr) [this.trOn, this.peace, this.truceAt, this.trW] = d.tr; else if (this.truceAt) this.truceAt = Math.max(this.truceAt, d.t + 300); this.rel.set(d.rel); this.friends(); this.dom = d.dom; this.won = d.won || 0; this.hist = d.hist || []; const ids = new Map();
    for (let i = 0; i <= NF; i++) { const F = this.F[i], q = d.F[i]; if (!q) continue; F.tech = new Set(q.tech.filter(t => TECH[t])); this.stats(F); F.alive = !!q.al; F.base = this.world.bases[i]; F.att.set(q.att); F.stat = q.st; F.truce = q.tr; for (const k in q.cd) F.cd[k] = this.t + q.cd[k]; }
    for (const s of d.S.entries()) { const t = this.sect[s[0]]; if (t) { t.own = s[1][0]; t.cap = s[1][1]; t.cf = s[1][2]; } } d.D.forEach((v, i) => { if (this.dumps[i]) this.dumps[i].amt = v; });
    for (const [i, hp] of d.C) { const b = this.civ[i]; if (b) { b.hp = hp; if (hp <= 0) this.razeCiv(b); } }
    for (const q of d.B) { const b = this.addBld(q.T, q.f, q.x, q.z, q.r, q.p, true); b.id = q.i; ids.set(q.i, b); b.hp = q.hp; b.q = q.q.map(a => ({ T: a[0], t: a[1], c: a[2], o: a[3] })); b.rally = q.ra; b.known = q.k; b.charge = q.c; b.res = q.re; b.resT = q.rt; if (q.T === 'hq') this.F[q.f].hq = b; }
    const get = v => typeof v === 'string' ? (v[0] === 'c' ? this.civ[+v.slice(1)] : this.airport(this.sect[+v.slice(1)])) : ids.get(v);
    for (const q of d.U) { const u = this.spawn(q.T, q.f, q.x, q.z, q.y, { id: q.i }); ids.set(q.i, u); u.rank = 0; u.max = u.S.hp; if (q.r) this.promote(u, q.r, true); u.hp = q.hp; u.xp = q.xp; u.kills = q.k; u.stance = q.s; u.load = q.l || 0; u.st = q.st || ''; u.squad = q.sq || 0; u.hx = q.hx; u.hz = q.hz; if (q.a) q.a.forEach((a, i) => { if (u.W[i]) u.W[i].ammo = a; }); }
    for (const q of d.U) {
      const u = ids.get(q.i), fix = o => ({ ...o, t: o.t === undefined ? null : get(o.t) });
      if (q.g !== undefined) { const b = get(q.g); if (b) { (b.gar || (b.gar = [])).push(u); u.garr = b; u.x = u.px = b.x; u.z = u.pz = b.z; } } if (q.n !== undefined) { const t = ids.get(q.n); if (t) { (t.cargo || (t.cargo = [])).push(u); u.inn = t; } }
      if (u.S.jet) { const h = q.h !== undefined ? get(q.h) : null; if (h && h.pads) this.park(u, h, q.p); else { const p = this.freePad(u.f); if (p) this.park(u, p[0], p[1]); else { u.st = 'air'; u.fuel = 20; } } continue; }
      const o = fix(q.o); if (!u.garr && !u.inn && o.k !== 'idle' && o.k !== 'harv' && !(('attack,guard,load,enter').includes(o.k) && !o.t)) { this.start(u, o); if (q.q) u.q = q.q.map(fix); } else if (o.k === 'harv') u.o = { k: 'harv' }; else if (o.k === 'hold') u.o = { k: 'hold' };
    }
    for (let i = 0; i <= NF; i++) { const F = this.F[i], q = d.F[i]; F.money = q.m; F.oil = q.o; F.cp = q.cp; F.boost = q.bo; if (F.ai && q.ai) F.ai.load(q.ai); this.recount(F); if (!F.hq) F.hq = F.blds.find(b => b.T === 'fob') || null; }
    this.hash(); this.ev.length = 0; return this;
  },
};
