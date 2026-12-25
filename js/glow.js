// Pools of light on the ground at night: street lamps, lamps of the bases, shop windows and headlights.
import * as THREE from 'three';
import { LIT, HGT, U } from './gfx.js';

const CAP = 700, GRID = 6;
export class Glow {
  constructor(gfx, tM) {
    const p = [], ix = []; for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) p.push(i / GRID * 2 - 1, 0, j / GRID * 2 - 1); for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * (GRID + 1) + i; ix.push(a, a + GRID + 1, a + 1, a + 1, a + GRID + 1, a + GRID + 2); }
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); this.a = new Float32Array(CAP * 8); const b = this.b = new THREE.InstancedInterleavedBuffer(this.a, 8, 1); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('a0', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('a1', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 0; this.n = 0;
    const m = gfx.mat({
      pre: 1, tr: true, dw: false, po: -5, u: { tM: { value: tM } },
      vs: HGT + 'in vec4 a0,a1; uniform vec3 uCam; out vec2 vQ; out vec3 vP; flat out vec4 vC; void main(){ float k=a1.w, c=cos(a0.w), s=sin(a0.w); vec2 q=position.xz; if(k<0.) q.y+=.92; vQ=q; vec2 l=q*a0.z*(k<0.?vec2(.62,1.):vec2(1.)), w=a0.xy+vec2(l.x*c+l.y*s,l.y*c-l.x*s); float h=max(hAt(w),0.)+.12+max(k,0.); vP=vec3(w.x,h+distance(uCam,vec3(w.x,h,w.y))*.0032,w.y); vC=a1; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }',
      fs: LIT + `in vec2 vQ; in vec3 vP; flat in vec4 vC; uniform sampler2D tM; void main(){ float r=length(vQ), f; if(vC.w<0.){ float x=abs(vQ.x)/(.16+vQ.y*.42); f=smoothstep(1.,.2,x)*smoothstep(1.92,.3,vQ.y)*smoothstep(-.02,.16,vQ.y)*1.3; } else { f=1./(1.+r*r*7.)-.125; f=max(f,0.)*1.15; } if(f<.004) discard;
        vec3 al=texture(tM,vP.xz/uWS).rgb; al=al*al+.03; float n=.75+texture(tD,vP.xz*.13).r*.5; vec3 o=vC.rgb*al*f*n*fowAt(vP);
        #ifdef DIRECT
        o=pow(o,vec3(1./2.2))*.55;
        #endif
        oC=vec4(o,0.); }`,
    });
    const me = this.m = new THREE.Mesh(g, m); me.frustumCulled = false; me.visible = false; me.renderOrder = 7; gfx.scene.add(me);
  }
  get on() { return U.uNight.value > .08; }
  /** a round pool; lift raises it onto paving */
  pool(x, z, r, c, k = 1, lift = 0) { this.put(x, z, r, 0, c, k, lift); }
  /** headlights of a vehicle looking along yaw */
  beam(x, z, r, yaw, c, k = 1) { this.put(x, z, r, yaw, c, k, -1); }
  put(x, z, r, yaw, c, k, w) { if (this.n >= CAP) return; const i = this.n++ * 8, a = this.a, q = k * U.uNight.value; a[i] = x; a[i + 1] = z; a[i + 2] = r; a[i + 3] = yaw; a[i + 4] = c[0] * q; a[i + 5] = c[1] * q; a[i + 6] = c[2] * q; a[i + 7] = w; }
  end() { const n = this.n; this.geo.instanceCount = n; this.m.visible = n > 0; if (n) { this.b.clearUpdateRanges(); this.b.addUpdateRange(0, n * 8); this.b.needsUpdate = true; } this.n = 0; }
}
