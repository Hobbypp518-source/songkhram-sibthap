// Photographed surfaces: ground, asphalt, concrete, metal (Poly Haven, CC0) and foliage (ez-tree, MIT), stacked into two array textures.
import * as THREE from 'three';
import { U } from './gfx.js';
const BASE = new URL('../tex/', import.meta.url).href, NL = 11, done = {};
export const COUNT = NL;
async function img(n) { for (let k = 0; ; k++) try { const i = new Image(); i.crossOrigin = 'anonymous'; i.src = BASE + n; await i.decode(); return i; } catch (e) { if (k > 1) throw new Error('โหลดพื้นผิว ' + n + ' ไม่สำเร็จ'); } }
export async function loadTex(gfx, say) {
  const S = gfx.q.tx; if (done.r === gfx.r && done.S === S) return; const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }), A = new Uint8Array(S * S * 4 * NL), B = new Uint8Array(S * S * 4 * NL); x.imageSmoothingQuality = 'high';
  const L = []; for (let i = 0; i < NL; i++) L.push([img('c' + i + '.jpg'), A, i], [img('n' + i + '.jpg'), B, i]); const lf = img('leaf.webp'); lf.catch(() => 0); for (const l of L) l[0].catch(() => 0); let n = 0;
  for (const [p, d, i] of L) { const im = await p; x.drawImage(im, 0, 0, S, S); d.set(x.getImageData(0, 0, S, S).data, S * S * 4 * i); say(++n / L.length); }
  const mk = d => { const t = new THREE.DataArrayTexture(d, S, S, NL); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(gfx.q.tx > 512 ? 6 : 3, gfx.maxA); t.needsUpdate = true; return t; };
  U.tA.value = mk(A); U.tB.value = mk(B); const l = U.tL.value = new THREE.Texture(await lf); l.flipY = false; l.premultiplyAlpha = false; l.minFilter = THREE.LinearMipmapLinearFilter; l.generateMipmaps = true; l.anisotropy = 4; l.needsUpdate = true; done.r = gfx.r; done.S = S;
}
