import { appendFileSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { performance } from 'node:perf_hooks';

const [endpoint, tracePath, workspacePath] = process.argv.slice(2);
const workspace = workspacePath && realpathSync(workspacePath);
const editable = ['core.mjs','game.mjs','style.css','index.html','handoff.json'];
const readable = ['BRIEF.md','acceptance.test.mjs',...editable];
const url = new URL(endpoint);
if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.username || url.password || url.pathname !== '/') {
  throw new Error('Use a Q-Set Local Only origin.');
}
const toolDefinitions = [
  { name:'worker_status', description:'Check the active Q-Set Seppia worker.', inputSchema:{type:'object',properties:{},additionalProperties:false} },
  { name:'ask_local_model', description:'Delegate one bounded implementation or review task to the local Qwen4 worker. Return suggestions or patch text for you to inspect and apply. The worker cannot edit files or run commands.',
    inputSchema:{type:'object',properties:{task:{type:'string'},context:{type:'string'},thinking:{type:'boolean',default:false,description:'Let the model reason before answering. Slower; use for math or tricky logic. Off by default.'}},required:['task'],additionalProperties:false} },
];
if (workspace) toolDefinitions.push(
  {name:'workspace_read',description:'Read one or more starter or edited files from your game copy. Available: '+readable.join(', '),inputSchema:{type:'object',properties:{files:{type:'array',items:{type:'string',enum:readable},minItems:1,maxItems:7}},required:['files']}},
  {name:'workspace_write',description:'Replace one editable game file within your copy. Submit complete contents.',inputSchema:{type:'object',properties:{file:{type:'string',enum:editable},content:{type:'string',maxLength:50000}},required:['file','content']}},
  {name:'workspace_test',description:'Run the fixed node acceptance tests in your own game directory.',inputSchema:{type:'object',properties:{}}},
);

function filePath(name, allowed, allowMissing=false) {
  if (!allowed.includes(name)) throw new Error('File is outside the benchmark allowlist.');
  const path=join(workspace,name);
  const stat=lstatSync(path,{throwIfNoEntry:false});
  if ((!stat && !allowMissing) || (stat && (!stat.isFile() || stat.isSymbolicLink()))) throw new Error('Expected a regular benchmark file.');
  return path;
}

function workspaceTool(name,args) {
  if (name==='workspace_read') {
    const files=Object.fromEntries(args.files.map(file=>{
      const path=filePath(file,readable,file==='handoff.json');
      try { return [file,readFileSync(path,'utf8')]; }
      catch (error) { if (file==='handoff.json' && error.code==='ENOENT') return [file,null]; throw error; }
    }));
    record({event:'read',files:Object.keys(files)});
    return JSON.stringify(files);
  }
  if (name==='workspace_write') {
    if (typeof args.content!=='string' || args.content.length>50000) throw new Error('Provide file content within 50,000 characters.');
    writeFileSync(filePath(args.file,editable,true),args.content,'utf8');
    record({event:'write',file:args.file,chars:args.content.length});
    return `Wrote ${args.file}`;
  }
  const checked=spawnSync(process.execPath,['--permission',`--allow-fs-read=${workspace}`,'--test','--test-isolation=none','acceptance.test.mjs'],
    {cwd:workspace,encoding:'utf8',timeout:12000,windowsHide:true,env:{SystemRoot:process.env.SystemRoot}});
  record({event:'test',exitCode:checked.status});
  return `${checked.stdout||''}${checked.stderr||''}${checked.error?.message||''}`.slice(-7000);
}

function callsUsed() {
  try { return readFileSync(tracePath,'utf8').split('\n').filter(s=>s && JSON.parse(s).event==='start').length; }
  catch (error) { if (error.code==='ENOENT') return 0; throw error; }
}
const record = (entry) => appendFileSync(tracePath, JSON.stringify({at:new Date().toISOString(),...entry})+'\n', 'utf8');

async function status() {
  const response = await fetch(new URL('/health',url),{signal:AbortSignal.timeout(5000)});
  if (!response.ok) throw new Error(`Q-Set health HTTP ${response.status}`);
  const active = await response.json();
  if (active.loaded!==true || active.backend!=='seppia' || active.max_context!==524288 || !/Qwen4/i.test(active.model)) {
    throw new Error('Benchmark needs the running Seppia DFlash2 512K preset.');
  }
  return {model:active.model,backend:active.backend,context:active.max_context,vision:active.vision,callsUsed:callsUsed(),callLimit:null};
}

async function ask(args) {
  if (typeof args.task!=='string' || !args.task.trim() ||
      (args.context!==undefined && typeof args.context!=='string')) {
    throw new Error('Provide a task and optional relevant context as text.');
  }
  if (args.thinking!==undefined && typeof args.thinking!=='boolean') throw new Error('thinking must be true or false.');
  const thinking=args.thinking===true;
  const active = await status();
  const call=active.callsUsed+1;
  const started=performance.now();
  record({event:'start',call,taskChars:args.task.length,contextChars:(args.context||'').length,thinking});
  try {
    const response = await fetch(new URL('/v1/chat/completions',url),{
      method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(600000),
      body:JSON.stringify({model:active.model,temperature:0,max_tokens:thinking?64000:32000,stream:false,
        chat_template_kwargs:{enable_thinking:thinking},cache_prompt:false,
        messages:[{role:'system',content:'You are an implementation worker for an original browser game benchmark. Return a concise proposal or concrete patch with filenames. The supervising agent applies and tests your work. You have no shell or file access.'},
                  {role:'user',content:`${args.task}\n\nRelevant context:\n${args.context||''}`}]}),
    });
    if (!response.ok) throw new Error(`Q-Set generation HTTP ${response.status}`);
    const data = await response.json();
    const answer = data.choices?.[0]?.message?.content;
    if (typeof answer!=='string' || !answer.trim()) throw new Error(`The worker returned an empty answer (finish: ${data.choices?.[0]?.finish_reason}).`);
    record({event:'done',call,elapsedMs:Math.round(performance.now()-started),inputTokens:data.usage?.prompt_tokens,outputTokens:data.usage?.completion_tokens,finish:data.choices[0].finish_reason});
    return answer;
  } catch (error) {
    record({event:'error',call,elapsedMs:Math.round(performance.now()-started),message:error.message});
    throw error;
  }
}

const send = (message) => process.stdout.write(JSON.stringify(message)+'\n');
for await (const line of createInterface({input:process.stdin,crlfDelay:Infinity})) {
  let request;
  try { request=JSON.parse(line); }
  catch { send({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}}); continue; }
  if (!Object.hasOwn(request,'id')) continue;
  const reply = {jsonrpc:'2.0',id:request.id};
  try {
    if (request.method==='initialize') {
      reply.result={protocolVersion:request.params?.protocolVersion||'2024-11-05',capabilities:{tools:{}},serverInfo:{name:'qset_worker',version:'1.0.0'}};
    } else if (request.method==='tools/list') reply.result={tools:toolDefinitions};
    else if (request.method==='ping') reply.result={};
    else if (request.method==='tools/call') {
      const name=request.params?.name;
      if (!toolDefinitions.some(tool=>tool.name===name)) throw new Error('Unknown Q-Set tool.');
      const args=request.params.arguments||{};
      const result=name==='worker_status' ? JSON.stringify(await status()) :
        name==='ask_local_model' ? await ask(args) : workspaceTool(name,args);
      reply.result={content:[{type:'text',text:result}]};
    } else reply.error={code:-32601,message:'Method not found'};
  } catch (error) { reply.result={isError:true,content:[{type:'text',text:error.message||String(error)}]}; }
  send(reply);
}
