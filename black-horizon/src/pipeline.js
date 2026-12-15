import * as THREE from 'three';
import { NOISE, PUDDLE, SUN } from './common.js';
// layer 0: opaque + glass (MSAA HDR) -> AO/SSR/volumetrics -> layer 1: soft particles -> layer 2: distortion -> bloom -> grade
const VS = 'out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const DEPTH = `uniform sampler2D tDepth;uniform mat4 uIP,uIV,uPV;uniform vec3 uCam;uniform vec2 uRes;
vec3 wpos(vec2 u,float d){vec4 v=uIP*vec4(vec3(u,d)*2.-1.,1.);v/=v.w;return(uIV*v).xyz;}
float lin(float d){vec4 v=uIP*vec4(0.,0.,d*2.-1.,1.);return-v.z/v.w;}`;
export const QUALITY = [
  { name: '低', scale: .67, msaa: 0, shadow: 1024, ao: 0, ssr: 0, vol: 0, parts: .4 },
  { name: '中', scale: .85, msaa: 2, shadow: 2048, ao: 6, ssr: 18, vol: 10, parts: .7 },
  { name: '高', scale: 1, msaa: 4, shadow: 2048, ao: 10, ssr: 30, vol: 18, parts: 1 },
  { name: '极致', scale: 1, msaa: 4, shadow: 4096, ao: 16, ssr: 48, vol: 32, parts: 1.4 }];
export class Pipeline {
  constructor(renderer, scene, camera, sun) {
    Object.assign(this, { r: renderer, scene, camera, sun }); this.exposure = 1; this.base = 1.35; this.flash = 0; this.motion = 1; this.hurt = 0; this.time = 0;
    this.waves = Array.from({ length: 4 }, () => ({ pos: new THREE.Vector3(), t: 9, s: 1 })); this.prev = new THREE.Matrix4(); this.first = true;
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); this.quad.frustumCulled = false;
    this.qs = new THREE.Scene().add(this.quad); this.qc = new THREE.Camera(); this.v = new THREE.Vector3(); this.setQuality(2);
  }
  mat(fs, uniforms, defines = {}) { return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: 'precision highp float;in vec2 vUv;out vec4 o;\n' + fs, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false }); }
  setQuality(q) {
    this.q = QUALITY[q]; const Q = this.q; this.dispose();
    this.sun.shadow.mapSize.set(Q.shadow, Q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    const U = v => ({ value: v }), c = { tDepth: U(null), uIP: U(new THREE.Matrix4()), uIV: U(new THREE.Matrix4()), uPV: U(new THREE.Matrix4()), uCam: U(new THREE.Vector3()), uRes: U(new THREE.Vector2()) };
    this.c = c;
    this.mEnv = this.mat(`uniform sampler2D tCol,tShadow;uniform mat4 uSM;uniform vec3 uSun;uniform float uT;uniform vec4 uFL[3];uniform vec3 uFC[3];${DEPTH}${NOISE}${PUDDLE}
