await ev(()=>{__bh.go(true)});await wait(500);
// autoplay: teleports near targets, aims through the real ray tests and shoots with the real weapon
await ev(()=>{const b=__bh;b.go(true);window.bot={max:0,min:99,log:[],t0:performance.now()};bot.id=setInterval(()=>{const{G,P,enemies,level,btn,world}=b;bot.min=Math.min(bot.min,G.fps||99);if(G.mode!=='play'){btn[0]=false;return}if(bot.w!==G.wave+G.phase){bot.w=G.wave+G.phase;bot.log.push([((performance.now()-bot.t0)/1000)|0,G.wave,G.phase,G.kills,G.hits,G.shots,P.hp|0])}
 if(P.hp<60){P.hp=100;bot.heals=(bot.heals||0)+1}
 if(G.phase==='relay'){const r=level.relays[G.wave].pos;P.p.set(r.x+2.2,0,r.z+2.2);btn[0]=false;return}
 let e=null,bd=1e9;for(const q of enemies.list){const d=q.pos.distanceTo(P.p);if(d<bd){bd=d;e=q}}if(!e){btn[0]=false;return}
 const o=b.camera.position,d=e.pos.clone().setY(e.pos.y+(e.type==='drone'?0:e.type==='brute'?1.7:1.2)).sub(o),l=d.length();d.normalize();const w=world.ray(o,d,l-.8);P.yaw=Math.atan2(-d.x,-d.z);P.pitch=Math.asin(d.y);btn[0]=!w&&l<45;if(w||l>30){bot.st=(bot.st||0)+1;if(bot.st>20){bot.st=0;const a=Math.random()*6.28;P.p.set(Math.max(-47,Math.min(47,e.pos.x+Math.cos(a)*9)),0,Math.max(-47,Math.min(47,e.pos.z+Math.sin(a)*9)))}}},50)});
for(let i=0;i<16;i++){await wait(22000);if(i<3)await snap('g'+i);if(await ev(()=>__bh.G.mode==='end'))break}
await snap('end');console.log(JSON.stringify(await ev(()=>({log:bot.log,heals:bot.heals,minfps:bot.min,G:{m:__bh.G.mode,w:__bh.G.wave,ph:__bh.G.phase,s:__bh.G.score},list:__bh.enemies.list.map(e=>[e.type,e.state,+e.pos.x.toFixed(1),+e.pos.y.toFixed(1),+e.pos.z.toFixed(1),e.hp]),mem:__bh.renderer.info.memory}))));
await ev(()=>{clearInterval(bot.id);document.getElementById('retry').click()});await wait(1500);console.log('restart',JSON.stringify(await ev(()=>({m:__bh.G.mode,w:__bh.G.wave,hp:__bh.P.hp,am:__bh.P.ammo,mem:__bh.renderer.info.memory,cls:document.body.className}))));
