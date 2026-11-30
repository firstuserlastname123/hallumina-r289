// Attach only to an explicitly marked, private disposable acceptance world.
// Drives admission/drain through the normal control socket; never changes saves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import {externalPath} from './runtime-lib.mjs';
const goal=process.argv[2]??'kill';assert(['kill','loot','food','retreat','loop','autosave','mixed'].includes(goal));
const runtime=externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const dir=runtime+'-combat-'+goal+'-'+Date.now();fs.mkdirSync(dir,{mode:0o700});
const evidence={goal,result:'RUNNING',started:new Date().toISOString(),samples:[]};
let interrupted=false;process.on('SIGTERM',()=>{interrupted=true;});process.on('SIGINT',()=>{interrupted=true;});
const save=()=>fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(evidence,null,2)+'\n',{mode:0o600});
const anonymous=s=>({tick:s.tick,active:s.active,humans:s.humans,unresolvedSessions:s.unresolvedSessions,metrics:s.metrics,performance:s.performance,sessions:s.sessions.map((v,i)=>({character:i+1,phase:v.phase,location:v.location,activity:v.activity}))});
async function control(command,target){return new Promise((resolve,reject)=>{const socket=net.createConnection(path.join(runtime,'playerbot-control.sock'));let data='';socket.setTimeout(5000,()=>socket.destroy(new Error('timeout')));socket.on('error',reject);socket.on('connect',()=>socket.write(JSON.stringify({command,...(target===undefined?{}:{target})})+'\n'));socket.on('data',c=>data+=c);socket.on('end',()=>{try{resolve(JSON.parse(data));}catch(e){reject(e);}});});}
async function drain(){await control('target',0);const until=Date.now()+90000;while(Date.now()<until){const s=await control('status');if(!s.sessions.length&&!s.performance.nativeSaveQueue){assert.equal(s.unresolvedSessions,0);assert.equal(s.metrics.failedSaves,0);return anonymous(s);}await delay(200);}throw new Error('Native logout acknowledgement timeout');}
try{
 const readyUntil=Date.now()+90000;let ready=false;
 while(Date.now()<readyUntil){try{const s=await control('status');ready=s.ready&&s.eligible>0;}catch{/* owned world still starting */}if(ready)break;await delay(200);}
 assert(ready,'Disposable world/login service not ready');
 const count=goal==='mixed'?25:1;assert((await control('target',count)).ok);
 const until=Date.now()+Number(process.env.HALLUMINA_COMBAT_TIMEOUT_MS??(goal==='autosave'?1050000:goal==='loop'||goal==='mixed'?1200000:300000));
 let last=-1,assignment;
 while(Date.now()<until){
  const s=await control('status');assert.equal(s.metrics.controllerErrors,0);assert.equal(s.metrics.failedSaves,0);assert.equal(s.unresolvedSessions,0);
  assert(!interrupted,'Acceptance interrupted after observed failure');assert.equal(s.metrics.failedActivations,0,'Native admission failed');
  const combat=s.sessions.filter(v=>v.activity?.activity==='combat');
  for(const v of combat)assert.equal(v.activity.metrics.nativeScriptErrors,0);
  if(s.tick>=last+20){last=s.tick;evidence.samples.push(anonymous(s));save();console.log(JSON.stringify({tick:s.tick,active:s.active,combat:combat.map(v=>({state:v.activity.state,reason:v.activity.reason,kills:v.activity.metrics.kills,food:v.activity.food,metrics:v.activity.metrics}))}));}
  if(goal==='mixed'&&s.active===25){
   const current=Object.fromEntries(s.sessions.map(v=>[v.id,v.activity?.activity??'wander']));if(!assignment){assignment=current;const values=Object.values(current);for(const kind of ['woodcutting','fishing','mining','combat'])assert.equal(values.filter(v=>v===kind).length,3);assert.equal(values.filter(v=>v==='wander').length,13);evidence.fullPopulationAt=s.tick;}else assert.deepEqual(current,assignment,'Activity assignment changed');
  }
  const success=combat.length===(goal==='mixed'?3:1)&&combat.every(v=>{
   const m=v.activity.metrics;
   if(goal==='kill')return m.kills>=2&&m.nativeHitsObserved>0&&m.xpTenthsEarned.hitpoints>0;
   if(goal==='loot')return m.kills>=1&&m.itemsCollected.bones>0&&m.itemsCollected.raw_chicken>0&&m.bonesBuried>=m.itemsCollected.bones&&v.activity.loot.bones===0&&m.xpTenthsEarned.prayer>0;
   if(goal==='food')return m.damageReceived>0&&m.foodConsumed>=1&&m.hitpointsHealed>0;
   if(goal==='retreat')return m.retreats>=1&&v.activity.state==='ACTIVITY_WAITING'&&v.activity.reason==='NO_FOOD';
   if(goal==='loop')return m.completedCombatLoops>=1&&m.itemsDeposited>0&&m.foodWithdrawn>0;
   if(goal==='autosave')return s.tick>=1520&&m.kills>0&&m.completedCombatLoops>0;
   return m.kills>=1&&m.xpTenthsEarned.hitpoints>0;
  })&&(goal!=='mixed'||assignment&&s.sessions.filter(v=>['woodcutting','fishing','mining'].includes(v.activity?.activity)).every(v=>v.activity.metrics.xpTenthsEarned>0)&&combat.some(v=>v.activity.metrics.completedCombatLoops>=1));
  if(success){evidence.completed=anonymous(s);evidence.drain=await drain();evidence.result='PASS';save();console.log('PASS: '+goal+'; anonymous evidence '+dir);process.exit(0);}
  await delay(200);
 }
 throw new Error('Combat '+goal+' acceptance timeout');
}catch(error){evidence.result='FAIL';evidence.error=error.message;try{evidence.drain=await drain();}catch(e){evidence.drainError=e.message;}save();throw error;}
