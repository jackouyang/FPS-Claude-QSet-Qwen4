import * as THREE from 'three';
import {buildVehicle} from './vehicles.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ------------------------------------------------------------------ *
 *  BLACK HORIZON - level.js  (static level, procedural, no assets)
 * ------------------------------------------------------------------ */

function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

const CM={concrete:'concrete',concreteDark:'concrete',brick:'concrete',plaster:'concrete',wood:'concrete',
dirt:'dirt',rubber:'dirt',cloth:'dirt',corrugated:'metal',rust:'metal',steel:'metal',steelDark:'metal',
glass:'glass',paintRed:'metal',paintBlue:'metal',paintYellow:'metal',paintGreen:'metal',lampOn:'metal',lampRed:'metal'};

function uvFor(x,y,z,nx,ny,nz){const ax=Math.abs(nx),ay=Math.abs(ny),az=Math.abs(nz);
if(ax>=ay&&ax>=az)return[z,y];if(ay>=az)return[x,z];return[x,y];}

/* ---------------- geometry accumulator ---------------- */
class Acc{
  constructor(rnd){this.rnd=rnd;this.p=[];this.n=[];this.u=[];this.c=[];this.tint=[1,1,1];this.ao=true;this.jit=0.03;}
  set(t,ao){this.tint=t||[1,1,1];this.ao=ao!==false;}
  col(y){const r=this.rnd;let f=1+(r()-0.5)*2*this.jit;
    if(this.ao){const t=y<=0?0:(y>=0.4?1:y/0.4);f*=0.55+0.45*t;}
    const t=this.tint;return[t[0]*f,t[1]*f,t[2]*f];}
  tri(a,b,c,n){
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    const cx=uy*vz-uz*vy,cy=uz*vx-ux*vz,cz=ux*vy-uy*vx;
    if(cx*n[0]+cy*n[1]+cz*n[2]<0){const t=b;b=c;c=t;}
    const col=this.col((a[1]+b[1]+c[1])/3),ps=[a,b,c];
    for(let i=0;i<3;i++){const p=ps[i];this.p.push(p[0],p[1],p[2]);this.n.push(n[0],n[1],n[2]);
      const uv=uvFor(p[0],p[1],p[2],n[0],n[1],n[2]);this.u.push(uv[0],uv[1]);this.c.push(col[0],col[1],col[2]);}
  }
  quad(a,b,c,d,n){this.tri(a,b,c,n);this.tri(a,c,d,n);}
  geom(g,t,ao){
    const gg=g.index?g.toNonIndexed():g;
    const pos=gg.attributes.position,nor=gg.attributes.normal;
    const ot=this.tint,oa=this.ao;this.tint=t||[1,1,1];this.ao=ao!==false;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const nx=nor?nor.getX(i):0,ny=nor?nor.getY(i):1,nz=nor?nor.getZ(i):0;
      const uv=uvFor(x,y,z,nx,ny,nz),c=this.col(y);
      this.p.push(x,y,z);this.n.push(nx,ny,nz);this.u.push(uv[0],uv[1]);this.c.push(c[0],c[1],c[2]);
    }
    this.tint=ot;this.ao=oa;
    if(gg!==g)gg.dispose();
  }
  xform(m){
    const nm=new THREE.Matrix3().getNormalMatrix(m),v=new THREE.Vector3(),n=new THREE.Vector3();
    for(let i=0;i<this.p.length;i+=3){
      v.set(this.p[i],this.p[i+1],this.p[i+2]).applyMatrix4(m);
      this.p[i]=v.x;this.p[i+1]=v.y;this.p[i+2]=v.z;
      n.set(this.n[i],this.n[i+1],this.n[i+2]).applyMatrix3(nm).normalize();
      this.n[i]=n.x;this.n[i+1]=n.y;this.n[i+2]=n.z;
    }
  }
  toGeometry(){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.u,2));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));
    return g;
  }
}

/* chamfered / plain box into an Acc */
function addBox(a,x,yb,z,w,h,d,o){
  o=o||{};
  const hx=w/2,hy=h/2,hz=d/2,cy=yb+h/2;
  const small=Math.min(w,h,d);
  let b=o.bevel!==undefined?o.bevel:(small<4?0.02:0);
  b=Math.min(b,hx*0.45,hy*0.45,hz*0.45);
  const H=[hx,hy,hz];
  const cY=Math.cos(o.ry||0),sY=Math.sin(o.ry||0);
  const cX=Math.cos(o.rx||0),sX=Math.sin(o.rx||0);
  const cZ=Math.cos(o.rz||0),sZ=Math.sin(o.rz||0);
  const R=(v)=>{
    let x1=v[0]*cZ-v[1]*sZ,y1=v[0]*sZ+v[1]*cZ,z1=v[2];
    let y2=y1*cX-z1*sX,z2=y1*sX+z1*cX,x2=x1;
    let x3=x2*cY+z2*sY,z3=-x2*sY+z2*cY;
    return[x3+x,y2+cy,z3+z];
  };
  const N=(v)=>{
    let x1=v[0]*cZ-v[1]*sZ,y1=v[0]*sZ+v[1]*cZ,z1=v[2];
    let y2=y1*cX-z1*sX,z2=y1*sX+z1*cX,x2=x1;
    let x3=x2*cY+z2*sY,z3=-x2*sY+z2*cY;
    const l=Math.hypot(x3,y2,z3)||1;return[x3/l,y2/l,z3/l];
  };
  const P=(i0,v0,i1,v1,i2,v2)=>{const t=[0,0,0];t[i0]=v0;t[i1]=v1;t[i2]=v2;return R(t);};
  if(b<=1e-5){
    for(let f=0;f<3;f++){const i1=(f+1)%3,i2=(f+2)%3;
      for(let s=-1;s<=1;s+=2){const n=[0,0,0];n[f]=s;
        const A=P(f,s*H[f],i1,-H[i1],i2,-H[i2]),B=P(f,s*H[f],i1,H[i1],i2,-H[i2]),
              C=P(f,s*H[f],i1,H[i1],i2,H[i2]),D=P(f,s*H[f],i1,-H[i1],i2,H[i2]);
        a.quad(A,B,C,D,N(n));}}
    return;
  }
  for(let f=0;f<3;f++){const i1=(f+1)%3,i2=(f+2)%3;
    for(let s=-1;s<=1;s+=2){const n=[0,0,0];n[f]=s;
      a.quad(P(f,s*H[f],i1,-(H[i1]-b),i2,-(H[i2]-b)),P(f,s*H[f],i1,H[i1]-b,i2,-(H[i2]-b)),
             P(f,s*H[f],i1,H[i1]-b,i2,H[i2]-b),P(f,s*H[f],i1,-(H[i1]-b),i2,H[i2]-b),N(n));}}
  for(let f=0;f<3;f++){const i1=(f+1)%3,i2=(f+2)%3;
    for(let s1=-1;s1<=1;s1+=2)for(let s2=-1;s2<=1;s2+=2){
      const n=[0,0,0];n[f]=s1;n[i1]=s2;
      a.quad(P(f,s1*H[f],i1,s2*(H[i1]-b),i2,-(H[i2]-b)),P(f,s1*H[f],i1,s2*(H[i1]-b),i2,H[i2]-b),
             P(f,s1*(H[f]-b),i1,s2*H[i1],i2,H[i2]-b),P(f,s1*(H[f]-b),i1,s2*H[i1],i2,-(H[i2]-b)),N(n));}}
  for(let s0=-1;s0<=1;s0+=2)for(let s1=-1;s1<=1;s1+=2)for(let s2=-1;s2<=1;s2+=2){
    a.tri(P(0,s0*H[0],1,s1*(H[1]-b),2,s2*(H[2]-b)),P(0,s0*(H[0]-b),1,s1*H[1],2,s2*(H[2]-b)),
          P(0,s0*(H[0]-b),1,s1*(H[1]-b),2,s2*H[2]),[s0,s1,s2]);}
}

/* ---------------- batch / chunking ---------------- */
class Batch{
  constructor(scene,mats){this.scene=scene;this.mats=mats;this.map=new Map();this.mc=new Map();this.detail=[];this.meshes=[];}
  mat(name){let m=this.mc.get(name);if(!m){m=this.mats[name];this.mc.set(name,m);}return m;}
  key(mat,x,z){return mat+'|'+Math.floor((x+50)/25)+'|'+Math.floor((z+50)/25);}
  add(acc,mat,x,z,detail){
    if(acc.p.length===0)return null;
    const k=this.key(mat,x,z);
    let e=this.map.get(k);
    if(!e){e={geoms:[],mat,detail:!!detail,cx:0,cz:0,n:0};this.map.set(k,e);}
    e.geoms.push(acc.toGeometry());e.n++;
    e.cx+=x;e.cz+=z;
    return e;
  }
  flush(){
    for(const[k,e]of this.map){
      const g=e.geoms.length===1?e.geoms[0]:mergeGeometries(e.geoms,false);
      if(e.geoms.length>1)for(const q of e.geoms)q.dispose();
      const m=new THREE.Mesh(g,this.mat(e.mat));
      m.castShadow=true;m.receiveShadow=true;m.matrixAutoUpdate=false;m.updateMatrix();
      m.name='lvl_'+k;
      this.scene.add(m);this.meshes.push(m);
      if(e.detail)this.detail.push({mesh:m,x:e.cx/e.n,z:e.cz/e.n});
    }
    this.map.clear();
  }
}

