// All game tables: nations, weapons, units, structures, research, support powers, sectors.
// Distances are metres, times are seconds. Ranges are compressed, as in most RTS games.

export const NF = 10;            // ten playable nations
export const MILITIA = 10;       // faction index of the local militia that guards neutral sectors

/* order of the equipment names in NATIONS[].eq */
const ROLES = ['rifle', 'at', 'aa', 'mortar', 'sniper', 'engi', 'sf', 'scout', 'ifv', 'mbt', 'spg', 'mlrs', 'shorad', 'truck', 'mcv', 'drone', 'heli', 'trans', 'fighter', 'strike', 'boat', 'frigate', 'sub', 'aasite'];

/* Ring order: the nations stand around the continent clockwise from the north.
   mods: multipliers by group. inf, veh, art, air, ship, bld */
const N = [
  { id: 'ru', n: 'รัสเซีย', c: '#e5392e', camo: ['#56613f', '#333d2a', '#7a7552'], motto: 'คลื่นยานเกราะถล่มแนวรบ',
    perks: ['ยานเกราะราคาถูกลง 6%', 'ยานเกราะเลือดเพิ่ม 5%', 'ปืนใหญ่และจรวดแรงขึ้น 12%'],
    mods: { cost: { veh: .94 }, hp: { veh: 1.05 }, dmg: { art: 1.12 } }, up: 'iskander',
    ai: { agg: 1.15, inf: 1, veh: 1.5, art: 1.3, air: .8, ship: .7, def: .9 },
    eq: ['AK-12', '9M133 Kornet', '9K333 Verba', '2B14 Podnos', 'Orsis T-5000', 'ทหารช่างจู่โจม', 'สเปซนาซ', 'GAZ Tigr-M', 'BMP-3', 'T-90M Proryv', '2S19 Msta-S', 'TOS-1A Solntsepyok', 'Pantsir-S1', 'KamAZ-6350', 'BTR-80 K', 'Orion', 'Ka-52 Alligator', 'Mi-8AMTSh', 'Su-57 Felon', 'Su-34 Fullback', 'Karakurt', 'Admiral Gorshkov', 'Yasen-M', 'S-400 Triumf'] },
  { id: 'jp', n: 'ญี่ปุ่น', c: '#f4f1ea', camo: ['#5b6640', '#6d5a3c', '#3c4630'], motto: 'แม่นยำและมีวินัย',
    perks: ['ได้ประสบการณ์รบเร็วขึ้น 45%', 'ปืนใหญ่ยิงไกลขึ้น 7% หน่วยอื่น 3-5%', 'เรือรบเลือดเพิ่ม 15%'],
    mods: { xp: 1.45, rng: { inf: 1.03, veh: 1.03, art: 1.07, air: 1.05, ship: 1.05 }, hp: { ship: 1.15 } }, up: 'aegis',
    ai: { agg: .85, inf: .9, veh: 1.1, art: .9, air: 1.1, ship: 1.5, def: 1.3 },
    eq: ['Type 20', 'Type 01 LMAT', 'Type 91 Kai', 'L16 81 มม.', 'M24 SWS', 'กองพันช่าง', 'หน่วยรบพิเศษ SFGp', 'Komatsu LAV', 'Type 89', 'Type 10', 'Type 99 HSP', 'M270 MLRS', 'Type 87 SPAAG', 'Type 73', 'Type 82 CCV', 'MQ-9B SeaGuardian', 'AH-64D Apache', 'UH-60JA', 'F-15J Kai', 'F-2A', 'Hayabusa', 'Maya', 'Taigei', 'Type 03 Chu-SAM'] },
  { id: 'kr', n: 'เกาหลีใต้', c: '#22c7ee', camo: ['#66703f', '#4a3f2c', '#2e3a26'], motto: 'ห่าฝนกระสุนปืนใหญ่',
    perks: ['ปืนใหญ่ยิงถี่ขึ้น 20%', 'ปืนใหญ่ยิงไกลขึ้น 10%', 'ยานเกราะเร็วขึ้น 8%'],
    mods: { rof: { art: 1.2 }, rng: { art: 1.1 }, spd: { veh: 1.08, art: 1.08 } }, up: 'thunder',
    ai: { agg: 1, inf: 1, veh: 1.2, art: 1.6, air: .9, ship: 1, def: 1 },
    eq: ['K2C1', 'AT-1K Raybolt', 'KP-SAM Chiron', 'KM187', 'K14', 'ทหารช่างสนาม', 'กองพันพิเศษ 707', 'K151 Raycolt', 'K21', 'K2 Black Panther', 'K9A2 Thunder', 'K239 Chunmoo', 'K30 Biho', 'K711', 'K77', 'KUS-FS', 'LAH Miron', 'KUH-1 Surion', 'KF-21 Boramae', 'F-15K Slam Eagle', 'Yoon Youngha', 'Sejong the Great', 'Dosan Ahn Changho', 'Cheongung II'] },
  { id: 'cn', n: 'จีน', c: '#ffcf1c', camo: ['#5d6b46', '#39452f', '#8a8358'], motto: 'โรงงานของโลก กองทัพของโลก',
    perks: ['ผลิตหน่วยรบเร็วขึ้น 20%', 'กำลังพลสูงสุดเพิ่ม 15', 'สิ่งก่อสร้างถูกลง 10%'],
    mods: { time: { inf: .8, veh: .8, art: .8, air: .8, ship: .8 }, pop: 15, cost: { bld: .9 } }, up: 'swarm',
    ai: { agg: 1.05, inf: 1.2, veh: 1.2, art: 1.1, air: 1.1, ship: 1.1, def: 1 },
    eq: ['QBZ-191', 'HJ-12', 'FN-16', 'PP-87', 'QBU-202', 'ทหารช่างกองทัพปลดแอก', 'หน่วยเสือดาวหิมะ', 'Mengshi CSK-181', 'ZBD-04A', 'ZTZ-99A', 'PLZ-05', 'PCL-191', 'PGZ-09', 'FAW MV3', 'ZBL-08 C2', 'Wing Loong II', 'Z-10ME', 'Z-20', 'J-20 Mighty Dragon', 'JH-7A', 'Type 022', 'Type 055', 'Type 039A', 'HQ-9B'] },
  { id: 'in', n: 'อินเดีย', c: '#ff8b1e', camo: ['#a08a58', '#6b6a3c', '#54482f'], motto: 'กองทัพมหึมาไม่มีวันหมด',
    perks: ['ทหารราบราคาถูกลง 10%', 'ฝึกทหารราบเร็วขึ้น 12%', 'กำลังพลสูงสุดเพิ่ม 5'],
    mods: { cost: { inf: .9 }, time: { inf: .88 }, pop: 5 }, up: 'brahmos',
    ai: { agg: .95, inf: 1.35, veh: 1.1, art: 1, air: 1, ship: .9, def: 1 },
    eq: ['AK-203', 'Nag MPATGM', 'Igla-S', 'E1 81 มม.', 'Sako TRG-42', 'กองช่างมัทราส', 'ปารา SF', 'Mahindra ALSV', 'BMP-2 Sarath', 'Arjun Mk1A', 'K9 Vajra-T', 'Pinaka Mk II', '2K22 Tunguska', 'Ashok Leyland', 'BMP-2K', 'TAPAS-BH', 'LCH Prachand', 'HAL Dhruv', 'Su-30MKI', 'Jaguar DARIN III', 'Kamorta', 'Visakhapatnam', 'Kalvari', 'Akash NG'] },
  { id: 'th', n: 'ไทย', c: '#9b5cff', camo: ['#4d6138', '#6e4f33', '#262b1e'], motto: 'นักรบใจสิงห์ รู้ทุกตารางนิ้วของแผ่นดิน',
    perks: ['ยึดพื้นที่เร็วขึ้น 40%', 'ทหารราบเลือดเพิ่ม 15%', 'ชาติอื่นยอมสงบศึกและเป็นพันธมิตรง่ายขึ้น'],
    mods: { cap: 1.4, hp: { inf: 1.15 }, dip: 18 }, up: 'mobilize',
    ai: { agg: .95, inf: 1.4, veh: 1.1, art: 1, air: 1.1, ship: .9, def: 1.1 },
    eq: ['Tavor TAR-21', 'Spike MR', 'Igla-S', 'ค.88 81 มม.', 'Barrett M95', 'ทหารช่างสนาม', 'รบพิเศษหมวกแดง', 'First Win', 'BTR-3E1', 'T-84 Oplot-T', 'ATMOS-2000', 'DTI-1', 'M163 VADS', 'Isuzu FTS', 'BTR-3K', 'Hermes 900', 'AH-1F Cobra', 'UH-60M Black Hawk', 'JAS 39 Gripen', 'F-16AM eMLU', 'ร.ล.กระบี่', 'ร.ล.เจ้าพระยา', 'S26T มัจฉานุ', 'VL MICA'] },
  { id: 'us', n: 'สหรัฐฯ', c: '#3f78ff', camo: ['#a39268', '#7d6f4c', '#8f8460'], motto: 'ครองฟ้าก่อน แล้วค่อยครองดิน',
    perks: ['อากาศยานราคาถูกลง 12%', 'อากาศยานแรงขึ้น 15%', 'แต้มบัญชาการเพิ่มเร็วขึ้น 15%'],
    mods: { cost: { air: .88 }, dmg: { air: 1.15 }, cp: 1.15 }, up: 'b2',
    ai: { agg: 1.05, inf: .9, veh: 1.1, art: .9, air: 1.8, ship: 1.2, def: .9 },
    eq: ['M7 Spear', 'FGM-148 Javelin', 'FIM-92 Stinger', 'M252A1', 'Mk 22 ASR', 'Combat Engineer', 'เดลตาฟอร์ซ', 'JLTV', 'M2A4 Bradley', 'M1A2 SEPv3 Abrams', 'M109A7 Paladin', 'M142 HIMARS', 'Sgt Stout', 'FMTV M1083', 'M1130 Stryker CV', 'MQ-9 Reaper', 'AH-64E Apache', 'CH-47F Chinook', 'F-22 Raptor', 'A-10C Thunderbolt II', 'Freedom LCS', 'Arleigh Burke', 'Virginia', 'MIM-104 Patriot'] },
  { id: 'fr', n: 'ฝรั่งเศส', c: '#ff6ec2', camo: ['#8d8462', '#5f6b4a', '#6f5e45'], motto: 'เคลื่อนที่เร็ว โจมตีก่อน',
    perks: ['ยานพาหนะเร็วขึ้น 14%', 'พลังสนับสนุนชาร์จเร็วขึ้น 20%', 'รายได้จากเมืองเพิ่ม 12%'],
    mods: { spd: { veh: 1.14, art: 1.14 }, pcd: .8, town: 1.12 }, up: 'scalp',
    ai: { agg: 1.1, inf: 1, veh: 1.2, art: 1.2, air: 1.3, ship: 1, def: .8 },
    eq: ['HK416F', 'Akeron MP', 'Mistral 3', 'LLR 81 มม.', 'FN SCAR-H PR', 'Génie', 'หน่วย COS', 'VBL Scarabée', 'VBCI', 'Leclerc XLR', 'CAESAR', 'LRU', 'Serval Mistral', 'GBC 180', 'Griffon EPC', 'Patroller', 'Tigre HAD', 'NH90 Caïman', 'Rafale F4', 'Mirage 2000D', 'La Fayette', 'Aquitaine', 'Suffren', 'SAMP/T Aster 30'] },
  { id: 'uk', n: 'อังกฤษ', c: '#1fbf75', camo: ['#77734f', '#4a5236', '#8c7f5a'], motto: 'เห็นก่อน ยิงก่อน ชนะก่อน',
    perks: ['ปืนใหญ่ยิงไกลขึ้น 8% หน่วยภาคพื้นอื่นไกลขึ้น 2%', 'หน่วยรบพิเศษและซุ่มยิงถูกลง 30%', 'เรือรบแรงขึ้น 12%'],
    mods: { sight: 1.2, rng: { inf: 1.02, veh: 1.02, art: 1.08 }, only: { sf: .7, sniper: .7 }, dmg: { ship: 1.12 } }, up: 'sas',
    ai: { agg: .95, inf: 1.2, veh: 1, art: 1, air: 1.2, ship: 1.4, def: 1 },
    eq: ['L85A3', 'NLAW', 'Starstreak', 'L16A2', 'L115A3', 'Royal Engineers', 'SAS', 'Jackal 2', 'Ajax', 'Challenger 3', 'AS-90', 'M270A2', 'Stormer HVM', 'MAN SV', 'Boxer C2', 'Protector RG1', 'AW159 Wildcat', 'Merlin HC4', 'Typhoon FGR4', 'F-35B Lightning', 'River Batch 2', 'Type 45 Daring', 'Astute', 'Sky Sabre'] },
  { id: 'de', n: 'เยอรมนี', c: '#a9e32b', camo: ['#4a5a3c', '#5e4836', '#1f2320'], motto: 'วิศวกรรมเหล็กกล้า',
    perks: ['ยานเกราะแรงขึ้น 12%', 'ซ่อมบำรุงเร็วขึ้น 70%', 'งานวิจัยถูกลง 25%'],
    mods: { dmg: { veh: 1.12 }, rep: 1.7, res: .75 }, up: 'blitz',
    ai: { agg: 1.05, inf: .9, veh: 1.6, art: 1.2, air: 1, ship: .8, def: 1 },
    eq: ['G95A1', 'MELLS', 'Fliegerfaust 2', 'M120 Tampella', 'G22A2', 'Pioniere', 'KSK', 'Fennek', 'SPz Puma', 'Leopard 2A8', 'PzH 2000', 'MARS II', 'Skyranger 30', 'MAN HX', 'GTK Boxer FüFz', 'Heron TP', 'Tiger UHT', 'NH90 TTH', 'Eurofighter EF2000', 'Tornado IDS', 'Braunschweig', 'Sachsen', 'Type 212A', 'IRIS-T SLM'] },
];
for (const f of N) { f.names = {}; ROLES.forEach((r, i) => f.names[r] = f.eq[i]); }
export const NATIONS = N;
export const MIL = { id: 'mil', n: 'กองกำลังท้องถิ่น', c: '#8d8d80', camo: ['#7a6f52', '#5c5a40', '#4b4334'], names: { rifle: 'กองกำลังติดอาวุธ', at: 'ทีม RPG', scout: 'รถกระบะติดปืน', ifv: 'BTR-70', mbt: 'T-55', mortar: 'ค.เร่ร่อน' }, mods: {}, perks: [], ai: {} };
export const nation = i => N[i] || MIL;

