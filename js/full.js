// Full screen: one switch for the menu, the war and the Enter key.
const d = document, R = d.documentElement, ask = R.requestFullscreen || R.webkitRequestFullscreen;
export const can = !!ask, isFull = () => !!(d.fullscreenElement || d.webkitFullscreenElement);
export async function toggle() { try { if (isFull()) await (d.exitFullscreen || d.webkitExitFullscreen).call(d); else await ask.call(R); return true; } catch (e) { return false; } }
const paint = () => { for (const b of d.querySelectorAll('.fsl')) b.textContent = isFull() ? 'ออกจากเต็มจอ' : 'เล่นเต็มจอ'; }; for (const e of ['fullscreenchange', 'webkitfullscreenchange']) d.addEventListener(e, paint); export { paint };
const m = d.getElementById('fsb'); if (m && can && !matchMedia('(pointer:coarse)').matches) { m.hidden = false; m.onclick = toggle; }
addEventListener('keydown', e => { if (can && e.code === 'Enter' && !e.repeat && !/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test((d.activeElement || {}).tagName || '')) { e.preventDefault(); toggle(); } });