/* ================================================================== */
export function buildLevel(scene,mats,world,quality){
  const rnd=mulberry32(20240917);
  const rr=(a,b)=>a+(b-a)*rnd();
  const ri=(a,b)=>Math.floor(a+(b-a+1)*rnd());
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const Q=Math.max(0.4,Math.min(1.5,quality||1));
  const B=new Batch(scene,mats);
  const TINT={concrete:[0.62,0.61,0.58],concreteDark:[0.34,0.34,0.35],brick:[0.46,0.26,0.20],
    plaster:[0.66,0.64,0.60],corrugated:[0.52,0.54,0.56],rust:[0.42,0.24,0.14],
    paintRed:[0.52,0.12,0.10],paintBlue:[0.12,0.22,0.42],paintYellow:[0.62,0.48,0.10],
    paintGreen:[0.14,0.30,0.16],steel:[0.44,0.45,0.47],steelDark:[0.20,0.21,0.23],
    dirt:[0.30,0.25,0.19],wood:[0.40,0.30,0.20],rubber:[0.09,0.09,0.10],cloth:[0.42,0.40,0.36],
    glass:[0.55,0.62,0.66],lampOn:[1,0.72,0.42],lampRed:[0.9,0.12,0.08]};
  for(const k in TINT)if(!/glass|lamp/.test(k))TINT[k]=[.92,.92,.92]; // textures already carry the colour


  function box(mat,x,yb,z,w,h,d,o){
    o=o||{};
    const a=new Acc(rnd);a.set(o.tint||TINT[mat]||[1,1,1],o.ao!==false);
    addBox(a,x,yb,z,w,h,d,o);
    B.add(a,mat,x,z,o.detail);
    if(o.collide)world.add({x,y:yb,z,w,h,d,ry:o.ry||0,mat:o.cm||CM[mat]||'concrete',solid:o.solid!==false});
    return a;
  }
  function put(a,mat,x,z,detail){if(a.p.some(Number.isNaN))console.error('NaN prop '+mat+' '+new Error().stack.split('\n').slice(2,4).join('|'));B.add(a,mat,x,z,detail);}

  /* ---------------- wall with openings ---------------- */
  function wall(mat,from,to,height,th,openings,base=0){ // base: height the wall starts at
    const dx=to[0]-from[0],dz=to[1]-from[1],L=Math.hypot(dx,dz)||0.001;
    const ux=dx/L,uz=dz/L,ry=Math.atan2(-uz,ux),nx=-uz,nz=ux;
    const P=(t,y,off)=>[from[0]+ux*t+nx*off,y,from[1]+uz*t+nz*off];
    const seg=(t0,t1,y0,y1)=>{
      if(t1-t0<=0.002||y1-y0<=0.002)return;
      const t=(t0+t1)/2;
      box(mat,from[0]+ux*t,base+y0,from[1]+uz*t,t1-t0,y1-y0,th,{ry,collide:true});
    };
    const ops=(openings||[]).slice().sort((a,b)=>a.t-b.t);
    let cur=0;
    for(const o of ops){
      const a0=o.t-o.w/2,a1=o.t+o.w/2;
      seg(cur,a0,0,height);
      if(o.y0>0.002)seg(a0,a1,0,o.y0);
      if(o.y1<height-0.002)seg(a0,a1,o.y1,height);
      // frame
      const fr=0.09;
      // jambs
      box(mat,from[0]+ux*(a0+fr/2),o.y0,from[1]+uz*(a0+fr/2),fr,o.y1-o.y0,th+0.04,{ry});
      box(mat,from[0]+ux*(a1-fr/2),o.y0,from[1]+uz*(a1-fr/2),fr,o.y1-o.y0,th+0.04,{ry});
      box(mat,from[0]+ux*o.t,o.y1-fr,from[1]+uz*o.t,o.w,fr,th+0.04,{ry});
      if(o.type!=='door')box(mat,from[0]+ux*o.t,o.y0-0.06,from[1]+uz*o.t,o.w+0.16,0.10,th+0.22,{ry});
      if(o.type==='window'){
        const cols=Math.max(1,Math.round(o.w/1.15)),rows=Math.max(1,Math.round((o.y1-o.y0)/1.15));
        for(let i=1;i<cols;i++){const t=a0+o.w*i/cols;
          box(mat,from[0]+ux*t,o.y0,from[1]+uz*t,0.06,o.y1-o.y0,0.09,{ry});}
        for(let j=1;j<rows;j++){const y=o.y0+(o.y1-o.y0)*j/rows;
          box(mat,from[0]+ux*o.t,y,from[1]+uz*o.t,o.w,0.06,0.09,{ry});}
        for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
          const t0=a0+o.w*i/cols+0.05,t1=a0+o.w*(i+1)/cols-0.05;
          const y0=o.y0+(o.y1-o.y0)*j/rows+0.05,y1=o.y0+(o.y1-o.y0)*(j+1)/rows-0.05;
          const r=rnd();
          if(r<0.42){ // intact pane
            const acc=new Acc(rnd);acc.set(TINT.glass,false);
            addBox(acc,from[0]+ux*(t0+t1)/2,y0,from[1]+uz*(t0+t1)/2,t1-t0,y1-y0,0.02,{ry});
            put(acc,'glass',from[0]+ux*o.t,from[1]+uz*o.t,true);
          }else if(r<0.72){ // jagged shards
            const acc=new Acc(rnd);acc.set(TINT.glass,false);
            const cx=(t0+t1)/2,cy=(y0+y1)/2;
            const ns=ri(3,5);
            for(let s=0;s<ns;s++){
              const e=rnd();
              let p1,p2;
              if(e<0.34){p1=[t0+(t1-t0)*rnd(),y0];p2=[t0+(t1-t0)*rnd(),y0];}
              else if(e<0.67){p1=[t0,y0+(y1-y0)*rnd()];p2=[t0,y0+(y1-y0)*rnd()];}
              else{p1=[t1,y0+(y1-y0)*rnd()];p2=[t1,y0+(y1-y0)*rnd()];}
              const A=P(p1[0],p1[1],0),Bp=P(p2[0],p2[1],0),C=P(cx+(rnd()-0.5)*0.12,cy+(rnd()-0.5)*0.12,0);
              acc.tri(A,Bp,C,[nx,0,nz]);
            }
            put(acc,'glass',from[0]+ux*o.t,from[1]+uz*o.t,true);
          }
        }
        world.add({x:from[0]+ux*o.t,y:o.y0,z:from[1]+uz*o.t,w:o.w,h:o.y1-o.y0,d:th,ry,mat:'glass',solid:true});
      }else if(o.type==='hole'){
        const acc=new Acc(rnd);acc.set(TINT[mat]||[0.6,0.6,0.6],true);
        for(let s=0;s<6;s++){
          const t=a0+rnd()*o.w,y=o.y0+rnd()*(o.y1-o.y0);
          const A=P(t,y,0),Bp=P(t+0.18,y+0.1,rnd()*0.1),C=P(t+0.05,y+0.26,0);
          acc.tri(A,Bp,C,[nx,0,nz]);
        }
        put(acc,mat,from[0]+ux*o.t,from[1]+uz*o.t,true);
      }else{ // door leaf, half open
        if(rnd()<0.5){
          const acc=new Acc(rnd);acc.set(TINT.paintRed||[0.5,0.1,0.1],true);
          const hw=o.w*0.45;
          addBox(acc,from[0]+ux*(a0+hw/2),o.y0,from[1]+uz*(a0+hw/2),hw,o.y1-o.y0-0.05,0.06,{ry});
          put(acc,'paintRed',from[0]+ux*o.t,from[1]+uz*o.t,true);
        }
      }
      cur=a1;
    }
    seg(cur,L,0,height);
  }

  /* ---------------- pipe ---------------- */
  const _q=new THREE.Quaternion(),_up=new THREE.Vector3(0,1,0),_m4=new THREE.Matrix4(),_v3=new THREE.Vector3();
  function pipe(mat,pts,r,o){
    o=o||{};
    const P=[];
    for(let i=0;i<pts.length;i++){
      if(i===0||i===pts.length-1){P.push(new THREE.Vector3(pts[i][0],pts[i][1],pts[i][2]));continue;}
      const a=new THREE.Vector3(pts[i-1][0],pts[i-1][1],pts[i-1][2]);
      const b=new THREE.Vector3(pts[i][0],pts[i][1],pts[i][2]);
      const c=new THREE.Vector3(pts[i+1][0],pts[i+1][1],pts[i+1][2]);
      const f=Math.min(r*3.2,a.distanceTo(b)*0.42,b.distanceTo(c)*0.42);
      const d1=b.clone().sub(a).normalize(),d2=c.clone().sub(b).normalize();
      P.push(b.clone().addScaledVector(d1,-f),b.clone().addScaledVector(d2,f));
    }
    const curve=new THREE.CurvePath();for(let i=0;i<P.length-1;i++){if(i%2)curve.add(new THREE.QuadraticBezierCurve3(P[i],new THREE.Vector3(...pts[(i+1)/2]),P[i+1]));else if(P[i].distanceTo(P[i+1])>.001)curve.add(new THREE.LineCurve3(P[i],P[i+1]));}
    const len=curve.getLength();
    const seg=Math.max(10,Math.min(240,Math.round(len*2.2)));
    const acc=new Acc(rnd);acc.set(TINT[mat]||[0.5,0.5,0.5],true);
    acc.geom(new THREE.TubeGeometry(curve,seg,r,8,false),TINT[mat],[0.5,0.5,0.5]);
    if(o.flanges!==false){
      const n=Math.max(1,Math.floor(len/3.2));
      for(let i=0;i<=n;i++){
        const t=Math.min(.9995,i/n),p=curve.getPoint(t),tg=curve.getTangent(t);
        _q.setFromUnitVectors(_up,tg);
        const g=new THREE.CylinderGeometry(r*1.55,r*1.55,r*0.5,10);
        _m4.compose(p,_q,new THREE.Vector3(1,1,1));g.applyMatrix4(_m4);
        acc.geom(g,TINT[mat],[0.4,0.4,0.4]);
      }
    }
    if(o.brackets){
      const n=Math.max(1,Math.floor(len/4.5));
      for(let i=0;i<=n;i++){
        const t=Math.min(.999,(i+0.5)/(n+1)),p=curve.getPoint(t);
        const g=new THREE.BoxGeometry(0.1,0.1,r*2.6);
        _m4.compose(new THREE.Vector3(p.x,p.y-r-0.05,p.z),new THREE.Quaternion(),new THREE.Vector3(1,1,1));
        g.applyMatrix4(_m4);acc.geom(g,TINT.steelDark,[0.5,0.5,0.5]);
      }
    }
    const mid=pts[Math.floor(pts.length/2)];
    put(acc,mat,mid[0],mid[2],false);
    return acc;
  }

  /* ---------------- I-beam ---------------- */
  function iShape(w,h,tw,tf){
    const s=new THREE.Shape();
    s.moveTo(-w/2,-h/2);s.lineTo(w/2,-h/2);s.lineTo(w/2,-h/2+tf);s.lineTo(tw/2,-h/2+tf);
    s.lineTo(tw/2,h/2-tf);s.lineTo(w/2,h/2-tf);s.lineTo(w/2,h/2);s.lineTo(-w/2,h/2);
    s.lineTo(-w/2,h/2-tf);s.lineTo(-tw/2,h/2-tf);s.lineTo(-tw/2,-h/2+tf);s.lineTo(-w/2,-h/2+tf);
    s.closePath();return s;
  }
  function beam(mat,from,to,w,h){
    w=w||0.24;h=h||0.30;
    const a=new THREE.Vector3(from[0],from[1],from[2]),b=new THREE.Vector3(to[0],to[1],to[2]);
    const len=a.distanceTo(b);if(len<0.01)return;
    const g=new THREE.ExtrudeGeometry(iShape(w,h,w*0.16,h*0.14),{depth:len,bevelEnabled:false,steps:1});
    g.translate(0,0,-len/2);
    const dir=b.clone().sub(a).normalize();
    const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),dir);
    const m=new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5),q,new THREE.Vector3(1,1,1));
    g.applyMatrix4(m);
    const acc=new Acc(rnd);acc.set(TINT[mat]||[0.4,0.4,0.4],true);acc.geom(g,TINT[mat],true);
    put(acc,mat,(a.x+b.x)/2,(a.z+b.z)/2,false);
  }

  function truss(mat,from,to,ht,wd){
    const a=new THREE.Vector3(from[0],from[1],from[2]),b=new THREE.Vector3(to[0],to[1],to[2]);
    const len=a.distanceTo(b),n=Math.max(2,Math.round(len/1.6));
    beam(mat,[a.x,a.y+ht,a.z],[b.x,b.y+ht,b.z],wd*0.7,ht*0.35);
    beam(mat,[a.x,a.y-ht,a.z],[b.x,b.y-ht,b.z],wd*0.7,ht*0.35);
    for(let i=0;i<n;i++){
      const t0=i/n,t1=(i+1)/n;
      const p0=a.clone().lerp(b,t0),p1=a.clone().lerp(b,t1);
      const up=(i%2===0);
      beam(mat,[p0.x,p0.y+(up?ht:-ht),p0.z],[p1.x,p1.y+(up?-ht:ht),p1.z],wd*0.4,ht*0.22);
    }
  }

  function railing(mat,from,to,y,h){
    const a=new THREE.Vector3(from[0],y,from[2]),b=new THREE.Vector3(to[0],y,to[2]);
    const len=a.distanceTo(b),n=Math.max(1,Math.round(len/1.5));
    for(let i=0;i<=n;i++){const p=a.clone().lerp(b,i/n);
      box(mat,p.x,p.y,p.z,0.07,h,0.07,{collide:false});}
    box(mat,(a.x+b.x)/2,y+h-0.05,(a.z+b.z)/2,len,0.08,0.08,{ry:Math.atan2(-(b.z-a.z),b.x-a.x)});
    box(mat,(a.x+b.x)/2,y+h*0.55,(a.z+b.z)/2,len,0.06,0.06,{ry:Math.atan2(-(b.z-a.z),b.x-a.x)});
  }

  function stairs(mat,x,z,ry,width,rise,run,steps){
    const c=Math.cos(ry),s=Math.sin(ry);
    for(let i=0;i<steps;i++){
      const lx=(i+0.5)*run,ly=(i+1)*rise;
      const wx=x+lx*c, wz=z-lx*s;
      box(mat,wx,ly-0.07,wz,run*1.02,0.07,width,{ry,collide:true});
      box(mat,wx-lx*0+ (i*run)*c - lx*c + (i*run)*c,ly-rise,wz,0.05,rise,width,{ry});
      // riser
      const rx=x+(i*run)*c, rz=z-(i*run)*s;
      box(mat,rx,ly-rise,rz,0.05,rise,width,{ry});
    }
    // stringers
    const L=steps*run;
    for(const sgn of[-1,1]){
      const ox=-s*sgn*(width/2),oz=-c*sgn*(width/2);
      beam(mat,[x+ox,0.05,z+oz],[x+L*c+ox,steps*rise+0.05,z-L*s+oz],0.1,0.22);
    }
    railing(mat,[x-0.2*s*(width/2),0,z+0.2*c*(width/2)],[x+L*c-0.2*s*(width/2),0,z-L*s+0.2*c*(width/2)],0.1,1.0);
  }

  function grating(mat,x,y,z,w,d){
    const acc=new Acc(rnd);acc.set(TINT[mat]||[0.4,0.4,0.4],true);
    addBox(acc,x-0.05,y-0.06,z,0.1,0.12,d,{});addBox(acc,x+w-0.05,y-0.06,z,0.1,0.12,d,{});
    addBox(acc,x,y-0.06,z-0.05,w,0.12,0.1,{});addBox(acc,x,y-0.06,z+d-0.05,w,0.12,0.1,{});
    const n=Math.floor(d/0.28);
    for(let i=0;i<=n;i++)addBox(acc,x,y-0.03,z+0.1+i*0.28,w,0.05,0.035,{});
    const m=Math.floor(w/0.6);
    for(let i=0;i<=m;i++)addBox(acc,x+0.1+i*0.6,y-0.05,z,0.035,0.07,d,{});
    put(acc,mat,x+w/2,z+d/2,false);
  }

  /* ---------------- shipping container ---------------- */
  function container(x,z,ry,color,doorsOpen){
    const L=6.06,W=2.59,H=2.44;
    const acc=new Acc(rnd);acc.set(TINT[color]||[0.5,0.5,0.5],true);
    addBox(acc,0,0,0,L,0.14,W,{});                       // floor
    addBox(acc,0,H-0.09,0,L,0.09,W,{});                 // roof
    addBox(acc,-L/2+0.06,0.14,0,0.12,H-0.32,W-0.12,{});// end wall
    for(const s of[-1,1]){
      addBox(acc,0,0.14,s*(W/2-0.05),L-0.24,H-0.32,0.10,{});
      const n=Math.floor((L-0.5)/0.45);
      for(let i=0;i<=n;i++)addBox(acc,-L/2+0.25+i*0.45,0.14,s*(W/2+0.02),0.10,H-0.32,0.07,{});
    }
    for(const sx of[-1,1])for(const sz of[-1,1])for(const sy of[0,1])
      addBox(acc,sx*(L/2-0.10),sy*(H-0.20),sz*(W/2-0.10),0.20,0.20,0.20,{});
    // doors at +X end
    if(!doorsOpen){
      for(const s of[-1,1]){
        addBox(acc,L/2-0.02,0.16,s*(W/4),0.07,H-0.36,W/2-0.06,{});
        addBox(acc,L/2+0.05,0.2,s*(W/4-0.05),0.05,H-0.5,0.06,{});
        addBox(acc,L/2+0.05,H*0.5,s*(W/4-0.05),0.05,0.06,W/2-0.1,{});
      }
    }else{
      for(const s of[-1,1]){
        addBox(acc,L/2-0.9,0.16,s*(W/2+0.35),1.7,H-0.36,0.07,{ry:s*1.15});
      }
    }
    const m=new THREE.Matrix4().makeRotationY(ry).setPosition(x,0,z);
    acc.xform(m);
    put(acc,color,x,z,false);
    world.add({x,y:0,z,w:L,h:H,d:W,ry,mat:'metal',solid:true});
    return m;
  }

  /* =================================================================
   *  GROUND-LEVEL STREET FURNITURE
   * ================================================================= */
  // kerbs
  for(const s of[-1,1]){
    for(let z=-50;z<50;z+=6){
      if(Math.abs(z-4)<3)continue;
      box('concrete',s*5.75,0,z+3,0.45,0.20,5.9,{collide:true});
    }
  }
  // manholes + grates
  for(let i=0;i<10;i++){
    const z=-46+i*9.4,x=(i%2?1:-1)*2.2;
    const acc=new Acc(rnd);acc.set(TINT.steelDark,true);
    const g=new THREE.CylinderGeometry(0.42,0.42,0.05,14);g.translate(x,0.025,z);
    acc.geom(g,TINT.steelDark,true);put(acc,'steelDark',x,z,true);
  }
  for(let i=0;i<8;i++){
    const z=-42+i*11.5,s=(i%2?1:-1),x=s*5.2;
    const acc=new Acc(rnd);acc.set(TINT.steelDark,true);
    addBox(acc,x-0.35,0.0,z-0.5,0.7,0.06,1.0,{});
    for(let k=0;k<7;k++)addBox(acc,x-0.32,0.05,z-0.45+k*0.14,0.64,0.03,0.05,{});
    put(acc,'steelDark',x,z,true);
  }
  // jersey barriers
  function jersey(x,z,ry=0){
    const acc=new Acc(rnd);acc.set(TINT.concrete,true);
    addBox(acc,0,0,0,2.0,0.10,0.62,{});
    addBox(acc,0,0.10,0,1.9,0.28,0.40,{});
    addBox(acc,0,0.38,0,1.8,0.22,0.24,{});
    addBox(acc,0,0.60,0,1.7,0.14,0.16,{});
    const m=new THREE.Matrix4().makeRotationY(ry).setPosition(x,0,z);acc.xform(m);
    put(acc,'concrete',x,z,true);
    world.add({x,y:0,z,w:2.0,h:0.74,d:0.62,ry,mat:'concrete',solid:true});
  }
  jersey(-3.4,-14,0.1);jersey(3.6,-24,-0.15);jersey(-3.2,18,0.05);jersey(3.4,30,0.2);
  jersey(-8.5,-2,1.5);jersey(9.0,12,1.6);

  // barrels / reels / dumpsters / sandbags
  function barrel(x,z,mat,tip){
    const acc=new Acc(rnd);acc.set(TINT[mat],true);
    const g=new THREE.CylinderGeometry(0.30,0.30,0.88,12);
    if(tip){g.rotateZ(Math.PI/2);g.translate(x,0.30,z);}else g.translate(x,0.44,z);
    acc.geom(g,TINT[mat],true);
    const g2=new THREE.CylinderGeometry(0.31,0.31,0.06,12);
    if(tip){g2.rotateZ(Math.PI/2);g2.translate(x,0.30,z);}else{g2.translate(x,0.62,z);g2.translate(x,0.26,z);}
    acc.geom(g2,TINT[mat],true);
    put(acc,mat,x,z,true);
    if(!tip)world.add({x,y:0,z,w:0.6,h:0.88,d:0.6,ry:0,mat:'metal',solid:true});
  }
  for(let i=0;i<14;i++){
    const z=rr(-46,46),x=(rnd()<0.5?-1:1)*rr(6.5,11);
    barrel(x,z,pick(['rust','paintRed','paintBlue','paintGreen']),rnd()<0.25);
  }
  function reel(x,z,ry=0){
    const acc=new Acc(rnd);acc.set(TINT.wood,true);
    for(const s of[-1,1]){
      const g=new THREE.CylinderGeometry(1.0,1.0,0.10,16);
      g.rotateX(Math.PI/2);g.translate(0,1.0,s*0.55);acc.geom(g,TINT.wood,true);
    }
    const g3=new THREE.CylinderGeometry(0.55,0.55,1.0,12);g3.rotateX(Math.PI/2);g3.translate(0,1.0,0);
    acc.geom(g3,TINT.dirt,true);
    const m=new THREE.Matrix4().makeRotationY(ry).setPosition(x,0,z);acc.xform(m);
    put(acc,'wood',x,z,true);
    world.add({x,y:0,z,w:2.0,h:2.0,d:1.2,ry,mat:'concrete',solid:true});
  }
  reel(-9.5,-24,0.4);reel(11.5,20,-0.7);
  function dumpster(x,z,ry=0){
    const acc=new Acc(rnd);acc.set(TINT.paintGreen,true);
    addBox(acc,0,0.25,0,2.2,1.2,1.3,{});
    addBox(acc,0,1.45,0,2.3,0.10,1.4,{rz:0.06});
    addBox(acc,-1.0,0,0,0.16,0.25,1.2,{});addBox(acc,1.0,0,0,0.16,0.25,1.2,{});
    const m=new THREE.Matrix4().makeRotationY(ry).setPosition(x,0,z);acc.xform(m);
    put(acc,'paintGreen',x,z,true);
    world.add({x,y:0,z,w:2.2,h:1.5,d:1.3,ry,mat:'metal',solid:true});
  }
  dumpster(-11.5,6,0.2);dumpster(12.5,-30,-0.4);
  function sandbags(x,z,ry=0){
    const acc=new Acc(rnd);acc.set(TINT.cloth,true);
    for(let r=0;r<4;r++)for(let i=0;i<5-r;i++){
      addBox(acc,-0.6+i*0.42+r*0.2,0.14*r,0,0.40,0.14,0.62,{rz:rr(-0.05,0.05)});
    }
    const m=new THREE.Matrix4().makeRotationY(ry).setPosition(x,0,z);acc.xform(m);
    put(acc,'cloth',x,z,true);
    world.add({x,y:0,z,w:2.2,h:0.6,d:0.7,ry,mat:'dirt',solid:true});
  }
  sandbags(4.2,-8,0.3);sandbags(-4.6,26,-0.2);sandbags(8.0,-36,1.2);

  // fallen sign
  {
    const acc=new Acc(rnd);acc.set(TINT.steel,true);
    const g=new THREE.CylinderGeometry(0.07,0.07,4.2,8);g.rotateZ(Math.PI/2);g.translate(-2.0,0.09,0);
    acc.geom(g,TINT.steel,true);
    addBox(acc,0.6,0.05,0,1.2,0.06,0.5,{});
    const m=new THREE.Matrix4().makeRotationY(0.8).setPosition(-7.5,0,14);acc.xform(m);
    put(acc,'steel',-7.5,14,true);
  }

  /* ---------------- utility poles + sagging cables ---------------- */
  const poleZ=[-42,-24,-6,12,30,46];
  for(const z of poleZ){
    const acc=new Acc(rnd);acc.set(TINT.wood,true);
    const g=new THREE.CylinderGeometry(0.16,0.20,9.0,8);g.translate(-8.6,4.5,z);acc.geom(g,TINT.wood,true);
    addBox(acc,-8.6,7.6,z-0.9,0.14,0.14,1.8,{});
    const bent=(z===-6);
    if(bent){/* lean */}
    put(acc,'wood',-8.6,z,true);
    world.add({x:-8.6,y:0,z,w:0.4,h:9,d:0.4,ry:0,mat:'concrete',solid:true});
  }
  for(let i=0;i<poleZ.length-1;i++){
    const z0=poleZ[i],z1=poleZ[i+1];
    for(const off of[-0.7,0,0.7]){
      const pts=[];
      for(let k=0;k<=8;k++){const t=k/8;const z=z0+(z1-z0)*t;
        const sag=Math.sin(t*Math.PI)*0.9;
        pts.push([-8.6+off,8.9-sag,z]);}
      pipe('steelDark',pts,0.022,{flanges:false});
    }
  }

  /* =================================================================
   *  A. FACTORY HALL  x -44..-14  z -32..12  (13 m)
   * ================================================================= */
  const FX0=-44,FX1=-14,FZ0=-32,FZ1=12,FH=9;
  // slab
  box('concreteDark',(FX0+FX1)/2,-0.05,(FZ0+FZ1)/2,FX1-FX0,0.12,FZ1-FZ0,{collide:true});
  // pilasters + walls
  const pil=[];
  for(let z=FZ0;z<=FZ1;z+=5.5)pil.push(z);
  // west wall
  wall('brick',[FX0,FZ0],[FX0,FZ1],6,0.5,[]);
  wall('corrugated',[FX0,FZ0],[FX0,FZ1],FH-6,0.4,[],6);
  // north / south walls
  wall('brick',[FX0,FZ0],[FX1,FZ0],6,0.5,[{t:15,w:5,y0:0,y1:5,type:'door'}]);
  wall('corrugated',[FX0,FZ0],[FX1,FZ0],FH-6,0.4,[],6);
  wall('brick',[FX0,FZ1],[FX1,FZ1],6,0.5,
    [{t:6,w:5,y0:0,y1:5,type:'door'},{t:15,w:5,y0:0,y1:5,type:'door'},{t:24,w:5,y0:0,y1:5,type:'door'},
     {t:10.5,w:2.2,y0:2.2,y1:4.4,type:'window'},{t:19.5,w:2.2,y0:2.2,y1:4.4,type:'window'}]);
  wall('corrugated',[FX0,FZ1],[FX1,FZ1],FH-6,0.4,[],6);
  // east wall (street side) with big doors + windows
  wall('brick',[FX1,FZ0],[FX1,FZ1],6,0.5,
    [{t:8,w:5,y0:0,y1:5,type:'door'},{t:22,w:5,y0:0,y1:5,type:'door'},
     {t:3.5,w:2.4,y0:2.4,y1:4.6,type:'window'},{t:15,w:2.4,y0:2.4,y1:4.6,type:'window'},{t:29,w:2.4,y0:2.4,y1:4.6,type:'window'}]);
  wall('corrugated',[FX1,FZ0],[FX1,FZ1],FH-6,0.4,[],6);
  // pilasters
  for(const z of pil){
    box('concrete',FX0+0.35,0,z,0.7,6.4,0.9,{collide:true});
    box('concrete',FX1-0.35,0,z,0.7,6.4,0.9,{collide:true});
  }
  for(let x=FX0+3;x<FX1;x+=5.5){
    box('concrete',x,0,FZ0+0.35,0.9,6.4,0.7,{collide:true});
    box('concrete',x,0,FZ1-0.35,0.9,6.4,0.7,{collide:true});
  }
  // interior columns
  for(let x=FX0+7;x<FX1-2;x+=7)for(let z=FZ0+7;z<FZ1-2;z+=9.5){
    box('concrete',x,0,z,0.65,FH,0.65,{collide:true});
  }
  // sawtooth roof
  const bay=5.5,nb=Math.round((FZ1-FZ0)/bay);
  for(let i=0;i<nb;i++){
    const z0=FZ0+i*bay,z1=z0+bay;
    const broken=(i===2||i===5);
    if(!broken){
      const acc=new Acc(rnd);acc.set(TINT.concreteDark,true);
      // sloped panel
      const g=new THREE.BoxGeometry(FX1-FX0,0.22,Math.hypot(bay,3.4));
      const ang=Math.atan2(3.4,bay);
      g.rotateX(-ang);g.translate((FX0+FX1)/2,9+1.7,(z0+z1)/2);
      acc.geom(g,TINT.concreteDark,true);put(acc,'concreteDark',(FX0+FX1)/2,(z0+z1)/2,false);
    }
    // vertical glazing at z1
    const gl=(i%3!==1);
    if(gl){
      const acc=new Acc(rnd);acc.set(TINT.glass,false);
      if(i!==4){addBox(acc,(FX0+FX1)/2,9,z1-0.03,FX1-FX0-0.4,3.4,0.04,{});put(acc,'glass',(FX0+FX1)/2,z1,true);}
      else{ // broken: shards only
        for(let s=0;s<14;s++){
          const t=rr(FX0+1,FX1-1),y=rr(9.2,12.2);
          acc.tri([t,y,z1],[t+rr(0.2,0.7),y+rr(0.1,0.5),z1],[t+rr(-0.3,0.3),y+rr(0.4,0.9),z1],[0,0,1]);
        }
        put(acc,'glass',(FX0+FX1)/2,z1,true);
      }
    }
    // roof edge beams
    box('steelDark',FX0+0.2,8.85,z1-0.1,0.4,0.35,0.4,{});
    box('steelDark',FX1-0.2,8.85,z1-0.1,0.4,0.35,0.4,{});
  }
  // ridge beams
  for(let i=0;i<=nb;i++){const z=FZ0+i*bay;
    box('steelDark',(FX0+FX1)/2,8.7,z,FX1-FX0,0.4,0.3,{});}
  // gantry crane
  {
    const y=7.6;
    box('steelDark',FX0+2.0,y,(FZ0+FZ1)/2,0.5,0.6,FZ1-FZ0-2,{});
    box('steelDark',FX1-2.0,y,(FZ0+FZ1)/2,0.5,0.6,FZ1-FZ0-2,{});
    const zc=-8;
    box('steel',(FX0+FX1)/2,y+0.5,zc,FX1-FX0-4,0.7,0.9,{collide:false});
    box('steelDark',FX0+8,y+1.0,zc,1.6,0.9,1.4,{});
    box('steelDark',FX0+8,y-0.6,zc,0.12,1.6,0.12,{});
    const hook=new Acc(rnd);hook.set(TINT.steelDark,true);
    const hg=new THREE.TorusGeometry(0.22,0.06,6,10);hg.rotateX(Math.PI/2);hg.translate(FX0+8,y-1.5,zc);
    hook.geom(hg,TINT.steelDark,true);put(hook,'steelDark',FX0+8,zc,true);
  }
  // mezzanine
  {
    const my=4.4,mx0=FX0+1,mx1=FX0+9,mz0=FZ0+2,mz1=FZ0+14;
    grating('steel',mx0,my,mz0,mx1-mx0,mz1-mz0);
    for(const x of[mx0+0.2,mx1-0.2])for(const z of[mz0+0.2,(mz0+mz1)/2,mz1-0.2])
      box('steelDark',x,0,z,0.24,my,0.24,{collide:true});
    railing('steelDark',[mx1,0,mz0],[mx1,0,mz1],my,1.05);
    railing('steelDark',[mx0,0,mz0],[mx1,0,mz0],my,1.05);
    stairs('steel',mx1+0.1,mz1+0.1,Math.PI,1.3,my/18,0.30,18);
    stairs('steel',mx1+0.1,mz0-0.1,Math.PI,1.3,my/18,0.30,18);
  }
  // machines
  function press(x,z,ry=0){
    const acc=new Acc(rnd);acc.set(TINT.steelDark,true);
    addBox(acc,0,0,0,2.4,0.5,1.6,{});
    addBox(acc,-1.0,0.5,0,0.35,2.6,1.2,{});addBox(acc,1.0,0.5,0,0.35,2.6,1.2,{});
    addBox(acc,0,3.1,0,2.6,0.5,1.4,{});
    addBox(acc,0,1.6,0,1.2,0.7,1.0,{});
    addBox(acc,0,0.5,0,1.6,0.35,1.2,{});
    const fg=new THREE.CylinderGeometry(0.7,0.7,0.28,16);fg.rotateX(Math.PI/2);fg.translate(-1.6,2.2,0);
    acc.geom(fg,TINT.rust,true);
    addBox(acc,1.7,0,0.6,0.7,1.5,0.5,{});
    addBox(acc,1.7,1.5,0.6,0.8,0.12,0.6,{});
    for(let i=0;i<4;i++)addBox(acc,-0.9+i*0.6,0.85,-0.7,0.12,0.12,0.12,{});
    const m=new THREE.Matrix4().makeRotationY(ry).setPosition(x,0,z);acc.xform(m);
    put(acc,'steelDark',x,z,false);
    world.add({x,y:0,z,w:2.6,h:3.6,d:1.8,ry,mat:'metal',solid:true});
  }
  function tank(x,z,r,h){
    const acc=new Acc(rnd);acc.set(TINT.rust,true);
    const g=new THREE.CylinderGeometry(r,r,h,16);g.translate(x,h/2+0.4,z);acc.geom(g,TINT.rust,true);
    const c=new THREE.SphereGeometry(r,16,8,0,Math.PI*2,0,Math.PI/2);c.translate(x,h+0.4,z);acc.geom(c,TINT.rust,true);
    for(let i=0;i<4;i++){const a=i*Math.PI/2+0.4;
      addBox(acc,x+Math.cos(a)*r*0.8,0,z+Math.sin(a)*r*0.8,0.16,0.5,0.16,{});}
    const t=new THREE.TorusGeometry(r*1.02,0.06,6,18);t.rotateX(Math.PI/2);t.translate(x,h*0.6,z);acc.geom(t,TINT.steelDark,true);
    const t2=new THREE.TorusGeometry(r*1.02,0.06,6,18);t2.rotateX(Math.PI/2);t2.translate(x,h*0.25,z);acc.geom(t2,TINT.steelDark,true);
    addBox(acc,x+r*0.9,h*0.5,z,0.5,0.5,0.5,{});
    addBox(acc,x-r*0.9,h*0.7,z,0.4,0.4,0.4,{});
    put(acc,'rust',x,z,false);
    world.add({x,y:0,z,w:r*2,h:h+0.6,d:r*2,ry:0,mat:'metal',solid:true}).wreck={x,y:h*.6,z,hp:200,max:200,size:1.5,live:true};
  }
  function lathe(x,z,ry=0){
    const acc=new Acc(rnd);acc.set(TINT.steel,true);
    addBox(acc,0,0.35,0,2.6,0.7,0.8,{});
    addBox(acc,-1.0,1.05,0,0.7,0.7,0.8,{});
    addBox(acc,1.0,1.05,0,0.5,0.55,0.6,{});
    addBox(acc,0.1,1.05,0,0.6,0.5,0.7,{});
    addBox(acc,0.1,1.55,0,0.12,0.5,0.12,{});
    const c=new THREE.CylinderGeometry(0.16,0.16,1.6,10);c.rotateZ(Math.PI/2);c.translate(0,1.25,0);acc.geom(c,TINT.steelDark,true);
    addBox(acc,-1.9,0,0,0.8,0.9,0.7,{});
    addBox(acc,0,0,0,2.6,0.35,0.9,{});
    const m=new THREE.Matrix4().makeRotationY(ry).setPosition(x,0,z);acc.xform(m);
    put(acc,'steel',x,z,false);
    world.add({x,y:0,z,w:2.8,h:1.7,d:1.0,ry,mat:'metal',solid:true});
  }
  press(-38,-24,0.2);press(-30,-6,-0.4);
  tank(-20,-26,1.5,4.2);tank(-20,-19,1.2,3.4);tank(-25,-27,1.0,2.8);
  lathe(-36,2,0.1);lathe(-31,4,-0.2);lathe(-26,1,0.3);
  // control cabinets
  for(let i=0;i<6;i++){
    const x=FX1-1.6,z=FZ0+3+i*2.2;
    box('steelDark',x,0,z,0.7,2.0,1.0,{collide:true});
    box('paintYellow',x-0.36,1.2,z,0.04,0.5,0.7,{});
  }
  // ducts + cable trays
  for(let i=0;i<4;i++){
    const z=FZ0+6+i*9;
    box('steel',(FX0+FX1)/2,7.0,z,FX1-FX0-3,0.9,0.9,{});
  }
  box('steelDark',FX0+1.2,6.2,(FZ0+FZ1)/2,0.5,0.2,FZ1-FZ0-2,{});
  box('steelDark',FX1-1.2,6.2,(FZ0+FZ1)/2,0.5,0.2,FZ1-FZ0-2,{});

  /* =================================================================
   *  B. WAREHOUSE  x 14..44  z -42..-14  (8 m)
   * ================================================================= */
  const WX0=14,WX1=44,WZ0=-42,WZ1=-14,WH=8;
  box('concreteDark',(WX0+WX1)/2,-0.05,(WZ0+WZ1)/2,WX1-WX0,0.12,WZ1-WZ0,{collide:true});
  // loading dock (west face, 1.1 m high)
  box('concrete',WX0-1.6,0,(WZ0+WZ1)/2,3.2,1.1,WZ1-WZ0,{collide:true});
  for(let z=WZ0+2;z<WZ1;z+=4){
    box('rubber',WX0-3.25,0.35,z,0.16,0.7,0.5,{});
  }
  stairs('concrete',WX0-6.4,WZ1-1.0,0,1.6,1.1/7,0.34,7);
  // walls
  wall('concrete',[WX0,WZ0],[WX0,WZ1],WH,0.4,
    [{t:5,w:4.2,y0:1.1,y1:5.2,type:'door'},{t:12,w:4.2,y0:1.1,y1:5.2,type:'door'},{t:19,w:4.2,y0:1.1,y1:5.2,type:'door'}]);
  wall('concrete',[WX0,WZ0],[WX1,WZ0],WH,0.4,[{t:15,w:3,y0:2.5,y1:5,type:'window'}]);
  wall('concrete',[WX1,WZ0],[WX1,WZ1],WH,0.4,[]);
  wall('concrete',[WX0,WZ1],[WX1,WZ1],WH,0.4,[{t:8,w:3,y0:2.5,y1:5,type:'window'},{t:22,w:3,y0:2.5,y1:5,type:'window'}]);
  // roller doors half open
  for(let i=0;i<3;i++){
    const z=WZ0+5+i*7;
    box('corrugated',WX0-0.25,3.4,z,0.12,1.8,4.2,{});
    box('steelDark',WX0-0.3,5.2,z,0.2,0.3,4.4,{});
  }
  // roof (partly collapsed NE corner)
  for(let x=WX0;x<WX1;x+=3){
    for(let z=WZ0;z<WZ1;z+=3){
      const collapsed=(x>WX1-9&&z<WZ0+9);
      if(collapsed)continue;
      box('concreteDark',x+1.5,WH,z+1.5,3.0,0.25,3.0,{});
    }
  }
  // rubble slope under collapse
  {
    const acc=new Acc(rnd);acc.set(TINT.concreteDark,true);
    for(let i=0;i<40;i++){
      const x=rr(WX1-11,WX1-1),z=rr(WZ0+1,WZ0+11);
      const h=Math.max(0.2,(1-(x-(WX1-11))/10)*2.2*rnd()+0.3);
      addBox(acc,x,0,z,rr(0.5,1.4),h,rr(0.5,1.4),{ry:rr(0,3)});
    }
    put(acc,'concreteDark',WX1-6,WZ0+6,false);
  }
  // shelf racks
  function rack(x,z,ry=0){
    const acc=new Acc(rnd);acc.set(TINT.paintBlue,true);
    for(const s of[-1,1])for(const t of[-2.4,0,2.4])addBox(acc,t,0,s*0.55,0.12,5.0,0.12,{});
    for(const y of[0.4,1.9,3.4])addBox(acc,0,y,0,5.0,0.10,1.2,{});
    const m=new THREE.Matrix4().makeRotationY(ry).setPosition(x,0,z);acc.xform(m);
    put(acc,'paintBlue',x,z,false);
    world.add({x,y:0,z,w:2.0,h:2.0,d:1.2,ry,mat:'metal',solid:true});
  }
  rack(20,-38,0);rack(20,-32,0);rack(28,-38,0);rack(28,-32,0);rack(36,-24,Math.PI/2);
  // pallets + crates
  function pallet(x,z,ry,y=0){
    const acc=new Acc(rnd);acc.set(TINT.wood,true);
    for(let i=0;i<5;i++)addBox(acc,-0.5+i*0.25,y,0,0.12,0.03,1.0,{});
    for(const s of[-0.4,0,0.4])addBox(acc,s,y+0.03,0,0.12,0.10,1.0,{});
    const m=new THREE.Matrix4().makeRotationY(ry).setPosition(x,0,z);acc.xform(m);
    put(acc,'wood',x,z,true);
  }
  function crate(x,z,ry,s,y=0){
    const acc=new Acc(rnd);acc.set(TINT.wood,true);
    addBox(acc,0,y,0,s,s*0.8,s,{});
    for(const t of[-1,1])addBox(acc,t*s*0.45,y,0,s*0.08,s*0.82,s*1.03,{});
    const m=new THREE.Matrix4().makeRotationY(ry).setPosition(x,0,z);acc.xform(m);
    put(acc,'wood',x,z,true);
    world.add({x,y:y,z,w:s,h:s*0.8,d:s,ry,mat:'concrete',solid:true});
  }
  for(let i=0;i<10;i++)pallet(rr(17,41),rr(-40,-16),rr(0,3),1.1);
  for(let i=0;i<8;i++)crate(rr(18,40),rr(-39,-17),rr(0,3),rr(0.7,1.2),1.1);
  for(let i=0;i<5;i++)crate(rr(18,40),rr(-39,-17),rr(0,3),rr(0.6,1.0),0);

  /* =================================================================
   *  C. ADMIN BLOCK  x -44..-18  z 22..44  (3 floors)
   * ================================================================= */
  const AX0=-44,AX1=-18,AZ0=22,AZ1=44,FH3=3.2;
  box('concreteDark',(AX0+AX1)/2,-0.05,(AZ0+AZ1)/2,AX1-AX0,0.12,AZ1-AZ0,{collide:true});
  // floors
  for(let f=1;f<3;f++)box('concrete',(AX0+AX1)/2,f*FH3-0.15,(AZ0+AZ1)/2,AX1-AX0,0.3,AZ1-AZ0,{collide:true});
  box('concrete',(AX0+AX1)/2,3*FH3-0.15,(AZ0+AZ1)/2,AX1-AX0+0.6,0.3,AZ1-AZ0+0.6,{collide:true});
  // west wall
  wall('plaster',[AX0,AZ0],[AX0,AZ1],3*FH3,0.35,[{t:6,w:2,y0:1,y1:2.4,type:'window'},{t:16,w:2,y0:4.2,y1:5.6,type:'window'}]);
  // south wall (z=AZ0) - ruined facade with 3 room doors
  wall('plaster',[AX0,AZ0],[AX1,AZ0],3*FH3,0.35,
    [{t:4,w:1.6,y0:0,y1:2.3,type:'door'},{t:10,w:1.6,y0:0,y1:2.3,type:'door'},{t:16,w:1.6,y0:0,y1:2.3,type:'door'},
     {t:4,w:1.8,y0:3.8,y1:5.4,type:'window'},{t:10,w:1.8,y0:3.8,y1:5.4,type:'window'},
     {t:16,w:1.8,y0:3.8,y1:5.4,type:'window'},{t:7,w:1.8,y0:7.0,y1:8.6,type:'hole'}]);
  // north wall
  wall('plaster',[AX0,AZ1],[AX1,AZ1],3*FH3,0.35,
    [{t:5,w:1.8,y0:1,y1:2.4,type:'window'},{t:12,w:1.8,y0:1,y1:2.4,type:'window'},{t:19,w:1.8,y0:4.2,y1:5.6,type:'window'}]);
  // east wall (faces street) with balcony door
  wall('plaster',[AX1,AZ0],[AX1,AZ1],3*FH3,0.35,
    [{t:5,w:1.6,y0:3.2,y1:5.2,type:'door'},{t:12,w:1.8,y0:1,y1:2.4,type:'window'},{t:18,w:1.8,y0:4.2,y1:5.6,type:'window'}]);
  // interior partitions (3 ground rooms)
  wall('plaster',[AX0+8,AZ0],[AX0+8,AZ1],FH3,0.25,[{t:11,w:1.4,y0:0,y1:2.2,type:'door'}]);
  wall('plaster',[AX0+16,AZ0],[AX0+16,AZ1],FH3,0.25,[{t:11,w:1.4,y0:0,y1:2.2,type:'door'}]);
  // ruined parapet chunks
  for(let i=0;i<14;i++){
    const t=rr(0,AX1-AX0);
    box('concrete',AX0+t,3*FH3,AZ0+rr(-0.2,0.2),rr(0.6,2.0),rr(0.2,0.9),0.4,{});
  }
  // balcony (first floor, east)
  box('concrete',AX1+1.4,FH3-0.15,AZ0+5,2.8,0.3,4.0,{collide:true});
  railing('steelDark',[AX1+2.8,0,AZ0+3],[AX1+2.8,0,AZ0+7],FH3,1.05);
  railing('steelDark',[AX1,0,AZ0+3],[AX1+2.8,0,AZ0+3],FH3,1.05);
  railing('steelDark',[AX1,0,AZ0+7],[AX1+2.8,0,AZ0+7],FH3,1.05);
  // fire escape (external steel, east facade) -> terrace at FH3
  {
    const ex=AX1+0.4;
    stairs('steelDark',ex,AZ0+16,Math.PI,1.2,FH3/16,0.30,16);
    box('steelDark',ex-1.0,FH3-0.1,AZ0+11,2.4,0.12,4.0,{collide:true});
    railing('steelDark',[ex-2.2,0,AZ0+9],[ex-2.2,0,AZ0+13],FH3,1.05);
    railing('steelDark',[ex-2.2,0,AZ0+9],[ex+0.2,0,AZ0+9],FH3,1.05);
    // terrace platform overlooking street
    box('steelDark',AX1+2.0,FH3-0.1,AZ0+9,4.0,0.12,4.0,{collide:true});
    railing('steelDark',[AX1+4.0,0,AZ0+7],[AX1+4.0,0,AZ0+11],FH3,1.05);
    railing('steelDark',[AX1+2.0,0,AZ0+7],[AX1+4.0,0,AZ0+7],FH3,1.05);
    railing('steelDark',[AX1+2.0,0,AZ0+11],[AX1+4.0,0,AZ0+11],FH3,1.05);
    for(const z of[AZ0+7.2,AZ0+10.8])box('steelDark',AX1+3.9,0,z,0.16,FH3,0.16,{collide:true});
  }

  /* =================================================================
   *  D. CONTAINER YARD  x 16..44  z -4..30
   * ================================================================= */
  const contCols=['paintRed','paintBlue','paintYellow','paintGreen','rust','corrugated'];
  const contDefs=[
    [19,2,0.05,0],[19,9,0.0,1],[19,16,0.02,0],
    [27,4,-0.35,0],[27,11,-0.3,1],[27,18,-0.42,0],
    [35,1,0.6,0],[35,8,0.55,1],[35,15,0.62,0],
    [42,20,1.55,0],[24,26,0.15,0],[31,27,-0.1,0],
    [38,-2,0.9,0],[17,-3,1.2,0]
  ];
  contDefs.forEach((c,i)=>{
    const col=contCols[i%contCols.length];
    container(c[0],c[1],c[2],col,!!c[3]);
    if(i%3===1)container(c[0],c[1],c[2]+0.05,contCols[(i+2)%contCols.length],false).decompose?0:0;
  });
  // second stack layer on two containers
  container(27,11,-0.30,'paintYellow',false);
  container(35,8,0.55,'paintRed',false);
  // forklift
  {
    const acc=new Acc(rnd);acc.set(TINT.paintYellow,true);
    addBox(acc,0,0.3,0,1.6,0.9,1.1,{});
    addBox(acc,-0.2,1.2,0,1.0,0.9,1.0,{});
    addBox(acc,0.9,0.3,0.45,0.12,2.2,0.12,{});addBox(acc,0.9,0.3,-0.45,0.12,2.2,0.12,{});
    addBox(acc,1.3,0.35,0.35,0.9,0.08,0.14,{});addBox(acc,1.3,0.35,-0.35,0.9,0.08,0.14,{});
    for(const sx of[-0.6,0.6])for(const sz of[-0.6,0.6]){
      const g=new THREE.CylinderGeometry(0.32,0.32,0.22,10);g.rotateX(Math.PI/2);g.translate(sx,0.32,sz);
      acc.geom(g,TINT.rubber,true);
    }
    const m=new THREE.Matrix4().makeRotationY(1.1).setPosition(31,0,10);acc.xform(m);
    put(acc,'paintYellow',31,10,false);
    world.add({x:31,y:0,z:10,w:2.2,h:2.2,d:1.4,ry:1.1,mat:'metal',solid:true});
  }

  /* =================================================================
   *  E. PIPE BRIDGE + WALKWAY  (z ~ 4, 6 m high)
   * ================================================================= */
  const BZ=4,BY=6.0;
  // support towers
  for(const x of[-12.5,14.5]){
    for(const dz of[-1.6,1.6])box('concrete',x,0,BZ+dz,0.9,BY+1.2,0.9,{collide:true});
    box('steelDark',x,BY+0.6,BZ,1.2,0.5,4.4,{});
  }
  // walkway deck
  grating('steel',-12,BY,BZ-1.2,26,2.4);
  railing('steelDark',[-12,0,BZ-1.2],[14,0,BZ-1.2],BY,1.1);
  railing('steelDark',[-12,0,BZ+1.2],[14,0,BZ+1.2],BY,1.1);
  // 5 pipes
  const pipeDefs=[[-0.9,0.30,'rust'],[-0.3,0.18,'steel'],[0.2,0.42,'corrugated'],[0.75,0.12,'paintBlue'],[1.05,0.22,'steelDark']];
  for(const[off,r,mat]of pipeDefs){
    pipe(mat,[[-13,BY+0.9+off*0.4,BZ+off],[-4,BY+0.9+off*0.4,BZ+off],[2,BY+0.9+off*0.4,BZ+off],[8,BY+0.9+off*0.4,BZ+off],[15,BY+0.9+off*0.4,BZ+off]],r,{flanges:true,brackets:true});
  }
  // valves
  for(const x of[-6,3,10]){
    const acc=new Acc(rnd);acc.set(TINT.paintRed,true);
    const g=new THREE.TorusGeometry(0.32,0.05,6,12);g.rotateX(Math.PI/2);g.translate(x,BY+1.9,BZ-0.3);
    acc.geom(g,TINT.paintRed,true);
    addBox(acc,x-0.05,BY+1.3,BZ-0.3,0.1,0.6,0.1,{});
    put(acc,'paintRed',x,BZ,true);
  }
  // ventilation units
  for(const x of[-9,6]){
    box('corrugated',x,BY+1.4,BZ+0.9,1.2,1.0,1.0,{});
    box('steelDark',x,BY+2.4,BZ+0.9,1.4,0.15,1.2,{});
  }
  // ladders
  function ladder(x,z,y0,y1,ry=0){
    const acc=new Acc(rnd);acc.set(TINT.steelDark,true);
    const c=Math.cos(ry),s=Math.sin(ry);
    for(const o of[-0.25,0.25])addBox(acc,o* c,y0,-o*s,0.06,y1-y0,0.06,{});
    const n=Math.floor((y1-y0)/0.3);
    for(let i=0;i<=n;i++)addBox(acc,0,y0+i*0.3,0,0.5,0.04,0.04,{});
    const m=new THREE.Matrix4().makeRotationY(ry).setPosition(x,0,z);acc.xform(m);
    put(acc,'steelDark',x,z,true);
  }
  ladder(-12.5,BZ+2.2,0,BY+0.6,0);
  ladder(14.5,BZ+2.2,0,BY+0.6,0);
  // stairs A <-> walkway (west) and D <-> walkway (east)
  stairs('steel',-19.5,BZ-4.5,0,1.6,BY/22,0.32,22);
  box('steel',-13.5,BY-0.12,BZ-3.6,3.0,0.12,2.4,{collide:true});
  stairs('steel',20.5,BZ-4.5,0,1.6,BY/22,0.32,22);
  box('steel',16.5,BY-0.12,BZ-3.6,3.0,0.12,2.4,{collide:true});
  // dripping water points (steam/ drip markers)
  const dripPts=[new THREE.Vector3(-6,BY+0.6,BZ),new THREE.Vector3(2,BY+0.6,BZ),new THREE.Vector3(9,BY+0.6,BZ)];

  /* =================================================================
   *  F. WRECKED VEHICLES
   * ================================================================= */
  function wheelGeo(r,w){
    const pts=[];
    pts.push(new THREE.Vector2(r*0.55,-w/2));
    pts.push(new THREE.Vector2(r*0.92,-w/2));
    pts.push(new THREE.Vector2(r,-w*0.30));
    pts.push(new THREE.Vector2(r,w*0.30));
    pts.push(new THREE.Vector2(r*0.92,w/2));
    pts.push(new THREE.Vector2(r*0.55,w/2));
    return new THREE.LatheGeometry(pts,14);
  }
  function vehicle(x,z,ry,type){
    const acc=new Acc(rnd);acc.set(TINT.steelDark,true);
    const glassAcc=new Acc(rnd);glassAcc.set(TINT.glass,false);
    const lampAcc=new Acc(rnd);lampAcc.set(TINT.lampOn,false);
    let L,Wd,H;
    const pts=[];
    if(type==='van'){L=5.2;Wd=2.0;H=2.25;
      pts.push([0,0.35],[0.55,0.35]);
      for(let i=0;i<=6;i++){const a=Math.PI-(i/6)*Math.PI;pts.push([0.95+Math.cos(a)*0.42,0.35+Math.sin(a)*0.42]);}
      pts.push([3.55,0.35]);
      for(let i=0;i<=6;i++){const a=Math.PI-(i/6)*Math.PI;pts.push([3.95+Math.cos(a)*0.42,0.35+Math.sin(a)*0.42]);}
      pts.push([L,0.35],[L,1.0],[L-0.25,1.25],[4.6,H],[0.5,H],[0.15,1.3],[0,1.0]);
    }else if(type==='truck'){L=7.4;Wd=2.4;H=2.9;
      pts.push([0,0.4],[0.7,0.4]);
      for(let i=0;i<=6;i++){const a=Math.PI-(i/6)*Math.PI;pts.push([1.15+Math.cos(a)*0.5,0.4+Math.sin(a)*0.5]);}
      pts.push([4.6,0.4]);
      for(let i=0;i<=6;i++){const a=Math.PI-(i/6)*Math.PI;pts.push([5.05+Math.cos(a)*0.5,0.4+Math.sin(a)*0.5]);}
      pts.push([L,0.4],[L,0.9],[6.9,1.0],[6.6,1.5],[2.6,1.5],[2.3,2.6],[0.5,2.7],[0.1,2.2],[0,1.2]);
    }else{L=4.6;Wd=1.85;H=1.45;
      pts.push([0,0.32],[0.55,0.32]);
      for(let i=0;i<=6;i++){const a=Math.PI-(i/6)*Math.PI;pts.push([0.95+Math.cos(a)*0.36,0.32+Math.sin(a)*0.36]);}
      pts.push([3.15,0.32]);
      for(let i=0;i<=6;i++){const a=Math.PI-(i/6)*Math.PI;pts.push([3.55+Math.cos(a)*0.36,0.32+Math.sin(a)*0.36]);}
      pts.push([L,0.32],[L,0.72],[4.3,0.92],[3.55,1.02],[3.05,H],[1.55,H],[1.05,1.02],[0.3,0.92],[0,0.7]);
    }
    const sh=new THREE.Shape();
    sh.moveTo(pts[0][0],pts[0][1]);
    for(let i=1;i<pts.length;i++)sh.lineTo(pts[i][0],pts[i][1]);
    sh.closePath();
    const g=new THREE.ExtrudeGeometry(sh,{depth:Wd,bevelEnabled:false,steps:1});
    g.translate(0,0,-Wd/2);
    acc.geom(g,TINT.steelDark,true);
    // glass house
    if(type!=='truck'){
      const gg=new THREE.BoxGeometry(L*0.42,H*0.42,Wd*0.86);
      gg.translate(L*0.52,H*0.78,0);glassAcc.geom(gg,TINT.glass,false);
    }
    // lamps
    for(const s of[-1,1]){
      const lg=new THREE.BoxGeometry(0.1,0.14,0.3);lg.translate(L-0.05,H*0.55,s*Wd*0.32);
      lampAcc.geom(lg,TINT.lampOn,false);
      const lg2=new THREE.BoxGeometry(0.08,0.12,0.26);lg2.translate(0.05,H*0.55,s*Wd*0.32);
      lampAcc.geom(lg2,TINT.lampRed,false);
    }
    // wheels
    const wr=type==='truck'?0.5:(type==='van'?0.36:0.32);
    const wg=wheelGeo(wr,0.24);
    const rg=new THREE.CylinderGeometry(wr*0.55,wr*0.55,0.26,10);rg.rotateX(Math.PI/2);
    const wpos=type==='truck'?[1.15,5.05,5.9]:[0.95,type==='van'?3.95:3.55];
    for(const wx of wpos)for(const s of[-1,1]){
      const m1=new THREE.Matrix4().setPosition(wx,wr,s*(Wd/2-0.05));
      const g1=wg.clone().applyMatrix4(m1);acc.geom(g1,TINT.rubber,true);
      const g2=rg.clone().applyMatrix4(m1);acc.geom(g2,TINT.steel,true);
    }
    // rust patches / dents
    for(let i=0;i<6;i++){
      const dg=new THREE.BoxGeometry(rr(0.2,0.6),rr(0.15,0.4),0.05);
      dg.translate(rr(0.4,L-0.4),rr(0.5,H*0.8),(rnd()<0.5?-1:1)*(Wd/2));
      acc.geom(dg,TINT.rust,true);
    }
    const M=new THREE.Matrix4().makeRotationY(ry).setPosition(x,0,z);
    acc.xform(M);glassAcc.xform(M);lampAcc.xform(M);
    put(acc,'steelDark',x,z,true);put(glassAcc,'glass',x,z,true);put(lampAcc,'lampOn',x,z,true);
    world.add({x,y:0,z,w:L,h:H,d:Wd,ry,mat:'metal',solid:true});
  }
  const V=(x,z,ry,t,sd)=>{const{group:g,size:s}=buildVehicle(t,sd);g.position.x=x;g.position.z=z;g.rotation.y=ry;scene.add(g);const wreck={x,y:s.h*.5,z,hp:180,max:180,size:t==='truck'?1.5:1.2,live:true,group:g,ry};world.add({x,y:0,z,w:s.w*.94,h:s.h*.55,d:s.l*.97,ry,mat:'metal'}).wreck=wreck;world.add({x,y:s.h*.5,z,w:s.w*.8,h:s.h*.48,d:s.l*(t==='sedan'?.45:.9),ry,mat:'metal'}).wreck=wreck;};
  V(-3.6,-18,.15,'van',3);V(3.8,-33,-.35,'sedan',7);V(-3.9,19,.5,'sedan',11);V(4.4,7,-.1,'truck',5);V(13.5,36,1.3,'sedan',23);

  /* =================================================================
   *  G. PERIMETER + BACKDROP
   * ================================================================= */
  // broken perimeter wall with rebar
  function perimWall(x1,z1,x2,z2){
    const dx=x2-x1,dz=z2-z1,L=Math.hypot(dx,dz),ux=dx/L,uz=dz/L,ry=Math.atan2(-uz,ux);
    let t=0;
    while(t<L){
      const seg=Math.min(rr(3,7),L-t);
      const h=rr(1.6,3.4);
      const cx=x1+ux*(t+seg/2),cz=z1+uz*(t+seg/2);
      box('concrete',cx,0,cz,seg,rr(1.4,2.0),0.45,{ry,collide:true});
      if(rnd()<0.5)box('concrete',cx,1.8,cz,seg*0.6,rr(0.3,1.2),0.45,{ry});
      // rebar
      if(rnd()<0.6){
        const acc=new Acc(rnd);acc.set(TINT.rust,true);
        for(let i=0;i<3;i++){
          const g=new THREE.CylinderGeometry(0.02,0.02,rr(0.5,1.1),5);
          g.translate(cx+ux*(i-1)*0.4+rr(-0.2,0.2),2.0+rr(0,0.4),cz+uz*(i-1)*0.4);
          g.rotateZ(rr(-0.4,0.4));acc.geom(g,TINT.rust,true);
        }
        put(acc,'rust',cx,cz,true);
      }
      t+=seg;
    }
  }
  perimWall(-49.5,-49.5,49.5,-49.5);
  perimWall(-49.5,49.5,49.5,49.5);
  perimWall(-49.5,-49.5,-49.5,49.5);
  perimWall(49.5,-49.5,49.5,49.5);
  // gates (open)
  for(const[gx,gz,gy]of[[0,-49.5,0],[0,49.5,0],[-49.5,0,Math.PI/2],[49.5,0,Math.PI/2]]){
    box('rust',gx-4.5,0,gz,0.3,3.2,0.3,{});box('rust',gx+4.5,0,gz,0.3,3.2,0.3,{});
    box('rust',gx,3.2,gz,9.3,0.3,0.3,{ry:gy});
  }
  // invisible boundary colliders
  world.add({x:0,y:0,z:-49.5,w:100,h:8,d:1,ry:0,mat:'concrete',solid:true});
  world.add({x:0,y:0,z:49.5,w:100,h:8,d:1,ry:0,mat:'concrete',solid:true});
  world.add({x:-49.5,y:0,z:0,w:1,h:8,d:100,ry:0,mat:'concrete',solid:true});
  world.add({x:49.5,y:0,z:0,w:1,h:8,d:100,ry:0,mat:'concrete',solid:true});

  // ---- backdrop silhouettes (no colliders) ----
  const bd=new Acc(rnd);bd.set(TINT.concreteDark,true);bd.jit=0.04;
  function addCyl(x,z,r,h,seg){const g=new THREE.CylinderGeometry(r,r*1.15,h,seg||12);g.translate(x,h/2,z);bd.geom(g,TINT.concreteDark,false);}
  function addBoxB(x,z,w,h,d,ry=0){const g=new THREE.BoxGeometry(w,h,d);g.rotateY(ry||0);g.translate(x,h/2,z);bd.geom(g,TINT.concreteDark,false);}
  // cooling tower (lathe)
  {
    const pts=[];for(let i=0;i<=10;i++){const t=i/10;const r=13-Math.sin(t*Math.PI)*4.2+t*2.0;pts.push(new THREE.Vector2(r,t*34));}
    const g=new THREE.LatheGeometry(pts,20);g.translate(-95,0,-70);bd.geom(g,TINT.concreteDark,false);
  }
  addCyl(70,-95,3.2,52,12);addCyl(84,-88,2.6,44,12);addCyl(-120,40,3.6,58,12);
  // gas holder
  {const g=new THREE.CylinderGeometry(18,18,20,20);g.translate(110,10,60);bd.geom(g,TINT.concreteDark,false);
   const g2=new THREE.SphereGeometry(18,20,8,0,Math.PI*2,0,Math.PI/2);g2.translate(110,20,60);bd.geom(g2,TINT.concreteDark,false);}
  // chimneys
  addCyl(-70,95,2.4,64,10);addCyl(30,120,2.0,50,10);
  // cranes
  for(const[cx,cz]of[[-140,-30],[95,-130]]){
    const g=new THREE.BoxGeometry(1.4,34,1.4);g.translate(cx,17,cz);bd.geom(g,TINT.concreteDark,false);
    const g2=new THREE.BoxGeometry(30,1.2,1.2);g2.translate(cx+8,33,cz);bd.geom(g2,TINT.concreteDark,false);
  }
  // blocks with window grids
  const blocks=[[-105,90,26,22,18,0.2],[60,105,30,16,20,-0.4],[-130,10,22,26,26,0.0],
                [130,-40,24,14,30,0.5],[10,140,34,18,16,0.1],[-40,-130,28,20,22,-0.3],
                [120,110,20,30,20,0.7],[-150,-90,26,12,24,0.0]];
  for(const[bx,bz,bw,bh,bd2,br]of blocks){
    addBoxB(bx,bz,bw,bh,bd2,br);
    const rows=Math.floor(bh/3.2),cols=Math.floor(bw/3.0);
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
      if(rnd()<0.35)continue;
      const g=new THREE.BoxGeometry(1.4,1.6,0.3);
      g.translate(-bw/2+1.6+c*3.0,2.0+r*3.2,bd2/2+0.05);
      g.rotateY(br);g.translate(bx,0,bz);
      bd.geom(g,TINT.concreteDark,false);
    }
  }
  put(bd,'concreteDark',0,0,false);

  // chimney + water tower near the street (silhouette behind)
  {
    const acc=new Acc(rnd);acc.set(TINT.concreteDark,true);
    const g=new THREE.CylinderGeometry(1.6,2.6,34,14);g.translate(-24,17,-44);acc.geom(g,TINT.concreteDark,false);
    const g2=new THREE.CylinderGeometry(2.0,2.0,1.2,14);g2.translate(-24,33.5,-44);acc.geom(g2,TINT.concreteDark,false);
    put(acc,'concreteDark',-24,-44,false);
  }
  {
    const acc=new Acc(rnd);acc.set(TINT.steelDark,true);
    const g=new THREE.CylinderGeometry(4.2,4.2,5.0,16);g.translate(30,20.5,-46);acc.geom(g,TINT.steelDark,false);
    const c=new THREE.ConeGeometry(4.4,1.8,16);c.translate(30,23.9,-46);acc.geom(c,TINT.steelDark,false);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;
      addBox(acc,30+Math.cos(a)*3.4,0,-46+Math.sin(a)*3.4,0.35,18,0.35,{});}
    put(acc,'steelDark',30,-46,false);
  }

  /* =================================================================
   *  INSTANCED PROPS
   * ================================================================= */
  const dummy=new THREE.Object3D();
  const colTmp=new THREE.Color();
  function scatter(geo,mat,count,place,matOverride){
    const im=new THREE.InstancedMesh(geo,matOverride||mats[mat],count);
    im.castShadow=true;im.receiveShadow=true;
    for(let i=0;i<count;i++){place(i,dummy);dummy.updateMatrix();im.setMatrixAt(i,dummy.matrix);
      const v=0.85+rnd()*0.3;colTmp.setRGB(v,v,v);im.setColorAt(i,colTmp);}
    im.instanceMatrix.needsUpdate=true;
    if(im.instanceColor)im.instanceColor.needsUpdate=true;
    scene.add(im);return im;
  }
  // rubble stones
  {
    const g=new THREE.IcosahedronGeometry(0.5,2);
    const p=g.attributes.position,uv=g.attributes.uv,cl=new Float32Array(p.count*3).fill(1);
    const cuts=[[.8,.4,.45,.34],[-.7,.5,.5,.36],[.1,-.6,.79,.3],[-.2,.3,-.93,.33],[.6,-.3,-.74,.36],[0,1,.1,.31]];
    for(let i=0;i<p.count;i++){const v=[p.getX(i),p.getY(i),p.getZ(i)];for(const c of cuts){const d=v[0]*c[0]+v[1]*c[1]+v[2]*c[2]-c[3];if(d>0)for(let k=0;k<3;k++)v[k]-=c[k]*d;}const q=1+.07*Math.sin(v[0]*23+v[1]*17)*Math.sin(v[2]*19+v[1]*11);p.setXYZ(i,v[0]*q,v[1]*q*.8,v[2]*q);uv.setXY(i,v[0]+v[2]*.6,v[1]+v[2]*.5);}
    g.setAttribute('color',new THREE.BufferAttribute(cl,3));g.computeVertexNormals();
    const walls=[[-44,-32,-14,12],[14,-42,44,-14],[-44,22,-18,44]];
    scatter(g,'concrete',Math.round(900*Q),(i,d)=>{
      let x,z;
      if(rnd()<0.6){const w=walls[i%3];x=rr(w[0]-2,w[2]+2);z=rr(w[1]-2,w[3]+2);
        // push toward wall edge
        if(rnd()<0.5)x=rnd()<0.5?w[0]+rr(-1,2):w[2]+rr(-2,1);else z=rnd()<0.5?w[1]+rr(-1,2):w[3]+rr(-2,1);
      }else{x=rr(-48,48);z=rr(-48,48);if(Math.abs(x)<3)x+=6*Math.sign(x||1);}
      const s=.1+.62*rnd()**2.4;
      d.position.set(x,s*0.2,z);d.rotation.set(rnd()*3,rnd()*3,rnd()*3);d.scale.set(s,s*rr(0.5,0.9),s);
    },mats.concrete.clone());
  }
  // paper
  {
    const g=new THREE.PlaneGeometry(0.30,0.22,2,2);
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++)p.setZ(i,Math.sin(p.getX(i)*9)*0.03);
    g.computeVertexNormals();
    const m=mats.cloth.clone();m.side=THREE.DoubleSide;
    scatter(g,'cloth',160,(i,d)=>{const x=rr(-46,46),z=rr(-46,46);
      d.position.set(x,0.02+rnd()*0.03,z);d.rotation.set(-Math.PI/2+rnd()*0.25,rnd()*6.28,0);d.scale.setScalar(rr(0.7,1.4));},m);
  }
  // bricks
  {
    const g=new THREE.BoxGeometry(0.22,0.07,0.10);
    scatter(g,'brick',Math.round(320*Q),(i,d)=>{const x=rr(-46,46),z=rr(-46,46);
      d.position.set(x,0.035,z);d.rotation.set(0,rnd()*6.28,0);d.scale.setScalar(rr(0.8,1.2));},mats.brick);
  }
  // glass shards on ground
  {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0, 0.16,0,0.05, 0.05,0,0.19],3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute([0,1,0, 0,1,0, 0,1,0],3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0, 0.16,0.05, 0.05,0.19],2));
    g.computeVertexNormals();
    const m=mats.glass.clone();m.side=THREE.DoubleSide;
    scatter(g,'glass',Math.round(420*Q),(i,d)=>{const x=rr(-46,46),z=rr(-46,46);
      d.position.set(x,0.01,z);d.rotation.set(0,rnd()*6.28,0);d.scale.setScalar(rr(0.5,1.6));},m);
  }
  // weeds
  {
    const pos=[],nrm=[],uvs=[];
    for(let b=0;b<22;b++){
      const a=b*2.4,h=rr(0.14,0.5),w=0.008;
      const cx=Math.cos(a)*rr(.01,.14),cz=Math.sin(a)*rr(.01,.14);
      pos.push(cx-w,0,cz, cx+w,0,cz, cx+Math.cos(a)*h*.45,h,cz+Math.sin(a)*h*.45);
      for(let k=0;k<3;k++)nrm.push(0,1,0);
      uvs.push(0,0,1,0,0.5,1);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(nrm,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    const m=mats.paintGreen.clone();m.side=THREE.DoubleSide;m.color=new THREE.Color(0.16,0.22,0.13);
    scatter(g,'paintGreen',Math.round(500*Q),(i,d)=>{const x=rr(-48,48),z=rr(-48,48);
      d.position.set(x,0,z);d.rotation.set(0,rnd()*6.28,0);d.scale.setScalar(rr(0.7,1.5));},m);
  }
  // bolts
  {
    const g=new THREE.CylinderGeometry(0.014,0.014,0.022,6);
    scatter(g,'steelDark',Math.round(220*Q),(i,d)=>{const x=rr(-46,46),z=rr(-46,46);
      d.position.set(x,0.011,z);d.rotation.set(rnd()*0.4,rnd()*6.28,rnd()*0.4);d.scale.setScalar(1);},mats.steelDark);
  }

  /* =================================================================
   *  LAMPS  (12 meshes, 6 with PointLight, 4 flickering)
   * ================================================================= */
  const lamps=[];
  const lampDefs=[
    {x:-6.6,z:-34,l:1,f:0,c:0xffb060},{x:6.6,z:-22,l:1,f:1,c:0xffb060},
    {x:-6.6,z:-8,l:0,f:0,c:0xffb060},{x:6.6,z:4,l:1,f:1,c:0xffb060},
    {x:-6.6,z:16,l:0,f:0,c:0xffb060},{x:6.6,z:28,l:1,f:0,c:0xffb060},
    {x:-6.6,z:40,l:0,f:1,c:0xffb060},{x:20,z:-16,l:1,f:0,c:0xbcd4ff},
    {x:30,z:8,l:0,f:0,c:0xbcd4ff},{x:-20,z:-2,l:0,f:1,c:0xbcd4ff},
    {x:-30,z:26,l:0,f:0,c:0xbcd4ff},{x:8,z:-40,l:0,f:0,c:0xffb060}
  ];
  lampDefs.forEach((D,i)=>{
    const acc=new Acc(rnd);
    const bent=(i===3||i===9);
    const H=6.2;
    const g=new THREE.CylinderGeometry(0.09,0.14,H,8);g.translate(D.x,H/2,D.z);acc.geom(g,TINT.steelDark,true);
    const armLen=bent?0.9:1.4;
    addBox(acc,D.x+(bent?0.5:0.7),H-0.1,D.z,armLen,0.12,0.12,{});
    const hx=D.x+(bent?1.1:1.6),hy=H-0.25;
    addBox(acc,hx,hy-0.18,D.z,0.55,0.22,0.34,{});
    const pole=new THREE.Mesh(acc.toGeometry(),mats.steelDark);pole.castShadow=pole.receiveShadow=true;scene.add(pole);
    const hd=new Acc(rnd);addBox(hd,hx,hy-0.24,D.z,0.42,0.07,0.26,{});
    const mm=mats.lampOn.clone();if(!D.l)mm.emissiveIntensity=0;else mm.emissive.set(D.c);
    const mesh=new THREE.Mesh(hd.toGeometry(),mm);scene.add(mesh);
    world.add({x:D.x,y:0,z:D.z,w:.26,h:H,d:.26,mat:'metal'});
    let light=null;
    if(D.l){
      light=new THREE.PointLight(D.c,60,16,2);
      light.position.set(hx,hy-0.45,D.z);
      light.castShadow=false;
      scene.add(light);
    }
    lamps.push({light,mesh,flicker:!!D.f,base:D.l?60:0,pos:new THREE.Vector3(hx,hy-0.4,D.z),seed:rnd()*100});
  });

  /* =================================================================
   *  RELAYS (3)
   * ================================================================= */
  const relays=[];
  function makeRelay(x,z,ry=0){
    const grp=new THREE.Group();grp.position.set(x,0,z);grp.rotation.y=ry;scene.add(grp);
    const acc=new Acc(rnd);acc.set(TINT.steelDark,true);
    addBox(acc,0,0,0,1.4,0.25,1.0,{});
    addBox(acc,0,0.25,0,0.9,1.7,0.6,{});
    addBox(acc,0,1.95,0,1.1,0.12,0.8,{});
    const body=new THREE.Mesh(acc.toGeometry(),mats.steelDark.clone());
    body.material.vertexColors=true;body.castShadow=true;body.receiveShadow=true;grp.add(body);
    // dial ring
    const dg=new THREE.TorusGeometry(0.34,0.05,8,20);dg.rotateX(Math.PI/2);dg.translate(0,1.35,0.34);
    const dial=new THREE.Mesh(dg,mats.steel.clone());dial.castShadow=true;grp.add(dial);
    // emissive strips
    const stripMat=mats.lampOn.clone();stripMat.emissive=new THREE.Color(0xff6020);stripMat.emissiveIntensity=1.2;
    const sacc=new Acc(rnd);sacc.set([1,1,1],false);
    for(let i=0;i<4;i++)addBox(sacc,-0.3+i*0.2,0.55,0.31,0.10,0.7,0.03,{});
    const strips=new THREE.Mesh(sacc.toGeometry(),stripMat);grp.add(strips);
    // cables
    const cacc=new Acc(rnd);cacc.set(TINT.rubber,true);
    for(let i=0;i<3;i++){
      const pts=[[0,1.9,0],[rr(-1,1),2.6,rr(-1,1)],[rr(-2.5,2.5),rr(0.4,1.2),rr(-2.5,2.5)],[rr(-4,4),0.05,rr(-4,4)]];
      const curve=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(p[0],p[1],p[2])));
      cacc.geom(new THREE.TubeGeometry(curve,20,0.035,5,false),TINT.rubber,true);
    }
    const cables=new THREE.Mesh(cacc.toGeometry(),mats.rubber.clone());cables.material.vertexColors=true;grp.add(cables);
    const state={v:0};
    const cols=[new THREE.Color(0xff5a18),new THREE.Color(0x59d8ff),new THREE.Color(0x53ff9a)];
    function setState(s){state.v=s;stripMat.emissive.copy(cols[s]);stripMat.emissiveIntensity=s===1?2.6:1.4;}
    setState(0);
    relays.push({pos:new THREE.Vector3(x,1.4,z),group:grp,setState,_tick:(t)=>{
      if(state.v===1){stripMat.emissiveIntensity=2.2+Math.sin(t*7.0)*0.9;dial.rotation.z=t*1.6;}
      else if(state.v===2){stripMat.emissiveIntensity=1.5;dial.rotation.z=0.6;}
      else{stripMat.emissiveIntensity=0.9+Math.sin(t*1.7)*0.25;}
    }});
    world.add({x,y:0,z,w:1.4,h:2.1,d:1.0,ry,mat:'metal',solid:true});
  }
  makeRelay(-29,-10,0.3);
  makeRelay(28,-28,-0.6);
  makeRelay(30,14,1.1);

  /* =================================================================
   *  CORES (9)
   * ================================================================= */
  const cores=[];
  const coreDefs=[[-33,-20],[-22,4],[-38,6],[20,-34],[36,-20],[24,6],[40,22],[-30,32],[-8,-40]];
  const coreMat=mats.lampOn.clone();coreMat.emissive=new THREE.Color(0x66e0ff);coreMat.emissiveIntensity=1.6;
  coreDefs.forEach((c,i)=>{
    const acc=new Acc(rnd);acc.set(TINT.steelDark,true);
    addBox(acc,c[0],0,c[1],0.9,0.18,0.9,{});
    addBox(acc,c[0],0.18,c[1],0.5,0.7,0.5,{});
    addBox(acc,c[0],0.88,c[1],0.7,0.10,0.7,{});
    const base=new THREE.Mesh(acc.toGeometry(),mats.steelDark.clone());
    base.material.vertexColors=true;base.castShadow=true;base.receiveShadow=true;scene.add(base);
    const yaw=Math.atan2(-c[0],-c[1])+rr(-0.4,0.4);
    cores.push({pos:new THREE.Vector3(c[0],1.56,c[1]),yaw});
    world.add({x:c[0],y:0,z:c[1],w:0.9,h:1.0,d:0.9,ry:0,mat:'metal',solid:true});
  });

  /* =================================================================
   *  CLOTHS (5 torn tarps / banners)
   * ================================================================= */
  const cloths=[];
  const clothUniform={value:0};
  const clothDefs=[
    {x:-13.6,y:5.0,z:-2,w:3.2,h:4.2,ry:Math.PI/2},
    {x:14.2,y:5.2,z:9,w:3.6,h:4.0,ry:-Math.PI/2},
    {x:-17.8,y:6.4,z:30,w:4.0,h:3.4,ry:0.2},
    {x:24.0,y:4.6,z:-13.6,w:3.0,h:3.6,ry:0},
    {x:-6.4,y:5.6,z:-26,w:2.6,h:3.8,ry:Math.PI/2}
  ];
  clothDefs.forEach((D,i)=>{
    const g=new THREE.PlaneGeometry(D.w,D.h,16,16);
    const p=g.attributes.position;
    for(let v=0;v<p.count;v++){
      const y=p.getY(v);
      if(y<-D.h/2+0.001)p.setY(v,y+rr(0,0.55));
      p.setZ(v,rr(-0.03,0.03));
    }
    g.computeVertexNormals();
    const m=mats.cloth.clone();
    m.side=THREE.DoubleSide;
    m.color=new THREE.Color().setHSL(rr(0.02,0.12),0.15,rr(0.28,0.42));
    m.onBeforeCompile=(sh)=>{
      sh.uniforms.uTime=clothUniform;
      sh.vertexShader='uniform float uTime;\n'+sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         float amp = clamp(1.0 - uv.y, 0.0, 1.0);
         float w1 = sin(uv.x*7.0 + uTime*2.1 + position.y*0.6);
         float w2 = sin(uv.y*5.0 - uTime*1.4 + position.x*0.9);
         transformed.z += (w1*0.22 + w2*0.13) * amp;
         transformed.x += sin(uv.y*4.0 + uTime*1.1)*0.08*amp;`);
    };
    const mesh=new THREE.Mesh(g,m);
    mesh.position.set(D.x,D.y+D.h/2,D.z);
    mesh.rotation.y=D.ry;
    mesh.castShadow=true;mesh.receiveShadow=true;
    scene.add(mesh);
    cloths.push(mesh);
    {const c=Math.cos(D.ry),s=Math.sin(D.ry),t=D.y+D.h;box('steelDark',D.x,t,D.z,D.w+.5,.08,.08,{ry:D.ry});for(const k of[-1,1]){const o=k*(D.w/2+.2);box('rust',D.x+c*o,0,D.z-s*o,.1,t+.1,.1,{ry:D.ry,collide:true});}}
  });

  /* =================================================================
   *  SPAWN / POINT DATA
   * ================================================================= */
  const enemySpawns=[
    {x:-46,z:-46},{x:46,z:-46},{x:-46,z:46},{x:46,z:46},
    {x:0,z:-47},{x:0,z:47},{x:-47,z:0},{x:47,z:0},
    {x:-24,z:-47},{x:26,z:47}
  ].filter(p=>{try{return world.free?world.free(p.x,p.z):true;}catch(e){return true;}});
  while(enemySpawns.length<10)enemySpawns.push({x:rr(-45,45),z:rr(-45,45)});

  const droneSpawns=[
    new THREE.Vector3(-30,14,-20),new THREE.Vector3(28,16,-30),
    new THREE.Vector3(-30,13,32),new THREE.Vector3(30,15,18),
    new THREE.Vector3(0,18,-40),new THREE.Vector3(0,17,40),
    new THREE.Vector3(-40,12,0),new THREE.Vector3(40,12,4)
  ];

  const steamPoints=[
    new THREE.Vector3(-20,-24+0,4.6),new THREE.Vector3(-25,3.2,-19),
    new THREE.Vector3(21,1.4,-30),new THREE.Vector3(33,2.2,10),
    new THREE.Vector3(-6.0,6.6,4.0),new THREE.Vector3(6.0,6.6,4.0)
  ].map(v=>v.clone());
  steamPoints[0].set(-20,4.6,-24);

  const smokeColumns=[
    new THREE.Vector3(-95,34,-70),
    new THREE.Vector3(70,52,-95),
    new THREE.Vector3(-120,58,40)
  ];

  /* ---------------- indoor test ---------------- */
  function indoor(p){
    if(p.x>FX0&&p.x<FX1&&p.z>FZ0&&p.z<FZ1)return true;
    if(p.x>WX0&&p.x<WX1&&p.z>WZ0&&p.z<WZ1)return true;
    if(p.x>AX0&&p.x<AX1&&p.z>AZ0&&p.z<AZ1)return true;
    return false;
  }

  /* ---------------- flush + occluders ---------------- */
  B.flush();
  const occluders=B.meshes.filter(m=>{
    const g=m.geometry;g.computeBoundingSphere();
    return g.boundingSphere&&g.boundingSphere.radius>6;
  });

  /* ---------------- update ---------------- */
  const _lp=new THREE.Vector3();
  function update(dt,time,camPos){
    clothUniform.value=time;
    for(let i=0;i<lamps.length;i++){
      const L=lamps[i];
      if(!L.flicker)continue;
      const s=L.seed;
      const n=Math.sin(time*13.7+s)*Math.sin(time*7.31+s*2.1)*Math.sin(time*23.17+s*0.7);
      let f=0.72+0.28*n;
      if(Math.sin(time*1.7+s*3.3)>0.93)f*=0.15;
      f=Math.max(0.05,Math.min(1.25,f));
      if(L.light)L.light.intensity=L.base*f;
      L.mesh.material.emissiveIntensity=0.4+f*1.4;
    }
    for(let i=0;i<relays.length;i++)relays[i]._tick(time);
    if(camPos){
      const d=B.detail;
      for(let i=0;i<d.length;i++){
        const e=d[i],dx=e.x-camPos.x,dz=e.z-camPos.z;
        e.mesh.visible=(dx*dx+dz*dz)<3600;
      }
    }
  }

  const spawn={x:6,z:38,yaw:Math.atan2(-(0-6),-(-20-38))};
  return{spawn,relays,cores,enemySpawns,droneSpawns,lamps,steamPoints,smokeColumns,cloths,indoor,update,occluders};
}