/* damage type against armour class */
export const DM = {
  //      infantry light heavy building defence air   ship
  sa: { inf: 1, light: .3, heavy: .05, bld: .09, def: .12, air: .5, ship: .04 },
  ac: { inf: .85, light: 1, heavy: .18, bld: .4, def: .4, air: 1, ship: .6 },
  ke: { inf: .5, light: 1.1, heavy: 1, bld: .75, def: .8, air: .3, ship: .7 },
  he: { inf: 1, light: .85, heavy: .5, bld: 1, def: .9, air: .2, ship: .95 },
  at: { inf: .3, light: 1.15, heavy: 1.3, bld: .6, def: .85, air: .7, ship: .9 },
  aa: { inf: 0, light: .1, heavy: 0, bld: 0, def: 0, air: 1, ship: 0 },
  th: { inf: 1.5, light: .95, heavy: .65, bld: 1.35, def: 1.5, air: .2, ship: .5 },
  tp: { inf: 0, light: 0, heavy: 0, bld: 0, def: 0, air: 0, ship: 1 },
};

/* weapons. k: how it flies (gun, shell, msl, arc, rkt, bomb, torp). air: 0 ground only, 1 both, 2 air only.
   n/sd: salvo size and spacing. spl: splash radius. sca: scatter. sup: suppression of infantry. tur: rides the turret.
   mv: can fire while moving. sz: size of the hit effect. */
