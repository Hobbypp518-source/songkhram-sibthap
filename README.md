# สงครามสิบทัพ

เกม RTS สงครามสมัยใหม่แบบ open world 10 ฝ่าย เล่นในเบราว์เซอร์ ทั้งคอมและมือถือ (three.js ไม่ต้อง build)

## เปิดเล่น

เปิดผ่านเว็บเซิร์ฟเวอร์ เพราะเป็น ES modules (เปิดไฟล์ตรงๆ ไม่ได้)

```bash
python3 -m http.server 8000
```

แล้วเข้า http://localhost:8000

## เล่นออฟไลน์

เปิดเว็บครั้งแรกเกมจะเก็บทุกไฟล์ลงเครื่องผ่าน `sw.js` เมื่อหน้าเมนูขึ้นว่าเก็บครบแล้ว เปิดเล่นได้โดยไม่ใช้เน็ต

แก้ไฟล์ไหนก็ตาม ต้องสร้างรายการไฟล์ใหม่ก่อน push ไม่งั้นคนที่เคยเปิดเกมแล้วจะยังเห็นของเก่า:

```bash
node tools/build-sw.mjs
```

ตัวเลือกใน URL: `?q=low|mid|high|ultra` คุณภาพภาพ, `?dbg` เปิด `window.__g` ไว้ตรวจสอบ

## โครงไฟล์

- `js/sim.js` `air.js` `powers.js` `ai.js` `nav.js` `map.js` `data.js` ตัวเกม AI แผนที่ และค่าสมดุล
- `js/gfx.js` `terrain.js` `batch.js` `models.js` `bases.js` `town.js` `fx.js` `tex.js` `view.js` ภาพ
- `js/hud.js` `input.js` `goals.js` `sound.js` `main.js` หน้าจอ การควบคุม เสียง เมนู
- `tex/` `img/` `sfx/` `music/` `voice/` พื้นผิว ภาพ และเสียง

## ที่มาของวัสดุ

- three.js 0.186.1 ใน `lib/` (MIT)
- ฟอนต์ใน `fonts/`: Chakra Petch และ IBM Plex Sans Thai (OFL)
- พื้นผิว: Poly Haven (CC0)
- กิ่งสนและใบไม้ใน `tex/leaf.webp`: ez-tree (MIT ดู `tex/LICENSE-ez-tree.txt`)
- ดนตรีวนในสนามรบ: เสียงเครื่องดนตรีจาก VSCO 2 CE (CC0)
- เสียงวิทยุ: สังเคราะห์ด้วย Kokoro, Piper และ Supertonic
