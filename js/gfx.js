// Renderer core: shared uniforms and lighting code, sun and shadow, sky, post processing, quality levels.
import * as THREE from 'three';
import { clamp, lerp, smooth } from './util.js';
import { WS } from './map.js';

const v3 = (r, g, b) => ({ value: new THREE.Vector3(r, g, b) });
/** uniforms shared by every material in the game */
export const U = {
  uSun: v3(.5, .7, .4), uSunC: v3(2.6, 2.4, 2), uSkyC: v3(.5, .6, .8), uGndC: v3(.25, .22, .18), uHazeC: v3(.6, .7, .8), uHaze: { value: .0002 }, uCam: v3(0, 0, 0), uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uWS: { value: WS },
  tFow: { value: null }, uFow: { value: 1 }, tSh: { value: null }, uShM: { value: new THREE.Matrix4() }, uShI: { value: new THREE.Vector3(1 / 2048, .1, 0) }, tH: { value: null }, tN: { value: null }, tD: { value: null }, tA: { value: null }, tB: { value: null }, tL: { value: null }, uWind: { value: new THREE.Vector2(.8, .4) }, uDist: { value: 200 }, uFac: { value: [] }, uCamo: { value: [] },
};

/** film curve and colour grade, shared by the direct and the post-processed path */
const TONE = /* glsl */`vec3 tone(vec3 x){ x*=.7; x=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); float l=dot(x,vec3(.3,.55,.15)), g=smoothstep(.04,.5,(2.*x.g-x.r-x.b)/(x.r+x.g+x.b+.01)); x=mix(x,vec3(l)*vec3(1.05,1.02,.86),g*.56); x*=mix(vec3(.88,.97,1.12),vec3(1.,1.,.985),smoothstep(0.,.34,l)); return clamp(x,0.,1.); }`;

