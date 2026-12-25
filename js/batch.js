// Instanced drawing of anything with paint codes and moving parts: one draw call per shape.
import * as THREE from 'three';
import { U, LIT } from './gfx.js';
import { NATIONS, MIL } from './data.js';

const VS = /* glsl */`
in vec4 aC,aV,aE,i0,i1,i2,i3; in vec2 aT; uniform float uTime;
vec3 qr(vec4 q, vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
vec3 ry(vec3 v, float a){ float c=cos(a),s=sin(a); return vec3(v.x*c+v.z*s,v.y,v.z*c-v.x*s); }
vec3 rx(vec3 v, float a){ float c=cos(a),s=sin(a); return vec3(v.x,v.y*c+v.z*s,v.z*c-v.y*s); }
void part(inout vec3 p, inout vec3 n){
  int t=int(aV.w+.5); if(t==0) return; vec3 v=aV.xyz/327.;
  if(t==1||t==2||t==7){ if(t==2){ p.z-=i2.z; p=rx(p-v,i2.y)+v; n=rx(n,i2.y); } else if(t==7){ float a=uTime*2.4+i0.x; p=ry(p-v,a)+v; n=ry(n,a); } vec3 c=vec3(aT.x/327.,0.,aT.y/327.); p=ry(p-c,i2.x)+c; n=ry(n,i2.x); }
  else if(t==3){ p=ry(p-v,i2.w)+v; n=ry(n,i2.w); } else if(t==4||t==5){ p=rx(p-v,-i2.w)+v; n=rx(n,-i2.w); } else if(t==6){ float a=uTime*1.1+i0.z; p=ry(p-v,a)+v; n=ry(n,a); }
  else if(t==8||t==9){ float a=sin(i2.x)*i2.y*(t==8?1.:-1.); p=rx(p-v,a)+v; n=rx(n,a); p.y+=max(0.,-a)*.12; } else if(t==10){ float a=i2.z-i2.y*.45+sin(i2.x)*i2.y*.12; p=rx(p-v,a)+v; n=rx(n,a); } else if(t==11){ float a=sin(uTime*1.5+i0.x)*.3; p=rx(p-v,a)+v; n=rx(n,a); }
}
`;
const FS = LIT + /* glsl */`
in vec3 vP,vN,vO,vM; in vec4 vC,vE; flat in vec4 vI; uniform vec3 uFac[12]; uniform vec3 uCamo[36];
void main(){
  int m=int(vC.a*15.94+.5), f=int(vI.x+.5); if(vI.z>-.5&&vO.y>vI.z) discard; vec3 N=normalize(vN), V=normalize(uCam-vP), an=abs(vM); if(!gl_FrontFacing&&(m==1||m==5)) N=-N;
  if(vI.z<-.5){ if(mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)<1.) discard; vec3 g=vI.z>-1.5?vec3(.1,.95,.45):vec3(1.,.13,.08); put(g*(.35+.75*max(dot(N,V),0.)),1.); return; }
  vec2 q=an.y>.62?vO.xz:an.x>.6?vO.zy:vO.xy; vec4 a=texture(tD,q*.047+vI.x*.13), b=texture(tD,q*.31); vec3 c, G=N; float ro=.78, me=0., wear=0., far=smoothstep(260.,60.,distance(uCam,vP)); vec3 em=vec3(0.);
  // rounded, worn edges
  float ed=min(min(vE.x,vE.y),min(vE.z,vE.w)), px=fwidth(ed); bool big=m==5||m==7; float ew=max(big?.1:.05,px*1.1), ek=(1.-smoothstep(0.,ew,ed))*smoothstep(.35,.1,px)*step(ed,3.);
  if(ek>0.&&m!=3&&m!=4){ vec3 A=dFdx(vP),B=dFdy(vP), g=cross(B,G)*dFdx(ed)+cross(G,A)*dFdy(ed); float l=length(g); if(l>1e-9) N=normalize(N-g/l*ek*.75); }
  float near=step(.01,far);
  if(m<3||m==6||m==12){ vec2 u=q*.36+vI.x*.21; vec3 t=texture(tA,vec3(u,9.)).rgb, r=texture(tA,vec3(q*.21+vI.x*.37,10.)).rgb, bn=texture(tB,vec3(u,9.)).rgb; float ch=smoothstep(.1,.32,r.b-r.r*.35)*.5+t.g*.9; if(m!=2) N=bump(N,vP,q,(bn.xy*2.-1.)*1.1*far);
    if(m==0){ int k=f*3; float n1=texture(tD,q*.021+vI.x*.37).r; vec3 cm=mix(uCamo[k],uCamo[k+1],smoothstep(.5,.535,n1+(a.b-.5)*.16)); cm=mix(cm,uCamo[k+2],smoothstep(.575,.605,a.r)); c=mix(vec3(.2,.207,.215),cm*1.25,.42);
      vec2 pc=q/vec2(1.15,.95)+vec2(.37,.21); vec2 id=floor(pc), pf=abs(fract(pc)-.5), pe=(.5-pf)*vec2(1.15,.95); float h=fract(sin(dot(id+vI.x*7.,vec2(41.3,17.7)))*4375.5); c*=.86+.3*h; float ln=min(pe.x,pe.y); float lw=max(.018,fwidth(ln)*.9), lk=(1.-smoothstep(lw*.5,lw*1.4,ln))*far; c*=1.-.3*lk*(.4+.9*h); vec2 bo=abs(pe-.11); float bt=1.-smoothstep(.022,.036,length(bo)); c*=1.+.55*bt*far; if(h>.95&&an.y<.8) c=mix(c,uFac[f]*.3,.75);
      c*=.35+t.g*2.3; ro=.5; me=.45; wear=ch*.62+ek*.62; }
    else if(m==1){ c=uFac[f]*(.12+t.g*.8); if(vO.y>3.&&an.y>.9){ float sx=abs(fract(vO.x/1.3)-.5)*1.3; c*=1.-.3*smoothstep(fwidth(vO.x)+.06,.02,sx)*far*smoothstep(3.2,4.2,vO.y); } ro=.55; me=.15; wear=ch*.5+ek*.55; }
    else if(m==2){ c=vec3(.03)*(.6+t.g*1.6); ro=.8; if(vO.y<1.3){ float tr=smoothstep(.3,.42,abs(fract(vO.z*5.4)-.5)); c=mix(c*.45,vec3(.085,.078,.068)*(.6+t.g*1.5),tr*step(.3,1.-an.x)); wear=ek*.25; } }
    else if(m==6){ c=vec3(.16,.163,.168)*(.5+t.g*1.6); ro=.4; me=.8; wear=ek*.5; }
    else { float n1=texture(tD,q*.017+vI.x*.37).r; c=mix(vec3(.25,.275,.3),vec3(.145,.165,.185),smoothstep(.47,.53,n1+(a.b-.5)*.1)); c=mix(c,uCamo[f*3],.16)*(.55+t.g*1.4); ro=.55; me=.15; wear=ek*.3; }
    float w=smoothstep(.5,.68,wear); c=mix(c,vec3(.42,.415,.4)*(.45+t.g*1.6),w*.85); me=mix(me,.85,w); ro=mix(ro,.38,w); c=mix(c,vec3(.10,.05,.025),smoothstep(.12,.3,r.r-r.b)*.22);
  } else if(m==3){ c=vec3(.012,.018,.022); ro=.07; me=.45; }
  else if(m==4){ c=vC.rgb*vC.rgb; em=c*(.9+uNight*7.); }
  else if(m==5||m==7||m==11){ float ly=m==7?8.:9., sc=m==7?.16:.22; vec3 t=texture(tA,vec3(q*sc+vI.x*.1,ly)).rgb; t*=t; t/=m==7?.24:.115; c=vC.rgb*vC.rgb*mix(vec3(1.),t,m==11?.4:.85)*(.7+a.r*.55); if(m!=11) N=bump(N,vP,q,(texture(tB,vec3(q*sc+vI.x*.1,ly)).xy*2.-1.)*.7*far); ro=.85; c*=1.+ek*.35;
    if(m==5&&vO.y>2.4&&an.y>.35&&an.y<.985&&far>.01){ bool ax=an.x>an.z; float ac=ax?vO.z:vO.x, dn=ax?vO.x:vO.z, fw=fwidth(ac)*2.4; float rb=sin(ac*15.)*smoothstep(1.4,.3,fw*2.4); c*=1.+rb*.16; float sm=smoothstep(.05,.02,abs(fract(dn/2.6)-.5)*2.6)*smoothstep(1.,.2,fwidth(dn)*8.); c*=1.-.35*sm; }
    if(m==7&&an.y>.9){ vec2 jq=abs(fract(vO.xz/4.8+.27)-.5)*4.8, jw=fwidth(vO.xz)*.8+.03; float jn=max(smoothstep(jw.x*1.6,jw.x*.5,jq.x),smoothstep(jw.y*1.6,jw.y*.5,jq.y)); c*=1.-.38*jn*far; float tl=fract(sin(dot(floor(vO.xz/4.8+.77),vec2(41.3,17.7)))*4375.5); c*=.93+.14*tl; c*=1.-.32*smoothstep(.56,.72,texture(tD,q*.09+vI.x*.3).r)*(.4+.6*far); }
    if(m==7){ float st=texture(tD,vec2(q.x*.4,q.y*.02)).r; c*=1.-.3*smoothstep(.5,.7,st)*step(an.y,.5); } }
  else if(m==8){ c=vec3(.05); em=vec3(6.5,2.6,.8)*vI.w; } else if(m==10){ vec2 g=floor(q/vec2(1.6,1.5)); float r=fract(sin(dot(g+vI.x,vec2(41.3,17.7)))*4375.5); c=vec3(.03,.045,.055); ro=.12; me=.3; em=vec3(1.6,1.15,.6)*step(.45,r)*uNight; } else c=vC.rgb;
  float low=smoothstep(1.5,.0,vO.y); if(m<3||m==6){ vec3 mud=texture(tA,vec3(q*.3,0.)).rgb; mud*=mud*1.15; float mk=low*smoothstep(.3,.62,a.r+b.a*.2)*.85+.1*a.r+.35*smoothstep(.55,.8,a.g)*an.y*far*.6; c=mix(c,mud,clamp(mk,0.,.9)); ro=mix(ro,.95,mk); me*=1.-mk; }
  float bu=vI.y; if(bu>0.){ float k=smoothstep(1.-bu*1.05,1.12-bu*.75,a.r*.75+b.g*.35); c=mix(c,vec3(.014,.012,.011),k*.94); ro=mix(ro,.95,k); em*=1.-k; if(bu>.55) em+=vec3(1.7,.42,.06)*smoothstep(.66,.74,b.r)*k*(bu-.55)*(.6+.4*sin(uTime*9.+vP.x*3.)); }
  ro=mix(ro,ro*.5,uWet*step(float(m),9.5)*.7); c*=1.-uWet*.2; float rim=pow(1.-max(dot(N,V),0.),3.); float ao=(.42+.58*smoothstep(-.1,1.7,vO.y))*(.72+.28*(N.y*.5+.5)); vec3 r=lit(c,N,V,ro,me,ao,shadow(vP,N))+em+(uSkyC*.5+uSunC*.06)*rim*.45*ao; if(vI.w>1.5) r+=vec3(1.1,1.,.8)*(vI.w-1.5)*.5; put(veil(r,vP),1.);
}`;

