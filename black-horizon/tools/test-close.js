// closing the tab: no question on the menu, a question during play
let asked=0;page.on('dialog',async d=>{if(d.type()==='beforeunload')asked++;await d.dismiss()});
await page.click('#play');await wait(1500);await page.keyboard.press('KeyW');await page.close({runBeforeUnload:true});await wait(1500);console.log('asked',asked,'still open',!page.isClosed(),'mode',await ev(()=>__bh.G.mode));
