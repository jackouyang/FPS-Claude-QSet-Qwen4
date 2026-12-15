// any Chinese left on screen in English mode, live switching, saved choice
const han=()=>ev(()=>{const r=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);for(let n;n=w.nextNode();)if(/[\u4e00-\u9fff]/.test(n.data)&&!n.parentElement.closest('script,style,.lang'))r.push(n.data.trim());return r});
const txt=id=>ev(id=>document.getElementById(id).textContent,id);
await page.click('#start .lang [data-l=en]');await wait(200);console.log('menu zh left',JSON.stringify(await han()));await snap('en-menu');
await page.click('#play');await wait(1500);await snap('en-play');console.log('play zh left',JSON.stringify(await han()),'|',await txt('banner'),'|',await txt('objTitle'),'|',await txt('objSub'),'|',await txt('wave'));
await ev(()=>{const b=__bh;b.enemies.clear();b.G.queue=[];});await wait(700);console.log('relay',await txt('objTitle'),'|',await txt('objSub'),JSON.stringify(await han()));
await ev(()=>{const e=__bh.enemies;e.spawn('brute',__bh.P.p.x,__bh.P.p.z-14);e.damage(e.list[0],9999,e.list[0].pos,null)});await wait(300);console.log('feed',await txt('feed'));await snap('en-relay');
await page.keyboard.press('KeyP');await wait(500);await snap('en-pause');await page.click('#pause .lang [data-l=zh]');await wait(200);console.log('live to zh:',await txt('objTitle'),'|',await txt('wave'),'|',await txt('q'));await snap('zh-pause');
await page.click('#pause .lang [data-l=en]');await page.keyboard.press('KeyP');await wait(600);await ev(()=>{__bh.P.sh=0;__bh.P.hp=0;__bh.finish?__bh.finish(false):0});
await wait(300);const m=await ev(()=>__bh.G.mode);if(m==='play')await ev(()=>{const b=__bh;b.enemies.clear();b.P.hp=1;for(let i=0;i<6;i++){b.enemies.spawn('strider',b.P.p.x+i*2-5,b.P.p.z-12);}b.enemies.list.forEach(e=>{e.state='attack'})});
for(let i=0;i<40&&await ev(()=>__bh.G.mode)!=='end';i++)await wait(1000);console.log('end',await ev(()=>__bh.G.mode),'|',await txt('endT'),'|',await txt('endS'),JSON.stringify(await han()));await snap('en-end');
await page.reload();await page.waitForFunction(()=>window.__bh&&!document.getElementById('play').disabled,null,{timeout:120000});console.log('after reload:',await txt('play'),await ev(()=>document.documentElement.lang));