export const LIT = /* glsl */`
uniform vec3 uSun,uSunC,uSkyC,uGndC,uCam,uHazeC,uShI; uniform float uHaze,uTime,uNight,uWet,uWS,uFow,uDist; uniform sampler2D tFow,tD; uniform highp sampler2DShadow tSh; uniform highp sampler2DArray tA,tB; uniform mat4 uShM;
/** tilt a normal by a photographed relief laid out along q */
vec3 bump(vec3 N, vec3 P, vec2 q, vec2 n){ vec3 a=dFdx(P),b=dFdy(P); vec2 c=dFdx(q),d=dFdy(q); vec3 bp=cross(b,N),ap=cross(N,a), T=bp*c.x+ap*d.x, B=bp*c.y+ap*d.y; float m=max(dot(T,T),dot(B,B)); if(m<1e-20) return N; return normalize(N+(T*n.x+B*n.y)*inversesqrt(m)); }
float cloud(vec3 p){ return 1.-smoothstep(.5,.78,texture(tD,p.xz*.00042+vec2(uTime*.0011,uTime*.0006)).r)*.42; }
float shadow(vec3 p, vec3 n){
  float cl=cloud(p); if(uShI.z<.01) return cl; vec3 c=(uShM*vec4(p+n*uShI.y,1.)).xyz*.5+.5; vec2 e=abs(c.xy-.5); float k=smoothstep(.5,.43,max(e.x,e.y))*uShI.z; if(k<=0.||c.z>=1.) return cl;
  vec2 t=vec2(uShI.x);
#ifdef SOFT
  // the edge follows the slope of the surface, so a wide blur does not shade the surface itself
  vec3 r0=vec3(uShM[0][0],uShM[1][0],uShM[2][0]), r1=vec3(uShM[0][1],uShM[1][1],uShM[2][1]), r2=vec3(uShM[0][2],uShM[1][2],uShM[2][2]); float zz=dot(r2,r2), nz=min(dot(r2,n),-.22*sqrt(zz)); vec2 gd=-vec2(dot(r0,n),dot(r1,n))/dot(r0,r0)*zz/nz;
  float an=6.2832*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), ca=cos(an), sa=sin(an), tx=uShI.y*.625; mat2 m=mat2(ca,sa,-sa,ca);
  // share of the sky towards the sun closed by something well above this point: the further the caster, the softer its edge
  float w=.55/tx, f=0.; w=clamp(w,1.6,5.); for(int i=0;i<4;i++){ vec2 o=m*(i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,.55):vec2(0.,-.55))*w*t; f+=texture(tSh,vec3(c.xy+o,c.z+dot(gd,o)-.0021)); } f=1.-f*.25;
  float R=mix(clamp(.1/tx,1.,2.2),w,f), s=0.; for(int i=0;i<8;i++){ float q=float(i), l=sqrt((q+.5)/8.), b=q*2.39996; vec2 o=m*vec2(cos(b),sin(b))*l*R*t; s+=texture(tSh,vec3(c.xy+o,c.z+dot(gd,o))); } return mix(1.,s*.125,k)*cl;
#else
  float s=texture(tSh,vec3(c.xy+vec2(-.9,-.4)*t,c.z))+texture(tSh,vec3(c.xy+vec2(.4,-.9)*t,c.z))+texture(tSh,vec3(c.xy+vec2(.9,.4)*t,c.z))+texture(tSh,vec3(c.xy+vec2(-.4,.9)*t,c.z)); return mix(1.,s*.25,k)*cl;
#endif
}
/** what a smooth surface mirrors: sky, drifting clouds, dark land below the horizon */
vec3 skyAt(vec3 d){ float h=max(d.y,0.); vec3 c=mix(uHazeC*1.05,uSkyC*1.35,pow(h,.5)); vec2 q=d.xz/(h+.22); float n=texture(tD,q*.06+uTime*.0006).r*.65+texture(tD,q*.17-uTime*.0009).g*.35; c=mix(c,uSunC*.24+uSkyC*1.1,smoothstep(.42,.68,n+uWet*.2)*smoothstep(.02,.25,d.y)*.8); return mix(uGndC*.55,c,smoothstep(-.06,.05,d.y)); }
vec3 lit(vec3 alb, vec3 N, vec3 V, float ro, float me, float ao, float sh){
  float nl=max(dot(N,uSun),0.); vec3 H=normalize(uSun+V); float nh=max(dot(N,H),0.), vh=max(dot(V,H),0.), nv=max(dot(N,V),.02), a=ro*ro, a2=a*a, d=nh*nh*(a2-1.)+1.;
  vec3 F0=mix(vec3(.04),alb,me), F=F0+(1.-F0)*pow(1.-vh,5.); float sp=min(a2/(d*d)*.25/max(.1,vh*vh*(ro+.5)*4.),6.);
  vec3 amb=mix(uGndC,uSkyC,N.y*.5+.5)*ao, R=reflect(-V,N), env=mix(uGndC,uSkyC*1.25+uHazeC*.35*smoothstep(.6,.0,abs(R.y)),smoothstep(-.25,.35,R.y)); float fr=pow(1.-nv,5.);
  return alb*(1.-me)*(uSunC*nl*sh+amb)+F*sp*uSunC*nl*sh+env*(F0+(max(vec3(1.-ro),F0)-F0)*fr)*ao*(1.-ro*.65);
}
float fowAt(vec3 p){ return mix(1.,texture(tFow,p.xz/uWS).r,uFow); }
vec3 veil(vec3 c, vec3 p){
  float f=fowAt(p); float g=dot(c,vec3(.3,.55,.15)); c=mix(vec3(g)*vec3(.8,.92,1.08),c,.3+.7*f)*mix(.34,1.,f);
  float d=distance(p,uCam), h=1.-exp(-d*uHaze*exp(-max(p.y,0.)*.006)); return mix(c,uHazeC,clamp(h,0.,.94));
}
${TONE}
layout(location=0) out vec4 oC;
void put(vec3 c, float a){
#ifdef DIRECT
  c=pow(tone(c),vec3(1./2.2));
#endif
  oC=vec4(c,a);
}
`;
export const HGT = /* glsl */`
uniform highp sampler2D tH; const float HN=769.;
float hAt(vec2 p){ vec2 q=clamp(p/8.,vec2(0.),vec2(HN-1.001)); ivec2 i=ivec2(q); vec2 f=q-vec2(i); float a=texelFetch(tH,i,0).r,b=texelFetch(tH,i+ivec2(1,0),0).r,c=texelFetch(tH,i+ivec2(0,1),0).r,d=texelFetch(tH,i+ivec2(1,1),0).r; return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
`;
export const Q = { low: { tx: 256, dpr: 1.2, sh: 1024, post: 0, ms: 0, tree: .45, part: .5, grass: 0 }, mid: { tx: 512, ao: 1, aoN: 6, dpr: 1.5, sh: 2048, post: 1, ms: 2, tree: .75, part: .8, grass: 1 }, high: { tx: 1024, soft: 1, ao: 1, aoN: 12, dpr: 2, sh: 2048, post: 1, ms: 4, tree: 1, part: 1, grass: 1 }, ultra: { tx: 1024, soft: 1, ao: 1, aoN: 16, dpr: 2, sh: 4096, post: 1, ms: 4, tree: 1, part: 1.3, grass: 1 } };

