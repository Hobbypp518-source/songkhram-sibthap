// Step-by-step orders from headquarters, and timed side missions.
import { nation, NF, SECT, MILITIA } from './data.js';
import { hyp, mmss, fmt } from './util.js';
import { esc } from './hud.js';

const has = (F, T) => F.blds.some(b => b.T === T && b.prog >= 1), count = (F, T) => F.n[T] || 0;
export class Goals {
  constructor(G, hud) {
    this.G = G; this.hud = hud; this.s = G.sim; this.F = hud.F; this.i = 0; this.side = null; this.next = 150; const s = this.s, F = this.F, hq = F.hq || F.base; const near = f => s.sect.filter(f).sort((a, b) => hyp(a.x - hq.x, a.z - hq.z) - hyp(b.x - hq.x, b.z - hq.z))[0]; const first = near(q => !q.s.isle && (q.own < 0 || q.own === F.i)), oil = near(q => q.type === 'oil' && !q.s.isle);
    this.L = [
      { n: `ยึด${first.n}`, d: 'เลือกทหารแล้วสั่งไปที่ธงบนวงแหวน ยืนในวงจนธงเปลี่ยนสี', ok: () => F.sectN > 0, at: first, r: 900 },
      { n: 'สร้างโรงงานยานเกราะ', d: 'เปิดแผงสร้าง แตะรูปโรงงาน แล้ววางใกล้กองบัญชาการ', ok: () => has(F, 'factory'), r: 800 },
      { n: 'ผลิตรถถังหลัก', d: 'แท็บยานเกราะ ผลิตจนมีรถถัง 4 คัน', ok: () => count(F, 'mbt') >= 4, pg: () => `${count(F, 'mbt')}/4`, r: 900 },
      { n: `ยึด${oil ? oil.n : 'แหล่งน้ำมัน'}`, d: 'รถถังและเครื่องบินต้องใช้น้ำมัน หรือสร้างโรงกลั่นน้ำมันในฐานแทนก็ได้', ok: () => has(F, 'refinery') || s.sect.some(q => q.own === F.i && q.type === 'oil'), at: oil, r: 700, oil: 200 },
      { n: 'สร้างสถานีเรดาร์', d: 'ปลดล็อกระดับ 2: ปืนใหญ่ เฮลิคอปเตอร์ และเครื่องบินขับไล่', ok: () => has(F, 'radar'), r: 900, cp: 2 },
      { n: 'ใช้พลังสนับสนุน 1 ครั้ง', d: 'แต้มบัญชาการได้จากการรบและการยึดพื้นที่', ok: () => Object.keys(F.cd).length > 0, r: 500, cp: 2 },
      { n: 'ครองพื้นที่ 5 แห่ง', d: 'ยิ่งครองมาก รายได้และกำลังพลยิ่งสูง', ok: () => F.sectN >= 5, pg: () => `${F.sectN}/5`, r: 1500 },
      { n: 'สร้างฐานบิน', d: 'ส่งเฮลิคอปเตอร์และเครื่องบินไอพ่นขึ้นครองฟ้า', ok: () => has(F, 'airfield'), r: 1200, oil: 250 },
      { n: 'สร้างศูนย์วิจัย', d: 'ปลดล็อกระดับ 3 และงานวิจัยของกองทัพ', ok: () => has(F, 'lab'), r: 1200, cp: 2 },
      { n: 'ยึดมหานครกลาง', d: 'พื้นที่ที่รวยที่สุดในทวีป ทุกชาติต้องการมัน', ok: () => s.sect.some(q => q.own === F.i && q.type === 'metro'), at: s.sect.find(q => q.type === 'metro'), r: 3000, cp: 3 },
      { n: 'ทำลายกองบัญชาการข้าศึก', d: 'ชาติที่เสียกองบัญชาการและไม่มีฐานหน้าจะพ่ายแพ้ทันที', ok: () => s.F.some(E => E.i < NF && !E.alive), r: 4000, cp: 4 },
      { n: 'ชนะสงคราม', d: s.opt.dom ? 'กำจัดศัตรูทุกชาติ หรือครองพื้นที่เกิน 60% ของทวีปนาน 3 นาที' : 'กำจัดศัตรูทุกชาติ', ok: () => false, pg: () => `${Math.round(F.fr.reduce((a, f) => a + s.F[f].sectV, 0) / (s.sectTot || 1) * 100)}%` },
    ]; while (this.i < this.L.length - 1 && this.L[this.i].ok()) this.i++;
    const g = hud.$('goals'); g.onclick = () => { if (hud.mob && !g.classList.contains('open')) { g.classList.add('open'); clearTimeout(this.ct); this.ct = setTimeout(() => g.classList.remove('open'), 7000); return; } g.classList.remove('open'); const q = this.side && this.side.at || this.L[this.i].at; if (q) G.input.goto(q.x, q.z); else if (this.i === 1 || this.i === 2 || this.i > 3) hud.sideOpen(true); }; this.key = '';
  }
  save() { return { i: this.i }; }
  pay(q) { const F = this.F; F.money += q.r || 0; F.oil += q.oil || 0; F.cp = Math.min(20, F.cp + (q.cp || 0)); return [q.r ? '$' + fmt(q.r) : '', q.oil ? `น้ำมัน ${q.oil}` : '', q.cp ? `แต้มบัญชาการ ${q.cp}` : ''].filter(Boolean).join(' + '); }
  draw() {
    const s = this.s, F = this.F, g = this.hud.$('goals'); if (s.over || !F.alive) { g.hidden = true; return; } const q = this.L[this.i]; if (q.ok()) { const t = this.pay(q); this.hud.toast(`สำเร็จ: ${q.n}${t ? ' ได้รับ ' + t : ''}`, 'good'); this.hud.ui('goal'); this.i = Math.min(this.L.length - 1, this.i + 1); } this.sides(); const S = this.side, k = this.i + (q.pg ? q.pg() : '') + (S ? S.n + (S.pg ? S.pg() : '') + mmss(S.end - s.t) : ''); if (k === this.key) return; this.key = k; const c = this.L[this.i]; g.hidden = false; g.innerHTML = `<b>${esc(c.n)} <span class="pg">${c.pg ? c.pg() : ''}</span></b><p>${esc(c.d)}</p>${S ? `<div class="g2"><b>${esc(S.n)} <span class="pg">${S.pg ? S.pg() : ''} ${mmss(S.end - s.t)}</span></b><p>รางวัล ${esc(S.w)}</p></div>` : ''}`;
  }
  /** short jobs with a clock */
  sides() {
    if (this.s.trOn) { this.side = null; this.next = this.s.peace + 40; return; } const s = this.s, F = this.F, S = this.side; if (S) { if (S.ok()) { this.pay(S); this.hud.toast(`ภารกิจสำเร็จ ได้รับ ${S.w}`, 'good'); this.hud.ui('goal'); this.side = null; this.next = s.t + 70 + Math.random() * 60; } else if (s.t > S.end || S.fail && S.fail()) { this.hud.toast('ภารกิจพิเศษล้มเหลว', 'bad'); this.side = null; this.next = s.t + 60 + Math.random() * 60; } return; } if (s.t < this.next || this.i < 2) return;
    const hq = F.hq || F.base, r = Math.random(), min = s.t / 60, foes = s.F.filter(E => E.i < NF && E.alive && s.hos(F.i, E.i)); let m = null; const targets = s.sect.filter(q => q.own !== F.i && !q.s.isle && (q.own < 0 || s.hos(F.i, q.own)) && hyp(q.x - hq.x, q.z - hq.z) < 2300);
    if (r < .45 && targets.length) { const q = targets[Math.random() * targets.length | 0]; m = { n: `ยึด${q.n}ให้ทันเวลา`, at: q, ok: () => q.own === F.i, end: s.t + 260, r: 1500 + min * 60, cp: 1 }; }
    else if (r < .8 && foes.length) { const near = foes.sort((a, b) => hyp(a.base.x - hq.x, a.base.z - hq.z) - hyp(b.base.x - hq.x, b.base.z - hq.z)).slice(0, 4), E = near[Math.random() * near.length | 0], k0 = F.stat.kill, n = 8 + min * .6 | 0; m = { n: `ทำลายข้าศึก ${n} หน่วย`, ok: () => F.stat.kill - k0 >= n, pg: () => `${Math.min(n, F.stat.kill - k0)}/${n}`, end: s.t + 240, r: 1200 + min * 70, cp: 2 }; }
    else { const own = s.sect.filter(q => q.own === F.i); if (own.length) { const q = own.sort((a, b) => b.hot - a.hot)[0], t0 = s.t; m = { n: `รักษา${q.n}ไว้ให้ได้`, at: q, ok: () => s.t - t0 > 118, fail: () => q.own !== F.i, end: s.t + 120, r: 1000 + min * 50, oil: 120 }; } }
    if (!m) { this.next = s.t + 30; return; } m.r = Math.round(m.r / 100) * 100; m.w = [`$${fmt(m.r)}`, m.oil ? `น้ำมัน ${m.oil}` : '', m.cp ? `แต้มบัญชาการ ${m.cp}` : ''].filter(Boolean).join(' + '); this.side = m; this.hud.toast('ภารกิจพิเศษ: ' + m.n, '', m.at); this.hud.ui('offer'); if (m.at) this.hud.ping(m.at.x, m.at.z, '#ffd24a');
  }
}