export const WPN = {
  rifle: { nm: 'ปืนเล็กยาว', dt: 'sa', k: 'gun', dmg: 3.2, per: 1, cd: .9, rng: 68, v: 420, air: 1, acc: .9, sup: .05, sz: 0 },
  carb: { nm: 'ปืนเล็กสั้น', dt: 'sa', k: 'gun', dmg: 2.5, per: 1, cd: 1, rng: 60, v: 420, air: 1, acc: .85, sup: .03, sz: 0 },
  sfr: { nm: 'ปืนจู่โจมเก็บเสียง', dt: 'sa', k: 'gun', dmg: 5.6, per: 1, cd: .75, rng: 82, v: 420, air: 1, acc: .95, sup: .06, sz: 0 },
  snip: { nm: 'ปืนซุ่มยิงระยะไกล', dt: 'sa', k: 'gun', dmg: 64, cd: 3, rng: 150, v: 800, air: 0, acc: .97, sup: .35, sz: 0, only: 'inf' },
  mg: { nm: 'ปืนกลร่วมแกน', dt: 'sa', k: 'gun', dmg: 6.5, cd: .42, rng: 74, v: 420, air: 1, acc: .8, sup: .07, tur: 1, mv: 1, sz: 0 },
  hmg: { nm: 'ปืนกลหนัก 12.7 มม.', dt: 'sa', k: 'gun', dmg: 12, cd: .4, rng: 86, v: 460, air: 1, acc: .8, sup: .08, tur: 1, mv: 1, sz: 0 },
  bmg: { nm: 'ปืนกลหนักแฝด', dt: 'sa', k: 'gun', dmg: 13, cd: .28, rng: 104, v: 460, air: 1, acc: .85, sup: .1, tur: 1, sz: 0 },
  atgm: { nm: 'ขีปนาวุธต่อสู้รถถัง', dt: 'at', k: 'msl', dmg: 108, cd: 8, n: 2, sd: .7, rng: 112, min: 10, v: 95, air: 0, spl: 3, acc: .93, sz: 1, only: 'hard' },
  mpad: { nm: 'ขีปนาวุธประทับบ่า', dt: 'aa', k: 'msl', dmg: 125, cd: 6, n: 1, rng: 180, v: 170, air: 2, spl: 5, acc: .85, sz: 1 },
  mort: { nm: 'เครื่องยิงลูกระเบิด', dt: 'he', k: 'arc', dmg: 33, cd: 5, n: 2, sd: .5, rng: 230, min: 48, v: 62, air: 0, spl: 11, sca: 8, acc: 1, sup: .4, sz: 1 },
  ac30: { nm: 'ปืนกลอัตโนมัติ 30 มม.', dt: 'ac', k: 'gun', dmg: 15, cd: 2, n: 5, sd: .13, rng: 96, v: 380, air: 1, spl: 2, acc: .86, sup: .05, tur: 1, mv: 1, sz: 0 },
  iatgm: { nm: 'ขีปนาวุธนำวิถี', dt: 'at', k: 'msl', dmg: 100, cd: 14, rng: 112, min: 14, v: 95, air: 0, spl: 3, acc: .92, tur: 1, sz: 1, only: 'hard' },
  g120: { nm: 'ปืนใหญ่รถถัง 120 มม.', dt: 'ke', k: 'shell', dmg: 158, cd: 4.6, rng: 114, v: 300, air: 0, spl: 4, acc: .93, sup: .25, tur: 1, mv: 1, sz: 1 },
  g100: { nm: 'ปืนใหญ่ 100 มม.', dt: 'ke', k: 'shell', dmg: 95, cd: 5.5, rng: 96, v: 280, air: 0, spl: 4, acc: .85, sup: .2, tur: 1, mv: 1, sz: 1 },
  h155: { nm: 'ปืนใหญ่ 155 มม.', dt: 'he', k: 'arc', dmg: 150, cd: 7.6, rng: 560, min: 95, v: 120, air: 0, spl: 19, sca: 13, acc: 1, sup: .5, tur: 1, sz: 2, art: 1 },
  r300: { nm: 'จรวดหลายลำกล้อง', dt: 'he', k: 'rkt', dmg: 92, cd: 24, n: 8, sd: .24, rng: 700, min: 150, v: 150, air: 0, spl: 18, sca: 25, acc: 1, sup: .4, tur: 1, sz: 2, art: 1 },
  tos: { nm: 'จรวดเทอร์โมบาริก', dt: 'th', k: 'rkt', dmg: 78, cd: 22, n: 12, sd: .16, rng: 420, min: 90, v: 120, air: 0, spl: 21, sca: 24, acc: 1, sup: .6, tur: 1, sz: 2, art: 1 },
  aag: { nm: 'ปืนกลต่อสู้อากาศยาน', dt: 'ac', k: 'gun', gk: .42, dmg: 12, cd: 1.5, n: 7, sd: .08, rng: 150, v: 460, air: 1, spl: 2, acc: .72, sup: .06, tur: 1, mv: 1, sz: 0 },
  aam1: { nm: 'ขีปนาวุธพื้นสู่อากาศระยะใกล้', dt: 'aa', k: 'msl', dmg: 115, cd: 6.5, rng: 220, v: 190, air: 2, spl: 6, acc: .86, tur: 1, mv: 1, sz: 1 },
  sam: { nm: 'ขีปนาวุธพื้นสู่อากาศระยะไกล', dt: 'aa', k: 'msl', dmg: 210, cd: 5.5, rng: 430, v: 260, air: 2, spl: 8, acc: .88, tur: 1, sz: 1 },
  hag: { nm: 'ปืนใหญ่อากาศ 30 มม.', dt: 'ac', k: 'gun', dmg: 12, cd: 1.6, n: 6, sd: .1, rng: 96, v: 400, air: 1, spl: 2, acc: .82, sup: .06, tur: 1, mv: 1, sz: 0 },
  hell: { nm: 'ขีปนาวุธโจมตีภาคพื้น', dt: 'at', k: 'msl', dmg: 140, cd: 7, n: 2, sd: .5, rng: 138, v: 110, air: 0, spl: 4, acc: .93, mv: 1, sz: 1, only: 'hard' },
  hydra: { nm: 'จรวดอากาศสู่พื้น', dt: 'he', k: 'rkt', dmg: 18, cd: 8, n: 8, sd: .12, rng: 110, v: 140, air: 0, spl: 8, sca: 8, acc: 1, sup: .15, mv: 1, sz: 1 },
  drm: { nm: 'ขีปนาวุธจากโดรน', dt: 'at', k: 'msl', dmg: 125, cd: 9, rng: 150, v: 110, air: 0, spl: 4, acc: .94, mv: 1, sz: 1 },
  aam: { nm: 'ขีปนาวุธอากาศสู่อากาศ', dt: 'aa', k: 'msl', dmg: 165, cd: 3.4, rng: 300, v: 300, air: 2, spl: 6, acc: .84, mv: 1, sz: 1, ammo: 6 },
  vulc: { nm: 'ปืนใหญ่อากาศแกตลิง', dt: 'ac', k: 'gun', dmg: 16, cd: .9, n: 6, sd: .05, rng: 120, v: 500, air: 1, spl: 2, acc: .75, sup: .08, mv: 1, sz: 0 },
  gau8: { nm: 'ปืน GAU-8 Avenger', dt: 'ke', k: 'gun', dmg: 24, cd: 1.1, n: 12, sd: .05, rng: 190, v: 520, air: 0, spl: 4, acc: .85, sup: .1, mv: 1, sz: 0, ammo: 6 },
  jdam: { nm: 'ระเบิดนำวิถี', dt: 'he', k: 'bomb', dmg: 290, cd: 1.2, n: 2, sd: .18, rng: 150, v: 60, air: 0, spl: 24, sca: 5, acc: 1, sup: .7, mv: 1, sz: 3, ammo: 3 },
  agm: { nm: 'ขีปนาวุธอากาศสู่พื้น', dt: 'at', k: 'msl', dmg: 220, cd: 1.6, rng: 210, v: 170, air: 0, spl: 7, acc: .95, mv: 1, sz: 2, ammo: 4, only: 'hard' },
  nac: { nm: 'ปืนเรือ 57 มม.', dt: 'ac', k: 'gun', dmg: 34, cd: 1.5, n: 3, sd: .22, rng: 170, v: 420, air: 1, spl: 5, acc: .85, sup: .08, tur: 1, mv: 1, sz: 0 },
  ssm: { nm: 'ขีปนาวุธต่อต้านเรือ', dt: 'at', k: 'msl', dmg: 230, cd: 9, n: 2, sd: .8, rng: 400, min: 40, v: 130, air: 0, spl: 8, acc: .92, mv: 1, sz: 2, only: 'hard' },
  n127: { nm: 'ปืนเรือ 127 มม.', dt: 'he', k: 'arc', dmg: 92, cd: 2.6, rng: 330, min: 20, v: 190, air: 0, spl: 13, sca: 7, acc: 1, sup: .35, tur: 1, mv: 1, sz: 1 },
  nsam: { nm: 'ขีปนาวุธป้องกันเรือ', dt: 'aa', k: 'msl', dmg: 170, cd: 4.2, rng: 360, v: 260, air: 2, spl: 8, acc: .88, mv: 1, sz: 1 },
  lacm: { nm: 'ขีปนาวุธร่อน', dt: 'he', k: 'msl', dmg: 300, cd: 26, n: 2, sd: 1, rng: 760, min: 150, v: 120, air: 0, spl: 20, acc: .97, mv: 1, sz: 3, art: 1, only: 'hard' },
  torp: { nm: 'ตอร์ปิโด', dt: 'tp', k: 'torp', dmg: 420, cd: 11, n: 2, sd: .9, rng: 230, v: 34, air: 0, spl: 8, acc: .95, mv: 1, sz: 3 },
  dgun: { nm: 'ปืนใหญ่ป้อม 120 มม.', dt: 'ke', k: 'shell', dmg: 170, cd: 3.8, rng: 150, v: 300, air: 0, spl: 6, acc: .95, sup: .3, tur: 1, sz: 1 },
  bmor: { nm: 'เครื่องยิงลูกระเบิด 120 มม.', dt: 'he', k: 'arc', dmg: 62, cd: 4.6, n: 2, sd: .5, rng: 260, min: 40, v: 66, air: 0, spl: 13, sca: 7, acc: 1, sup: .5, tur: 1, sz: 1 },
  gatl: { nm: 'ปืนแกตลิง 20 มม.', dt: 'ac', k: 'gun', dmg: 13, cd: .8, n: 8, sd: .05, rng: 145, v: 520, air: 1, spl: 2, acc: .8, sup: .12, tur: 1, sz: 0 },
  brkt: { nm: 'จรวดป้องกันฐาน', dt: 'he', k: 'rkt', dmg: 84, cd: 20, n: 10, sd: .2, rng: 520, min: 110, v: 150, air: 0, spl: 17, sca: 20, acc: 1, sup: .4, tur: 1, sz: 2, art: 1 },
  bssm: { nm: 'ขีปนาวุธชายฝั่ง', dt: 'at', k: 'msl', dmg: 260, cd: 10, n: 2, sd: .8, rng: 520, min: 40, v: 140, air: 0, spl: 8, acc: .94, tur: 1, sz: 2, only: 'hard' },
  btg: { nm: 'ขีปนาวุธต่อสู้รถถังหนัก', dt: 'at', k: 'msl', dmg: 180, cd: 5.2, rng: 165, v: 110, air: 0, spl: 4, acc: .94, tur: 1, sz: 1, only: 'hard' },
};