/** a material that knows the shared uniforms */
export function makeMat(o, direct, soft) {
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: o.vs, fragmentShader: o.fs, uniforms: Object.assign({}, U, o.u || {}), transparent: !!o.tr, depthWrite: o.dw !== undefined ? o.dw : !o.tr, side: o.side || THREE.FrontSide, defines: Object.assign(direct ? { DIRECT: 1 } : {}, soft ? { SOFT: 1 } : {}, o.def || {}), blending: o.bl || THREE.NormalBlending });
  if (o.pre) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; }
  if (o.po) { m.polygonOffset = true; m.polygonOffsetFactor = o.po; m.polygonOffsetUnits = o.po * 2; } if (o.dt === false) m.depthTest = false; return m;
}

const QUAD = new THREE.BufferGeometry(); QUAD.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const QV = 'out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';

export class Gfx {
  constructor(canvas, qn) {
    this.qn = qn; const q = this.q = Q[qn] || Q.high; this.canvas = canvas; this.direct = !q.post;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: this.direct, powerPreference: 'high-performance', stencil: false, alpha: false }); r.autoClear = false; r.info.autoReset = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = false;
    this.maxA = r.capabilities.getMaxAnisotropy(); this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.shade = new THREE.Scene(); this.shade.matrixWorldAutoUpdate = false; this.over = new THREE.Scene(); this.over.matrixWorldAutoUpdate = false;
    this.cam = new THREE.PerspectiveCamera(42, 1, 1, 14000); this.scale = 1; this.fps = 60; this.slow = 0;
    // shadow target
    const s = q.sh, d = new THREE.DepthTexture(s, s, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; this.sRT = new THREE.WebGLRenderTarget(s, s, { depthTexture: d, depthBuffer: true, format: THREE.RedFormat, type: THREE.UnsignedByteType, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); U.tSh.value = d; this.sCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 3000);
    this.sky(); if (!this.direct) this.post(); this.day = 10.5; this.weather = 'clear'; this.shake = 0; this.size();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.dirty = true; });
  }
  mat(o) { return makeMat(o, this.direct, this.q.soft); }
  /** empty the scenes for the next war, keep the renderer */
  reset() { for (const s of [this.scene, this.shade, this.over]) { s.traverse(o => { if (o.geometry) o.geometry.dispose(); }); s.clear(); } this.sky(); this.scale = 1; this.aoOff = 0; this.flash = 0; this.size(); }

  size() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, p = Math.min(devicePixelRatio || 1, this.q.dpr), R = k => [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))], [W, H] = R(p * this.scale), [cw, ch] = this.direct ? [W, H] : R(p); this.dirty = false; this.w = w; this.h = h; this.r.setPixelRatio(1); this.W = W; this.H = H; if (this.canvas.width !== cw || this.canvas.height !== ch) this.r.setSize(cw, ch, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (!this.direct) { this.rt.setSize(W, H); if (this.aoT) this.aoT.setSize(W >> 1, H >> 1); let a = W >> 1, b = H >> 1; for (const t of this.bl) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t[0].setSize(a, b); t[1].setSize(a, b); } }
  }
  /** adapt() runs after a frame is drawn, so it only asks for a new size; render() applies it just before drawing, or the player would see an empty frame.
   * lower the resolution when frames come too slowly, raise it again when there is room */
  adapt(ms) { this.fps = lerp(this.fps, 1000 / Math.max(1, ms), .05); const n = performance.now(); if (n < (this.nextA || 0)) return; this.nextA = n + 1500; if (!this.q.soft && this.fps < 44 && !this.aoOff && !this.direct) { this.aoOff = 1; return; } if (this.fps < 34 && this.scale < .7) this.aoOff = 1; if (this.fps < 40 && this.scale > .5) { this.scale = Math.max(.5, this.scale - .12); this.dirty = true; } else if (this.fps > 57 && this.scale < 1 && ++this.slow > 6) { this.slow = 0; this.scale = Math.min(1, this.scale + .08); this.dirty = true; } }

  sky() {
    const g = new THREE.SphereGeometry(1, 24, 16); this.skyM = this.mat({
      side: THREE.BackSide, dw: false, vs: 'out vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.,1.); gl_Position=p.xyww; }',
      fs: LIT + `in vec3 vD; void main(){ vec3 d=normalize(vD); float h=max(d.y,0.); vec3 c=mix(uHazeC,uSkyC*1.5,pow(h,.45)); float s=max(dot(d,uSun),0.); c+=uSunC*(pow(s,900.)*8.+pow(s,24.)*.12+pow(s,4.)*.05);
        if(d.y>.02){ vec2 q=d.xz/(d.y+.12); float n=texture(tD,q*.05+uTime*.0006).r*.6+texture(tD,q*.13-uTime*.0009).g*.4; float cl=smoothstep(.47,.74,n+uWet*.22)*smoothstep(.02,.2,d.y); c=mix(c,(uSunC*.3+uSkyC*.9)*(1.05-n*.5),cl*.85); if(uNight>.4){ vec2 g=floor(d.xz/(d.y+.3)*170.); float r=fract(sin(dot(g,vec2(12.9,78.2)))*43758.5); c+=step(.9975,r)*(1.-cl)*(uNight-.4)*1.4; } }
        put(c,1.); }` }); const m = new THREE.Mesh(g, this.skyM); m.frustumCulled = false; m.renderOrder = -10; this.scene.add(m);
  }
  post() {
    const f = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }; this.rt = new THREE.WebGLRenderTarget(4, 4, { ...f, samples: this.q.ms }); if (this.q.ao) { const d = this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); d.minFilter = d.magFilter = THREE.NearestFilter; this.aoT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); } this.bl = []; for (let i = 0; i < 4; i++) this.bl.push([new THREE.WebGLRenderTarget(4, 4, { ...f, depthBuffer: false }), new THREE.WebGLRenderTarget(4, 4, { ...f, depthBuffer: false })]);
    const M = (fs, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: QV, fragmentShader: 'in vec2 vUv; layout(location=0) out vec4 oC; uniform sampler2D t0,t1; uniform vec2 px; uniform vec4 k; uniform float uTime;' + fs, uniforms: { t0: { value: null }, t1: { value: null }, px: { value: new THREE.Vector2() }, k: { value: new THREE.Vector4() }, uTime: U.uTime, ...u }, depthTest: false, depthWrite: false });
    this.mDown = M('void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i&1,i>>1)*2.-1.; vec3 s=texture(t0,vUv+o*px).rgb; if(!(s.r+s.g+s.b<1e5)) s=vec3(0.); s=min(s,vec3(24.)); if(k.x>0.){ float l=max(s.r,max(s.g,s.b)); s*=smoothstep(k.x,k.x*2.6,l); } c+=s; } oC=vec4(c*.25,1.); }');
    this.mUp = M('void main(){ vec3 c=texture(t0,vUv).rgb*4.; for(int i=0;i<4;i++){ vec2 o=vec2(i&1,i>>1)*2.-1.; c+=texture(t0,vUv+o*px).rgb*2.; vec2 q=i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1); c+=texture(t0,vUv+q*px*1.6).rgb; } oC=vec4(c/16.*.9+texture(t1,vUv).rgb,1.); }');
    // contact shadow in corners and under hulls, from the depth picture
    this.mAO = M(`uniform highp sampler2D tZ; uniform vec4 pj; float lz(vec2 u){ float d=texture(tZ,u).r; return pj.z*pj.w/(pj.w-d*(pj.w-pj.z)); } vec3 ps(vec2 u){ u=(floor(u/px)+.5)*px; float z=lz(u); return vec3((u*2.-1.)*pj.xy*z,-z); }
      void main(){ vec2 vUv=(floor(gl_FragCoord.xy)*2.+.5)*px; vec3 p=ps(vUv); float z=-p.z; if(z>900.){ oC=vec4(1.,.5,0.,1.); return; } vec3 l=ps(vUv-vec2(px.x,0.)),r=ps(vUv+vec2(px.x,0.)),b=ps(vUv-vec2(0.,px.y)),t=ps(vUv+vec2(0.,px.y)); vec3 dx=abs(l.z-p.z)<abs(r.z-p.z)?p-l:r-p, dy=abs(b.z-p.z)<abs(t.z-p.z)?p-b:t-p; vec3 N=normalize(cross(dx,dy));
        float R=1.25+z*.011, a=0., cv=0., an=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283; vec2 s=R/(z*pj.xy)*.5; s*=min(1.,.09/s.y); for(int i=0;i<AON;i++){ float k=(float(i)+.6)/float(AON), w=an+float(i)*2.4; vec3 v=ps(vUv+vec2(cos(w),sin(w))*k*s)-p; float vv=dot(v,v), vn=dot(v,N); a+=max(0.,vn-.0024*z-.09)/(vv+.06*R)*smoothstep(R*R*5.,R*R*.6,vv); }
        float c=0.; for(int i=0;i<4;i++){ vec2 o=i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1); vec3 v=ps(vUv+o*px*1.5)-p; c+=clamp(dot(v,N)/(length(v)+.001),-1.,1.)*smoothstep(1.6,.3,length(v)/(1.+z*.01)); } oC=vec4(clamp(1.-a*R*2.7/float(AON),0.,1.),clamp(.5-c*.3,0.,1.),0.,1.); }`, { tZ: { value: null }, pj: { value: new THREE.Vector4() } }); this.mAO.defines = { AON: this.q.aoN || 10 };
    this.mFin = M(`uniform sampler2D tO; uniform float uO; ${TONE}
      void main(){ vec2 c=vUv-.5; vec3 a=texture(t0,vUv).rgb; if(!(a.r+a.g+a.b<1e5)) a=vec3(0.); vec3 n=(texture(t0,vUv+vec2(px.x,0.)).rgb+texture(t0,vUv-vec2(px.x,0.)).rgb+texture(t0,vUv+vec2(0.,px.y)).rgb+texture(t0,vUv-vec2(0.,px.y)).rgb)*.25; if(n.r+n.g+n.b<1e5) a=max(a+(a-n)*k.z,0.); if(uO>.01){ vec2 o=px*2.; vec2 v=(texture(tO,vUv+o*vec2(.5,.5)).rg+texture(tO,vUv+o*vec2(-.5,.5)).rg+texture(tO,vUv+o*vec2(.5,-.5)).rg+texture(tO,vUv+o*vec2(-.5,-.5)).rg)*.25; float em=smoothstep(2.,.8,max(a.r,max(a.g,a.b))); a*=mix(1.,mix(1.,v.x*(.72+.56*v.y),uO),em); } a+=texture(t1,vUv).rgb*k.x; a*=1.-dot(c,c)*k.y; a=tone(a+k.w); float g=dot(a,vec3(.3,.59,.11)); a=mix(vec3(g),a,1.1); a=mix(a,a*a*(3.-2.*a),.22); float r=fract(sin(dot(gl_FragCoord.xy+mod(uTime,7.),vec2(12.9898,78.233)))*43758.5453); oC=vec4(pow(a,vec3(1./2.2))+(r-.5)*.016,1.); }`, { tO: { value: null }, uO: { value: 0 } });
    this.qs = new THREE.Scene(); this.qm = new THREE.Mesh(QUAD, this.mDown); this.qm.frustumCulled = false; this.qs.add(this.qm); this.qc = new THREE.Camera(); this.flash = 0;
  }
  pass(m, t0, t1, px, dst) { m.uniforms.t0.value = t0; if (t1) m.uniforms.t1.value = t1; m.uniforms.px.value.copy(px); this.qm.material = m; this.r.setRenderTarget(dst); this.r.render(this.qs, this.qc); }

  /** sun, colours and haze for a time of day (hours) and weather */
  light(zoom) {
    const h = this.day, a = (h - 6) / 12 * Math.PI, el = Math.sin(a), nt = this.night = 1 - smooth(-.06, .2, el), W = { clear: 0, cloud: .45, rain: .8, snow: .6, dust: .5 }[this.weather] || 0; this.wk = lerp(this.wk === undefined ? W : this.wk, W, .01); const w = this.wk;
    const s = U.uSun.value; if (el > -.02) { const y = this.sunYaw || 0, c = Math.cos(y), q = Math.sin(y), X = Math.cos(a) * .82 + .16, Z = .3; s.set(X * c + Z * q, clamp(el * .82, .17, .7), Z * c - X * q).normalize(); } else s.set(-.45, .75, -.35).normalize(); const lo = smooth(.5, .04, Math.max(0, el)) * (1 - nt); this.lo = lo;
    const day = 1 - nt, k = day * (1 - w * .55); U.uSunC.value.set(2.95 * k + .24 * nt, (2.76 - lo * 1.2) * k + .32 * nt, (2.55 - lo * 1.85) * k + .5 * nt); const g = w * .5; U.uSkyC.value.set(lerp(.36, .48, g) * day + .05 * nt + lo * .08, lerp(.44, .52, g) * day + .075 * nt, lerp(.6, .59, g) * day + .14 * nt); U.uGndC.value.set(.25 * day + .02 * nt, .215 * day + .022 * nt, .17 * day + .03 * nt);
    U.uHazeC.value.set((.5 + lo * .34 - w * .06) * day + .03 * nt, (.56 - lo * .04 - w * .06) * day + .045 * nt, (.64 - lo * .2 - w * .08) * day + .085 * nt); if (this.weather === 'dust') { U.uHazeC.value.x += .16 * day; U.uHazeC.value.z -= .3 * day; } U.uNight.value = nt; U.uWet.value = lerp(U.uWet.value, this.weather === 'rain' ? 1 : this.weather === 'cloud' || this.weather === 'snow' ? .35 : 0, .004);
    U.uHaze.value = (.00016 + w * (this.weather === 'dust' ? .0011 : .0004)) * clamp(420 / zoom, .1, 1.6);
  }
  /** fit the shadow map to what the camera looks at */
  shadowFit(x, y, z, ext) {
    const c = this.sCam, s = U.uSun.value, k = ext * 2 / this.q.sh; c.left = c.bottom = -ext; c.right = c.top = ext; c.near = 1; c.far = 2600; c.up.set(0, 0, 1); c.position.set(x + s.x * 1200, y + s.y * 1200, z + s.z * 1200); c.lookAt(x, y, z); c.updateMatrixWorld(); c.updateProjectionMatrix();
    // move in whole texels, or edges crawl
    const p = new THREE.Vector3(0, 0, 0).applyMatrix4(c.matrixWorldInverse), ox = p.x - Math.round(p.x / k) * k, oy = p.y - Math.round(p.y / k) * k; c.translateX(ox); c.translateY(oy); c.updateMatrixWorld(); U.uShM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); U.uShI.value.set(1 / this.q.sh, k * 1.6, this.shOn ? 1 : 0);
  }
  render() {
    const r = this.r; r.info.reset(); if (this.lost) return; if (this.dirty) this.size();
    if (this.shOn) { r.setRenderTarget(this.sRT); r.clear(); r.render(this.shade, this.sCam); }
    r.setRenderTarget(this.direct ? null : this.rt); r.clear(); r.render(this.scene, this.cam);
    if (!this.direct) {
      const v = this._v || (this._v = new THREE.Vector2()); let s = this.rt, w = this.W, h = this.H; for (let i = 0; i < 4; i++) { const d = this.bl[i][0]; this.mDown.uniforms.k.value.x = i ? 0 : 1.7; this.pass(this.mDown, s.texture, null, v.set(1 / w, 1 / h), d); s = d; w = d.width; h = d.height; }
      for (let i = 2; i >= 0; i--) { const d = this.bl[i][1]; this.pass(this.mUp, s.texture, this.bl[i][0].texture, v.set(1 / s.width, 1 / s.height), d); s = d; } this.mFin.uniforms.uO.value = 0; this.aoK = clamp((this.aoK === undefined ? 1 : this.aoK) + (this.aoOff ? -.03 : .03), 0, 1); if (this.aoT && this.aoK > 0) { const c = this.cam, t = Math.tan(c.fov * Math.PI / 360), u = this.mAO.uniforms; u.tZ.value = this.rt.depthTexture; u.pj.value.set(t * c.aspect, t, c.near, c.far); this.pass(this.mAO, null, null, v.set(1 / this.W, 1 / this.H), this.aoT); this.mFin.uniforms.tO.value = this.aoT.texture; this.mFin.uniforms.uO.value = this.aoK; } this.mFin.uniforms.k.value.set(.5, .8, .4, this.flash); this.pass(this.mFin, this.rt.texture, s.texture, v.set(1 / this.W, 1 / this.H), null);
    }
    r.setRenderTarget(null); if (this.over.children.length) r.render(this.over, this.cam);
  }
}
/** small repeatable random textures: R soft noise, G gravel, B rock, A fine grain */
export function detailTexture(n = 512, seed = 5) {
  let s = seed; const rnd = () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9E3779B9 | 0, ((s ^ s >>> 13) >>> 0) / 4294967296);
  const layer = c => { const a = new Float32Array(c * c); for (let i = 0; i < a.length; i++) a[i] = rnd(); return (x, y) => { x *= c; y *= c; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a0 = u * u * (3 - 2 * u), b0 = v * v * (3 - 2 * v), I = (i % c + c) % c, J = (j % c + c) % c, I1 = (I + 1) % c, J1 = (J + 1) % c; return lerp(lerp(a[J * c + I], a[J * c + I1], a0), lerp(a[J1 * c + I], a[J1 * c + I1], a0), b0); }; };
  const A = [4, 8, 16, 32, 64, 128].map(layer), B = [5, 11, 23, 47, 96].map(layer), d = new Uint8Array(n * n * 4); const pts = []; for (let i = 0; i < 420; i++) pts.push([rnd(), rnd(), .3 + rnd() * .7]); const G = 20, grid = Array.from({ length: G * G }, () => []); pts.forEach(p => grid[(p[1] * G | 0) * G + (p[0] * G | 0)].push(p));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n, y = j / n, k = (j * n + i) * 4; let r = 0, a = .5; for (const f of A) { r += f(x, y) * a; a *= .56; } r = clamp((r / 1.12 - .5) * 1.75 + .5, 0, 1);
    // pebbles: distance to the nearest point
    let m = 9; const gx = x * G | 0, gy = y * G | 0; for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const p of grid[(gy + b + G) % G * G + (gx + c + G) % G]) { let dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y); if (dx > .5) dx = 1 - dx; if (dy > .5) dy = 1 - dy; m = Math.min(m, Math.sqrt(dx * dx + dy * dy) / p[2]); }
    const g = clamp(1 - m * 26, 0, 1) * .45 + B[3](x, y) * .35 + B[4](x, y) * .3; let q = 0; a = .55; for (const f of B) { q += (1 - Math.abs(f(x, y) * 2 - 1)) * a; a *= .52; } d[k] = r * 255; d[k + 1] = clamp(g, 0, 1) * 255; d[k + 2] = clamp((q - .42) * 1.7, 0, 1) * 255; d[k + 3] = clamp(.5 + (A[5](x, y) - .5) * .9 + (rnd() - .5) * .34, 0, 1) * 255;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
