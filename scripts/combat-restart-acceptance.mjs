// Full stopped-world restart of retained disposable characters. No state repair.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {spawn,spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {root} from './verify-upstreams.mjs';
import {externalPath,runtimeInfo,lock,assertStopped} from './runtime-lib.mjs';
const mode=process.argv[2]??'combat';assert(['combat','death'].includes(mode));
const runtime=externalPath(process.env.HALLUMINA_RUNTIME_DIR),info=runtimeInfo();
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const release=lock(runtime);try{await assertStopped(info.config);}finally{release();}
const dir=runtime+'-combat-restart-'+Date.now();fs.mkdirSync(dir,{mode:0o700});
const evidence={result:'RUNNING',mode,characters:[]};
const registry=new DatabaseSync(path.join(runtime,'playerbots/registry.sqlite'),{readOnly:true});
const bots=registry.prepare("SELECT id,username,save_ref FROM playerbot WHERE archetype='combat' ORDER BY id").all();registry.close();assert(bots.length>0&&bots.length<=3);
function inspect(bot){const r=spawnSync(process.execPath,['--import','tsx',path.join(root,'hallumina/inspect-save.mjs'),bot.username],{cwd:info.engine,env:process.env,encoding:'utf8',timeout:30000});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout.slice(r.stdout.indexOf('{')));}
const before=bots.map(inspect);let server;
async function control(command,id){return new Promise((resolve,reject)=>{const s=net.createConnection(path.join(runtime,'playerbot-control.sock'));let text='';s.setTimeout(5000,()=>s.destroy(new Error('Control timeout')));s.on('error',reject);s.on('connect',()=>s.write(JSON.stringify({command,...(typeof id==='number'?{target:id}:id?{id}:{})})+'\n'));s.on('data',c=>text+=c);s.on('end',()=>{try{resolve(JSON.parse(text));}catch(e){reject(e);}});});}
async function poll(fn,timeout=90000){const until=Date.now()+timeout;while(Date.now()<until){assert(server.exitCode===null,'World exited during restart');const r=await fn();if(r)return r;await delay(200);}throw new Error('Restart acceptance timeout');}
const log=path.join(dir,'server.log'),fd=fs.openSync(log,'wx',0o600);
try{
 server=spawn(process.execPath,[path.join(root,'scripts/runtime.mjs'),'start'],{cwd:root,env:{...process.env,HALLUMINA_PLAYERBOT_PILOT:'0',HALLUMINA_PLAYERBOT_POPULATION:'1'},stdio:['ignore',fd,fd]});fs.closeSync(fd);
 await poll(async()=>{try{const s=await control('status');return s.ready&&s.eligible>0;}catch{return false;}});
 for(const bot of bots){assert((await control('activate',bot.id)).ok);await poll(async()=>{const s=await control('status');assert.equal(s.metrics.failedActivations,0);return s.sessions.find(v=>v.id===bot.id&&v.active);});}
 const ready=await control('status');assert.equal(ready.active,bots.length);assert.equal(ready.metrics.failedSaves,0);
 // Admission performs native checksum, full loader consumption and exact
 // player.save()==authenticated bytes BEFORE ordinary entry or activity inputs.
 const events=fs.readFileSync(log,'utf8').split('\n').flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}});
 for(let i=0;i<bots.length;i++){
  const event=events.find(e=>e.event==='native_character_loaded'&&e.id===bots[i].id);assert(event);
  assert.deepEqual({x:event.x,z:event.z,level:event.level},before[i].location);
  const s=ready.sessions.find(v=>v.id===bots[i].id);assert.equal(s.activity.activity,'combat');
  for(const [name,index] of Object.entries({attack:0,defence:1,strength:2,hitpoints:3,prayer:5}))assert.equal(s.activity.xpTenths[name],before[i].xpTenths[index]);
  evidence.characters.push({character:i+1,before:before[i],exactLoadedPosition:true,completeNativeSaveRoundTrip:true});
 }
 const progressed=await poll(async()=>{
  const s=await control('status');assert.equal(s.metrics.controllerErrors,0);assert.equal(s.metrics.failedSaves,0);assert.equal(s.unresolvedSessions,0);
  return bots.every(bot=>{const a=s.sessions.find(v=>v.id===bot.id)?.activity;if(!a)return false;assert.equal(a.metrics.nativeScriptErrors,0);return mode==='death'?a.state==='ACTIVITY_WAITING'&&a.reason==='NO_FOOD'&&a.metrics.attacksInitiated===0:a.metrics.kills>=1&&a.metrics.xpTenthsEarned.hitpoints>0;})?s:false;
 },600000);
 for(let i=0;i<bots.length;i++)evidence.characters[i].progressed=progressed.sessions.find(v=>v.id===bots[i].id).activity;
 await control('target',0);const drained=await poll(async()=>{const s=await control('status');return !s.sessions.length&&!s.performance.nativeSaveQueue?s:false;});
 assert.equal(drained.metrics.completedLogouts,bots.length);assert.equal(drained.unresolvedSessions,0);assert.equal(drained.metrics.failedSaves,0);evidence.acknowledgedLogouts=drained.metrics.completedLogouts;
 await new Promise((resolve,reject)=>{server.once('close',code=>code===0?resolve():reject(new Error('World shutdown failed')));server.kill('SIGTERM');});server=null;
 for(let i=0;i<bots.length;i++){
  const after=inspect(bots[i]);assert.deepEqual(after.inventories.worn,before[i].inventories.worn);
  if(mode==='combat')assert(after.xpTenths[3]>before[i].xpTenths[3]);
  if(mode==='death'){assert.equal(after.currentLevels[3],10);assert.equal(after.inventories.worn.filter(Boolean).length,0);assert(!Object.values(after.inventories).flat().some(v=>v?.name==='bronze_dagger'));}
  evidence.characters[i].after=after;
 }
 const db=new DatabaseSync(path.join(info.engine,'db.sqlite'),{readOnly:true});try{evidence.unreleasedOwners=db.prepare('SELECT count(*) n FROM account_login WHERE logged_in<>0').get().n;assert.equal(evidence.unreleasedOwners,0);}finally{db.close();}
 evidence.result='PASS';console.log('PASS: exact native restart, '+mode+' behavior, new acknowledged saves and released ownership');
}catch(error){evidence.result='FAIL';evidence.error=error.message;throw error;}
finally{if(server){try{await control('target',0);await poll(async()=>!(await control('status')).sessions.length);}catch{}await new Promise(resolve=>{server.once('close',resolve);server.kill('SIGTERM');});}fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(evidence,null,2)+'\n',{mode:0o600});}
