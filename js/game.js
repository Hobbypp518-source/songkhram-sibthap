// One running war: owns the simulation, the picture, the camera and the main loop.
import { loadTex } from './tex.js';
import * as THREE from 'three';
import { Sim, DT } from './sim.js';
import { World, WS } from './map.js';
import { Gfx, U, detailTexture } from './gfx.js';
import { Terrain } from './terrain.js';
import { Town } from './town.js';
import { Fx } from './fx.js';
import { Glow } from './glow.js';
import { View } from './view.js';
import { Batch, unitMats } from './batch.js';
import { unitGeo, miscGeo } from './models.js';
import { nation, NF, NATIONS } from './data.js';
import { clamp, lerp, smooth, hyp, angd, TAU } from './util.js';

const wait = () => new Promise(r => { let d = 0; const f = () => { if (!d) { d = 1; r(); } }; requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 80); });

export class Game {
  constructor(canvas, opt) { this.canvas = canvas; this.opt = opt; this.speed = 1; this.paused = false; this.acc = 0; this.last = 0; this.cam = { x: WS / 2, z: WS / 2, d: 92, yaw: 0, tx: WS / 2, tz: WS / 2, td: 92, tyaw: 0, tilt: 0, ttilt: 0 }; this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.flyers = []; this.hooks = []; this.dead = false; this.cine = null; this.drive = null; this.pt = { cpu: 0, sim: 0 }; }

  /** build everything, reporting progress */
  async load(say) {
    const o = this.opt, w = new World(o.seed || 7); let n = 0; say('สำรวจภูมิประเทศ', .02); await wait(); for (const [t, k] of w.build()) { say(t, k * .5); await wait(); }
    say('เคลื่อนพลเข้าที่ตั้ง', .55); await wait(); this.sim = o.save ? new Sim({ ...o.save.opt, world: w, blank: true }).restore(o.save) : new Sim({ ...o, world: w });
    this.h = this.sim.opt.human; say('ติดตั้งระบบภาพ', .62); await wait(); if (!this.gfx) this.gfx = new Gfx(this.canvas, o.quality); const g = this.gfx, q = g.q; if (!U.tD.value) U.tD.value = detailTexture(q.tree < .6 ? 256 : 512);
    await loadTex(g, k => say('เตรียมพื้นผิวสนามรบ', .62 + k * .08)); say('ปูพื้นโลก', .7); await wait(); this.ter = new Terrain(g, w, q); for (const b of this.sim.blds) { const c = b.cells, N = 768; this.ter.touch([c[0] % N - 2, (c[0] / N | 0) - 2, c[c.length - 1] % N + 3, (c[c.length - 1] / N | 0) + 3], true); } for (const t of [this.ter.tN, this.ter.tM, this.ter.tS]) t.clearUpdateRanges(); say('ลงเมืองและป้อมปราการ', .84); await wait(); this.town = new Town(g, this.sim, q); this.fx = new Fx(g, this.sim, q); this.fx.glow = this.town.glow = new Glow(g, this.ter.tM); this.view = new View(g, this.sim, this.ter, this.town, this.fx, q); say('ตรวจความพร้อมรบ', .92); await wait();
    g.day = o.day === undefined ? 9 : o.day; this.dayRun = o.dayRun !== 0; this.nextW = 200 + Math.random() * 200; g.weather = 'clear'; this.sim.ev.length = 0; const b = this.h >= 0 ? this.sim.F[this.h].hq || w.bases[this.h] : { x: WS / 2, z: WS / 2 }; const c = this.cam; c.x = c.tx = b.x; c.z = c.tz = b.z; if (this.h >= 0 && w.bases[this.h]) c.yaw = c.tyaw = w.bases[this.h].yaw + Math.PI; g.sunYaw = c.yaw; this.look(0); this.draw(0, .016); say('พร้อมรบ', 1); await wait();
  }

