await ev(()=>{const b=__bh;b.go(true);window.hits=0;window.shots=0;const f=b.enemies._fire.bind(b.enemies);b.enemies._fire=(...a)=>{shots++;f(...a)};window.hp=[];b.startWave(1)});
for(let i=0;i<9;i++){await wait(4000);if(i===3)await snap("combat");console.log(JSON.stringify(await ev(()=>({hp:__bh.P.hp|0,sh:__bh.P.sh|0,shots,m:__bh.G.mode,e:__bh.enemies.list.map(e=>e.type[0]+':'+e.state+(e.sees?'+':'-')+(Math.hypot(e.pos.x-__bh.P.p.x,e.pos.z-__bh.P.p.z)|0)).join(' ')}))))}
await snap("dead");