/* units. mv: 0 foot, 1 vehicle, 2 ship, 3 helicopter or drone, 4 aeroplane */
export const UNITS = {
  rifle: { n: 'หมู่ปืนเล็ก', cat: 'inf', mv: 0, arm: 'inf', hp: 240, men: 8, spd: 7.3, r: 5, sight: 130, cost: 240, oil: 0, t: 7, pop: 1, from: 'barracks', tier: 1, w: ['rifle'], cap: 2, d: 'กำลังหลักสำหรับยึดพื้นที่ แข็งแกร่งเมื่ออยู่ในอาคารหรือในป่า' },
  at: { n: 'หมู่ต่อสู้รถถัง', cat: 'inf', mv: 0, arm: 'inf', hp: 165, men: 5, spd: 6.8, r: 4.5, sight: 130, cost: 420, oil: 0, t: 10, pop: 1, from: 'barracks', tier: 1, w: ['atgm', 'carb'], cap: 1.5, d: 'ทำลายรถถังและยานเกราะ แต่แพ้ทหารราบ' },
  aa: { n: 'ทีมต่อสู้อากาศยาน', cat: 'inf', mv: 0, arm: 'inf', hp: 150, men: 4, spd: 6.8, r: 4, sight: 160, cost: 380, oil: 0, t: 10, pop: 1, from: 'barracks', tier: 1, w: ['mpad', 'carb'], cap: 1.2, d: 'ยิงเฮลิคอปเตอร์ โดรน และเครื่องบิน' },
  mortar: { n: 'หมู่เครื่องยิงลูกระเบิด', cat: 'inf', mv: 0, arm: 'inf', hp: 130, men: 4, spd: 6.2, r: 4.5, sight: 120, cost: 480, oil: 0, t: 12, pop: 1, from: 'barracks', tier: 1, w: ['mort', 'carb'], cap: 1, d: 'ยิงข้ามสิ่งกีดขวาง กดหัวทหารราบ' },
  sniper: { n: 'ทีมซุ่มยิง', cat: 'inf', mv: 0, arm: 'inf', hp: 70, men: 2, spd: 7, r: 3, sight: 190, cost: 460, oil: 0, t: 12, pop: 1, from: 'barracks', tier: 2, w: ['snip'], stealth: 1, cap: .5, d: 'มองเห็นไกล ศัตรูมองไม่เห็นถ้าไม่เข้าใกล้ สังหารทหารราบทีละนัด' },
  engi: { n: 'หมู่ทหารช่าง', cat: 'inf', mv: 0, arm: 'inf', hp: 150, men: 5, spd: 7.3, r: 4.5, sight: 110, cost: 300, oil: 0, t: 8, pop: 1, from: 'barracks', tier: 1, w: ['carb'], cap: 5, rep: 22, d: 'ยึดพื้นที่เร็วมาก ซ่อมยานพาหนะและสิ่งก่อสร้างอัตโนมัติ' },
  sf: { n: 'หน่วยรบพิเศษ', cat: 'inf', mv: 0, arm: 'inf', hp: 370, men: 6, spd: 8.6, r: 4.5, sight: 170, cost: 900, oil: 0, t: 16, pop: 2, from: 'barracks', tier: 3, w: ['sfr', 'atgm'], stealth: 1, cap: 3.5, max: 6, d: 'หน่วยชั้นยอด พรางตัว ทำลายได้ทั้งทหารและรถถัง' },

  scout: { n: 'รถลาดตระเวน', cat: 'veh', mv: 1, arm: 'light', hp: 270, spd: 26.9, acc: 21, turn: 3.12, r: 3.6, sight: 200, cost: 300, oil: 15, t: 8, pop: 1, from: 'factory', tier: 1, w: ['hmg'], cap: 1, d: 'เร็วที่สุดบนพื้นดิน เปิดทัศนวิสัยให้ปืนใหญ่' },
  ifv: { n: 'รถรบทหารราบ', cat: 'veh', mv: 1, arm: 'light', hp: 520, spd: 19.2, acc: 13.5, turn: 2.21, r: 4.4, sight: 140, cost: 600, oil: 50, t: 13, pop: 2, from: 'factory', tier: 1, w: ['ac30', 'iatgm'], cap: 1, carry: 1, d: 'ปืนกลอัตโนมัติและขีปนาวุธ บรรทุกทหารราบได้ 1 หมู่' },
  mbt: { n: 'รถถังหลัก', cat: 'veh', mv: 1, arm: 'heavy', hp: 1250, spd: 16, acc: 10.5, turn: 1.62, r: 4.8, sight: 135, cost: 950, oil: 110, t: 19, pop: 3, from: 'factory', tier: 1, w: ['g120', 'mg'], cap: 1, d: 'หัวหอกของกองทัพ เกราะหน้าหนา แต่ข้างและหลังบาง' },
  spg: { n: 'ปืนใหญ่อัตตาจร', cat: 'art', mv: 1, arm: 'light', hp: 430, spd: 13.4, acc: 7.5, turn: 1.43, r: 5, sight: 110, cost: 1050, oil: 90, t: 21, pop: 3, from: 'factory', tier: 2, w: ['h155'], cap: 0, d: 'ถล่มเป้าหมายไกลกว่าครึ่งกิโลเมตร ต้องมีหน่วยอื่นช่วยมองเห็น' },
  mlrs: { n: 'จรวดหลายลำกล้อง', cat: 'art', mv: 1, arm: 'light', hp: 320, spd: 17.9, acc: 10.5, turn: 1.82, r: 5, sight: 100, cost: 1350, oil: 120, t: 26, pop: 3, from: 'factory', tier: 3, w: ['r300'], cap: 0, d: 'ห่าฝนจรวดปูพรมเป็นบริเวณกว้าง' },
  shorad: { n: 'ปืนต่อสู้อากาศยานอัตตาจร', cat: 'veh', mv: 1, arm: 'light', hp: 460, spd: 17.9, acc: 12, turn: 2.08, r: 4.6, sight: 190, cost: 700, oil: 60, t: 14, pop: 2, from: 'factory', tier: 2, w: ['aag', 'aam1'], cap: .5, d: 'คุ้มกันกองทัพจากการโจมตีทางอากาศ' },
  truck: { n: 'รถขนเสบียง', cat: 'sup', mv: 1, arm: 'light', hp: 340, spd: 19.2, acc: 10.5, turn: 2.08, r: 4.4, sight: 80, cost: 400, oil: 0, t: 9, pop: 0, from: 'supply', tier: 1, w: [], max: 8, d: 'วิ่งขนเสบียงจากคลังมาแลกเป็นงบประมาณโดยอัตโนมัติ' },
  mcv: { n: 'รถบัญชาการเคลื่อนที่', cat: 'sup', mv: 1, arm: 'heavy', hp: 900, spd: 12.8, acc: 7.5, turn: 1.43, r: 5, sight: 130, cost: 1800, oil: 120, t: 28, pop: 2, from: 'factory', tier: 2, w: ['hmg'], cap: 0, max: 2, d: 'กางเป็นฐานหน้าได้ทุกที่ เพื่อสร้างสิ่งก่อสร้างกลางสมรภูมิ' },

  drone: { n: 'โดรนติดอาวุธ', cat: 'air', mv: 3, arm: 'air', hp: 150, spd: 33.6, acc: 8, turn: 1.1, r: 5, alt: 62, sight: 260, cost: 650, oil: 35, t: 14, pop: 1, from: 'airfield', tier: 2, w: ['drm'], d: 'ตาบนฟ้า มองเห็นไกลมาก ยิงยานเกราะจากที่สูง' },
  heli: { n: 'เฮลิคอปเตอร์โจมตี', cat: 'air', mv: 3, arm: 'air', hp: 470, spd: 42.6, acc: 13, turn: 1.8, r: 6, alt: 26, sight: 170, cost: 1250, oil: 130, t: 20, pop: 3, from: 'airfield', tier: 2, w: ['hell', 'hag', 'hydra'], d: 'นักล่ารถถัง บินข้ามภูเขาและแม่น้ำ' },
  trans: { n: 'เฮลิคอปเตอร์ลำเลียง', cat: 'air', mv: 3, arm: 'air', hp: 680, spd: 40.3, acc: 11, turn: 1.6, r: 7, alt: 28, sight: 130, cost: 700, oil: 60, t: 14, pop: 1, from: 'airfield', tier: 2, w: ['mg'], carry: 3, d: 'บรรทุกทหารราบได้ 3 หมู่ ส่งลงหลังแนวข้าศึก' },
  fighter: { n: 'เครื่องบินขับไล่', cat: 'air', mv: 4, arm: 'air', hp: 430, spd: 105, turn: .95, r: 7, alt: 78, sight: 320, cost: 1350, oil: 150, t: 22, pop: 3, from: 'airfield', tier: 2, w: ['aam', 'vulc'], jet: 1, d: 'ครองน่านฟ้า สกัดเครื่องบินและเฮลิคอปเตอร์ ต้องกลับฐานเพื่อเติมอาวุธ' },
  strike: { n: 'เครื่องบินโจมตี', cat: 'air', mv: 4, arm: 'air', hp: 520, spd: 88, turn: .85, r: 7, alt: 70, sight: 220, cost: 1500, oil: 170, t: 25, pop: 3, from: 'airfield', tier: 3, w: ['jdam'], jet: 1, d: 'ทิ้งระเบิดใส่ฐาน สิ่งก่อสร้าง และกองยานเกราะ' },

  boat: { n: 'เรือเร็วโจมตี', cat: 'ship', mv: 2, arm: 'ship', hp: 900, spd: 19.5, acc: 6, turn: 0.91, r: 9, sight: 220, cost: 800, oil: 70, t: 16, pop: 2, from: 'naval', tier: 1, w: ['nac', 'ssm'], d: 'คุมน่านน้ำและยิงสนับสนุนชายฝั่ง' },
  frigate: { n: 'เรือพิฆาต', cat: 'ship', mv: 2, arm: 'ship', hp: 2800, spd: 14.3, acc: 3.6, turn: 0.49, r: 16, sight: 300, cost: 2300, oil: 220, t: 34, pop: 5, from: 'naval', tier: 2, w: ['n127', 'nsam', 'lacm', 'ssm'], d: 'ป้อมปืนลอยน้ำ มีขีปนาวุธร่อนและระบบป้องกันภัยทางอากาศ' },
  sub: { n: 'เรือดำน้ำ', cat: 'ship', mv: 2, arm: 'ship', hp: 1100, spd: 12.3, acc: 3, turn: 0.59, r: 11, sight: 200, cost: 1700, oil: 170, t: 28, pop: 4, from: 'naval', tier: 3, w: ['torp', 'lacm'], stealth: 1, d: 'ล่าเรือจากใต้น้ำ และยิงขีปนาวุธร่อนใส่ฝั่ง' },
};
for (const k in UNITS) UNITS[k].id = k;

