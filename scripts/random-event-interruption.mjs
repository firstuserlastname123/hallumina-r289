// Read-only observations and ordinary private control in a marked disposable
// authenticated world. Native delivery/logout/save behavior is never replaced.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {externalPath} from './runtime-lib.mjs';
const runtime=externalPath(process.env.HALLUMINA_RUNTIME_DIR),mode=process.argv[2];
assert(['interrupt','restart'].includes(mode));
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const db=new DatabaseSync(path.join(runtime,'playerbots/registry.sqlite'),{readOnly:true});
const bot=db.prepare('SELECT id,save_ref FROM playerbot ORDER BY id LIMIT 1').get();db.close();assert(bot);
const output=runtime+'-interruption-'+mode+'-'+Date.now()+'.json';
const evidence={mode,result:'RUNNING',started:new Date().toISOString(),transport:'authenticated',sources:Object.fromEntries(['RandomEvents.ts','RandomEventDetector.ts','RandomEventInteractions.ts'].map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(runtime,'engine/src/hallumina',f))).digest('hex')]))};
const persist=()=>fs.writeFileSync(output,JSON.stringify(evidence,null,2)+'\n',{mode:0o600});
async function control(command,extra={}){return new Promise((resolve,reject)=>{
 const socket=net.createConnection(path.join(runtime,'playerbot-control.sock'));let data='';
 socket.setTimeout(7000,()=>socket.destroy(new Error('control timeout')));socket.on('error',reject);
 socket.on('connect',()=>socket.write(JSON.stringify({command,...extra})+'\n'));socket.on('data',c=>data+=c);
 socket.on('end',()=>{try{resolve(JSON.parse(data));}catch(e){reject(e);}});
});}
const clean=s=>({tick:s.tick,active:s.active,unresolvedSessions:s.unresolvedSessions,nativeSaveQueue:s.performance.nativeSaveQueue,metrics:s.metrics,sessions:s.sessions.map(v=>({phase:v.phase,location:v.location,activity:v.activity,randomEvent:v.randomEvent}))});
async function until(predicate){for(let n=0;n<900;n++){const s=await control('status');assert.equal(s.metrics.controllerErrors,0);assert.equal(s.metrics.failedSaves,0);if(predicate(s))return s;await delay(200);}throw new Error('interruption observer timeout');}
try{
 let ready;for(let n=0;n<450;n++){try{ready=await control('status');if(ready.ready&&ready.eligible)break;}catch{}await delay(200);}assert(ready?.ready&&ready.eligible);
 assert.equal(ready.sessions.length,0);assert((await control('activate',{id:bot.id})).ok);
 if(mode==='interrupt'){
  const s=await until(s=>fs.existsSync(path.join(runtime,'event-review-interrupted.json'))&&!s.sessions.length&&!s.performance.nativeSaveQueue);
  const interrupted=JSON.parse(fs.readFileSync(path.join(runtime,'event-review-interrupted.json')));
  assert.equal(interrupted.event.nativeId,6);assert.equal(interrupted.event.metrics.solved,0);assert.equal(interrupted.event.metrics.resumptions,0);
  assert.equal(s.metrics.completedLogouts,1);evidence.interrupted=interrupted;evidence.drain=clean(s);
 }else{
  const expected=Number(process.env.HALLUMINA_EXPECT_BOXES);assert(Number.isInteger(expected)&&expected>=0);
  const s=await until(s=>s.active===1&&s.sessions[0].randomEvent?.metrics.boxesSolved===expected&&s.sessions[0].activity?.metrics.xpTenthsEarned>0);
  const event=s.sessions[0].randomEvent;assert.equal(event.metrics.solved,expected>0?1:0);assert.equal(event.metrics.resumptions,expected>0?1:0);
  evidence.expectedSavedBoxes=expected;evidence.resumed=clean(s);
  assert((await control('target',{target:0})).ok);evidence.drain=clean(await until(s=>!s.sessions.length&&!s.performance.nativeSaveQueue));
 }
 const sql=new DatabaseSync(path.join(runtime,'engine/db.sqlite'),{readOnly:true});
 evidence.unreleasedOwners=sql.prepare('SELECT count(*) n FROM account_login WHERE logged_in<>0').get().n;sql.close();assert.equal(evidence.unreleasedOwners,0);
 evidence.result='PASS';persist();console.log('PASS: '+output);
}catch(error){evidence.result='FAIL';evidence.error=error.message;try{await control('target',{target:0});evidence.drain=clean(await until(s=>!s.sessions.length&&!s.performance.nativeSaveQueue));}catch(e){evidence.drainError=e.message;}persist();throw error;}
