import * as THREE from 'three';
export const SUN = new THREE.Vector3(-0.62, 0.26, -0.74).normalize();
export const NOISE = /* glsl */`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1)),f.x),f.y),f.z);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
float fbm3(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn3(p);p=p*2.03+vec3(3.1,1.7,5.3);a*=.5;}return s;}
`;
// one definition of where water lies: used by the ground material, the SSR pass and the splash logic
export const PUDDLE = /* glsl */`
float puddle(vec2 p){float n=fbm(p*.16+3.7)*.72+fbm(p*.55+11.)*.28;return smoothstep(.47,.535,n);}
`;
const fr = x => x - Math.floor(x);
const h21 = (x, y) => { let a = fr(x * 123.34), b = fr(y * 456.21); const d = a * (a + 45.32) + b * (b + 45.32); a += d; b += d; return fr(a * b); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  return (h21(i, j) * (1 - f) + h21(i + 1, j) * f) * (1 - g) + (h21(i, j + 1) * (1 - f) + h21(i + 1, j + 1) * f) * g; };
const fbm = (x, y) => { let a = .5, s = 0; for (let i = 0; i < 5; i++) { s += a * vn(x, y); const nx = 1.6 * x - 1.2 * y + 7.3; y = 1.2 * x + 1.6 * y + 7.3; x = nx; a *= .5; } return s; };
export const puddleAt = (x, z) => fbm(x * .16 + 3.7, z * .16 + 3.7) * .72 + fbm(x * .55 + 11, z * .55 + 11) * .28 > .5;

export function makeGround(scene) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  const u = { uRip: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, -99, 0)) }, uTime: { value: 0 } };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW;uniform vec4 uRip[12];uniform float uTime;${NOISE}${PUDDLE}
float crack(vec2 p){p+=fbm(p*.9)*1.6;float c=abs(fbm(p*.55)-.5);return 1.-smoothstep(.0,.012,c);}
float gh(vec2 p){float a=vn(p*95.)*.35+vn(p*210.)*.3;a+=fbm(p*6.)*.5;return a*.006-crack(p)*.02+fbm(p*.5)*.03;}
float rip(vec2 p){float h=0.;for(int i=0;i<12;i++){float t=uTime-uRip[i].z;if(t<0.||t>2.2)continue;float d=distance(p,uRip[i].xy),r=t*1.7;
 h+=sin((d-r)*26.)*exp(-abs(d-r)*5.)*exp(-t*2.2)*uRip[i].w;}return h;}
float gPud,gRough;vec3 gN;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec2 gp=vW.xz;float far=smoothstep(12.,45.,length(vViewPosition));gPud=puddle(gp);
float n1=fbm(gp*.35),n2=fbm(gp*2.3+5.),agg=vn(gp*95.),cr=crack(gp)*(1.-far*.6);
float patchy=smoothstep(.52,.56,fbm(floor(gp*vec2(.22,.15))*3.1+.5));
vec3 asp=mix(vec3(.052,.053,.056),vec3(.105,.1,.094),n1*.7+n2*.3)*(.72+.5*mix(agg,.5,far));
asp*=mix(1.,.72,patchy);asp=mix(asp,vec3(.016),cr*.8);
float dirtm=smoothstep(.5,.72,fbm(gp*.21+40.)+smoothstep(6.,14.,abs(gp.x-1.))*.12);
asp=mix(asp,vec3(.11,.085,.06)*(.6+.7*n2),dirtm*.75);
float ln=smoothstep(.09,.07,abs(gp.x-1.))*step(fract(gp.y/5.),.55)+smoothstep(.08,.06,abs(abs(gp.x-1.)-5.));
asp=mix(asp,vec3(.36,.33,.26),ln*smoothstep(.42,.62,n2+agg*.15)*.8*(1.-dirtm));
asp=mix(asp,vec3(.03,.024,.02),smoothstep(.66,.78,fbm(gp*.8+70.))*.6);
float damp=smoothstep(.33,.5,fbm(gp*.16+3.7)*.72+fbm(gp*.55+11.)*.28);
diffuseColor.rgb=mix(asp,asp*.5,damp);diffuseColor.rgb=mix(diffuseColor.rgb,asp*.28,gPud);
gRough=mix(mix(.86,.42,damp)+agg*.1,.035,gPud);
float e=.006+far*.05;float h0=gh(gp);vec2 gr=vec2(gh(gp+vec2(e,0))-h0,gh(gp+vec2(0,e))-h0)/e;
vec2 w=gp*3.;float wt=uTime*.6;float w0=fbm(w+wt)+rip(gp)*1.6;float we=.03;
vec2 wr=vec2(fbm(w+vec2(we*3.,0)+wt)+rip(gp+vec2(we,0))*1.6-w0,fbm(w+vec2(0,we*3.)+wt)+rip(gp+vec2(0,we))*1.6-w0)/we;
vec2 g2=mix(gr*1.5*(1.-far*.8),wr*.012,gPud);gN=normalize(vec3(-g2.x,1.,-g2.y));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRough,.03,1.);')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);');
  };
  const g = new THREE.PlaneGeometry(420, 420); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m);
  let i = 0;
  return { mesh: m, update: t => { u.uTime.value = t; }, ripple: (x, z, a) => { u.uRip.value[i++ % 12].set(x, z, u.uTime.value, a); } };
}
