// Everything that flies, and direct control of a single unit by the player.
import { TAU, clamp, lerp, hyp, angd, toward, turnTo } from './util.js';
import { WS } from './map.js';
import { NF, UNITS } from './data.js';

/** local airfield coordinates: +x runs down the runway, -z is the apron */
export const padAt = (h, i) => [-31 + i * 20.5, -9];
const L2W = (h, lx, lz) => { const c = Math.cos(h.yaw), s = Math.sin(h.yaw); return [h.x + lx * c + lz * s, h.z - lx * s + lz * c]; };
const RW = 11;                         // runway centre line, local z

export const airMixin = {
  /* ---------- helicopters and drones ---------- */
  heli(u, dt) {
    const S = u.S, o = u.o, now = this.t; let gx = u.gx, gz = u.gz, face = null, sp = S.spd * (u.hp < u.max * .3 ? .75 : 1);
    const orb = u.T === 'drone'; let tx, tz;
    if (u.halt && u.tg && !u.tg.dead) {
      // stand off and slide sideways while shooting
      const t = u.tg, dx = u.x - t.x, dz = u.z - t.z, d = hyp(dx, dz) || 1, R = u.W[0] ? u.W[0].w.rng * (orb ? .7 : .74) : 60, a = Math.sin(now * .5 + u.id) * (orb ? 9 : 6); face = Math.atan2(-dx, -dz);
      const k = clamp((R - d) * .5, -sp * .6, sp * .4); tx = dx / d * k + dz / d * a; tz = dz / d * k - dx / d * a;
    } else {
      if (orb && (o.k === 'idle' || o.k === 'hold' || hyp(gx - u.x, gz - u.z) < 60)) { const a = now * .42 + u.id; gx += Math.sin(a) * 48; gz += Math.cos(a) * 48; }
      const dx = gx - u.x, dz = gz - u.z, d = hyp(dx, dz), v = Math.min(sp, d * .9); tx = d > .5 ? dx / d * v : 0; tz = d > .5 ? dz / d * v : 0;
      if (d < (orb ? 75 : 9) && (o.k === 'move' || o.k === 'amove' || o.k === 'patrol' || o.k === 'unload' || o.k === 'retreat')) { if (o.k === 'unload' && u.y > this.world.g(u.x, u.z) + 11) u.low = 1; else this.done(u); }
      if (u.foe && o.k !== 'move' && o.k !== 'retreat' && !u.tg && S.w.length && u.T !== 'trans' && this.canHit(u, u.foe) && (o.k === 'amove' || u.stance === 0 && hyp(u.foe.x - u.hx, u.foe.z - u.hz) < u.rmax + 90)) { const fx = u.foe.x - u.x, fz = u.foe.z - u.z, l = hyp(fx, fz) || 1; tx = fx / l * sp * .8; tz = fz / l * sp * .8; }
    }
    const n = this.near(u.x, u.z, 16, this.Q4); for (let i = 0; i < n; i++) { const e = this.Q4[i]; if (e === u || e.S.mv !== 3 || Math.abs(e.y - u.y) > 12) continue; const dx = u.x - e.x, dz = u.z - e.z, q = hyp(dx, dz) || .1; if (q < 14) { tx += dx / q * (14 - q) * 1.6; tz += dz / q * (14 - q) * 1.6; } }
    this.hover(u, tx, tz, face, dt, u.low && o.k === 'unload' ? 8 : S.alt); if (o.k !== 'unload') u.low = 0;
  },
  hover(u, tx, tz, face, dt, alt) {
    const S = u.S, a = S.acc * dt, dx = tx - u.vx, dz = tz - u.vz, l = hyp(dx, dz), k = l > a ? a / l : 1, ovx = u.vx, ovz = u.vz; u.vx += dx * k; u.vz += dz * k; u.v = hyp(u.vx, u.vz);
    u.x = clamp(u.x + u.vx * dt, 10, WS - 10); u.z = clamp(u.z + u.vz * dt, 10, WS - 10);
    const w = this.world, ah = Math.max(w.g(u.x, u.z), w.g(clamp(u.x + u.vx * 1.6, 0, WS), clamp(u.z + u.vz * 1.6, 0, WS)), 0) + alt; u.y += clamp(ah - u.y, -11 * dt, 15 * dt);
    const want = face !== null ? face : u.v > 3 ? Math.atan2(u.vx, u.vz) : u.yaw, py = u.yaw; u.yaw = turnTo(u.yaw, want, S.turn * dt);
    const f = (u.vx * Math.sin(u.yaw) + u.vz * Math.cos(u.yaw)) / S.spd, sd = (u.vx * Math.cos(u.yaw) - u.vz * Math.sin(u.yaw)) / S.spd; u.pit = lerp(u.pit, u.T === 'drone' ? 0 : f * .3, Math.min(1, dt * 3)); u.rol = lerp(u.rol, clamp((u.T === 'drone' ? 0 : -sd * .35) - angd(py, u.yaw) / dt * .22, -.6, .6), Math.min(1, dt * 3));
  },

  /* ---------- aeroplanes ---------- */
  homes(f) { const o = []; for (const b of this.F[f].blds) if (b.pads && b.prog >= 1) o.push(b); for (const s of this.sect) if (s.own === f && s.s.run) o.push(this.airport(s)); return o; },
  airport(s) { if (!s.air) { const r = s.s.run; s.air = { sec: s.id, x: r.x, z: r.z, y: s.s.h, yaw: r.rot - Math.PI / 2, pads: [null, null, null, null], dead: false, isB: true, R: 50 }; } return s.air; },
  freePad(f, pref) { const L = this.homes(f); if (pref && L.includes(pref)) { L.splice(L.indexOf(pref), 1); L.unshift(pref); } for (const h of L) for (let i = 0; i < h.pads.length; i++) if (!h.pads[i] || h.pads[i].dead) return [h, i]; return null; },
  padsFree(f) { let n = 0; for (const h of this.homes(f)) for (const p of h.pads) if (!p || p.dead) n++; return n; },
  settle(u, h, i) { if (u.home && u.home.pads && u.home.pads[u.pad] === u) u.home.pads[u.pad] = null; u.home = h; u.pad = i; if (h) h.pads[i] = u; },
  park(u, h, i) { this.settle(u, h, i); const p = L2W(h, ...padAt(h, i)); u.x = u.px = p[0]; u.z = u.pz = p[1]; u.y = u.py = h.y + .1; u.yaw = u.pyaw = h.yaw; u.v = 0; u.st = 'park'; u.stT = 0; u.pit = 0; u.rol = 0; this.reload(u); u.fuel = 85; },
  reload(u) { for (const g of u.W) g.ammo = g.w.ammo || 0; },
  armed(u) { return !u.W[0].w.ammo || u.W[0].ammo > 0; },
  homeOk(u) { const h = u.home; return h && !h.dead && (h.sec === undefined || this.sect[h.sec].own === u.f); },
  wake(u) { if (u.S.mv !== 4) return; if (u.st === 'park' && u.o.k !== 'idle' && u.o.k !== 'hold' && u.stT <= 0 && this.armed(u)) { u.st = 'roll'; u.stT = 0; u.fuel = 85; this.ev.push({ e: 'takeoff', u }); } },
  jetThink(u) {
    const o = u.o, now = this.t;
    if (u.st === 'park') {
      if (!this.homeOk(u)) { this.kill(u, u.hitBy); return; } if (u.stT > 0) return;
      if (o.k === 'attack' && (!this.valid(o.t, u.f) || !this.canHit(u, o.t))) { this.done(u); return; } if (o.k !== 'idle' && o.k !== 'hold') { this.wake(u); return; }
      if (u.stance < 2 && u.T === 'fighter' && !u.q.length) { const h = u.home, n = this.near(h.x, h.z, 1700, this.Q3); let b = null, bd = 1e9; for (let i = 0; i < n; i++) { const e = this.Q3[i]; if (e.S.mv > 2 && e.st !== 'park' && this.hos(u.f, e.f) && now - e.seen[u.f] < 1.6) { const d = hyp(e.x - h.x, e.z - h.z); if (d < bd) { bd = d; b = e; } } } if (b) { u.o = { k: 'attack', t: b, auto: 1 }; this.wake(u); } }
      if (u.f === this.opt.human && u.T === 'strike' && u.stance < 2 && u.o.k === 'idle' && !u.q.length) this.sortie(u, u.home.x, u.home.z, 2800);
      return;
    }
    if (u.st !== 'air') return;
    if (o.k === 'attack' && (!this.valid(o.t, u.f) || !this.canHit(u, o.t))) { u.jt = null; this.done(u); }
    if (u.o.k === 'move' && hyp(u.x - u.o.x, u.z - u.o.z) < 160 && u.q.length) this.done(u);
    let t = u.o.k === 'attack' ? u.o.t : null; if (!t && u.o.k !== 'move' && u.o.k !== 'idle' && u.o.k !== 'hold') { t = u.jt && this.valid(u.jt, u.f) && this.canHit(u, u.jt) ? u.jt : null; if (!t) t = this.jetPrey(u); }
    u.jt = t; if ((u.o.k === 'attack' || t) && !this.armed(u) || u.fuel <= 0 || u.o.k === 'idle' || u.o.k === 'hold' || u.o.k === 'retreat' || u.hp < u.max * .28) this.rtb(u);
  },
  /** aircraft of the player that stand idle fly out to help whoever is under fire */
  sortie(u, x, z, R) {
    if (this.trOn || (u.soT || 0) > this.t) return; u.soT = this.t + 3 + Math.random() * 3; let b = null, bs = 0; const look = e => { const t = e.hitBy; if (!t || t.dead || t.inn || !t.S || this.t - e.hitT > 8 || !this.hos(u.f, t.f) || !this.canHit(u, t) || t.S.mv > 2) return; const d = hyp(t.x - x, t.z - z); if (d > R) return; const s = (t.S.cost || 1500) * (e.isB ? 2 : 1) / (300 + d); if (s > bs) { bs = s; b = t; } };
    for (const e of this.units) if (e.f === u.f && !e.dead) look(e); for (const e of this.F[u.f].blds) look(e); if (!b) return;
    if (u.S.mv === 4) { u.o = { k: 'attack', t: b, x: b.x, z: b.z, auto: 1 }; this.wake(u); } else { const hx = u.hx, hz = u.hz; this.start(u, { k: 'amove', x: b.x, z: b.z }); u.gx = b.x; u.gz = b.z; u.q.push({ k: 'move', x: hx, z: hz, t: null }); }
  },
  jetPrey(u) { const a = u.W[0].w.air === 2, n = this.near(u.x, u.z, 420, this.Q3); let b = null, bs = 0; for (let i = 0; i < n; i++) { const e = this.Q3[i]; if (!this.hos(u.f, e.f) || e.f === 10 && a || this.t - e.seen[u.f] > 1.8 || !this.canHit(u, e)) continue; const s = e.S.cost / (120 + hyp(e.x - u.x, e.z - u.z)); if (s > bs) { bs = s; b = e; } } if (!a) { const m = this.nearB(u.x, u.z, 380, this.Q2); for (let i = 0; i < m; i++) { const e = this.Q2[i]; if (!this.hos(u.f, e.f) || !(e.known >> u.f & 1)) continue; const s = (e.S.def ? 1400 : 1000) / (140 + hyp(e.x - u.x, e.z - u.z)); if (s > bs) { bs = s; b = e; } } } return b; },
  rtb(u) {
    if (u.st !== 'air') return; if (!this.homeOk(u)) { const h = this.freePad(u.f); if (h) this.settle(u, h[0], h[1]); else { u.home = null; const q = this.F[u.f].hq; u.o = { k: 'move', x: q ? q.x : u.x, z: q ? q.z : u.z }; u.fuel = 9; return; } } u.back = u.o.k === 'attack' || u.o.k === 'amove' || u.o.k === 'patrol' ? u.o : null; u.st = 'home';
  },
  jet(u, dt) {
    const S = u.S, h = u.home; u.stT -= dt; if (u.st === 'air' || u.st === 'home') u.fuel -= dt;
    if (u.st === 'park') { if (u.stT > 0 || u.hp < u.max) { u.hp = Math.min(u.max, u.hp + u.max * .05 * dt); if (u.stT <= 0) { this.reload(u); u.fuel = 85; } } u.v = 0; return; }
    if (u.st === 'roll') {
      // taxi out, then race down the runway
      if (!h) { u.st = 'air'; return; } const T = -u.stT, p = L2W(h, ...padAt(h, u.pad)), q = L2W(h, -43, RW), e = L2W(h, 60, RW), dir = Math.atan2(e[0] - q[0], e[1] - q[1]);
      if (T < 2.4) { const k = T / 2.4, s = k * k * (3 - 2 * k), nx = lerp(p[0], q[0], s), nz = lerp(p[1], q[1], s); if (hyp(nx - u.x, nz - u.z) > .01) u.yaw = turnTo(u.yaw, Math.atan2(nx - u.x, nz - u.z), 3 * dt); u.x = nx; u.z = nz; u.y = h.y + .1; u.v = 8; }
      else { const s = T - 2.4; u.yaw = turnTo(u.yaw, dir, 5 * dt); u.v = Math.min(S.spd, 6 + s * 34); u.x += Math.sin(dir) * u.v * dt; u.z += Math.cos(dir) * u.v * dt; if (s > 1.5) { u.y += (s - 1.5) * 16 * dt; u.pit = -.2; } if (s > 3.1) { u.st = 'air'; u.stT = 0; u.vx = 0; } }
      return;
    }
    if (u.st === 'land') {
      const k = Math.min(1, -u.stT / u.lT), a = u.lp, q = L2W(h, -46, RW), e = L2W(h, 32, RW), dx = e[0] - q[0], dz = e[1] - q[1], l = hyp(dx, dz), D = u.lT * S.spd * .33;
      if (k < 1) { const c1 = [a[0] + Math.sin(a[3]) * D, a[2] + Math.cos(a[3]) * D], c2 = [q[0] - dx / l * D, q[1] - dz / l * D], m = 1 - k, B = (p0, p1, p2, p3) => m * m * m * p0 + 3 * m * m * k * p1 + 3 * m * k * k * p2 + k * k * k * p3, nx = B(a[0], c1[0], c2[0], q[0]), nz = B(a[2], c1[1], c2[1], q[1]), ny = Math.max(this.world.g(nx, nz) + (k > .93 ? 0 : 9), lerp(a[1], h.y + .1, k * k * (3 - 2 * k))); const yw = Math.atan2(nx - u.x, nz - u.z), r = angd(u.yaw, yw); u.rol = lerp(u.rol, clamp(-r / dt * .5, -1, 1), dt * 4); u.yaw = yw; u.pit = -.07; u.x = nx; u.z = nz; u.y = ny; u.v = S.spd * .6; }
      else { const s = -u.stT - u.lT, r = Math.min(1, s / 2.2), g = 1 - (1 - r) * (1 - r), p = L2W(h, ...padAt(h, u.pad)); u.rol = 0; u.pit = 0; if (r < 1) { u.x = lerp(q[0], e[0], g); u.z = lerp(q[1], e[1], g); u.y = h.y + .1; u.yaw = Math.atan2(dx, dz); u.v = 20 * (1 - r); } else { const j = Math.min(1, (s - 2.2) / 3), jj = j * j * (3 - 2 * j), nx = lerp(e[0], p[0], jj), nz = lerp(e[1], p[1], jj); u.yaw = turnTo(u.yaw, j < .8 ? Math.atan2(p[0] - e[0], p[1] - e[1]) : h.yaw, 3 * dt); u.x = nx; u.z = nz; u.y = h.y + .1; u.v = 5; if (j >= 1) { u.st = 'park'; u.stT = 9; u.yaw = h.yaw; u.v = 0; u.y = h.y + .1; u.pit = u.rol = 0; const o = u.back; u.back = null; if (o && !o.auto && (o.k !== 'attack' || this.valid(o.t, u.f) || o.t && o.t.isB && !o.t.dead)) u.o = o; else u.o = { k: 'idle' }; } } }
      if (!this.homeOk(u)) { u.st = 'air'; u.y = Math.max(u.y, this.world.g(u.x, u.z) + 10); this.rtb(u); } return;
    }
    // in the air
    const t = u.st === 'air' ? u.jt : null; let gx, gz, orbit = 0;
    if (u.st === 'home') { if (!this.homeOk(u)) { u.st = 'air'; this.rtb(u); gx = u.x; gz = u.z; } else { gx = h.x; gz = h.z; const d = hyp(gx - u.x, gz - u.z); if (d < 520) { const q = L2W(h, -46, RW); u.lp = [u.x, u.y, u.z, u.yaw]; u.lT = Math.max(3.2, hyp(q[0] - u.x, q[1] - u.z) * 1.35 / (S.spd * .72)); u.st = 'land'; u.stT = 0; return; } } }
    else if (t) { gx = t.x; gz = t.z; } else { gx = u.o.x === undefined ? u.x : u.o.x; gz = u.o.z === undefined ? u.z : u.o.z; orbit = 1; }
    let want = Math.atan2(gx - u.x, gz - u.z); const d = hyp(gx - u.x, gz - u.z);
    if (orbit && d < 230) want += Math.PI / 2 * clamp((230 - d) / 110, 0, 1.15);
    const fly = t && t.S.mv > 2;
    if (t && !fly) { if (u.egr > 0) { u.egr -= dt; want = u.yaw; } else if (d < 62) u.egr = 2.6 + (u.id % 5) * .25; }
    const da = angd(u.yaw, want), r = clamp(da * 2.2, -S.turn, S.turn); u.yaw += r * dt; u.rol = lerp(u.rol, clamp(-r * 1.15, -1.25, 1.25), Math.min(1, dt * 4)); u.v = toward(u.v, S.spd, 26 * dt); u.x += Math.sin(u.yaw) * u.v * dt; u.z += Math.cos(u.yaw) * u.v * dt;
    u.x = clamp(u.x, -300, WS + 300); u.z = clamp(u.z, -300, WS + 300);
    const g = this.world.g(clamp(u.x, 0, WS), clamp(u.z, 0, WS)), a = this.world.g(clamp(u.x + Math.sin(u.yaw) * 190, 0, WS), clamp(u.z + Math.cos(u.yaw) * 190, 0, WS)), ty = Math.max(g, a, 0) + (fly && d < 260 ? clamp(t.y - g, 28, 90) : t && !fly && d < 330 ? S.alt * .72 : S.alt), dy = clamp(ty - u.y, -26 * dt, 34 * dt); u.y += dy; u.pit = lerp(u.pit, clamp(-dy / dt / 90, -.35, .35), Math.min(1, dt * 3));
    // weapons only bear when the nose does
    for (const q of u.W) { if (q.left > 0) continue; q.tgt = null; if (!t || !this.usable(q.w, t) || q.w.ammo && q.ammo <= 0) continue; const w = q.w, ang = Math.abs(da), lim = w.k === 'bomb' ? .4 : w.k === 'gun' ? .2 : fly ? .95 : .5; if (d < w.rng && ang < lim && (w.k !== 'bomb' || d < u.v * 1.5 + 14)) q.tgt = t; }
  },

  /* ---------- the player at the controls ---------- */
  manual(u, dt) {
    const m = u.man, S = u.S, now = this.t; u.th -= dt; if (u.th <= 0) { u.th = .4; this.scan(u); u.wood = S.mv < 2 && this.world.flag[this.world.cell(u.x, u.z)] & 16 ? 1 : 0; }
    const a = Math.atan2(m.ax - u.x, m.az - u.z);
    if (S.mv === 3) { const c = Math.cos(m.yaw), s = Math.sin(m.yaw), sp = S.spd * 1.1; this.hover(u, (m.mx * c + m.my * s) * sp, (-m.mx * s + m.my * c) * sp, a, dt, clamp(m.alt || S.alt, 8, 70)); }
    else if (S.mv === 0) { if (u.garr) { if (hyp(m.mx, m.my) > .3) this.leave(u); } else { const c = Math.cos(m.yaw), s = Math.sin(m.yaw), l = Math.max(1, hyp(m.mx, m.my)), sp = S.spd * 1.25, fx = (m.mx * c + m.my * s) / l * sp, fz = (-m.mx * s + m.my * c) / l * sp; u.v = toward(u.v, hyp(fx, fz), 24 * dt); u.yaw = turnTo(u.yaw, u.v > 1 && !m.fire ? Math.atan2(fx, fz) : a, 8 * dt); this.shove(u, fx, fz, dt, u.v > .5); } }
    else { const b = u.v < -.5 ? -1 : 1, fl = this.world.flag[this.world.cell(u.x, u.z)]; u.yaw += m.mx * S.turn * dt * b * (S.arm === 'heavy' ? 1.1 : clamp(Math.abs(u.v) / 4, .3, 1)) * -1; const sp = S.spd * 1.15 * (fl & 8 ? 1.18 : fl & 16 && S.mv === 1 ? .55 : 1) * (u.tBlitz > now ? 1.45 : 1); u.v = toward(u.v, m.my * (m.my < 0 ? .55 : 1) * sp, S.acc * 1.3 * dt * (m.my === 0 ? 1.6 : 1)); this.shove(u, Math.sin(u.yaw) * u.v, Math.cos(u.yaw) * u.v, dt, Math.abs(u.v) > .3); }
    const W = u.W; if (!W.length) return; const tr = (S.arm === 'heavy' ? 2 : 3.2) * dt; u.tur = W[0].w.tur || S.mv === 2 ? turnTo(u.tur, a, tr) : u.yaw; const al = W[0].w.tur ? Math.abs(angd(u.tur, a)) < .1 : 1;
    for (let i = 0; i < W.length; i++) {
      const g = W[i], w = g.w; g.cd -= dt; const mine = i === 0 || S.mv === 3 && i < 2 || w.k === 'gun' && i === 1; let t = mine ? m.tgt : g.tgt; if (t && (t.dead || !this.usable(w, t))) t = null;
      if (g.left > 0) { g.sd -= dt; if (g.sd <= 0) { g.sd += w.sd; g.left--; if (t || mine) this.shoot(u, g, t, t ? null : { x: m.ax, z: m.az }); } continue; }
      if (g.cd > 0) continue; if (mine) { if (!m.fire || !al) continue; const d = hyp(m.ax - u.x, m.az - u.z); if (w.air === 2 && !t || w.only && !t || d < w.min) continue; if (d > w.rng * 1.3 && !t) { const k = w.rng * 1.25 / d; m.ax = u.x + (m.ax - u.x) * k; m.az = u.z + (m.az - u.z) * k; } if (t && d > w.rng * 1.35) continue; } else if (!t || hyp(t.x - u.x, t.z - u.z) > w.rng) continue;
      g.cd = w.cd * .82; g.left = w.n - 1; g.sd = w.sd; this.shoot(u, g, t, t ? null : { x: m.ax, z: m.az });
    }
  },
};
