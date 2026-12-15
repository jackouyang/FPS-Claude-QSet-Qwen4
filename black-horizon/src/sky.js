import * as THREE from 'three';

const VERT = `
varying vec3 vDir;
void main(){
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = `
precision highp float;
varying vec3 vDir;
uniform float uTime;
uniform vec3 uSunDir;
uniform float uClamp;

float h21(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(443.897,441.423,437.195));
  p3+=dot(p3,p3.yzx+19.19);
  return fract((p3.x+p3.y)*p3.z);
}
float h31(vec3 p){
  vec3 p3=fract(vec3(p)*vec3(443.897,441.423,437.195));
  p3+=dot(p3,p3.zyx+19.19);
  return fract((p3.x+p3.y)*p3.z);
}
float n2(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),
             mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);
}
float n3(vec3 p){
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),
                 mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),
                 mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm2(vec2 p){
  float v=0.0,a=0.5;
  mat2 r=mat2(0.8,0.6,-0.6,0.8);
  for(int i=0;i<6;i++){v+=a*n2(p);p=r*p*2.0+0.13;a*=0.5;}
  return v;
}
float fbm3(vec3 p){
  float v=0.0,a=0.5;
  for(int i=0;i<6;i++){v+=a*n3(p);p=p*2.03+0.17;a*=0.5;}
  return v;
}
float cloudLayer(vec2 uv,float t){
  vec2 q=vec2(fbm2(uv*1.5+vec2(t*0.008,t*0.005)),
              fbm2(uv*1.5+vec2(5.2+1.3*t*0.006,1.3-0.9*t*0.007)));
  return fbm2(uv+q*1.8);
}
float dens(vec2 p,float t){vec2 w=vec2(fbm2(p*.9+t),fbm2(p*.9+vec2(5.2,1.3)-t))-.5;float b=fbm2(p*.55+w*1.1+t*.6);float d=fbm2(p*2.1+w*2.2);return b*.68+d*.36;}
void main(){
  vec3 dir=normalize(vDir);float y=dir.y,sd=dot(dir,uSunDir),t=uTime*.004;
  float az=dot(dir.xz,uSunDir.xz)/max(length(dir.xz)*length(uSunDir.xz),1e-3)*.5+.5;
  vec3 warm=vec3(1.25,.52,.17)*pow(az,5.)+vec3(.42,.2,.12)*pow(az,1.6);
  vec3 sky=mix(vec3(.17,.175,.21)+warm,vec3(.16,.2,.27)+warm*.35,smoothstep(0.,.22,y));sky=mix(sky,vec3(.06,.085,.13),smoothstep(.2,.8,y));
  float s1=max(sd,0.);sky+=vec3(1.6,.75,.28)*pow(s1,40.)+vec3(.5,.22,.08)*pow(s1,7.);
  float disc=smoothstep(.9994,.99985,sd);
  if(y>.004){
    vec2 c=dir.xz/(y+.13);vec2 L=normalize(uSunDir.xz)*.16;
    float gap=.16*pow(s1,9.)-.05*(1.-az);
    float d=dens(c,t)-gap,dl=dens(c+L,t)-gap,dl2=dens(c+L*2.6,t)-gap;
    float a=smoothstep(.44,.6,d),thick=smoothstep(.46,.82,d);
    float lit=clamp((d-dl)*2.6+(d-dl2)*1.5+.28,0.,1.);
    vec3 base=mix(vec3(.10,.112,.14),vec3(.028,.032,.042),thick);
    vec3 cc=base*(1.+.5*az)+vec3(1.15,.46,.17)*lit*(.1+.9*pow(az,2.2))*(1.-thick*.45)+vec3(2.6,1.25,.5)*pow(s1,14.)*pow(1.-thick,1.5)*.9;
    float ds=fbm2(c*5.+d*3.);cc*=.8+.45*ds;
    float hz=smoothstep(.0,.1,y);
    sky=mix(sky,cc,a*.96*hz);disc*=1.-a*.93;
    float hi=smoothstep(.5,.8,fbm2(c*vec2(2.2,.8)*1.7+9.))*(1.-a);sky+=(vec3(.1,.085,.08)+warm*.22)*hi*hz;
    float shaft=smoothstep(.5,.8,n2(vec2(atan(dir.x,dir.z)*9.,y*1.2)))*smoothstep(.0,.05,y)*smoothstep(.3,.08,y)*(1.-az);sky=mix(sky,vec3(.085,.095,.115),shaft*.55);
  }
  sky+=vec3(1.,.72,.42)*disc*min(40.,uClamp);
  sky=mix(sky,vec3(.10,.095,.10)+warm*.4,smoothstep(.0,-.06,y));
  gl_FragColor=vec4(max(sky,0.),1.);
}`;

export class Sky {
  constructor(renderer, scene, sunDir) {
    this._renderer = renderer;
    this._scene = scene;
    this._sunDir = sunDir.clone().normalize();

    const geo = new THREE.SphereGeometry(400, 64, 32);
    this._mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: this._sunDir },
        uClamp: { value: 40.0 }
      },
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false
    });
    this._mesh = new THREE.Mesh(geo, this._mat);
    this._mesh.renderOrder = -10;
    this._mesh.frustumCulled = false;
    scene.add(this._mesh);

    this._buildEnvMap();
  }

  _buildEnvMap() {
    const pmrem = new THREE.PMREMGenerator(this._renderer);
    pmrem.compileEquirectangularShader();

    const tmpScene = new THREE.Scene();
    const tmpMat = this._mat.clone();
    tmpMat.uniforms = THREE.UniformsUtils.clone(this._mat.uniforms);
    tmpMat.uniforms.uTime.value = 0;
    tmpMat.uniforms.uClamp.value = 6.0;
    const domeMesh = new THREE.Mesh(this._mesh.geometry, tmpMat);
    domeMesh.renderOrder = -10;
    tmpScene.add(domeMesh);

    const groundGeo = new THREE.PlaneGeometry(800, 800);
    const groundMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.04, 0.04, 0.045) });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1;
    tmpScene.add(ground);

    const cubeRT = pmrem.fromScene(tmpScene, 0, 0.1, 1000);
    this._scene.environment = cubeRT.texture;
    this._scene.environmentIntensity = 2.1;

    // cleanup
    domeMesh.geometry = undefined; // shared, don't dispose
    tmpMat.dispose();
    groundGeo.dispose();
    groundMat.dispose();
    pmrem.dispose();
  }

  update(time, camera) {
    this._mat.uniforms.uTime.value = time;
    this._mesh.position.copy(camera.position);
  }
}