/* per-nation weapon swaps */
export const SWAP = { ru: { mlrs: ['tos'] }, us: { strike: ['gau8', 'agm'] }, uk: { strike: ['agm', 'jdam'] }, mil: { mbt: ['g100', 'mg'] } };

/* structures; w,d in 8 m cells. pw: power made (+) or used (-) */
export const BLD = {
  hq: { n: 'กองบัญชาการ', w: 5, d: 5, hp: 6000, cost: 0, t: 1, pw: 12, sight: 230, tier: 9, d_: 'หัวใจของกองทัพ เสียที่นี่ไปกองทัพจะล่มสลาย' },
  power: { n: 'โรงไฟฟ้า', w: 3, d: 3, hp: 1300, cost: 600, t: 11, pw: 20, sight: 90, tier: 1, tab: 'base', d_: 'จ่ายไฟ 20 หน่วย ถ้าไฟไม่พอ ทุกอย่างจะผลิตช้าลงและเรดาร์ดับ' },
  supply: { n: 'ศูนย์ส่งกำลัง', w: 4, d: 4, hp: 1800, cost: 1000, t: 15, pw: -1, sight: 100, tier: 1, tab: 'base', free: ['truck', 'truck'], d_: 'จุดรับเสบียง แถมรถขนเสบียง 2 คัน' },
  barracks: { n: 'ค่ายทหารราบ', w: 4, d: 3, hp: 1500, cost: 500, t: 10, pw: -2, sight: 100, tier: 1, tab: 'base', mk: 'inf', d_: 'ฝึกทหารราบทุกประเภท' },
  factory: { n: 'โรงงานยานเกราะ', w: 5, d: 4, hp: 2400, cost: 1500, t: 20, pw: -5, sight: 100, tier: 1, tab: 'base', mk: 'veh', need: 'supply', d_: 'ผลิตรถถัง รถรบ และปืนใหญ่' },
  depot: { n: 'ค่ายพักกำลังพล', w: 3, d: 3, hp: 900, cost: 450, t: 9, pw: -1, sight: 80, tier: 1, tab: 'base', pop: 15, d_: 'เพิ่มกำลังพลสูงสุด 15 (รวมทั้งหมดไม่เกิน 250)' },
  radar: { n: 'สถานีเรดาร์', w: 3, d: 3, hp: 1200, cost: 1000, t: 16, pw: -4, sight: 420, tier: 1, tab: 'base', need: 'factory', gives: 2, d_: 'ปลดล็อกเทคโนโลยีระดับ 2 และตรวจจับหน่วยพรางตัวให้กองทัพยิง' },
  airfield: { n: 'ฐานบิน', w: 11, d: 5, hp: 2600, cost: 2000, t: 24, pw: -5, sight: 160, tier: 2, tab: 'base', mk: 'air', pads: 4, d_: 'ผลิตอากาศยาน รองรับเครื่องบินไอพ่น 4 ลำ' },
  naval: { n: 'อู่ทัพเรือ', w: 5, d: 5, hp: 2600, cost: 1500, t: 20, pw: -4, sight: 160, tier: 1, tab: 'base', mk: 'ship', need: 'factory', shore: 1, d_: 'ต่อเรือรบ ต้องสร้างติดชายฝั่ง' },
  repair: { n: 'ศูนย์ซ่อมและโรงพยาบาลสนาม', w: 4, d: 4, hp: 1300, cost: 800, t: 13, pw: -2, sight: 90, tier: 1, tab: 'base', aura: 90, d_: 'ซ่อมยานพาหนะและเติมทหารที่บาดเจ็บในรัศมี 90 เมตร' },
  lab: { n: 'ศูนย์วิจัย', w: 4, d: 3, hp: 1500, cost: 2400, t: 28, pw: -6, sight: 100, tier: 2, tab: 'base', gives: 3, lab: 1, d_: 'ปลดล็อกเทคโนโลยีระดับ 3 และงานวิจัยของกองทัพ' },
  silo: { n: 'ฐานยิงขีปนาวุธนิวเคลียร์', w: 4, d: 4, hp: 2600, cost: 5000, t: 55, pw: -10, sight: 100, tier: 3, tab: 'base', silo: 300, max: 1, d_: 'อาวุธทำลายล้าง ชาร์จ 5 นาทีต่อหนึ่งลูก ทุกฝ่ายจะรู้ว่าคุณมี' },
  refinery: { n: 'โรงกลั่นน้ำมันสังเคราะห์', w: 4, d: 3, hp: 1400, cost: 1100, t: 14, pw: -3, sight: 90, tier: 1, tab: 'base', oilp: 2.6, max: 4, need: 'power', d_: 'ผลิตน้ำมัน +2.6 ต่อวินาทีในฐาน ไม่ต้องไปยึดแหล่งน้ำมัน สร้างได้ 4 แห่ง' },
  industry: { n: 'นิคมอุตสาหกรรม', w: 4, d: 4, hp: 1600, cost: 1400, t: 16, pw: -4, sight: 90, tier: 1, tab: 'base', incp: 9, max: 4, need: 'power', d_: 'ผลิตรายได้ +$9 ต่อวินาทีในฐาน สร้างได้ 4 แห่ง' },
  engdep: { n: 'กรมทหารช่าง', w: 4, d: 3, hp: 1500, cost: 900, t: 14, pw: -2, sight: 90, tier: 1, tab: 'base', eng: 330, max: 3, free: ['engi', 'engi', 'engi'], d_: 'ได้ทหารช่าง 3 หมู่ฟรี คอยวิ่งไปซ่อมสิ่งก่อสร้างในรัศมี 330 เมตรเอง ถ้าทหารช่างตายจะส่งหมู่ใหม่มาแทนฟรี' },
  wall: { n: 'กำแพงฐาน', w: 1, d: 1, hp: 900, cost: 20, t: 3, pw: 0, sight: 20, tier: 1, tab: 'def', def: 1, wall: 1, d_: 'ลากวางเป็นแนวได้ หรือกดล้อมฐานอัตโนมัติ กำแพงยุบลงเองให้ฝ่ายเราผ่าน ศัตรูต้องยิงพังก่อนถึงจะเข้าได้ ราคาต่อช่อง 8 เมตร' },
  dome: { n: 'โดมสกัดขีปนาวุธ', w: 3, d: 3, hp: 1500, cost: 1800, t: 18, pw: -5, sight: 120, tier: 1, tab: 'def', def: 1, dome: 230, cap: 30, max: 4, need: 'power', d_: 'ยิงสกัดอาวุธที่ผู้บัญชาการสั่งลงมา ทั้งปืนใหญ่ ระเบิด ขีปนาวุธ โดรนพลีชีพ และ EMP ในรัศมี 230 เมตร นิวเคลียร์ต้องใช้ 2 หลังถึงจะหยุดได้หมด หลังเดียวลดแรงได้ครึ่งหนึ่ง มีกระสุน 30 นัดเติมเองเรื่อยๆ ไม่กันการโจมตีจากทหารและยานรบ' },
  bunker: { n: 'บังเกอร์ปืนกล', w: 2, d: 2, hp: 1300, cost: 400, t: 8, pw: 0, sight: 130, tier: 1, tab: 'def', def: 1, wpn: ['bmg'], hold: 1, d_: 'หยุดทหารราบ ให้ทหารเข้าไปประจำการได้ 1 หมู่' },
  atsite: { n: 'ป้อมต่อสู้รถถัง', w: 2, d: 2, hp: 1200, cost: 800, t: 11, pw: -2, sight: 170, tier: 1, tab: 'def', def: 1, wpn: ['btg'], d_: 'ขีปนาวุธหนักเจาะรถถังทุกรุ่น' },
  aagun: { n: 'ป้อมปืนต่อสู้อากาศยาน', w: 2, d: 2, hp: 1100, cost: 600, t: 9, pw: -1, sight: 200, tier: 1, tab: 'def', def: 1, wpn: ['aag', 'aam1'], d_: 'ยิงเฮลิคอปเตอร์ โดรน และทหารราบที่เข้าใกล้' },
  aasite: { n: 'ฐานยิงขีปนาวุธต่อสู้อากาศยาน', w: 3, d: 3, hp: 1200, cost: 1400, t: 15, pw: -4, sight: 440, tier: 2, tab: 'def', def: 1, wpn: ['sam'], d_: 'ปิดน่านฟ้าในรัศมี 430 เมตร' },
  arty: { n: 'ฐานปืนใหญ่', w: 3, d: 3, hp: 1200, cost: 1700, t: 18, pw: -3, sight: 120, tier: 2, tab: 'def', def: 1, wpn: ['h155'], d_: 'ปืนใหญ่ 155 มม. ถล่มข้าศึกจากในฐาน' },
  gunsite: { n: 'ป้อมปืนใหญ่ 120 มม.', w: 2, d: 2, hp: 1700, cost: 950, t: 12, pw: -1, sight: 170, tier: 1, tab: 'def', def: 1, wpn: ['dgun', 'mg'], d_: 'ป้อมหนายิงแรง หยุดทั้งรถถังและทหารราบ' },
  morsite: { n: 'หลุม ค. 120 มม.', w: 2, d: 2, hp: 1000, cost: 700, t: 10, pw: 0, sight: 130, tier: 1, tab: 'def', def: 1, wpn: ['bmor'], d_: 'ยิงโค้งข้ามกำแพงใส่ทหารที่มารวมตัวหน้าฐาน' },
  gatsite: { n: 'ป้อมปืนแกตลิง', w: 2, d: 2, hp: 1300, cost: 1000, t: 12, pw: -3, sight: 200, tier: 2, tab: 'def', def: 1, wpn: ['gatl'], d_: 'กระสุนถี่มาก ยิงได้ทั้งทหารราบ รถเบา เฮลิคอปเตอร์ และโดรน' },
  rktsite: { n: 'ฐานจรวดหลายลำกล้อง', w: 3, d: 3, hp: 1200, cost: 2100, t: 20, pw: -4, sight: 120, tier: 2, tab: 'def', def: 1, wpn: ['brkt'], d_: 'ถล่มกองทัพที่กำลังบุกมาจากระยะครึ่งกิโลเมตร' },
  coast: { n: 'ฐานขีปนาวุธชายฝั่ง', w: 3, d: 3, hp: 1300, cost: 1500, t: 16, pw: -3, sight: 460, tier: 1, tab: 'def', def: 1, wpn: ['bssm'], d_: 'จมเรือรบที่เข้าใกล้ และยิงรถถังได้ไกล' },
  fob: { n: 'ฐานหน้า', w: 4, d: 4, hp: 2600, cost: 0, t: 6, pw: 6, sight: 200, tier: 9, aura: 70, wpn: ['hmg'], def: 1, d_: 'ฐานปฏิบัติการส่วนหน้า ใช้เป็นจุดสร้างสิ่งก่อสร้างใหม่' },
};
for (const k in BLD) BLD[k].id = k;