float upk(vec4 v){return dot(v,vec4(255./256.,255./65536.,255./16777216.,1./16777216.));}
float lit(vec3 p){vec4 s=uSM*vec4(p,1.);vec3 q=s.xyz/s.w;if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;return step(q.z-.002,upk(texture(tShadow,q.xy)));}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){float d=texture(tDepth,vUv).r;vec3 col=min(texture(tCol,vUv).rgb,vec3(60.));bool sky=d>=.99999;vec3 P=wpos(vUv,d);vec3 V=P-uCam;float dist=length(V);V/=dist;if(sky)dist=160.;
float j=ign(gl_FragCoord.xy+fract(uT*7.)*61.);
#if AO>0
if(!sky&&dist<70.){vec3 N=normalize(cross(dFdx(P),dFdy(P)));float occ=0.,z=lin(d);float rad=clamp(.55/z,.004,.14);
 for(int i=0;i<AO;i++){float a=(float(i)+j)*2.39996,r=rad*sqrt((float(i)+.5)/float(AO));vec2 u=vUv+vec2(cos(a)*uRes.y/uRes.x,sin(a))*r;vec3 S=wpos(u,texture(tDepth,u).r)-P;float l=max(length(S),1e-3);
 occ+=max(0.,dot(S/l,N)-.12)*smoothstep(1.3,.1,l)*step(.004,l);}
 float ao=clamp(1.-occ*2.1/float(AO),.18,1.);float lum=dot(col,vec3(.3,.6,.1));col*=mix(ao,1.,smoothstep(.6,2.5,lum));}
#endif
#if SSR>0
if(!sky&&abs(P.y)<.035&&V.y<-.004){float w=puddle(P.xz);float damp=smoothstep(.33,.5,fbm(P.xz*.16+3.7)*.72+fbm(P.xz*.55+11.)*.28);float m=max(w,damp*.38);
 if(m>.02){float rf=mix(.11,.006,w);vec2 nn=(vec2(vn(P.xz*22.+uT*.4*w),vn(P.zx*22.+9.))-.5)*rf+(vec2(j,fract(j*7.3))-.5)*rf*.8;vec3 R=normalize(reflect(V,normalize(vec3(nn.x,1.,nn.y))));
 R.y=abs(R.y);float st=.25+dist*.02,t=st*j+.05;vec3 hit=vec3(0.);float ok=0.;float pt=0.;
 for(int i=0;i<SSR;i++){vec3 q=P+R*t;vec4 c=uPV*vec4(q,1.);vec2 u=c.xy/c.w*.5+.5;if(c.w<0.||any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))break;
  float sd=texture(tDepth,u).r;float dz=c.w-lin(sd);if(dz>0.&&dz<st*1.6+.5&&sd<.99999){float a=pt,b=t;for(int k=0;k<5;k++){float md=(a+b)*.5;vec4 e=uPV*vec4(P+R*md,1.);vec2 eu=e.xy/e.w*.5+.5;if(e.w>lin(texture(tDepth,eu).r))b=md;else a=md;u=eu;}
   hit=min(texture(tCol,u).rgb,vec3(14.));vec2 ed=smoothstep(vec2(0.),vec2(.09),u)*smoothstep(vec2(0.),vec2(.09),1.-u);ok=ed.x*ed.y;break;}
  pt=t;t+=st;st*=1.13;}
 float F=.02+.98*pow(1.-max(-V.y,0.),5.);F=mix(F*.45,F,w);col=mix(col,hit,ok*clamp(F*1.25,0.,1.)*m);}}
#endif
// aerial perspective + sun shafts through the shadow map
float mu=max(dot(V,uSun),0.);float hg=.06+.9*pow(mu,9.)+.22*pow(mu,2.);vec3 sunC=vec3(1.9,.86,.36),amb=vec3(.075,.088,.11);
float T=1.;vec3 sc=vec3(0.);
#if VOL>0
float L=min(dist,70.),ds=L/float(VOL);for(int i=0;i<VOL;i++){float t=(float(i)+j)*ds;vec3 q=uCam+V*t;float dn=(.0045+.022*exp(-max(q.y,0.)*.28))*(.45+1.1*vn3(q*.16+vec3(uT*.12,0.,uT*.05)));
 float a=exp(-dn*ds);vec3 Li=amb+sunC*hg*lit(q);for(int k=0;k<3;k++){vec3 e=uFL[k].xyz-q;Li+=uFC[k]*uFL[k].w/(1.+dot(e,e));}sc+=T*(1.-a)*Li;T*=a;}
