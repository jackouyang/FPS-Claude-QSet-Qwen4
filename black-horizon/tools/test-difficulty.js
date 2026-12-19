page.on("dialog", d => d.accept());
for (const d of [0, 2, 4]) {
  await page.reload(); await page.waitForFunction(() => window.__bh && !document.getElementById('play').disabled, null, {timeout:120000});
  await ev(v => { const s = document.getElementById('diff'); s.value = v; s.dispatchEvent(new Event('input')); }, d);
  const lbl = await ev(() => document.getElementById('diffV').textContent);
  const info = await ev(() => ({d: __bh.G.diff, df: __bh.enemies.diff}));
  console.log(`d=${d} label=${lbl} G.diff=${info.d} diff=${JSON.stringify(info.df)}`);
  await page.click('#play'); await wait(1500);
  await ev(() => { __bh.G.queue=[]; __bh.G.phase='x'; __bh.enemies.clear(); __bh.P.hp=1e6; __bh.enemies.spawn('drone',__bh.P.p.x,__bh.P.p.z-30); });
  await wait(800);
  const p1 = await ev(() => { const e=__bh.enemies.list.find(e=>!e.dead); return e?{x:e.pos.x,z:e.pos.z}:null; });
  await wait(2000);
  const p2 = await ev(() => { const e=__bh.enemies.list.find(e=>!e.dead); return e?{x:e.pos.x,z:e.pos.z}:null; });
  const spd = p1&&p2 ? Math.hypot(p2.x-p1.x,p2.z-p1.z)/2 : 0;
  console.log(`speed ${spd.toFixed(2)}`);
  await page.reload(); await page.waitForFunction(() => window.__bh && !document.getElementById('play').disabled, null, {timeout:120000});
  await ev(v => { const s=document.getElementById('diff'); s.value=v; s.dispatchEvent(new Event('input')); }, d);
  await page.click('#play');
  let t0=Date.now(), alive=true;
  while(alive && Date.now()-t0<120000){ await wait(1000); alive=await ev(()=>!__bh.P.dead); }
  const sec=Math.round((Date.now()-t0)/1000);
  console.log(`survive ${alive?'>120s':sec+'s'}`);
}
await page.reload(); await page.waitForFunction(()=>window.__bh&&document.getElementById('play'),null,{timeout:120000});
console.log(`remembered ${await ev(()=>__bh.G.diff)}`);
