// Resume only the failed final browser phase of a preserved population campaign.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {spawn,spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {runtimeInfo,assertStopped,externalPath} from './runtime-lib.mjs';
import {root} from './verify-upstreams.mjs';
const frozen=externalPath(process.argv[2]),{runtime,engine,config}=runtimeInfo();await assertStopped(config);
const directory=runtime+'-evidence',previous=JSON.parse(fs.readFileSync(path.join(directory,'result.json')));
assert.equal(previous.result,'FAIL');assert.equal(previous.phases.length,11);assert(previous.phases.slice(0,10).every(p=>p.result==='PASS'));assert.equal(previous.phases[10].result,'FAIL');
const lock=path.join(runtime,'browser-continuation.lock');fs.writeFileSync(lock,JSON.stringify({pid:process.pid}),{flag:'wx',mode:0o600});
const result={result:'RUNNING',started:new Date().toISOString(),frozenCommit:execFileSync('git',['rev-parse','HEAD'],{cwd:frozen,encoding:'utf8'}).trim(),browserHarnessHash:createHash('sha256').update(fs.readFileSync(path.join(root,'scripts/browser-acceptance.mjs'))).digest('hex'),previousPhases:previous.phases,phases:[]};
const output=path.join(directory,'browser-continuation-'+Date.now()+'.json');const persist=()=>fs.writeFileSync(output,JSON.stringify(result)+'\n',{mode:0o600});persist();console.log(output);
let server,exitCode,log;
async function control(command,target){return new Promise((resolve,reject)=>{const s=net.createConnection(path.join(runtime,'playerbot-control.sock'));let b='';s.setTimeout(7000,()=>s.destroy(new Error('control_timeout')));s.on('error',reject);s.on('connect',()=>s.write(JSON.stringify({command,...(target===undefined?{}:{target})})+'\n'));s.on('data',c=>b+=c);s.on('end',()=>{try{resolve(JSON.parse(b));}catch(e){reject(e);}});});}
async function poll(fn){for(let i=0;i<450;i++){const value=await fn();if(value)return value;assert.equal(exitCode,undefined,'server_exited');await delay(200);}throw Error('native_readiness_or_save_timeout');}
async function drain(){assert((await control('drain')).ok);const s=await poll(async()=>{const s=await control('status');return !s.sessions.length&&!s.performance.nativeSaveQueue?s:false;});assert.equal(s.unresolvedSessions,0);assert.equal(s.metrics.failedSaves,0);return s;}
async function stop(){if(!server||exitCode!==undefined)return;server.kill('SIGTERM');await poll(async()=>exitCode!==undefined);assert.equal(exitCode,0);const text=fs.readFileSync(log,'utf8');assert(text.includes('Server shutdown complete'));assert(!/Invalid save file|Incorrect save checksum|Player script error|Uncaught exception|Unhandled Rejection/.test(text));}
try{
 for(const mode of ['native','bot','multibox']){
  const phase={mode,result:'RUNNING'};result.phases.push(phase);log=path.join(directory,'browser-continuation-'+mode+'-'+Date.now()+'.log');const fd=fs.openSync(log,'wx',0o600);exitCode=undefined;
  server=spawn(process.execPath,[path.join(frozen,'scripts/runtime.mjs'),'start'],{cwd:frozen,env:{...process.env,HALLUMINA_PLAYERBOT_POPULATION:'1',HALLUMINA_PLAYERBOT_PILOT:'0'},stdio:['ignore',fd,fd]});fs.closeSync(fd);server.on('exit',code=>{exitCode=code;});phase.serverLog=log;
  await poll(async()=>{try{const s=await control('status');return s.ready&&s.eligible>0;}catch{return false;}});assert((await control('target',5)).ok);
  const ready=await poll(async()=>{const s=await control('status');return s.active===5&&s.sessions.length===5?s:false;});phase.before={tick:ready.tick,active:ready.active};
  const browserLog=path.join(directory,'browser-continuation-'+mode+'-client.log'),client=fs.openSync(browserLog,'w',0o600);let checked;
  try{checked=spawnSync(process.execPath,[path.join(root,'scripts/browser-acceptance.mjs'),mode],{cwd:root,env:{...process.env,HALLUMINA_CREDENTIALS_FILE:path.join(directory,'credentials.json')},stdio:['ignore',client,client],timeout:300000});}finally{fs.closeSync(client);}
  assert(!checked.error&&checked.status===0,'browser_failed:'+mode);phase.client=JSON.parse(fs.readFileSync(path.join(runtime,'acceptance-'+mode+'.json')));
  const after=await control('status');assert.equal(after.active,5);assert.equal(after.metrics.controllerErrors,0);phase.after={tick:after.tick,active:after.active};await drain();await stop();phase.serverExit=exitCode;phase.result='PASS';persist();
 }
 const db=new DatabaseSync(path.join(engine,'db.sqlite'),{readOnly:true});try{result.unreleasedOwners=db.prepare('SELECT count(*) n FROM account_login WHERE logged_in<>0').get().n;assert.equal(result.unreleasedOwners,0);}finally{db.close();}result.result='PASS';
}catch(error){result.result='FAIL';result.error=error.stack;try{if(server&&exitCode===undefined){await drain();await stop();}}catch(e){result.shutdownError=e.stack;}}
finally{result.finished=new Date().toISOString();persist();if(!server||exitCode!==undefined)fs.unlinkSync(lock);console.log(JSON.stringify({result:result.result,output}));}
if(result.result!=='PASS')process.exitCode=1;
