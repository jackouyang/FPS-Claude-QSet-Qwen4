// switch graphics High -> Medium mid-game with the FPS readout on, then keep playing, jumping and fighting
const S=async n=>{const r=await ev(()=>{const c=document.getElementById('gl'),g=c.getContext('webgl2');return{m:__bh.G.mode,fps:document.getElementById('fps').textContent,chk:document.getElementById('showfps').checked,hud:getComputedStyle(document.getElementById('hud')).opacity,size:__bh.pipe.w+'x'+__bh.pipe.h,lost:g.isContextLost(),err:g.getError(),hp:__bh.P.hp|0,lock:!!document.pointerLockElement}});console.log(n,JSON.stringify(r))};
await page.click('#play');await wait(1500);await page.keyboard.press('KeyP');await wait(400);await page.click('#showfps');await page.keyboard.press('KeyP');await wait(1800);await S('high');
await page.keyboard.press('KeyP');await wait(400);await page.selectOption('#q','1');await wait(300);await page.keyboard.press('KeyP');await wait(1800);await S('medium');await snap('med');
for(let i=0;i<3;i++){await page.keyboard.press('Space',{delay:80});await wait(900)}await S('after jumps');
await page.keyboard.down('KeyW');await page.keyboard.down('ControlLeft');await wait(800);await page.keyboard.up('ControlLeft');await page.keyboard.up('KeyW');await S('ctrl+w').catch(e=>console.log('TAB CLOSED by ctrl+w'));
await page.mouse.down();await wait(800);await page.mouse.up();await ev(()=>{for(const c of __bh.cores)if(c.live)c.fuse=.1});await wait(2500);await S('after blasts');await snap('late');
for(let i=0;i<12&&await ev(()=>__bh.G.mode)==='play';i++)await wait(5000);await S('later');await snap('end');
