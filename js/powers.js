// Support powers bought with command points, scheduled effects and the nuclear missile.
import { TAU, clamp, hyp } from './util.js';
import { POWERS, UNIQ, nation, NF } from './data.js';
import { WS } from './map.js';

const W = {
  shell: { id: 'pshell', k: 'arc', dt: 'he', spl: 20, sup: .5, sz: 2, v: 120, n: 1, rng: 9999 },
  bomb: { id: 'pbomb', k: 'bomb', dt: 'he', spl: 25, sup: .7, sz: 3, v: 60, n: 1, rng: 9999 },
  cruise: { id: 'pcruise', k: 'msl', dt: 'he', spl: 27, sup: .6, sz: 3, v: 120, n: 1, rng: 9999, art: 1 },
  isk: { id: 'pisk', k: 'msl', dt: 'he', spl: 50, sup: 1, sz: 4, v: 200, n: 1, rng: 9999, art: 1 },
  swarm: { id: 'pswarm', k: 'msl', dt: 'at', spl: 6, sup: .3, sz: 1, v: 40, n: 1, rng: 9999, dr: 1 },
  nuke: { id: 'pnuke', k: 'msl', dt: 'he', spl: 190, sup: 1, sz: 5, v: 200, n: 1, rng: 9999, art: 1 },
};

/* dome shots needed for each weapon */
const ICOST = { pshell: 1, pbomb: 1, pcruise: 3, pisk: 5, pswarm: 1, pnuke: 25 };