let UM = null, DM = null;
const lin = h => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
export function setupPaint() { const A = [...NATIONS, MIL]; U.uFac.value = [...A.map(f => lin(f.c)), new THREE.Vector3(.5, .5, .5)]; U.uCamo.value = [...A.flatMap(f => f.camo.map(lin)), ...['#777', '#666', '#888'].map(lin)]; }
export function unitMats(gfx) {
  if (!UM) { setupPaint(); UM = gfx.mat({ side: THREE.DoubleSide, vs: VS + 'out vec3 vP,vN,vO,vM; out vec4 vC,vE; flat out vec4 vI; void main(){ vE=aE/400.*i0.w; vec3 p=position,n=normal; part(p,n); vO=position*i0.w; vM=normal; vP=qr(i1,p)*i0.w+i0.xyz; vN=qr(i1,n); vC=aC; vI=i3; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }', fs: FS }); DM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uTime: U.uTime }, vertexShader: VS + 'out float vY; flat out float vZ; void main(){ vec3 p=position,n=normal; part(p,n); vY=position.y*i0.w; vZ=i3.z; gl_Position=projectionMatrix*viewMatrix*vec4(qr(i1,p)*i0.w+i0.xyz,1.); }', fragmentShader: 'in float vY; flat in float vZ; out vec4 o; void main(){ if(vZ<-.5||vY>vZ) discard; o=vec4(1.); }' }); }
  return [UM, DM];
}
export class Batch {
  constructor(gfx, geo, cap = 8, shade = true, mats = unitMats(gfx)) { this.g = gfx; this.geo = geo; this.n = 0; this.alloc(cap); this.m = new THREE.Mesh(geo, mats[0]); this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 4; gfx.scene.add(this.m); if (shade && mats[1]) { this.s = new THREE.Mesh(geo, mats[1]); this.s.frustumCulled = false; this.s.visible = false; gfx.shade.add(this.s); } }
  alloc(cap) { const o = this.a; if (o) { this.geo.dispose(); delete this.geo._maxInstanceCount; } this.cap = cap; this.a = new Float32Array(cap * 16); if (o) this.a.set(o); const b = this.b = new THREE.InstancedInterleavedBuffer(this.a, 16, 1); b.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 4; i++) this.geo.setAttribute('i' + i, new THREE.InterleavedBufferAttribute(b, 4, i * 4)); }
  /** next free slot of 16 numbers: x y z scale | quaternion | turret, gun, recoil, spin | nation, damage, cut, glow */
  slot() { if (this.n >= this.cap) this.alloc(this.cap * 2); return this.n++ * 16; }
  put(x, y, z, s, qx, qy, qz, qw, tu, gu, re, sp, f, da, cut, gl) { const i = this.slot(), a = this.a; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = s; a[i + 4] = qx; a[i + 5] = qy; a[i + 6] = qz; a[i + 7] = qw; a[i + 8] = tu; a[i + 9] = gu; a[i + 10] = re; a[i + 11] = sp; a[i + 12] = f; a[i + 13] = da; a[i + 14] = cut; a[i + 15] = gl; }
  yaw(x, y, z, s, yaw, f, da = 0, cut = 999, gl = 0, tu = 0, gu = 0, re = 0, sp = 0) { this.put(x, y, z, s, 0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2), tu, gu, re, sp, f, da, cut, gl); }
  end(shadow = true) { const n = this.n; this.geo.instanceCount = n; this.m.visible = n > 0; if (this.s) this.s.visible = n > 0 && shadow; if (n) { this.b.clearUpdateRanges(); this.b.addUpdateRange(0, n * 16); this.b.needsUpdate = true; } this.n = 0; }
}
