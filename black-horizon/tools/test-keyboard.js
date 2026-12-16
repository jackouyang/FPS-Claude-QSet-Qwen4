// keyboard only: start, turn, aim, fire, kill a drone, pause, resume; then check that the mouse still works without assist
const S=()=>ev(()=>({yaw:+__bh.P.yaw.toFixed(3),pitch:+__bh.P.pitch.toFixed(3),aim:+__bh.P.aim.toFixed(2),ammo:__bh.P.ammo,shots:__bh.G.shots,m:__bh.G.mode}));const L=async n=>console.log(n,JSON.stringify(await S()));
const hold=async(k,ms)=>{await page.keyboard.down(k);await wait(ms);await page.keyboard.up(k)};
await snap('menu');await page.focus('#play');await page.keyboard.press('Enter');await wait(1500);await ev(()=>{__bh.G.queue=[];__bh.G.phase='x';__bh.enemies.clear()});await L('started by Enter, 0 shots');
await hold('ArrowLeft',500);await L('left: yaw up');await hold('ArrowRight',500);await L('right: yaw back');await hold('ArrowUp',400);await L('up: pitch up');await hold('ArrowDown',400);await L('down: pitch back');
await hold('Enter',500);await L('Enter: shots up, still play');await page.keyboard.press('KeyF');await wait(600);await L('F: aim 1');
// drone about 4 degrees off the crosshair, inside the assist cone
const put=()=>ev(()=>{const b=__bh,P=b.P;b.enemies.clear();P.hp=1e6;P.pitch=.06;P.yaw=b.level.spawn.yaw;const a=P.yaw+.07;b.enemies.spawn('drone',P.p.x-Math.sin(a)*12,P.p.z-Math.cos(a)*12);window.k0=b.G.kills});
const err=()=>ev(()=>{const b=__bh,e=b.enemies.list.find(e=>!e.dead);if(!e)return 'dead';const c=b.camera.position,dx=e.pos.x-c.x,dz=e.pos.z-c.z;let d=Math.atan2(-dx,-dz)-b.P.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));return +d.toFixed(3)});
await put();await wait(200);console.log('yaw error before',await err());await page.keyboard.down('Enter');for(let i=0;i<6;i++){await wait(500);console.log(' firing',await err())}await page.keyboard.up('Enter');await snap('keyfire');console.log('kills',await ev(()=>__bh.G.kills-window.k0));
await page.keyboard.press('KeyP');await wait(400);await L('P: pause');await snap('pause');await page.keyboard.press('KeyP');await wait(600);await L('P: play');
await put();await page.mouse.move(700,450);await page.mouse.move(760,450);await wait(100);console.log('assist after mouse (0 = off)',await ev(()=>__bh.keyAim.active));const a=await S();await page.mouse.move(800,450);await wait(100);const b=await S();console.log('mouse turns',(b.yaw-a.yaw).toFixed(3));