/* research */
export const TECH = {
  ammo: { n: 'กระสุนเจาะเกราะรุ่นใหม่', cost: 1500, t: 40, d: 'ยานเกราะและเรือแรงขึ้น 15%', fx: { dmg: { veh: 1.15, ship: 1.15 } } },
  era: { n: 'เกราะปฏิกิริยา ERA', cost: 1800, t: 45, d: 'ยานเกราะเลือดเพิ่ม 20%', fx: { hp: { veh: 1.2, art: 1.2 } } },
  vest: { n: 'เสื้อเกราะแผ่นเซรามิก', cost: 1000, t: 30, d: 'ทหารราบเลือดเพิ่ม 25%', fx: { hp: { inf: 1.25 } } },
  optic: { n: 'กล้องสร้างภาพความร้อน', cost: 1400, t: 35, d: 'มองเห็นไกลขึ้น 20% และยิงไกลขึ้น 6%', fx: { sight: 1.2, rng: { inf: 1.06, veh: 1.06, air: 1.06, ship: 1.06 } } },
  gps: { n: 'กระสุนนำวิถี GPS', cost: 1600, t: 40, d: 'ปืนใหญ่และจรวดแม่นขึ้น 60% แรงขึ้น 10%', fx: { sca: .4, dmg: { art: 1.1 } } },
  aesa: { n: 'เรดาร์ AESA', cost: 1700, t: 40, d: 'อากาศยานแรงขึ้น 15% เลือดเพิ่ม 10%', fx: { dmg: { air: 1.15 }, hp: { air: 1.1 } } },
  logi: { n: 'โลจิสติกส์ดิจิทัล', cost: 1500, t: 35, d: 'รายได้ทุกทางเพิ่ม 15%', fx: { inc: 1.15 } },
  aps: { n: 'ระบบป้องกันเชิงรุก APS', cost: 2400, t: 50, tier: 3, d: 'รถถังสกัดขีปนาวุธได้ 1 ลูกทุก 14 วินาที', fx: { aps: 1 } },
  drill: { n: 'หลักสูตรนักรบชั้นยอด', cost: 2000, t: 45, tier: 3, d: 'หน่วยใหม่ทุกหน่วยเริ่มต้นเป็นทหารผ่านศึก', fx: { vet: 1 } },
};
for (const k in TECH) TECH[k].id = k;