export const powerMixin = {
  powerDef(F, id) { const P = POWERS[id]; if (id !== 'uniq') return P; const u = UNIQ[F.D.up]; return { ...P, n: u.n, d: u.d, r: u.r, all: u.all }; },
  powerWhy(f, id) { const F = this.F[f], P = POWERS[id]; if (this.trOn && id !== 'drop' && id !== 'fix') return 'ใช้ไม่ได้ระหว่างพักรบ'; if ((F.cd[id] || 0) > this.t) return 'กำลังชาร์จ'; if (F.cp < P.cp) return 'แต้มบัญชาการไม่พอ'; return ''; },
  usePower(f, id, x, z, ang = 0) {
    const why = this.powerWhy(f, id); if (why) return why; const F = this.F[f], P = POWERS[id], now = this.t; F.cp -= P.cp; F.cd[id] = now + P.cd * F.cdK;
    const key = id === 'uniq' ? F.D.up : id, b = F.hq && !F.hq.dead ? F.hq : F.base, R = this.powerDef(F, id).r, rnd = Math.random;
    this.ev.push({ e: 'power', f, id: key, x, z, r: R });
    if (this.opt.human >= 0 && f !== this.opt.human && P.cp >= 3 && this.hos(f, this.opt.human) && this.closeTo(this.opt.human, x, z, 220)) this.say(this.opt.human, 'incoming', nation(f).n + 'ใช้ ' + this.powerDef(F, id).n + ' ใส่เรา', { x, z }, f);
    const rain = (n, r, dmg, t0, gap) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()) * r; this.late.push({ t: now + t0 + i * gap + rnd() * .3, k: 'sh', w: 'shell', f, dmg, x: x + Math.sin(a) * q, z: z + Math.cos(a) * q, x0: b.x, z0: b.z, T: 2.4 }); } };
    const mis = (n, w, dmg, r, T, gap = .5) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, q = i ? Math.sqrt(rnd()) * r : 0; this.late.push({ t: now + i * gap, k: 'sh', w, f, dmg, x: x + Math.sin(a) * q, z: z + Math.cos(a) * q, x0: b.x + (i - n / 2) * 8, z0: b.z, T: T + rnd() }); } };
    const para = (list, t) => { const a = Math.atan2(x - b.x, z - b.z); this.ev.push({ e: 'fly', T: 'trans', f, x, z, a, t }); list.forEach((T, i) => { const p = this.nav.free(0, x + (i % 3 - 1) * 17 + rnd() * 5, z + ((i / 3 | 0) - .5) * 17 + rnd() * 5, 0, 30); if (p) this.late.push({ t: now + t + i * .35, k: 'para', T, f, x: p[0], z: p[1] }); }); };
    switch (key) {
      case 'uav': this.scans.push({ f, x, z, r: 260, until: now + 30 }); break;
      case 'fix': { const n = this.near(x, z, 90, this.Q3); for (let i = 0; i < n; i++) { const u = this.Q3[i]; if (this.ally(u.f, f)) u.hp = Math.min(u.max, u.hp + u.max * .6); } const m = this.nearB(x, z, 90, this.Q2); for (let i = 0; i < m; i++) { const u = this.Q2[i]; if (this.ally(u.f, f) && u.prog >= 1) u.hp = Math.min(u.max, u.hp + u.max * .5); } break; }
      case 'drop': F.money += 2200; F.oil += 160; F.stat.earn += 2200; break;
      case 'arty': rain(18, 62, 175, 2.2, .3); break;
      case 'thunder': rain(45, 118, 185, 2.2, .16); break;
      case 'air': { const a = Math.atan2(x - b.x, z - b.z); this.ev.push({ e: 'fly', T: 'strike', f, x, z, a, t: 3.4, n: 2 }); for (let i = 0; i < 8; i++) { const q = (i - 3.5) * 13, s = (i & 1 ? 1 : -1) * 9; this.late.push({ t: now + 3.4 + i * .09 - 1.4, k: 'sh', w: 'bomb', f, dmg: 330, x: x + Math.sin(a) * q + Math.cos(a) * s, z: z + Math.cos(a) * q - Math.sin(a) * s, x0: x - Math.sin(a) * 90, z0: z - Math.cos(a) * 90, y0: 75, T: 1.5 }); } break; }
      case 'b2': { const a = ang || Math.atan2(x - b.x, z - b.z); this.ev.push({ e: 'fly', T: 'b2', f, x, z, a, t: 4.4, n: 1 }); for (let i = 0; i < 24; i++) { const q = (i - 11.5) * 11, s = (rnd() - .5) * 34; this.late.push({ t: now + 4.4 + (i - 12) * .1 - 1.5, k: 'sh', w: 'bomb', f, dmg: 360, x: x + Math.sin(a) * q + Math.cos(a) * s, z: z + Math.cos(a) * q - Math.sin(a) * s, x0: x + Math.sin(a) * (q - 80), z0: z + Math.cos(a) * (q - 80), y0: 110, T: 1.6 }); } break; }
      case 'para': para(['rifle', 'at', 'rifle'], 3.2); break;
      case 'mobilize': para(['rifle', 'at', 'rifle', 'rifle', 'aa', 'sf'], 2.8); break;
      case 'sas': para(['sf', 'sf', 'sf'], 2.6); this.scans.push({ f, x, z, r: 260, until: now + 35 }); break;
      case 'emp': { this.late.push({ t: now + 1.6, k: 'emp', f, x, z, r: 100 }); break; }
      case 'cruise': mis(4, 'cruise', 560, 24, 5.5); break;
      case 'iskander': mis(3, 'isk', 760, 45, 5, .8); break;
      case 'brahmos': mis(5, 'cruise', 430, 48, 2.6, .28); break;
      case 'scalp': { const m = this.nearB(x, z, 140, this.Q2), L = this.Q2.slice(0, m).filter(q => this.hos(f, q.f)).sort((p, q) => (q.S.cost || 3000) - (p.S.cost || 3000)); for (let i = 0; i < 5; i++) { const t = L.length ? L[i % L.length] : { x: x + (rnd() - .5) * 90, z: z + (rnd() - .5) * 90 }; this.late.push({ t: now + i * .4, k: 'sh', w: 'cruise', f, dmg: 900, x: t.x, z: t.z, x0: b.x, z0: b.z, T: 5 }); } break; }
      case 'swarm': for (let i = 0; i < 24; i++) this.late.push({ t: now + .3 + i * .12, k: 'swarm', f, x, z, r: 150, x0: b.x + (rnd() - .5) * 60, z0: b.z + (rnd() - .5) * 60 }); break;
      case 'aegis': { const n = this.near(x, z, 150, this.Q3); for (let i = 0; i < n; i++) if (this.ally(this.Q3[i].f, f)) this.Q3[i].tAegis = now + 25; const m = this.nearB(x, z, 150, this.Q2); for (let i = 0; i < m; i++) if (this.ally(this.Q2[i].f, f)) this.Q2[i].tAegis = now + 25; break; }
      case 'blitz': for (const u of this.units) if (u.f === f && u.S.mv === 1) u.tBlitz = now + 35; break;
    }
    return '';
  },
  closeTo(f, x, z, r) { for (const b of this.F[f].blds) if (hyp(b.x - x, b.z - z) < r) return true; const n = this.near(x, z, r * .6, this.Q3); for (let i = 0; i < n; i++) if (this.Q3[i].f === f) return true; return false; },

  launch(b, x, z) {
    if (this.trOn) return 'ยิงไม่ได้ระหว่างพักรบ'; if (!b.S.silo || b.charge < b.S.silo || b.dead) return 'ยังชาร์จไม่เสร็จ'; b.charge = 0; const T = 15;
    this.fall('nuke', b.f, 5700, x, z, b.x, b.z, b.y + 8, T, true); this.ev.push({ e: 'nukeup', b, x, z, T }); this.say(-1, 'nuke', nation(b.f).n + ' ยิงขีปนาวุธนิวเคลียร์แล้ว', { x, z }, b.f); for (let i = 0; i < NF; i++) if (i !== b.f) this.angry(i, b.f, 14); return '';
  },
  /** what stands in the way of a strike on a place: nations we are at peace with, and domes that can answer */
  strike(f, x, z, r) { const pals = new Set(), foes = new Set(); let dome = 0; for (const b of this.blds) { if (b.dead || b.f === f || b.f >= NF) continue; const d = hyp(b.x - x, b.z - z); if (d < r && !b.S.wall) (this.rel[f * (NF + 1) + b.f] ? pals : foes).add(b.f); if (b.S.dome && b.prog >= 1 && d < b.S.dome && b.charge >= ICOST.pnuke) dome++; } return { pals: [...pals], foes: [...foes], dome }; },
  declare(f, g) { this.setRel(f, g, 0); for (const [a, b] of [[f, g], [g, f]]) if (this.F[a].truce) delete this.F[a].truce[b]; this.angry(g, f, 45); },
  /** a defence dome of the other side spends shots to stop a weapon called in by a commander */
  cover(f, x, z, cost) { for (const b of this.blds) if (b.S.dome && !b.dead && b.prog >= 1 && !(b.tEmp > this.t) && b.charge >= cost && this.hos(b.f, f) && hyp(b.x - x, b.z - z) < b.S.dome) { b.charge -= cost; b.fireT = this.t; if (b.f === this.opt.human && this.t - (this.icT || -99) > 12) { this.icT = this.t; this.say(b.f, 'icept', 'โดมกำลังสกัดอาวุธของ' + nation(f).n, b, f); } return b; } return null; },
  icept(p) {
    const nk = p.w.id === 'pnuke', b = this.cover(p.f, p.x1, p.z1, ICOST[p.w.id] || 1); if (!b) return false; let stop = true; if (nk) { stop = !!this.cover(p.f, p.x1, p.z1, ICOST.pnuke); if (!stop) p.dmg *= .5; this.say(p.f, 'nukeres', stop ? `นิวเคลียร์ถูกสกัด\nโดม 2 หลังของ${nation(b.f).n}ยิงสกัดไว้ได้หมด ทำลายโดมก่อนแล้วยิงใหม่` : `โดมของ${nation(b.f).n}สกัดได้บางส่วน\nแรงระเบิดเหลือครึ่งเดียว`, b, b.f); } const q = p.t / p.T; let y = p.y0 + (p.y1 - p.y0) * q; if (p.k === 'arc') y += .96 * p.d * q * (1 - q); else if (p.k === 'bomb') y = p.y0 * (1 - q * q) + p.y1 * q * q; else y += 4 * (p.w.dr ? 40 : Math.min(620, p.d * .3 + 60)) * q * (1 - q);
    this.ev.push({ e: 'icept', b, x: p.x0 + (p.x1 - p.x0) * q, y, z: p.z0 + (p.z1 - p.z0) * q, sz: nk ? 4 : p.w.sz }); return stop;
  },
  /** something that falls on a point without a shooter */
  fall(wn, f, dmg, x, z, x0, z0, y0, T, quiet) {
    const w = W[wn], y = this.world.g(clamp(x, 0, WS), clamp(z, 0, WS)) + 1, d = hyp(x - x0, z - z0), p = { k: w.k, w, f, src: null, tgt: null, dmg, x0, y0: y0 === undefined ? this.world.g(x0, z0) + 6 : y0, z0, x1: x, y1: y, z1: z, t: 0, T, d, i: -1, id: 0, hi: 1 };
    this.proj.push(p); if (!quiet) this.ev.push({ e: 'fire', u: null, p, w, i: -1 }); return p;
  },
  laters() {
    const L = this.late, now = this.t; if (!L.length) return; let n = 0; const go = [];
    for (let i = 0; i < L.length; i++) if (L[i].t <= now) go.push(L[i]); else L[n++] = L[i]; L.length = n;
    for (const e of go) {
      if (e.k === 'sh') this.fall(e.w, e.f, e.dmg, e.x, e.z, e.x0, e.z0, e.y0, e.T);
      else if (e.k === 'para') { const u = this.spawn(e.T, e.f, e.x, e.z, Math.random() * TAU); u.drop = 5.4; u.y = u.py = this.world.g(e.x, e.z) + 5.4 * 9; u.hx = e.x; u.hz = e.z; if (this.F[e.f].ai) this.F[e.f].ai.born(u); this.ev.push({ e: 'chute', u }); }
      else if (e.k === 'emp') { const c = this.cover(e.f, e.x, e.z, 8); if (c) { this.ev.push({ e: 'icept', b: c, x: e.x, y: this.world.g(e.x, e.z) + 55, z: e.z, sz: 2 }); continue; } const m = this.near(e.x, e.z, e.r, this.Q3); for (let i = 0; i < m; i++) { const u = this.Q3[i]; if (this.hos(u.f, e.f) && u.S.cat !== 'inf') u.tEmp = now + 16; } const q = this.nearB(e.x, e.z, e.r, this.Q2); for (let i = 0; i < q; i++) if (this.hos(this.Q2[i].f, e.f)) this.Q2[i].tEmp = now + 16; this.ev.push({ e: 'emp', x: e.x, z: e.z, r: e.r }); }
      else if (e.k === 'swarm') { const m = this.near(e.x, e.z, e.r, this.Q3), C = this.Q3.slice(0, m).filter(u => this.hos(e.f, u.f) && u.S.mv !== 4); let t = C.length ? C[Math.random() * C.length | 0] : null; if (!t) { const q = this.nearB(e.x, e.z, e.r, this.Q2), B = this.Q2.slice(0, q).filter(u => this.hos(e.f, u.f)); t = B.length ? B[Math.random() * B.length | 0] : null; } const x = t ? t.x : e.x + (Math.random() - .5) * e.r, z = t ? t.z : e.z + (Math.random() - .5) * e.r, d = hyp(x - e.x0, z - e.z0), p = this.fall('swarm', e.f, 170, x, z, e.x0, e.z0, undefined, Math.min(14, 3 + d / 150)); p.tgt = t; }
      else if (e.k === 'boomb') { if (!e.b.dead) { this.ev.push({ e: 'bdie', b: e.b, src: null }); this.unbuild(e.b); } }
      else if (e.k === 'boomu') { if (!e.u.dead) { this.ev.push({ e: 'die', u: e.u, src: null }); this.remove(e.u); } }
    }
  },
};