  /* ---------- camera ---------- */
  look(dt) {
    const c = this.cam, g = this.gfx, cm = g.cam, w = this.sim.world; if (this.drive) { this.driveCam(dt); return; }
    const k = dt ? 1 - Math.exp(-dt * 11) : 1; c.tx = clamp(c.tx, 0, WS); c.tz = clamp(c.tz, 0, WS); c.td = clamp(c.td, 34, 7800); c.x = lerp(c.x, c.tx, k); c.z = lerp(c.z, c.tz, k); c.d = Math.exp(lerp(Math.log(c.d), Math.log(c.td), k)); c.yaw += angd(c.yaw, c.tyaw) * k; c.tilt = lerp(c.tilt, c.ttilt, k);
    const L = Math.log(c.d), p = clamp(lerp(.72, 1.02, smooth(Math.log(50), Math.log(620), L)) + smooth(Math.log(700), Math.log(3600), L) * .5 + c.tilt, .12, 1.53), y = Math.max(0, w.h(c.x, c.z)); c.y = c.y === undefined ? y : lerp(c.y, y, dt ? 1 - Math.exp(-dt * 5) : 1); this.pitch = p; cm.fov = this.g43 || 42;
    let X = c.x + Math.sin(c.yaw) * Math.cos(p) * c.d, Y = c.y + Math.sin(p) * c.d, Z = c.z + Math.cos(c.yaw) * Math.cos(p) * c.d; const gy = Math.max(0, w.h(clamp(X, 0, WS), clamp(Z, 0, WS))) + 7; if (Y < gy) Y = gy; const s = this.fx ? this.fx.shake * clamp(140 / c.d, .1, 1.4) : 0, t = U.uTime.value * 31; cm.position.set(X + Math.sin(t) * s, Y + Math.sin(t * 1.3 + 1) * s, Z + Math.cos(t * .9) * s); cm.up.set(0, 1, 0); if (p > 1.5) cm.up.set(-Math.sin(c.yaw), 0, -Math.cos(c.yaw)); cm.near = clamp(c.d * .12, 1.2, 320); cm.far = Math.max(7000, c.d * 3.2 + 3500); cm.updateProjectionMatrix(); cm.lookAt(c.x, c.y, c.z); cm.updateMatrixWorld(); this.zoom = c.d; this.foc = c;
  }
  /** over the shoulder of one unit */
  driveCam(dt) {
    const u = this.drive, D = this.dc, cm = this.gfx.cam, w = this.sim.world, x = u.rx === undefined ? u.x : u.rx, z = u.rz === undefined ? u.z : u.rz, y = (u.ry === undefined ? u.y : u.ry), S = u.S, inf = S.cat === 'inf', B = inf ? 9.5 : S.mv === 3 ? 24 : S.mv === 2 ? 62 : 17, H = inf ? 3.3 : S.mv === 3 ? 5 : S.mv === 2 ? 19 : 5.4, zf = D.zoom ? .42 : 1; const cy = Math.cos(D.pit), sy = Math.sin(D.pit), fx = Math.sin(D.yaw), fz = Math.cos(D.yaw), side = inf ? 1.4 : S.mv === 2 ? 0 : 1.6; const tx = x - fx * B * cy * (D.zoom ? .7 : 1) - fz * side, ty = y + H - sy * B, tz = z - fz * B * cy * (D.zoom ? .7 : 1) + fx * side; const k = dt ? 1 - Math.exp(-dt * 16) : 1; D.x = lerp(D.x === undefined ? tx : D.x, tx, k); D.y = lerp(D.y === undefined ? ty : D.y, ty, k); D.z = lerp(D.z === undefined ? tz : D.z, tz, k); const gy = Math.max(0, w.h(clamp(D.x, 0, WS), clamp(D.z, 0, WS))) + 1.3, s = this.fx.shake * .5, t = U.uTime.value * 31; cm.position.set(D.x + Math.sin(t) * s, Math.max(gy, D.y) + Math.sin(t * 1.3) * s, D.z + Math.cos(t) * s); D.f = lerp(D.f || 58, 58 * zf, dt ? 1 - Math.exp(-dt * 12) : 1); cm.fov = D.f; cm.up.set(0, 1, 0); cm.near = .6; cm.far = 7000; cm.updateProjectionMatrix(); cm.lookAt(cm.position.x + fx * cy, cm.position.y + sy, cm.position.z + fz * cy); cm.updateMatrixWorld(); this.zoom = 90; this.foc = { x, z, y, d: 90 }; const c = this.cam; c.x = c.tx = x; c.z = c.tz = z;
    // what the crosshair points at
    const m = u.man; if (!m) return; const o = cm.position, d = [fx * cy, sy, fz * cy]; let bt = null, bd = 1e9; const range = u.rmax * 1.4 + 60; for (const e of this.view.vis) { if (e === u || e.dead || !this.sim.hos(u.f, e.f)) continue; const vx = e.rx - o.x, vy = e.ry + (e.S.cat === 'inf' ? 1.4 : e.S.mv > 2 ? 2 : 1.8) - o.y, vz = e.rz - o.z, q = vx * d[0] + vy * d[1] + vz * d[2]; if (q < 6 || q > range + 40) continue; const px = vx - d[0] * q, py = vy - d[1] * q, pz = vz - d[2] * q, l = Math.hypot(px, py, pz), rr = e.r * .9 + 1 + q * (this.touch ? .03 : .012); if (l < rr && q < bd) { bd = q; bt = e; } }
    if (!bt) for (const e of this.sim.blds) { if (e.dead || !this.sim.hos(u.f, e.f) || !this.view.known(e)) continue; const vx = e.x - o.x, vy = e.y + 4 - o.y, vz = e.z - o.z, q = vx * d[0] + vy * d[1] + vz * d[2]; if (q < 6 || q > range + 60) continue; const l = Math.hypot(vx - d[0] * q, vy - d[1] * q, vz - d[2] * q); if (l < e.r && q < bd) { bd = q; bt = e; } } m.tgt = bt; m.yaw = D.yaw; if (bt) { m.ax = bt.x; m.az = bt.z; m.ay = (bt.ry || bt.y) + 2; } else { const p = this.ray(o, d, range); m.ax = p[0]; m.az = p[2]; m.ay = p[1]; }
  }
  /** march a ray to the ground */
  ray(o, d, max = 9000) { const w = this.sim.world; let t = 0, s = 2; for (let i = 0; i < 400 && t < max; i++) { const x = o.x + d[0] * t, y = o.y + d[1] * t, z = o.z + d[2] * t, h = Math.max(0, w.h(clamp(x, 0, WS), clamp(z, 0, WS))); const g = y - h; if (g < .05) { let a = Math.max(0, t - s), b = t; for (let k = 0; k < 14; k++) { const m = (a + b) / 2, X = o.x + d[0] * m, Z = o.z + d[2] * m; if (o.y + d[1] * m < Math.max(0, w.h(clamp(X, 0, WS), clamp(Z, 0, WS)))) b = m; else a = m; } return [o.x + d[0] * a, o.y + d[1] * a, o.z + d[2] * a]; } s = Math.max(.6, g * .55); t += s; } return [o.x + d[0] * max, o.y + d[1] * max, o.z + d[2] * max]; }
  /** ground point under a screen position */
  pick(px, py) { const c = this.gfx.cam, v = new THREE.Vector3(px / this.gfx.w * 2 - 1, 1 - py / this.gfx.h * 2, .5).unproject(c).sub(c.position).normalize(); return this.ray(c.position, [v.x, v.y, v.z], 14000); }
  screen(x, y, z) { const v = this._v || (this._v = new THREE.Vector3()); v.set(x, y, z).project(this.gfx.cam); return [(v.x + 1) / 2 * this.gfx.w, (1 - v.y) / 2 * this.gfx.h, v.z]; }