/* support powers. cp: price in command points, cd: recharge. all: needs no target */
export const POWERS = {
  uav: { n: 'สแกนดาวเทียม', cp: 1, cd: 50, r: 260, d: 'ชี้เป้าให้ทั้งกองทัพ ยิงศัตรูในรัศมี 260 เมตรแรงขึ้น 25% นาน 30 วินาที' },
  fix: { n: 'ทีมซ่อมฉุกเฉิน', cp: 2, cd: 100, r: 90, d: 'ซ่อมและรักษาทุกหน่วยในวงทันที 60%' },
  drop: { n: 'ทิ้งเสบียงทางอากาศ', cp: 2, cd: 150, all: 1, d: 'รับงบประมาณ $2,200 และน้ำมัน 160' },
  arty: { n: 'ระดมยิงปืนใหญ่', cp: 3, cd: 110, r: 70, d: 'กระสุน 155 มม. 18 นัดถล่มพื้นที่' },
  air: { n: 'โจมตีทางอากาศ', cp: 4, cd: 140, r: 60, d: 'เครื่องบินทิ้งระเบิดแม่นยำใส่เป้าหมาย' },
  para: { n: 'ส่งพลร่ม', cp: 4, cd: 170, r: 45, d: 'พลร่ม 3 หมู่กระโดดลงที่ใดก็ได้บนแผนที่' },
  emp: { n: 'คลื่น EMP', cp: 4, cd: 190, r: 100, d: 'ยานพาหนะและสิ่งก่อสร้างในวงหยุดทำงาน 16 วินาที' },
  cruise: { n: 'ขีปนาวุธร่อน', cp: 5, cd: 210, r: 40, d: 'ขีปนาวุธร่อน 4 ลูกเจาะเป้าหมายสำคัญ' },
  uniq: { n: 'ท่าไม้ตาย', cp: 6, cd: 280, r: 90, d: '' },
};
for (const k in POWERS) POWERS[k].id = k;
export const UNIQ = {
  iskander: { n: 'ถล่มอิสกันเดร์', d: 'ขีปนาวุธอิสกันเดร์ 3 ลูก แรงระเบิดกว้าง', r: 95 },
  aegis: { n: 'โล่อิจิส', d: 'หน่วยและสิ่งก่อสร้างในวงรับความเสียหายน้อยลง 75% นาน 25 วินาที', r: 150 },
  thunder: { n: 'พายุสายฟ้า K9', d: 'ปืนใหญ่ทั้งกองพลยิงพร้อมกัน 45 นัด', r: 130 },
  swarm: { n: 'ฝูงโดรนพลีชีพ', d: 'โดรนพลีชีพ 24 ลำไล่ล่าเป้าหมายในวง', r: 150 },
  brahmos: { n: 'บราห์โมส', d: 'ขีปนาวุธร่อนเหนือเสียง 5 ลูก เร็วจนหนียาก', r: 70 },
  mobilize: { n: 'ระดมพลใจสิงห์', d: 'กำลังสำรอง 6 หมู่กระโดดร่มลงสนามรบทันที', r: 70 },
  b2: { n: 'B-2 ปูพรม', d: 'เครื่องบินทิ้งระเบิดล่องหนปูพรม 24 ลูกเป็นแนวยาว', r: 120 },
  scalp: { n: 'ขีปนาวุธ SCALP', d: 'ขีปนาวุธเจาะบังเกอร์ 5 ลูกพุ่งใส่สิ่งก่อสร้างที่สำคัญที่สุดในวง', r: 140 },
  sas: { n: 'SAS แทรกซึม', d: 'หน่วย SAS 3 ทีมกระโดดร่มลงพร้อมชี้เป้าให้กองทัพ', r: 60 },
  blitz: { n: 'สงครามสายฟ้าแลบ', d: 'ยานเกราะทั้งกองทัพเร็วขึ้น 45% และแรงขึ้น 25% นาน 35 วินาที', r: 0, all: 1 },
};

