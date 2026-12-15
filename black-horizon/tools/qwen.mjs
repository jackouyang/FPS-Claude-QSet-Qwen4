// node tools/qwen.mjs [--think] <spec.md> <out file> [context files...]  -> writes Qwen's code straight to disk
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const a=process.argv.slice(2),think=a[0]==='--think';if(think)a.shift();
const [spec,out,...ctx]=a,url='http://127.0.0.1:8080',t0=performance.now();
const h=await (await fetch(url+'/health')).json();
const user=readFileSync(spec,'utf8')+ctx.map(f=>`\n\n=== ${f}\n${readFileSync(f,'utf8')}`).join('');
const r=await fetch(url+'/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(600000),
 body:JSON.stringify({model:h.model,temperature:0,max_tokens:think?64000:32000,stream:false,chat_template_kwargs:{enable_thinking:think},
 messages:[{role:'system',content:'You are a senior Three.js / WebGL2 / Web Audio engineer. Follow the spec exactly. Reply with one fenced code block containing the complete file, nothing else.'},{role:'user',content:user}]})});
if(!r.ok)throw new Error('HTTP '+r.status+' '+(await r.text()).slice(0,300));
const j=await r.json(),c=j.choices[0],txt=c.message.content||'';
const m=[...txt.matchAll(/```[\w-]*\r?\n([\s\S]*?)```/g)].sort((x,y)=>y[1].length-x[1].length)[0];
const ms=Math.round(performance.now()-t0),log={at:new Date().toISOString(),out,think,ms,in:j.usage?.prompt_tokens,out_tokens:j.usage?.completion_tokens,finish:c.finish_reason};
appendFileSync(new URL('./qwen-log.jsonl',import.meta.url),JSON.stringify(log)+'\n');
if(!m){writeFileSync(out+'.raw.txt',txt);console.log('NO CODE BLOCK',JSON.stringify(log));process.exit(1)}
writeFileSync(out,m[1]);
let chk='';if(/\.m?js$/.test(out)){const p=spawnSync(process.execPath,['--input-type=module','--check'],{input:m[1],encoding:'utf8'});chk=p.status?'SYNTAX '+p.stderr.slice(0,400):'syntax ok'}
console.log(out,m[1].split('\n').length+' lines',ms+'ms',log.out_tokens+' tok',c.finish_reason,chk);
