// plays a war between ten computer commanders and prints what happens
import { Sim, DT } from '../js/sim.js'; import { NATIONS, NF } from '../js/data.js';
const arg = Object.fromEntries(process.argv.slice(2).map(a => a.split('='))), mins = +(arg.min || 10), seed = +(arg.seed || 7);
const s = new Sim({ seed, human: -1, mode: arg.mode || 'watch', diff: +(arg.diff || 1), pop: +(arg.pop || 1) });
let T0 = performance.now(), worst = 0, slow = 0; const every = +(arg.every || 2), log = [];
for (let i = 0; i < mins * 60 / DT; i++) {
  const a = performance.now(); s.step(); const d = performance.now() - a; if (d > worst) worst = d; if (d > 12) slow++;
  for (const e of s.ev) if (e.e === 'fall') log.push((s.t / 60).toFixed(1) + 'm ' + NATIONS[e.f].n + ' falls to ' + (e.by >= 0 ? (NATIONS[e.by] || { n: 'militia' }).n : '-')); else if (e.e === 'say' && arg.say) console.log((s.t / 60).toFixed(1), e.k, e.text); s.ev.length = 0; if (s.over) { console.log('OVER', s.over, (s.t / 60).toFixed(1)); break; }
  if (i && i % Math.round(every * 60 / DT) === 0) {
    const ms = (performance.now() - T0) / (every * 60 / DT); T0 = performance.now(); console.log(`--- ${(s.t / 60).toFixed(0)} min  units ${s.units.length} blds ${s.blds.length} proj ${s.proj.length}  tick ${ms.toFixed(2)} ms worst ${worst.toFixed(1)} slow ${slow} nav q${s.nav.q.length} n${s.nav.stat.n} fail ${s.nav.stat.fail}`); worst = 0; slow = 0;
    if (!arg.q) for (const F of s.F.slice(0, NF)) if (F.alive) console.log(`${F.D.id} $${F.money | 0} oil ${F.oil | 0} +${F.inc.toFixed(0)} pop ${F.pop}/${F.popMax} T${F.tier} pw ${F.make}/${F.use} sect ${F.sectN} cp ${F.cp.toFixed(1)} val ${F.stat.val | 0} k ${F.stat.kill}/${F.stat.loss} b${F.blds.length} bk ${F.stat.bk} | ${Object.entries(F.n).filter(e => e[1]).map(e => e.join('')).join(' ')} | ${Object.entries(F.bn).filter(e => e[1]).map(e => e.join('')).join(' ')}`);
  }
}
console.log(log.join('\n')); globalThis.s = s;
