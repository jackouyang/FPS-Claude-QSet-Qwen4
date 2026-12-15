import * as THREE from 'three';
import { NOISE } from './common.js';
const R = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), V3 = THREE.Vector3;
// ---- 8x8 flipbook: 64 frames of a ray-marched, curling puff. R density, G heat, BA normal
function flipbook(renderer, size) {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, vertexShader: 'out vec2 u;uniform vec2 c;void main(){u=position.xy;gl_Position=vec4((position.xy*.5+.5+c)/4.-1.,0.,1.);}', uniforms: { c: { value: new THREE.Vector2() }, f: { value: 0 } },
    fragmentShader: `precision highp float;in vec2 u;out vec4 o;uniform float f;${NOISE}
vec3 curl(vec3 p){float e=.15;float a=fbm3(p+vec3(0,e,0))-fbm3(p-vec3(0,e,0)),b=fbm3(p+vec3(0,0,e)+9.)-fbm3(p-vec3(0,0,e)+9.),c=fbm3(p+vec3(e,0,0)+4.)-fbm3(p-vec3(e,0,0)+4.);return vec3(a-b,c-a,b-c)/(2.*e);}
float den(vec3 p){float t=f;vec3 q=p+curl(p*1.15+vec3(0.,-t*.9,t*.35))*(.2+.34*t);float n=fbm3(q*2.3+vec3(3.,-t*1.5,t*.8)),b=abs(fbm3(q*4.4+vec3(t,0.,7.))-.5)*2.;float r=length(p*vec3(1.,1.06,1.));
 return smoothstep(.0,.3,(.74-r*.92)+(n-.5)*1.45-b*.28-t*.17);}
void main(){vec2 q=u*1.02;float T=1.,D=0.,H=0.;vec3 N=vec3(0.);float j=h21(gl_FragCoord.xy);for(int i=0;i<26;i++){float z=1.-(float(i)+j)/13.;vec3 p=vec3(q,z);if(dot(p,p)>1.)continue;float d=den(p);if(d>.01){float a=1.-exp(-d*.5);float e=.11;vec3 g=vec3(den(p+vec3(e,0,0))-d,den(p+vec3(0,e,0))-d,den(p+vec3(0,0,e))-d);
 N-=g*T*a;float core=fbm3(p*3.1+vec3(11.,-f*2.,f));H+=T*a*smoothstep(.27,.68,core+(.62-length(p))*.5);T*=1.-a;if(T<.02)break;}}
 D=1.-T;N=normalize(N+vec3(0.,0.,.12));float ed=smoothstep(1.,.82,length(u));o=vec4(D*ed,clamp(H/max(D,.01),0.,1.),N.xy*.5+.5);}` });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene().add(q), cam = new THREE.Camera(); q.frustumCulled = false; const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(rt); renderer.clear();
  rt.texture.generateMipmaps = false;
  for (let i = 0; i < 64; i++) { if (i === 63) rt.texture.generateMipmaps = true; m.uniforms.c.value.set(i % 8, i >> 3); m.uniforms.f.value = i / 63; renderer.render(s, cam); }
  renderer.setRenderTarget(null); renderer.autoClear = ac; m.dispose(); q.geometry.dispose(); return rt;
}
// ---- GPU particles: CPU writes birth data only, all motion is evaluated in the vertex shader
const PV = `in vec3 position;in vec4 iP,iV,iA,iB,iC;uniform mat4 viewMatrix,projectionMatrix;uniform float uT;uniform vec3 uWind;out vec2 vUv;out vec4 vC;out vec3 vI;out float vZ;out vec2 vL;out vec3 vWp;
// iP pos,birth  iV vel,life  iA size0,size1,drag,gravity  iB rot,spin,seed,turb  iC rgb,param
${NOISE}
void main(){float a=uT-iP.w,k=a/iV.w;if(k<0.||k>=1.){gl_Position=vec4(0.,0.,-9.,1.);return;}
float dr=iA.z,e=dr>.01?(1.-exp(-dr*a))/dr:a;vec3 p=iP.xyz+iV.xyz*e;p.y-=.5*iA.w*a*a*(dr>.01?1./(1.+dr*a*.35):1.);
vec3 q=p*.5+vec3(0.,-uT*.18,iB.z*7.);p+=(vec3(vn3(q),vn3(q+17.),vn3(q+31.))-.5)*2.*iB.w*min(a,3.);p+=uWind*a*a/(a+1.5)*step(.001,iB.w)*step(iA.w,0.1);
vec3 v=iV.xyz*exp(-dr*a)-vec3(0.,iA.w*a,0.);
#ifdef BOUNCE
if(p.y<.02){p.y=.02+abs(sin(a*9.+iB.z))*.12*exp(-a*2.5);}
#endif
float s=mix(iA.x,iA.y,1.-pow(1.-k,2.6));vec4 m=viewMatrix*vec4(p,1.);
#ifdef STREAK
vec3 vv=(viewMatrix*vec4(v,0.)).xyz;float sp=length(vv);vec2 d=sp>.01?normalize(vv.xy+1e-4):vec2(0.,1.);vec2 n=vec2(-d.y,d.x);float len=s+min(sp*.022,1.1);m.xy+=d*position.y*len+n*position.x*s;
#else
float r=iB.x+iB.y*(1.-exp(-a*.8));float cr=cos(r),sr=sin(r);m.xy+=mat2(cr,sr,-sr,cr)*position.xy*s;vL=vec2(cr,sr);
#endif
vUv=position.xy*.5+.5;vC=iC;vI=vec3(k,iB.z,a);vZ=-m.z;vWp=p;gl_Position=projectionMatrix*m;}`;
const PF = `precision highp float;in vec2 vUv;in vec4 vC;in vec3 vI;in float vZ;in vec2 vL;in vec3 vWp;out vec4 o;uniform sampler2D tDepth,tFlip;uniform vec2 uRes,uNF;uniform vec3 uSunV;uniform vec4 uL[3];uniform vec3 uLC[3];uniform float uT;
${NOISE}
float soft(float w){float d=texture(tDepth,gl_FragCoord.xy/uRes).r*2.-1.;float z=2.*uNF.x*uNF.y/(uNF.y+uNF.x-d*(uNF.y-uNF.x));return clamp((z-vZ)/w,0.,1.);}
vec4 flip(float f){f=clamp(f,0.,62.99);float i=floor(f);vec2 u=clamp(vUv,.01,.99);vec2 a=vec2(mod(i,8.),floor(i/8.)),b=vec2(mod(i+1.,8.),floor((i+1.)/8.));return mix(texture(tFlip,(a+u)/8.),texture(tFlip,(b+u)/8.),f-i);}
vec3 bb(float t){return vec3(1.,.30,.055)*smoothstep(0.,.45,t)*1.2+vec3(1.,.40,.085)*smoothstep(.35,.8,t)*2.6+vec3(1.,.66,.3)*smoothstep(.74,1.,t)*4.5;}
`;
const KIND = {
  // lit smoke that can carry heat: vC.rgb albedo, vC.a initial heat
  smoke: [PF + `uniform float uFl;void main(){float k=vI.x;vec4 t=flip((.04+.94*pow(k,.6))*63.);float n=fbm(vUv*3.+vI.y*19.+vI.z*.12);float a=t.r*smoothstep(0.,.035,k)*pow(1.-k,.9)*smoothstep(k*.6-.16,k*.6+.3,t.r*.75+n*.5);
vec2 N2=t.ba*2.-1.;N2=mat2(vL.x,vL.y,-vL.y,vL.x)*N2;vec3 N=vec3(N2,sqrt(max(0.,1.-dot(N2,N2))));float tr=1.-t.r;float s=max(0.,dot(N,uSunV)*.55+.45);vec3 L=vec3(.30,.34,.42)*(.6+.4*N.y)+vec3(2.6,1.2,.5)*s*s*s+vec3(2.6,1.1,.42)*tr*pow(max(-uSunV.z,0.),3.);
for(int i=0;i<3;i++){vec3 d=uL[i].xyz-vWp;L+=uLC[i]*uL[i].w/(1.2+dot(d,d))*(.45+.55*t.g);}
vec3 c=vC.rgb*L*(.45+.5*t.g+.35*n);float heat=vC.a*exp(-vI.z*2.6);float ht=clamp(heat*(t.g*1.5+.12)-(1.-heat)*.25*n,0.,1.);c+=bb(ht)*ht*1.5;a*=soft(.9)*smoothstep(.25,1.6,vZ);o=vec4(c*a,a);}`],
  // turbulent flame: emission dominates, erodes from the edges and cools to soot
  fire: [PF + `void main(){float k=vI.x;vec4 t=flip((.02+.8*k)*63.);float n=fbm(vUv*4.2+vec2(vI.y*13.,-vI.z*2.2));float er=smoothstep(k*.95-.1,k*.95+.22,t.r*.72+n*.42);float a=t.r*er*soft(.6)*smoothstep(0.,.02,k);
float T=clamp(vC.a*(1.12-k*1.12)*(t.g*1.2+.2)+(n-.5)*.95+(t.a-.5)*.3-.2*smoothstep(0.,.25,k)-.04,0.,1.);vec3 c=bb(T)*vC.rgb*(.32+.95*T);c+=vec3(.03,.024,.02)*(1.-T);float oc=mix(.95,.62,T);o=vec4(c*a,a*oc);}`],
  spark: [PF + `void main(){vec2 p=vUv*2.-1.;float a=exp(-p.x*p.x*5.)*smoothstep(1.,.2,abs(p.y));float k=vI.x;float tw=.6+.4*sin(vI.z*40.+vI.y*50.);vec3 c=mix(vC.rgb,vC.rgb*vec3(1.,.28,.07),smoothstep(0.,.7,k))*vC.a*pow(1.-k,1.4)*tw;o=vec4(c*a*soft(.08),0.);}`, 'STREAK'],
  ember: [PF + `void main(){float d=length(vUv*2.-1.);float a=smoothstep(1.,0.,d);a*=a;float k=vI.x;float tw=.35+.65*vn(vec2(vI.z*7.,vI.y*90.));o=vec4(mix(vec3(1.,.42,.12),vec3(.8,.09,.02),k)*vC.a*a*tw*(1.-k*k)*soft(.1),0.);}`],
  chip: [PF + `void main(){vec2 p=vUv*2.-1.;float an=atan(p.y,p.x);float r=.68+.2*sin(an*2.+vI.y*40.)+.1*sin(an*5.+vI.y*17.);float a=smoothstep(r,r-.12,length(p))*smoothstep(1.,.85,vI.x)*soft(.04);float sh=.5+.5*dot(normalize(vec2(p.x,p.y)+.001),vec2(-.5,.8));vec3 c=vC.rgb*(vec3(.12,.14,.17)+vec3(1.,.55,.28)*sh*.7);c+=vec3(1.,.28,.06)*vC.a*exp(-vI.z*2.2)*3.;o=vec4(c*a,a);}`, 'BOUNCE'],
  glow: [PF + `void main(){vec2 p=vUv*2.-1.;float r=length(p),an=atan(p.y,p.x);float st=pow(.5+.5*vn(vec2(an*2.2+vI.y*50.,vI.y*9.)),2.);float ray=pow(vn(vec2(an*6.+vI.y*80.,3.)),5.)*smoothstep(1.,.1,r)*2.;float a=(exp(-r*r*16.)*2.4+exp(-r*5.)*st*.8+ray*.35)*smoothstep(1.,.6,r)*pow(1.-vI.x,2.);o=vec4(vC.rgb*vC.a*a*soft(.25),0.);}`],
  drop: [PF + `void main(){vec2 p=vUv*2.-1.;float a=exp(-p.x*p.x*6.)*smoothstep(1.,.1,abs(p.y))*(1.-vI.x)*soft(.05)*.65;o=vec4(vC.rgb*a*vC.a,a*.35);}`, 'STREAK'],
  heat: [PF + `void main(){vec4 t=flip(vI.x*50.);float a=t.r*(1.-vI.x)*smoothstep(0.,.05,vI.x)*soft(.5);vec2 n=vec2(vn(vWp.xz*3.+vUv*9.+vec2(0.,-vI.z*5.)),vn(vUv*9.+30.+vec2(vI.z*2.,-vI.z*5.)))-.5;o=vec4(n*a*vC.a/max(vZ*.16,1.),0.,0.);}`],
};
class Pool {
  constructor(fx, kind, n, order, layer = 1) {
    const [fs, def] = KIND[kind]; this.n = n; this.i = 0; this.fx = fx; this.lo = n; this.hi = -1; this.until = 0;
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
    this.a = ['iP', 'iV', 'iA', 'iB', 'iC'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); this.a[0].array.fill(-999);
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: (def ? `#define ${def}\n` : '') + 'precision highp float;\n' + PV, fragmentShader: fs, uniforms: fx.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: kind === 'heat' ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
    const s = this.mesh = new THREE.Mesh(g, m); s.frustumCulled = false; s.renderOrder = order; s.layers.set(layer); s.visible = false; fx.scene.add(s);
  }
  // p position, v velocity, o {life,s0,s1,drag,grav,rot,spin,turb,delay}, colour r,g,b,param
  add(x, y, z, vx, vy, vz, life, s0, s1, drag, grav, turb, r, g, b, w, spin = 1, delay = 0) {
    const i = this.i * 4, [P, V, A, B, C] = this.a; const t = this.fx.time + delay; this.until = Math.max(this.until, t + life);
    P.array[i] = x; P.array[i + 1] = y; P.array[i + 2] = z; P.array[i + 3] = t; V.array[i] = vx; V.array[i + 1] = vy; V.array[i + 2] = vz; V.array[i + 3] = life;
    A.array[i] = s0; A.array[i + 1] = s1; A.array[i + 2] = drag; A.array[i + 3] = grav; B.array[i] = R(6.283); B.array[i + 1] = R(-spin, spin); B.array[i + 2] = Math.random(); B.array[i + 3] = turb; C.array[i] = r; C.array[i + 1] = g; C.array[i + 2] = b; C.array[i + 3] = w;
    this.lo = Math.min(this.lo, this.i); this.hi = Math.max(this.hi, this.i); this.i = (this.i + 1) % this.n;
  }
  flush() { this.mesh.visible = this.until > this.fx.time; if (this.hi < 0) return; for (const a of this.a) { if (a.updateRanges.length > 6) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); } else a.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); a.needsUpdate = true; } this.lo = this.n; this.hi = -1; }
  clear() { this.a[0].array.fill(-999); this.lo = 0; this.hi = this.n - 1; this.until = 0; }
}
// ---- decals: projected-looking quads, drawn in the main pass so they receive light and shadow
class Decals {
  constructor(scene, n) {
    const g = new THREE.PlaneGeometry(1, 1), m = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, roughness: .9 });
    this.n = n; this.i = 0; this.d = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('iD', this.d); this.u = { uT: { value: 0 } };
    m.onBeforeCompile = s => { s.uniforms.uT = this.u.uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nin vec4 iD;out vec4 vD;out vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD=iD;vQ=position.xy*2.;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nin vec4 vD;in vec2 vQ;uniform float uT;${NOISE}`).replace('#include <color_fragment>', `
float r=length(vQ),an=atan(vQ.y,vQ.x),sd=vD.y*60.,ag=uT-vD.z;float n=fbm(vQ*3.+sd);float A=0.;vec3 c=vec3(.02);vec3 em=vec3(0.);
if(vD.x<.5){float e=r+(n-.5)*.7;A=smoothstep(.62,.2,e);c=mix(vec3(.035,.033,.03),vec3(.3,.28,.25),smoothstep(.12,.4,e)*step(.45,n));A=max(A*.95,smoothstep(.95,.3,e)*.35);}
else if(vD.x<1.5){A=smoothstep(.9,.05,r+(n-.5)*.5)*.85;float h=smoothstep(.2,.08,r);c=mix(vec3(.018,.016,.016),vec3(.5,.48,.45),h*.8);em=vec3(1.,.25,.04)*smoothstep(.34,.0,r)*exp(-ag*1.6)*9.;}
else if(vD.x<2.5){float ca=1.;float sp=abs(fract(an*(1.4+floor(vD.y*3.))+n*.6+vn(vec2(r*5.,sd))*.5)-.5);float rg=abs(fract(r*3.6+n*.8)-.5);ca=max(smoothstep(.05,.0,sp*r)*smoothstep(1.,.2,r),smoothstep(.06,.0,rg*.6)*step(.55,vn(vec2(an*3.,sd+floor(r*3.6))))*step(r,.75));A=max(ca*.85,smoothstep(.16,.1,r+n*.05));c=mix(vec3(.75,.8,.82),vec3(.01),smoothstep(.15,.1,r+n*.05));}
else{float ray=fbm(vec2(an*3.5+sd,r*1.2));float e=r+(n-.5)*.55+(ray-.5)*.75;A=smoothstep(.92,.22,e)*.96;c=mix(vec3(.008,.007,.007),vec3(.05,.043,.038),smoothstep(.3,.8,e+n*.2));float cr=smoothstep(.045,.0,abs(fbm(vQ*2.6+sd*2.)-.5));em=vec3(1.,.2,.03)*(cr*smoothstep(.62,.1,r)+pow(vn(vQ*22.+sd),9.)*2.*smoothstep(.75,.2,r))*exp(-ag*.42)*(.6+.4*vn(vec2(ag*3.,r*4.)))*7.;}
diffuseColor=vec4(c,A*vD.w);`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=em;'); };
    const q = this.mesh = new THREE.InstancedMesh(g, m, n); q.frustumCulled = false; q.receiveShadow = true; q.renderOrder = 1; q.count = 0; scene.add(q); this.o = new THREE.Object3D(); this.k = 0;
  }
  add(p, n, size, kind, time, op = 1) { const o = this.o, i = this.i; this.k = (this.k + 1) % 16; o.position.copy(p).addScaledVector(n, .006 + this.k * .0006); o.lookAt(o.position.x + n.x, o.position.y + n.y, o.position.z + n.z); o.rotateZ(R(6.28)); o.scale.setScalar(size); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); this.mesh.instanceMatrix.needsUpdate = true; this.d.setXYZW(i, kind, Math.random(), time, op); this.d.needsUpdate = true; this.i = (i + 1) % this.n; this.mesh.count = Math.min(this.n, this.mesh.count + 1); }
  clear() { this.mesh.count = this.i = 0; }
}
export class FX {
  constructor({ renderer, scene, camera, pipeline, audio, ground, isWater, quality = 1 }) {
    Object.assign(this, { scene, camera, pipe: pipeline, audio, ground, isWater, q: quality }); this.time = 1; this.trauma = 0; this.kick = 0; this.late = [];
    const U = v => ({ value: v }); this.flip = flipbook(renderer, 2048);
    this.u = { uT: U(1), uWind: U(new V3(.55, .05, .3)), tDepth: U(null), tFlip: U(this.flip.texture), uRes: U(new THREE.Vector2()), uNF: U(new THREE.Vector2()), uSunV: U(new V3()), uL: U([0, 1, 2].map(() => new THREE.Vector4())), uLC: U([0, 1, 2].map(() => new THREE.Color())), uFl: U(0) };
    const P = (k, n, o, l) => new Pool(this, k, n, o, l);
    this.dust = P('smoke', 700, 1); this.far = P('smoke', 260, 0); this.trail = P('smoke', 900, 2); this.smoke = P('smoke', 1000, 2); this.fire = P('fire', 900, 3); this.chip = P('chip', 900, 4); this.drop = P('drop', 500, 5); this.ember = P('ember', 1600, 6); this.spark = P('spark', 1800, 7); this.glow = P('glow', 90, 8); this.heat = P('heat', 120, 1, 2);
    this.pools = [this.far, this.trail, this.dust, this.smoke, this.fire, this.chip, this.drop, this.ember, this.spark, this.glow, this.heat]; this.decals = new Decals(scene, 260);
    // three pooled lights always in the scene, so shaders never recompile
    this.lights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffa050, 0, 45, 2); l.t = 9; l.dur = 1; l.peak = 0; l.mode = 0; scene.add(l); return l; });
    const bg = new THREE.CylinderGeometry(.012, .03, 1, 6, 1, true); bg.rotateX(Math.PI / 2); bg.translate(0, 0, .5); this.bolts = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; m.t = 1; m.frustumCulled = false; scene.add(m); return m; }); this.bi = 0;
    this.a = new V3(); this.b = new V3(); this.c = new V3();
  }
  light(pos, color, peak, dur, mode = 0) { const L = this.lights; const l = mode ? (L[1].peak * Math.max(0, 1 - L[1].t / L[1].dur) < L[2].peak * Math.max(0, 1 - L[2].t / L[2].dur) ? L[1] : L[2]) : L[0]; l.position.copy(pos); l.color.set(color); l.peak = peak; l.dur = dur; l.t = 0; l.mode = mode; l.seed = R(50); }
  // random unit vector around n, spread 0..1
  dir(n, s) { const a = this.a.set(R(-1, 1), R(-1, 1), R(-1, 1)).normalize().multiplyScalar(s); return a.add(n).normalize(); }
  sparks(p, n, count, power = 1) { count = count * this.q | 0; for (let i = 0; i < count; i++) { const d = this.dir(n, 1.05), s = R(2, 11) * power; this.spark.add(p.x, p.y, p.z, d.x * s, d.y * s + 1, d.z * s, R(.18, .75), R(.004, .011), .003, 1.6, 9, 0, 1, .72, .36, R(8, 26)); } }
  arc(p) { for (let i = 0; i < 5; i++) { const d = this.dir(this.b.set(0, 0, 0), 1); for (let j = 0; j < 4; j++) this.spark.add(p.x + d.x * j * .09 + R(-.04, .04), p.y + d.y * j * .09 + R(-.04, .04), p.z + d.z * j * .09, d.x * 2 + R(-2, 2), d.y * 2 + R(-2, 2), d.z * 2, R(.05, .14), .008, .004, 1, 0, 0, .55, .75, 1, 22, 1, i * .03); } this.glow.add(p.x, p.y, p.z, 0, 0, 0, .09, .35, .2, 0, 0, 0, .5, .7, 1, 2); }
  smokePuff(p, s = 1) { this.trail.add(p.x + R(-.1, .1), p.y, p.z + R(-.1, .1), R(-.2, .2), R(.5, 1.1), R(-.2, .2), R(1.2, 2.4), .12 * s, .75 * s, .6, -.12, .35, .05, .05, .052, R(.1), .7); }
  steam(p) { this.dust.add(p.x, p.y, p.z, R(-.2, .2), R(.5, 1), R(-.2, .2), R(3, 5), .25, 1.8, .5, -.05, .4, .3, .31, .33, 0, .4); }
  column(p, ago = 0) { this.far.add(p.x + R(-3, 3), p.y, p.z + R(-3, 3), R(-.6, .6), R(3, 4.5), R(-.6, .6), 34, 4, 24, .03, 0, 1.2, .04, .04, .045, 0, .25, -ago); }
  muzzle(p, d, color = 0xff9a3c) {
    const k = R(.75, 1.3); this.light(p, color, 55 * k, .075); this.glow.add(p.x, p.y, p.z, d.x, d.y, d.z, R(.035, .06), .2 * k, .36 * k, 0, 0, 0, 1, .62, .28, 9 * k, 0);
    for (let i = 0; i < 3; i++) { const f = R(.05, .3); this.glow.add(p.x + d.x * f, p.y + d.y * f, p.z + d.z * f, d.x * 4, d.y * 4, d.z * 4, R(.025, .05), R(.05, .12), R(.08, .2), 0, 0, 0, 1, .5, .18, R(3, 7), 0); }
    for (let i = 0; i < 9 * this.q; i++) { const v = this.dir(d, .4), s = R(3, 13); this.spark.add(p.x, p.y, p.z, v.x * s, v.y * s, v.z * s, R(.06, .26), R(.002, .005), .002, 3, 4, 0, 1, .68, .34, R(6, 18)); }
    for (let i = 0; i < 2; i++) this.dust.add(p.x, p.y, p.z, d.x * R(.5, 2) + R(-.2, .2), R(.2, .6), d.z * R(.5, 2) + R(-.2, .2), R(.7, 1.5), .03, R(.22, .42), 2.5, -.1, .25, .12, .115, .11, .12, 1);
    this.heat.add(p.x, p.y, p.z, d.x * .6, .5, d.z * .6, .4, .12, .4, 1, 0, 0, 0, 0, 0, .012);
  }
  bolt(a, b, color = 0xffa648) { const m = this.bolts[this.bi++ % 10]; m.position.copy(a); m.lookAt(b); m.len = a.distanceTo(b); m.t = 0; m.col = color; m.visible = true; m.life = R(.07, .11); this.c.subVectors(b, a); for (let i = 0, n = Math.min(14, m.len * .7); i < n; i++) { const f = Math.random(); this.ember.add(a.x + this.c.x * f, a.y + this.c.y * f, a.z + this.c.z * f, R(-.3, .3), R(-.1, .4), R(-.3, .3), R(.2, .6), .012, .004, 1, 0, .3, 1, 1, 1, R(3, 9)); } }
  impact(mat, p, n) {
    const q = this.q, D = this.decals, T = this.time; if (mat === 'ground') mat = this.isWater(p.x, p.z) ? 'water' : p.x < -5.5 || p.x > 7.5 ? 'dirt' : 'concrete'; this.audio.impact(mat, p); this.light(this.c.copy(p).addScaledVector(n, .25), mat === 'water' ? 0xcfe0ff : 0xff9a44, mat === 'metal' ? 24 : 10, .09);
    const chips = (c, r, g, b, sz, pw, heat = 0) => { for (let i = 0; i < c * q; i++) { const d = this.dir(n, .95), s = R(1, 6) * pw; this.chip.add(p.x, p.y, p.z, d.x * s, d.y * s + 1, d.z * s, R(.6, 1.7), R(.3, 1) * sz, R(.3, 1) * sz, .5, 10, 0, r * R(.7, 1.2), g * R(.7, 1.2), b * R(.7, 1.2), heat, 14); } };
    const puff = (c, r, g, b, sz, pw, life) => { for (let i = 0; i < c; i++) { const d = this.dir(n, .6), s = R(.4, 2.6) * pw; this.dust.add(p.x, p.y, p.z, d.x * s, d.y * s, d.z * s, life * R(.6, 1.3), .05 * sz, R(.35, .85) * sz, 2.6, i % 3 ? .05 : .35, .3, r, g, b, 0, 1.2); } };
    if (mat === 'metal') { this.sparks(p, n, 34, 1.15); chips(6, .25, .24, .23, .018, 1, 1); this.glow.add(p.x, p.y, p.z, 0, 0, 0, .07, .16, .3, 0, 0, 0, 1, .7, .35, 7, 0); puff(2, .1, .1, .1, .5, .5, .9); D.add(p, n, R(.14, .22), 1, T); }
    else if (mat === 'glass') { for (let i = 0; i < 26 * q; i++) { const d = this.dir(n, 1.1), s = R(.6, 4.5); this.chip.add(p.x + R(-.12, .12), p.y + R(-.12, .12), p.z, d.x * s, d.y * s + .8, d.z * s, R(.8, 1.9), R(.006, .035), R(.006, .03), .4, 10, 0, .75, .9, .95, 0, 16); } this.sparks(p, n, 5, .5); puff(2, .4, .43, .45, .5, .6, .8); this.heat.add(p.x, p.y, p.z, 0, 0, 0, .25, .2, .5, 0, 0, 0, 0, 0, 0, .05); D.add(p, n, R(.4, .75), 2, T); }
    else if (mat === 'water') { for (let i = 0; i < 34 * q; i++) { const a = R(6.28), s = R(.3, 1.9), u = R(1.5, 5.2); this.drop.add(p.x, .02, p.z, Math.cos(a) * s, u, Math.sin(a) * s, R(.35, .85), R(.006, .016), .005, .4, 10, 0, .5, .56, .62, 1); } puff(3, .4, .42, .45, .55, .7, .6); this.ground?.ripple(p.x, p.z, 1); }
    else if (mat === 'dirt') { puff(7, .17, .125, .085, 1.05, 1.1, 1.9); chips(22, .12, .085, .055, .026, 1.05); D.add(p, n, R(.2, .35), 0, T, .7); }
    else { puff(7, .42, .4, .37, 1, 1, 2.2); chips(16, .42, .4, .37, .024, 1); this.sparks(p, n, 7, .7); D.add(p, n, R(.15, .27), 0, T); }
  }
  shake(p, power) { const d = this.camera.getWorldPosition(this.c).distanceTo(p); const k = power / (1 + d * d * .012); this.trauma = Math.min(1, this.trauma + k); return d; }
  explosion(p, size = 1, power = .4) {
    const S = size * 1.5;
    const q = this.q, fl = p.y < 2.6 * S, T = this.time, n = k => Math.max(1, k * q * Math.min(1.15, .45 + S * .6) | 0); const ax = R(-1, 1), az = R(-1, 1), P = this.b.copy(p).clone();
    const d = this.shake(p, .95 * size); this.audio.explosion({ x: p.x, y: p.y, z: p.z }, power); this.pipe.wave(P, size); this.pipe.flash = Math.min(1.5, this.pipe.flash + 1.5 * S / (1 + d * d * .01)); this.kick = Math.min(1, this.kick + S / (1 + d * .12));
    this.light(this.c.copy(p).setY(p.y + 1 * S), 0xff8a3a, 1300 * S, 2.4, 1);
    // 0-50 ms core
    this.glow.add(p.x, p.y, p.z, 0, 0, 0, .09, 1.8 * S, 4.2 * S, 0, 0, 0, 1, .86, .62, 16, 0); this.glow.add(p.x + ax * .3, p.y + .3, p.z + az * .3, 0, 0, 0, .16, 1.2 * S, 3 * S, 0, 0, 0, 1, .55, .2, 8, 0);
    // lobes: asymmetric jets give every blast its own silhouette
    const lobes = Array.from({ length: 4 + R(4) | 0 }, () => ({ d: new V3(R(-1, 1) + ax * .5, R(.05, 1.25), R(-1, 1) + az * .5).normalize(), s: R(4.5, 12) * S }));
    for (const L of lobes) for (let i = 0, m = n(13); i < m; i++) { const f = (i + Math.random()) / m, v = L.s * (.2 + .85 * f), j = R(1.8) * S; this.fire.add(p.x + R(-.25, .25) * S, p.y + R(-.2, .3) * S, p.z + R(-.25, .25) * S, L.d.x * v + R(-j, j), L.d.y * v + R(-j, j) * .8, L.d.z * v + R(-j, j), R(.55, 1.35) * (1.2 - f * .35) * (.6 + .3 * S), R(.35, .75) * S, R(1.1, 2.1) * S * (1.15 - f * .5), R(3.2, 4.6), -R(.6, 2.4), .5, 1, R(.85, 1), R(.8, 1), R(.85, 1.15), 2.2, f * .03); }
    for (let i = 0; i < n(38); i++) { const v = this.dir(this.c.set(0, .55, 0), 1), s = R(1, 5.5) * S; this.fire.add(p.x, p.y, p.z, v.x * s, v.y * s + 1, v.z * s, R(.6, 1.8) * (.6 + .35 * S), R(.45, .85) * S, R(1.3, 2.4) * S, 2.4, -R(1.6, 4), .9, 1, .92, .9, R(.75, 1.05), 2.4, R(.14)); }
    // hot soot -> black rising column; staggered births and lifetimes
    for (let i = 0; i < n(54); i++) { const L = lobes[i % lobes.length], s = L.s * R(.15, .62), g = R(.03, .07); this.smoke.add(p.x + R(-.4, .4) * S, p.y + R(0, .6) * S, p.z + R(-.4, .4) * S, L.d.x * s, L.d.y * s + R(1.2, 3.2) * S, L.d.z * s, R(2.6, 6.5) * (.6 + .4 * S), R(.5, .9) * S, R(1.7, 3.3) * S, 2.1, -R(.25, .75), .55, g, g * .95, g * .92, R(.55, 1), 1.1, R(.05, .4)); }
    for (let i = 0; i < n(46); i++) { const g = R(.04, .1); this.smoke.add(p.x + R(-.6, .6) * S, p.y + R(.2, 1) * S, p.z + R(-.6, .6) * S, R(-.5, .5) * S, R(1.4, 4.6) * S, R(-.5, .5) * S, R(5.5, 12) * Math.min(1.1, .5 + .4 * S), R(.6, 1.1) * S, R(2.6, 4.8) * S, .55, -R(.02, .1), .7, g, g, g * 1.03, R(.12, .45), .6, R(.35, 2.6)); }
    if (fl) { for (let i = 0, m = n(44); i < m; i++) { const a = i / m * 6.283 + R(-.12, .12), s = R(6, 15) * S, g = R(.12, .23); this.dust.add(p.x + Math.cos(a) * .5 * S, .15 + R(.2), p.z + Math.sin(a) * .5 * S, Math.cos(a) * s, R(.2, 1.3), Math.sin(a) * s, R(1.7, 4.6), R(.3, .6) * S, R(1.1, 2.4) * S, R(2.4, 3.4), -.02, .4, g, g * .92, g * .82, 0, 1.1, R(.02, .1)); }
      this.decals.add(this.c.set(p.x, .012, p.z), this.a.set(0, 1, 0), 6.2 * S * R(.85, 1.2), 3, T); if (this.isWater(p.x, p.z)) { this.ground?.ripple(p.x, p.z, 3); for (let i = 0; i < n(60); i++) { const a = R(6.28), s = R(2, 7) * S; this.drop.add(p.x, .05, p.z, Math.cos(a) * s, R(3, 9) * S, Math.sin(a) * s, R(.6, 1.4), R(.012, .03), .01, .5, 10, 0, .5, .55, .6, 1); } } }
    for (let i = 0; i < n(110); i++) { const v = this.dir(this.c.set(ax * .2, .4, az * .2), 1), s = R(5, 27) * S; this.spark.add(p.x, p.y, p.z, v.x * s, v.y * s, v.z * s, R(.35, 1.9), R(.008, .024), .005, R(.8, 1.9), 8, 0, 1, .66, .3, R(9, 30)); }
    for (let i = 0; i < n(60); i++) { const v = this.dir(this.c.set(0, .55, 0), 1), s = R(3, 15) * S, g = R(.03, .16), h = Math.random() < .45 ? R(.5, 1) : 0; this.chip.add(p.x, p.y, p.z, v.x * s, v.y * s, v.z * s, R(1.4, 3.4), R(.015, .085) * S, R(.015, .07) * S, .35, 10, 0, g, g * .95, g * .9, h, 14); }
    for (let i = 0; i < n(90); i++) { const v = this.dir(this.c.set(0, .8, 0), 1), s = R(.6, 6) * S; this.ember.add(p.x + R(-1, 1) * S, p.y + R(0, 1.4) * S, p.z + R(-1, 1) * S, v.x * s, v.y * s + .6, v.z * s, R(1.6, 7), R(.01, .028), .006, 1.3, R(-.16, .25), 1.5, 1, 1, 1, R(5, 16), 1, R(.1, 1.2)); }
    for (let i = 0; i < n(12); i++) this.heat.add(p.x + R(-1, 1) * S, p.y + R(0, 1) * S, p.z + R(-1, 1) * S, R(-1, 1), R(1, 3), R(-1, 1), R(.5, 2.6), .8 * S, R(2, 3.4) * S, 1, 0, 0, 0, 0, 0, .05 * Math.min(1, .8 / S), 1, R(.5));
    // smoke-trailing burning fragments
    for (let i = 0; i < 4 + 3 * S; i++) { const v = this.dir(this.c.set(0, .7, 0), 1), s = R(6, 13) * S; this.late.push({ p: P.clone(), v: new V3(v.x * s, Math.abs(v.y) * s + 2, v.z * s), t: R(.7, 1.6), e: 0 }); }
    if (S > .5) for (let i = 0; i < 3; i++) this.late.push({ fire: P.clone().add(new V3(R(-1.6, 1.6) * S, -p.y + .1, R(-1.6, 1.6) * S)), t: R(4, 9), e: 0 });
  }
  update(dt) {
    this.time += dt; const T = this.time, u = this.u, cam = this.camera; u.uT.value = T; this.decals.u.uT.value = T; u.tDepth.value = this.pipe.rt.depthTexture; u.uNF.value.set(cam.near, cam.far); u.uSunV.value.copy(this.pipe.mEnv.uniforms.uSun.value).transformDirection(cam.matrixWorldInverse);
    for (let i = 0; i < 3; i++) { const l = this.lights[i]; l.t += dt; const k = l.t / l.dur; l.intensity = k >= 1 ? 0 : l.mode ? l.peak * (Math.exp(-l.t * 14) + .34 * Math.exp(-l.t * 2.1) * (.7 + .6 * Math.sin(l.t * 31 + l.seed) * Math.sin(l.t * 17))) * (1 - k) : l.peak * (1 - k) ** 2; u.uL.value[i].set(l.position.x, l.position.y, l.position.z, l.intensity * .035); u.uLC.value[i].copy(l.color); }
    for (const b of this.bolts) if (b.visible) { b.t += dt; const k = b.t / b.life; if (k >= 1) { b.visible = false; continue; } const w = (1 - k) * 1.1; b.scale.set(w, w, b.len); b.material.color.set(b.col).multiplyScalar(9 * (1 - k) ** 2); }
    for (let i = this.late.length; i--;) { const l = this.late[i]; l.t -= dt; l.e += dt; if (l.t <= 0) { this.late.splice(i, 1); continue; }
      if (l.fire) { if (l.e > .07) { l.e = 0; const p = l.fire, s = Math.min(1, l.t * .4); this.fire.add(p.x + R(-.2, .2), p.y, p.z + R(-.2, .2), 0, R(.5, 1.2), 0, R(.4, .8), .16 * s, .34 * s, 1, -1, .4, 1, .9, .8, .9, 1.5); if (Math.random() < .35) this.smokePuff(p, 1.3); } continue; }
      l.v.y -= 10 * dt; l.p.addScaledVector(l.v, dt); if (l.p.y < .06) { l.p.y = .06; l.v.y *= -.3; l.v.x *= .6; l.v.z *= .6; } { const L = l.v.length() * dt, m = Math.min(6, 1 + L / .07 | 0), z = Math.min(1, l.t * 1.6); for (let j = 0; j < m; j++) { const f = j / m * dt, x = l.p.x - l.v.x * f, y = l.p.y - l.v.y * f, w = l.p.z - l.v.z * f; this.fire.add(x, y, w, R(-.2, .2), R(.1, .4), R(-.2, .2), R(.1, .3) * z, .07 * z, .13 * z, 1, -1, .2, 1, .85, .7, 1, 2); if (j % 2 === 0) { const g = R(.05, .09); this.trail.add(x, y, w, R(-.15, .15), R(.1, .4), R(-.15, .15), R(.8, 2), .07, R(.25, .55), 1, -.1, .4, g, g, g, .15, 1); } } } }
    this.trauma = Math.max(0, this.trauma - dt * 1.25); this.kick *= Math.exp(-dt * 5); this.pipe.flash *= Math.exp(-dt * 13); this.pipe.exposure += ((1 - .28 * this.kick) - this.pipe.exposure) * Math.min(1, dt * 7);
    for (const p of this.pools) p.flush();
  }
  resize() { this.u.uRes.value.set(this.pipe.w, this.pipe.h); }
  clear() { this.pools.forEach(p => p.clear()); this.decals.clear(); this.late.length = 0; this.trauma = this.kick = 0; }
}
