// analytic ray vs brute-force marching on random rotated boxes
import {World} from '../src/physics.js';let bad=0,hits=0;
for(let k=0;k<3000;k++){const w=new World(),B=[];for(let i=0;i<4;i++)B.push(w.add({x:Math.random()*30-15,y:Math.random()*2,z:Math.random()*30-15,w:.5+Math.random()*20,h:.5+Math.random()*5,d:.5+Math.random()*4,ry:Math.random()*6.28}));
const o={x:Math.random()*40-20,y:.3+Math.random()*5,z:Math.random()*40-20};const a=Math.random()*6.28,e=Math.random()-.5,d={x:Math.cos(a)*Math.cos(e),y:Math.sin(e),z:Math.sin(a)*Math.cos(e)};
const ins=(p,b)=>{const X=p.x-b.x,Z=p.z-b.z,x=X*b.c-Z*b.s,z=X*b.s+Z*b.c;return Math.abs(x)<=b.w/2&&Math.abs(z)<=b.d/2&&p.y>=b.y&&p.y<=b.y+b.h};const skip=B.filter(b=>ins(o,b));let t=0,f=null;for(;t<40;t+=.01){const p={x:o.x+d.x*t,y:o.y+d.y*t,z:o.z+d.z*t};if(p.y<0||B.some(b=>!skip.includes(b)&&ins(p,b))){f=t;break}}
const h=w.ray(o,d,40);if(h)hits++;if((f===null)!==(h===null)){if(f!==null||h.t<39.9)bad+=(f===null?0:1)}else if(h&&Math.abs(h.t-f)>.03&&h.t>f)bad++;if(h&&h.nx*d.x+h.ny*d.y+h.nz*d.z>1e-9)bad++;if(h&&Math.abs(Math.hypot(h.nx,h.ny,h.nz)-1)>1e-6)bad++}
console.log('ray test: hits',hits,'mismatches',bad);