  /* ---------- the loop ---------- */
  start() { this.last = performance.now(); const f = n => { if (this.dead) return; this.raf = requestAnimationFrame(f); this.tick(n); }; this.raf = requestAnimationFrame(f); }
  stop() { this.dead = true; cancelAnimationFrame(this.raf); }
  tick(now) {
    const raw = Math.max(0, now - this.last); this.last = now; const dt = Math.min(.1, raw / 1000), t0 = performance.now(); if (document.hidden) return; const sp = this.paused ? 0 : this.speed, gdt = dt * sp; U.uTime.value += gdt || dt * .02;
    this.acc += gdt; let n = 0; while (this.acc >= DT && n < 10) { this.sim.step(); this.events(); this.acc -= DT; n++; } if (n >= 10) this.acc = 0; const t1 = performance.now();
    if (this.dayRun && gdt) { const g = this.gfx; g.day = (g.day + gdt * 24 / 1500) % 24; if (g.day > 19.6 && g.day < 20) g.day = 20; if (g.day > 22.6 || g.day < 5) g.day = 5; if ((this.nextW -= gdt) < 0) { this.nextW = 150 + Math.random() * 260; const p = this.sim.world.climate(this.cam.x, this.cam.z), r = Math.random(); g.weather = r < .55 ? 'clear' : r < .72 ? 'cloud' : p[0] > .4 ? 'snow' : p[1] > .5 ? 'dust' : 'rain'; } }
    for (const h of this.hooks) h(dt, gdt); if (this.cine) this.cineCam(dt); this.look(dt); this.draw(this.acc / DT, dt, gdt); const t2 = performance.now(); this.pt.sim = lerp(this.pt.sim, t1 - t0, .1); this.pt.cpu = lerp(this.pt.cpu, t2 - t0, .1); if (raw < 400) this.gfx.adapt(raw);
  }
  draw(al, dt, gdt = dt) {
    const g = this.gfx, z = this.zoom, c = g.cam, f = this.foc; U.uCam.value.copy(c.position); U.uDist.value = z; g.light(this.drive ? 160 : z); g.shOn = z < 1000; const s = this.drive ? 95 : clamp(z * .92, 60, 640), e = this.drive ? { x: f.x + Math.sin(this.dc.yaw) * 55, z: f.z + Math.cos(this.dc.yaw) * 55 } : { x: f.x - Math.sin(this.cam.yaw) * z * .16, z: f.z - Math.cos(this.cam.yaw) * z * .16 }; g.shadowFit(e.x, this.sim.world.h(clamp(e.x, 0, WS), clamp(e.z, 0, WS)), e.z, s); this.ter.update(c, z, this.drive ? { x: f.x + Math.sin(this.dc.yaw) * 52, z: f.z + Math.cos(this.dc.yaw) * 52 } : f); this.pm.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm); this.fly(gdt); this.view.plain = this.photo || !!this.cine; this.view.frame(al, gdt, c, z, this.fr); this.fx.update(gdt, f, z); g.render();
  }

  /* ---------- fly-bys of the support powers ---------- */
  fly(dt) {
    for (let i = this.flyers.length - 1; i >= 0; i--) { const e = this.flyers[i]; e.t += dt; const v = e.T === 'b2' ? 120 : e.T === 'trans' ? 46 : 150, s = (e.t - e.at) * v; if (s > 1500) { this.flyers.splice(i, 1); continue; } const y = Math.max(0, this.sim.world.h(clamp(e.x, 0, WS), clamp(e.z, 0, WS))) + (e.T === 'b2' ? 115 : e.T === 'trans' ? 62 : 78), m = e.n || 1; for (let k = 0; k < m; k++) { const o = (k - (m - 1) / 2) * 34, x = e.x + Math.sin(e.a) * (s - Math.abs(o) * .6) + Math.cos(e.a) * o, z = e.z + Math.cos(e.a) * (s - Math.abs(o) * .6) - Math.sin(e.a) * o; if (e.T === 'b2') this.fx.mis('b2').yaw(x, y, z, 1, e.a, e.f, 0, 999, 1); else { const n = nation(e.f).id, B = this.view.geo(e.T, n, false); B.yaw(x, y, z, B.meta.s * 1.1, e.a, e.f, 0, 999, 1, 0, 0, 0, U.uTime.value * 24); } } }
  }
  events() {
    const ev = this.sim.ev, V = this.view, z = this.zoom, f = this.foc || this.cam, S = this.snd; for (const e of ev) {
      switch (e.e) {
        case 'fire': V.fire(e, z, f); break; case 'hit': V.hit(e, z, f); break; case 'die': V.die(e, z, f); break; case 'bdie': V.bdie(e.b, z, f); break; case 'raze': V.raze(e.b); break;
        case 'ground': this.ter.touch(e.b, true); break; case 'tree': if (this.ter.fell(e.k) && e.x !== undefined && z < 500 && V.seen(e.x, e.z)) for (let i = 0; i < 6; i++) this.fx.p(4, e.x + (Math.random() - .5) * 5, this.sim.world.h(e.x, e.z) + 2 + Math.random() * 3, e.z + (Math.random() - .5) * 5, (Math.random() - .5) * 8, 3, (Math.random() - .5) * 8, 1.2, .5, .3, .4, -14, .08, .13, .04, .9); break;
        case 'weld': if (z < 400 && V.seen(e.x, e.z)) { this.fx.spark(e.x, e.y, e.z, 3, 5, .05, [6, 6, 9]); this.fx.flash(e.x, e.y, e.z, 1.2, .6, .06, [4, 6, 9]); } break; case 'icept': V.icept(e, z); break; case 'aps': if (V.shown(e.u)) { const a = Math.atan2(e.x - e.u.x, e.z - e.u.z); this.fx.boom(e.u.x + Math.sin(a) * 9, e.u.y + 3, e.u.z + Math.cos(a) * 9, 1, { air: 1 }); } break;
        case 'fly': this.flyers.push({ ...e, t: 0, at: e.t }); break; case 'nukeup': for (let i = 0; i < 26; i++) this.fx.later(i * .08, () => this.fx.p(0, e.b.x, e.b.y + 4 + i, e.b.z, (Math.random() - .5) * 14, 2, (Math.random() - .5) * 14, 7, 5, 22, .6, 0, .6, .58, .55, .7)); break; case 'emp': this.fx.flash(e.x, this.sim.world.h(e.x, e.z) + 6, e.z, 90, 1.4, .5, [1.5, 4, 9]); this.fx.mark(3, e.x, e.z, e.r, .9); for (let i = 0; i < 60; i++) { const a = Math.random() * TAU, q = Math.sqrt(Math.random()) * e.r; this.fx.later(Math.random() * 1.2, () => this.fx.spark(e.x + Math.sin(a) * q, this.sim.world.h(e.x, e.z) + 2, e.z + Math.cos(a) * q, 3, 8, .1, [2, 5, 10])); } break;
        case 'born': if (z < 700) this.view.info.set(e.u, 1); break; case 'sell': V.bdie(e.b, z, f); break;
      }
      if (this.onEvent) this.onEvent(e);
    } ev.length = 0;
  }
  /** wandering camera that looks for the hottest fight */
  cineCam(dt) {
    const c = this.cam, C = this.cine; C.t -= dt; if (C.t < 0) { C.t = 13 + Math.random() * 7; const I = this.sim.units; let b = null, bs = -1; for (let k = 0; k < 90; k++) { const u = I[Math.random() * I.length | 0]; if (!u || u.dead || u.S.mv === 4) continue; const hot = this.sim.t - u.fireT < 3 ? 3 : 0, n = this.sim.near(u.x, u.z, 110, this._q || (this._q = [])); let a = 0; for (let i = 0; i < n; i++) a += this.sim.t - this._q[i].fireT < 3 ? 1.6 : .1; const s = hot + a + (u.S.arm === 'heavy' ? 1.5 : 0) + Math.random(); if (s > bs) { bs = s; b = u; } } if (b) { C.u = b; const far = hyp(b.x - c.x, b.z - c.z) > 420; c.tx = b.x; c.tz = b.z; if (far) { c.x = b.x; c.z = b.z; c.y = undefined; } c.td = 70 + Math.random() * 110; if (far) c.d = c.td * 1.3; C.w = (Math.random() < .5 ? -1 : 1) * (.03 + Math.random() * .04); c.tyaw = c.yaw = Math.random() * TAU; c.ttilt = -.2 - Math.random() * .2; } }
    if (C.u && !C.u.dead) { c.tx = lerp(c.tx, C.u.x, dt * .8); c.tz = lerp(c.tz, C.u.z, dt * .8); } c.tyaw += (C.w || 0) * dt;
  }

  /* ---------- small pictures for the build menu ---------- */
  thumbs(list, size = 128) {
    // draws models one by one into a strip and returns a canvas per entry
    const g = this.gfx, out = {}, rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 }), sc = new THREE.Scene(), cm = new THREE.PerspectiveCamera(26, 1, .5, 900), buf = new Uint8Array(size * size * 4), keep = { f: U.uFow.value, h: U.uHaze.value, s: U.uShI.value.z, w: U.uWet.value, n: U.uNight.value, c: U.uCam.value.clone(), a: U.uSun.value.clone(), b: U.uSunC.value.clone(), d: U.uSkyC.value.clone(), e: U.uGndC.value.clone() }; sc.matrixWorldAutoUpdate = false; U.uFow.value = 0; U.uHaze.value = 0; U.uShI.value.z = 0; U.uWet.value = 0; U.uNight.value = 0; U.uSun.value.set(.45, .72, .53).normalize(); U.uSunC.value.set(3.1, 2.9, 2.5); U.uSkyC.value.set(.62, .7, .86); U.uGndC.value.set(.3, .28, .25); const mat = this.tmat || (this.tmat = (() => { const m = unitMats(g)[0].clone(); m.uniforms = unitMats(g)[0].uniforms; m.defines = { DIRECT: 1 }; m.needsUpdate = true; return m; })());
    for (const [key, make, f] of list) { const m = make(), b = new Batch({ scene: sc, shade: sc }, m.geo, 1, false, [mat, null]); b.yaw(0, 0, 0, 1, 0, f, 0, 999, .5, 0, m.el ? m.el * .8 : .06, 0, .5); b.end(); m.geo.computeBoundingSphere(); const s = m.geo.boundingSphere, man = m.s === 1.32; if (man) { s.center.set(0, key === 'mortar' ? .85 : 1.22, .12); s.radius = key === 'mortar' ? .98 : .66; } const r = Math.min(s.radius, key === 'heli' || key === 'trans' ? s.radius * .74 : s.radius), D = r / Math.sin(.227) * (key[0] === 'b' ? .92 : .86), a = m.jet ? .75 : .62, p = m.jet || key === 'drone' ? .62 : key.startsWith('b.') ? .56 : .34; cm.position.set(s.center.x + Math.sin(a) * Math.cos(p) * D, s.center.y + Math.sin(p) * D, s.center.z + Math.cos(a) * Math.cos(p) * D); cm.lookAt(s.center); cm.updateMatrixWorld(); cm.near = D * .2; cm.far = D * 3; cm.updateProjectionMatrix(); U.uCam.value.copy(cm.position); g.r.setRenderTarget(rt); g.r.setClearColor(0, 0); g.r.clear(); g.r.render(sc, cm); g.r.readRenderTargetPixels(rt, 0, 0, size, size, buf); const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), im = x.createImageData(size, size); for (let j = 0; j < size; j++) im.data.set(buf.subarray((size - 1 - j) * size * 4, (size - j) * size * 4), j * size * 4); x.putImageData(im, 0, 0); out[key] = c; sc.remove(b.m); m.geo.dispose(); }
    g.r.setRenderTarget(null); g.r.setClearColor(0, 1); rt.dispose(); U.uFow.value = keep.f; U.uHaze.value = keep.h; U.uShI.value.z = keep.s; U.uWet.value = keep.w; U.uNight.value = keep.n; U.uCam.value.copy(keep.c); U.uSun.value.copy(keep.a); U.uSunC.value.copy(keep.b); U.uSkyC.value.copy(keep.d); U.uGndC.value.copy(keep.e); return out;
  }
}
