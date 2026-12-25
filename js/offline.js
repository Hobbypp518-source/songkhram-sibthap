// Keeps the whole game on the device and tells the player when that is complete.
const b = document.getElementById('off'), show = (t, k = '') => { b.hidden = false; b.className = 'off ' + k; b.textContent = t; };
if ('serviceWorker' in navigator && self === top && isSecureContext && /(^|\.)github\.io$|^localhost$/.test(location.hostname)) (async () => {
  const S = navigator.serviceWorker; let reg, last = 0, state = '';
  const ask = m => { const w = reg && (reg.active || reg.waiting || reg.installing); if (w) w.postMessage(m); };
  S.addEventListener('message', e => { const d = e.data || {}; last = Date.now(); state = d.k;
    if (d.k === 'part') show(`กำลังเก็บเกมลงเครื่อง ${d.n}/${d.of} ไฟล์ อย่าเพิ่งปิดหน้านี้`);
    else if (d.k === 'full') { if (reg && reg.waiting && S.controller) return fresh(); show(`✓ เล่นแบบไม่ใช้เน็ตได้แล้ว (เก็บครบ ${d.of} ไฟล์)${d.v ? ' รุ่น ' + d.v : ''}`, 'ok'); }
    else if (d.k === 'miss') show(navigator.onLine ? `เก็บเกมไม่ครบ ${d.n}/${d.of} ไฟล์ แตะเพื่อลองใหม่` : `เกมในเครื่องไม่ครบ ${d.n}/${d.of} ไฟล์ ต้องต่อเน็ต`, 'bad'); });
  addEventListener('online', () => { if ((state === 'miss' || state === 'fail') && !document.getElementById('menu').hidden) b.click(); });
  const t0 = Date.now(); let touched = 0; addEventListener('pointerdown', e => { if (e.target !== b) touched = 1; }, true);
  const fresh = () => { state = 'new'; if (!touched && Date.now() - t0 < 90000 && reg.waiting && !document.getElementById('menu').hidden) { show('กำลังอัปเดตเป็นเวอร์ชันใหม่'); b.click(); return; } show('มีเวอร์ชันใหม่พร้อมแล้ว แตะเพื่ออัปเดต'); };
  b.onclick = () => { if (state === 'new' && reg.waiting) { S.addEventListener('controllerchange', () => location.reload(), { once: true }); reg.waiting.postMessage('go'); } else if (state === 'miss' || state === 'fail') { show('กำลังลองใหม่'); if (reg && reg.active) { ask('fill'); reg.update().catch(() => 0); } else location.reload(); } };
  try {
    reg = await S.register('sw.js', { updateViaCache: 'none' }); if (!reg.active) show('กำลังเก็บเกมลงเครื่อง อย่าเพิ่งปิดหน้านี้');
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => 0);
    if (reg.waiting && S.controller) fresh(); reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && S.controller) fresh(); else if (w.state === 'redundant' && !reg.active) { state = 'fail'; show('เก็บเกมลงเครื่องไม่สำเร็จ แตะเพื่อลองใหม่', 'bad'); } }); });
    await S.ready; if (state !== 'new') ask('fill');
  } catch (e) { state = 'fail'; show('เบราว์เซอร์นี้เก็บเกมลงเครื่องไม่ได้ ลองเปิดด้วย Safari แบบไม่ใช่หน้าต่างส่วนตัว', 'bad'); }
})();
