// leaving the page: no question on the menu, a question while playing
const types=[];page.on('dialog',async d=>{types.push(d.type());await d.dismiss().catch(()=>{})});
const blocked=()=>ev(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented});
console.log('menu asks:',await blocked());await page.click('#play');await wait(1500);await page.keyboard.press('KeyW');console.log('playing asks:',await blocked(),'mode',await ev(()=>__bh.G.mode));
await page.goto('about:blank',{timeout:5000}).catch(e=>console.log('navigation stopped:',e.message.split('\n')[0]));console.log('real dialogs:',JSON.stringify(types),'still on',page.url().slice(0,40));