/* sectors that can be captured */
export const SECT = {
  metro: { n: 'มหานคร', inc: 20, oil: 0, pop: 12, r: 78, val: 3, d: 'รายได้ $20 ต่อวินาที กำลังพล +12' },
  town: { n: 'เมือง', inc: 9, oil: 0, pop: 6, r: 62, val: 1.5, d: 'รายได้ $9 ต่อวินาที กำลังพล +6' },
  oil: { n: 'แหล่งน้ำมัน', inc: 4, oil: 3.6, pop: 0, r: 56, val: 1.7, d: 'น้ำมัน +3.6 ต่อวินาที' },
  mine: { n: 'เหมืองแร่', inc: 13, oil: 0, pop: 0, r: 56, val: 1.6, d: 'รายได้ $13 ต่อวินาที' },
  plant: { n: 'โรงไฟฟ้าพลังน้ำ', inc: 1, oil: 0, pop: 0, pw: 25, r: 56, val: 1.2, d: 'ไฟฟ้า +25' },
  airport: { n: 'สนามบิน', inc: 7, oil: .5, pop: 0, pads: 4, r: 70, val: 1.8, d: 'อากาศยานถูกลง 10% เพิ่มที่จอดเครื่องบิน 4 ลำ' },
  port: { n: 'ท่าเรือ', inc: 9, oil: .5, pop: 0, r: 60, val: 1.5, d: 'รายได้ $9 เรือรบถูกลง 10%' },
  radar: { n: 'สถานีสื่อสาร', inc: 1, oil: 0, pop: 0, sight: 520, cp: .25, r: 50, val: 1.2, d: 'แต้มบัญชาการเพิ่มเร็วขึ้น' },
  arms: { n: 'โรงงานอาวุธ', inc: 6, oil: 0, pop: 0, r: 60, val: 1.6, d: 'ยานเกราะถูกลง 8%' },
  fort: { n: 'ฐานทัพร้าง', inc: 1, oil: .4, pop: 8, r: 64, val: 1.4, d: 'กำลังพล +8' },
};

export const RANKS = ['', 'ทหารผ่านศึก', 'หน่วยกล้าตาย', 'ตำนานสนามรบ'];
/* inc: income of the computer, think: pause between its decisions, hum: toughness of the player's troops.
   men: population a computer nation can replace per minute, res: the reserve it starts with, cap: share of the population limit it may fill.
   make: speed of the player's training, foot and car: extra pace of the player's marches away from fighting */
export const DIFF = [
  { n: 'พลทหาร', inc: .7, think: 2.2, hum: 1.4, men: 13, res: 90, cap: .65, make: 1.5, foot: 1.5, car: 1.25, d: 'ศัตรูช้าและลังเล เติมกำลังได้ช้า ทหารเราทนขึ้น 40% ผลิตเร็วขึ้น 50% และเดินทัพไกลเร็วขึ้น เหมาะกับการหัดเล่น' },
  { n: 'นายสิบ', inc: 1, think: 1.3, hum: 1.15, men: 20, res: 130, cap: .85, make: 1.2, foot: 1.3, car: 1.12, d: 'ศัตรูมีรายได้เท่าคุณ ทหารเราทนกว่า 15% ผลิตเร็วขึ้น 20% และเดินทัพไกลเร็วขึ้น' },
  { n: 'ผู้พัน', inc: 1.25, think: .9, men: 36, res: 200, cap: 1, make: 1, foot: 1.1, car: 1, d: 'ศัตรูรวยกว่าและบุกเป็นระบบ' },
  { n: 'จอมพล', inc: 1.6, think: .6, men: 1e6, res: 1e6, cap: 1, make: 1, foot: 1, car: 1, d: 'ศัตรูไม่ให้คุณหายใจ' },
];
export const POPSIZE = [{ n: 'กะทัดรัด', k: .7 }, { n: 'กองทัพใหญ่', k: 1 }, { n: 'มหึมา', k: 1.5 }];
