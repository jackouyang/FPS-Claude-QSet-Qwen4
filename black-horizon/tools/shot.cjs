// node tools/shot.cjs scenario.js  (scenario body runs in node: page, snap(name), ev(fn,arg), wait(ms))
const path=require('path'),os=require('os'),fs=require('fs');const {chromium}=require(path.join(os.tmpdir(),'qset-vision-browser/node_modules/playwright-core'));
(async()=>{const b=await chromium.launch({channel:'msedge',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required','--disable-background-networking']});
fs.rmSync(path.join(__dirname,'../shots'),{recursive:true,force:true});fs.mkdirSync(path.join(__dirname,'../shots'));const page=await b.newPage({viewport:{width:1600,height:900}});const seen=new Map();const log=t=>{t=t.slice(0,900);seen.set(t,(seen.get(t)||0)+1)};
page.on('console',m=>{if(['error','warning'].includes(m.type()))log(m.type()+': '+m.text())});page.on('pageerror',e=>log('PAGEERROR '+e.stack));
const wait=ms=>page.waitForTimeout(ms),ev=(f,a)=>page.evaluate(f,a),snap=n=>page.screenshot({path:path.join(__dirname,'../shots',n+'.jpg'),type:'jpeg',quality:82,timeout:60000});
try{const t=Date.now();await page.goto('http://localhost:5180/');await page.waitForFunction(()=>window.__bh||/失败|Could not/.test(document.getElementById('loading').textContent),null,{timeout:120000});console.log('boot',Date.now()-t,'ms',await ev(()=>document.getElementById('loading').textContent));
await new (Object.getPrototypeOf(async()=>{}).constructor)('page','snap','ev','wait','console',fs.readFileSync(process.argv[2],'utf8'))(page,snap,ev,wait,console)}catch(e){console.log('SCENARIO',e.message.slice(0,600))}
for(const [k,n] of [...seen].slice(0,8))console.log(n+'x',k);await b.close()})();