if(dist>70.){float a=exp(-(dist-70.)*.0075);if(sky)a=mix(a,1.,smoothstep(.0,.2,V.y));sc+=T*(1.-a)*(amb*1.5+sunC*hg*.35);T*=a;}
#else
T=exp(-dist*.009);if(sky)T=mix(T,1.,smoothstep(0.,.2,V.y));sc=(1.-T)*(amb*1.5+sunC*hg*.4);
#endif
o=vec4(col*T+sc,1.);}`, { ...c, tCol: U(null), tShadow: U(null), uSM: U(new THREE.Matrix4()), uSun: U(SUN), uT: U(0), uFL: U([0, 1, 2].map(() => new THREE.Vector4())), uFC: U([0, 1, 2].map(() => new THREE.Color())) }, { AO: Q.ao, SSR: Q.ssr, VOL: Q.vol });
    this.mDown = this.mat(`uniform sampler2D t;uniform vec2 px;uniform float th;vec3 s(vec2 d){vec3 c=min(texture(t,vUv+d*px).rgb,vec3(40.));return c;}void main(){vec3 c=s(vec2(0))*4.+s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1));c/=8.;if(th>0.){float l=max(c.r,max(c.g,c.b));c*=max(l-th,0.)/max(l,1e-4);c=c/(1.+l*.03);}o=vec4(c,1.);}`, { t: U(null), px: U(new THREE.Vector2()), th: U(0) });
    this.mUp = this.mat(`uniform sampler2D t;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){float w=float((2-abs(x))*(2-abs(y)));c+=w*texture(t,vUv+vec2(x,y)*px).rgb;}o=vec4(c/16.*.85,1.);}`, { t: U(null), px: U(new THREE.Vector2()) });
    this.mUp.blending = THREE.CustomBlending; this.mUp.blendSrc = THREE.OneFactor; this.mUp.blendDst = THREE.OneFactor; this.mUp.transparent = true;
    this.mOut = this.mat(`uniform sampler2D tCol,tBloom,tDist;uniform mat4 uPrev;uniform float uT,uExp,uMB,uFlash,uHurt,uAsp;uniform vec4 uW[4];${DEPTH}${NOISE}
vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
void main(){vec2 u=vUv;vec2 w=texture(tDist,u).rg;u+=w;for(int i=0;i<4;i++){if(uW[i].w<=0.)continue;vec2 d=(vUv-uW[i].xy)*vec2(uAsp,1.);float l=length(d),r=uW[i].z,b=(l-r)/(.018+r*.16);u-=normalize(d+1e-5)/vec2(uAsp,1.)*exp(-b*b)*uW[i].w;}
u=clamp(u,.001,.999);float d=texture(tDepth,vUv).r;vec2 vel=vec2(0.);
if(uMB>0.){vec3 P=wpos(vUv,d);if(distance(P,uCam)>1.1){vec4 p=uPrev*vec4(P,1.);vel=(vUv-(p.xy/p.w*.5+.5))*uMB;float l=length(vel);vel*=min(1.,.03/max(l,1e-5));}}
vec2 c=vUv-.5;float ca=dot(c,c)*.0035+length(w)*.25;vec3 col=vec3(0.);float j=h21(gl_FragCoord.xy+fract(uT)*97.);
if(length(vel)*uRes.x>1.){for(int i=0;i<8;i++){vec2 q=u-vel*((float(i)+j)/8.-.5);col+=min(texture(tCol,q).rgb,vec3(30.));}col/=8.;}
else col=vec3(texture(tCol,u+c*ca).r,texture(tCol,u).g,texture(tCol,u-c*ca).b);
col=min(max(col,vec3(0.)),vec3(60.));col+=texture(tBloom,u).rgb*.085;col*=uExp*(1.+uFlash);col*=mix(1.,.55,smoothstep(.12,.62,dot(c,c)*1.35));
float l=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(l),col,.94-uHurt*.5);col*=mix(vec3(.93,1.,1.1),vec3(1.07,1.,.92),smoothstep(.02,.6,l));
col=aces(col*1.25);col=mix(col*12.92,1.055*pow(max(col,1e-5),vec3(1./2.4))-.055,step(.0031308,col));
col+=(h21(gl_FragCoord.xy*1.3+fract(uT*13.)*211.)-.5)*.026*(1.-.6*min(l,1.));o=vec4(col,1.);}`,
      { ...c, tCol: U(null), tBloom: U(null), tDist: U(null), uPrev: U(new THREE.Matrix4()), uT: U(0), uExp: U(1), uMB: U(1), uFlash: U(0), uHurt: U(0), uAsp: U(1), uW: U([0, 1, 2, 3].map(() => new THREE.Vector4())) });
    this.resize(innerWidth, innerHeight);
  }
  dispose() { for (const k of ['rt', 'env', 'dist']) this[k]?.dispose(); this.rt?.depthTexture?.dispose(); this.bl?.forEach(b => b.dispose()); for (const k of ['mEnv', 'mDown', 'mUp', 'mOut']) this[k]?.dispose(); }
  resize(w, h) {
    const s = Math.min(devicePixelRatio, 1) * this.q.scale; w = Math.max(2, w * s | 0); h = Math.max(2, h * s | 0); this.w = w; this.h = h; this.r.setPixelRatio(1); this.r.setSize(w, h, false);
    for (const k of ['rt', 'env', 'dist']) this[k]?.dispose(); this.bl?.forEach(b => b.dispose());
    const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: this.q.msaa }); this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.env = new THREE.WebGLRenderTarget(w, h, o); this.dist = new THREE.WebGLRenderTarget(w >> 1, h >> 1, o); this.bl = [];
    for (let i = 0, a = w, b = h; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.bl.push(new THREE.WebGLRenderTarget(a, b, { ...o, type: THREE.HalfFloatType })); }
    this.c.tDepth.value = this.rt.depthTexture; this.c.uRes.value.set(w, h); this.first = true;
  }
  wave(pos, s) { const w = this.waves.reduce((a, b) => a.t > b.t ? a : b); w.pos.copy(pos); w.t = 0; w.s = s; }
  pass(m, t, clear = true) { this.quad.material = m; this.r.setRenderTarget(t); if (clear) this.r.clear(); this.r.render(this.qs, this.qc); }
  render(dt, lights = []) {
    const { r, camera: cam, c } = this; this.time = (this.time + dt) % 1000; r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    cam.updateMatrixWorld(); c.uIP.value.copy(cam.projectionMatrixInverse); c.uIV.value.copy(cam.matrixWorld); c.uPV.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); cam.getWorldPosition(c.uCam.value);
    cam.layers.set(0); r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, cam);
    const e = this.mEnv.uniforms; e.tCol.value = this.rt.texture; e.tShadow.value = this.sun.shadow.map?.texture; e.uSM.value.copy(this.sun.shadow.matrix); e.uT.value = this.time;
    for (let i = 0; i < 3; i++) { const l = lights[i]; e.uFL.value[i].set(l ? l.position.x : 0, l ? l.position.y : 0, l ? l.position.z : 0, l ? l.intensity * .02 : 0); if (l) e.uFC.value[i].copy(l.color); }
    this.pass(this.mEnv, this.env);
    const bg = this.scene.background, sa = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; this.scene.background = null;
    cam.layers.set(1); r.setRenderTarget(this.env); r.render(this.scene, cam);
    cam.layers.set(2); r.setRenderTarget(this.dist); r.setClearColor(0, 0); r.clear(); r.render(this.scene, cam);
    cam.layers.set(0); this.scene.background = bg; r.shadowMap.autoUpdate = sa;
    let src = this.env; for (let i = 0; i < 6; i++) { const u = this.mDown.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.th.value = i ? 0 : 1.15; this.pass(this.mDown, this.bl[i]); src = this.bl[i]; }
    for (let i = 5; i > 0; i--) { const u = this.mUp.uniforms; u.t.value = this.bl[i].texture; u.px.value.set(1 / this.bl[i].width, 1 / this.bl[i].height); this.pass(this.mUp, this.bl[i - 1], false); }
    const u = this.mOut.uniforms; u.tCol.value = this.env.texture; u.tBloom.value = this.bl[0].texture; u.tDist.value = this.dist.texture; u.uT.value = this.time; u.uExp.value = this.exposure * this.base; u.uFlash.value = this.flash; u.uHurt.value = this.hurt; u.uAsp.value = this.w / this.h;
    u.uMB.value = this.first ? 0 : this.motion * Math.min(1, .5 * (1 / 60) / Math.max(dt, .004)); u.uPrev.value.copy(this.prev); this.prev.copy(c.uPV.value); this.first = false;
    for (let i = 0; i < 4; i++) { const w = this.waves[i]; w.t += dt; const a = u.uW.value[i]; this.v.copy(w.pos).project(cam); const D = Math.max(2, c.uCam.value.distanceTo(w.pos)), T = .65; if (w.t > T || this.v.z > 1) { a.w = 0; continue; } const k = w.t / T; a.set(this.v.x * .5 + .5, this.v.y * .5 + .5, (1 - (1 - k) ** 2.4) * 15 * w.s / D, .036 * w.s * (1 - k) ** 1.5 * Math.min(1, 12 / D)); }
    this.pass(this.mOut, null);
  }
}
