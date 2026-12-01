// Attach only to an explicitly marked, private disposable acceptance world.
// Drives admission/drain through the normal control socket; never changes saves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {externalPath} from './runtime-lib.mjs';
const goal=process.argv[2]??'kill';assert(['prepare','injury','death','kill','loot','food','retreat','loop','autosave','mixed'].includes(goal));
const runtime=externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const dir=runtime+'-combat-'+goal+'-'+Date.now();fs.mkdirSync(dir,{mode:0o700});
const evidence={goal,result:'RUNNING',started:new Date().toISOString(),samples:[]};
const minimumFullMs=Number(process.env.HALLUMINA_COMBAT_HOLD_MS??0);assert(Number.isSafeInteger(minimumFullMs)&&minimumFullMs>=0&&minimumFullMs<=3600000);
const validatePause=process.env.HALLUMINA_COMBAT_VALIDATE_PAUSE==='1';assert(!validatePause||goal==='mixed');
evidence.sources=Object.fromEntries(['Combat.ts','CombatTravel.ts','Travel.ts','NativeActions.ts','Banking.ts','ActivityConfig.ts'].map(file=>[file,createHash('sha256').update(fs.readFileSync(path.join(runtime,'engine/src/hallumina',file))).digest('hex')]));
const endurance=goal==='autosave'||process.env.HALLUMINA_COMBAT_ENDURANCE==='1';
const requireFood=process.env.HALLUMINA_COMBAT_REQUIRE_FOOD==='1';
const registry=new DatabaseSync(path.join(runtime,'playerbots/registry.sqlite'),{readOnly:true});
const identities=registry.prepare('SELECT id,account_id,username,save_ref FROM playerbot ORDER BY id').all();registry.close();
const identity=new Map(identities.map((v,i)=>[v.id,{...v,character:i+1}]));
const config=JSON.parse(fs.readFileSync(path.join(runtime,'engine/data/config/world.json')));
const initialSaves=new Map(identities.map(v=>{const file=path.join(runtime,'engine',v.save_ref);return [v.id,{mtime:fs.statSync(file).mtimeMs,hash:createHash('sha256').update(fs.readFileSync(file)).digest('hex')}];}));
const activeSince=new Map(),autosaved=new Map();
let interrupted=false;process.on('SIGTERM',()=>{interrupted=true;});process.on('SIGINT',()=>{interrupted=true;});
const save=()=>fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(evidence,null,2)+'\n',{mode:0o600});
const anonymous=s=>({tick:s.tick,active:s.active,humans:s.humans,unresolvedSessions:s.unresolvedSessions,metrics:s.metrics,performance:s.performance,sessions:s.sessions.map(v=>({character:identity.get(v.id).character,phase:v.phase,location:v.location,activity:v.activity}))});
async function control(command,target){return new Promise((resolve,reject)=>{const socket=net.createConnection(path.join(runtime,'playerbot-control.sock'));let data='';socket.setTimeout(5000,()=>socket.destroy(new Error('timeout')));socket.on('error',reject);socket.on('connect',()=>socket.write(JSON.stringify({command,...(target===undefined?{}:typeof target==='string'?{id:target}:{target})})+'\n'));socket.on('data',c=>data+=c);socket.on('end',()=>{try{resolve(JSON.parse(data));}catch(e){reject(e);}});});}
async function drain(){await control('target',0);const until=Date.now()+90000;while(Date.now()<until){const s=await control('status');if(!s.sessions.length&&!s.performance.nativeSaveQueue){assert.equal(s.unresolvedSessions,0);assert.equal(s.metrics.failedSaves,0);return anonymous(s);}await delay(200);}throw new Error('Native logout acknowledgement timeout');}
try{
 const readyUntil=Date.now()+90000;let ready=false;
 while(Date.now()<readyUntil){try{const s=await control('status');ready=s.ready&&s.eligible>0;}catch{/* owned world still starting */}if(ready)break;await delay(200);}
 assert(ready,'Disposable world/login service not ready');
 const count=goal==='mixed'?25:1;assert((await control(process.env.HALLUMINA_COMBAT_ID?'activate':'target',process.env.HALLUMINA_COMBAT_ID??count)).ok);
 const until=Date.now()+Number(process.env.HALLUMINA_COMBAT_TIMEOUT_MS??(goal==='autosave'?1050000:goal==='loop'||goal==='mixed'?1200000:300000));
 let last=-1,assignment,fullBaseline,pauseCheck;
 while(Date.now()<until){
  const s=await control('status');assert.equal(s.metrics.controllerErrors,0);assert.equal(s.metrics.failedSaves,0);assert.equal(s.unresolvedSessions,0);
  assert(!interrupted,'Acceptance interrupted after observed failure');assert.equal(s.metrics.failedActivations,0,'Native admission failed');
  const combat=s.sessions.filter(v=>v.activity?.activity==='combat');
  for(const v of combat)assert.equal(v.activity.metrics.nativeScriptErrors,0);
  for(const v of combat)if(v.active&&!activeSince.has(v.id))activeSince.set(v.id,Date.now());
  if(endurance&&s.tick>=1500){
   const db=new DatabaseSync(path.join(runtime,'engine/db.sqlite'),{readOnly:true});db.exec('PRAGMA busy_timeout=5000');
   try{for(const v of combat.filter(v=>v.active)){
    const row=identity.get(v.id),owner=db.prepare('SELECT logged_in FROM account_login WHERE account_id=? AND profile=?').get(row.account_id,config.node.profile)?.logged_in;
    assert.equal(owner,config.node.id,'Authenticated owner must remain held across native autosave');
    const file=path.join(runtime,'engine',row.save_ref),mtime=fs.statSync(file).mtimeMs;
    if(!autosaved.has(v.id)&&mtime>initialSaves.get(v.id).mtime){const hash=createHash('sha256').update(fs.readFileSync(file)).digest('hex');assert.notEqual(hash,initialSaves.get(v.id).hash);autosaved.set(v.id,{character:row.character,observedAtTick:s.tick,ownerHeld:true,saveChanged:true,sha256:hash,ownedDurationMs:Date.now()-activeSince.get(v.id)});}
   }}finally{db.close();}
  }
  if(s.tick>=last+20){last=s.tick;evidence.samples.push(anonymous(s));save();console.log(JSON.stringify({tick:s.tick,active:s.active,combat:combat.map(v=>({state:v.activity.state,reason:v.activity.reason,kills:v.activity.metrics.kills,food:v.activity.food,metrics:v.activity.metrics}))}));}
  if(goal==='mixed'&&s.active===25){
   const current=Object.fromEntries(s.sessions.map(v=>[v.id,v.activity?.activity??'wander']));if(!assignment){assignment=current;fullBaseline=new Map(s.sessions.filter(v=>v.activity).map(v=>[v.id,{xp:(v.activity.activity==='combat'?v.activity.metrics.xpTenthsEarned.hitpoints:v.activity.metrics.xpTenthsEarned)??0,loops:v.activity.metrics.completedCombatLoops??0}]));const values=Object.values(current);for(const kind of ['woodcutting','fishing','mining','combat'])assert.equal(values.filter(v=>v===kind).length,3);assert.equal(values.filter(v=>v==='wander').length,13);evidence.fullPopulationAt=s.tick;evidence.fullPopulationProcessingCount=s.performance.tick.count;evidence.fullPopulationStarted=Date.now();evidence.fullPopulationBaseline=[...fullBaseline].map(([id,value])=>({character:identity.get(id).character,...value}));}else assert.deepEqual(current,assignment,'Activity assignment changed');
  }
  if(validatePause&&assignment){
   if(!pauseCheck){const v=combat.find(v=>v.activity.state==='FIGHTING');if(v){pauseCheck={id:v.id,phase:'pausing',xp:v.activity.metrics.xpTenthsEarned.hitpoints,retreats:v.activity.metrics.retreats,at:s.tick};assert((await control('activity-pause',v.id)).ok);}}
   else{const v=combat.find(v=>v.id===pauseCheck.id);assert(v);assert(combat.filter(v=>v.id!==pauseCheck.id).every(v=>!v.activity.paused));
    if(pauseCheck.phase==='pausing'&&v.activity.paused&&v.activity.state==='ACTIVITY_WAITING'&&v.activity.reason==='PAUSED'){assert(v.activity.metrics.retreats>pauseCheck.retreats,'Pause during an accepted encounter must perform native retreat before acknowledgement');pauseCheck.waitingAt=s.tick;pauseCheck.xp=v.activity.metrics.xpTenthsEarned.hitpoints;pauseCheck.phase='resuming';assert((await control('activity-resume',v.id)).ok);}
    else if(pauseCheck.phase==='resuming'&&!v.activity.paused&&v.activity.metrics.xpTenthsEarned.hitpoints>pauseCheck.xp){pauseCheck.phase='done';evidence.pauseValidation={result:'PASS',character:identity.get(v.id).character,pausedAtTick:pauseCheck.at,waitingAtTick:pauseCheck.waitingAt,newXpAtTick:s.tick,newHitpointsXpTenths:v.activity.metrics.xpTenthsEarned.hitpoints-pauseCheck.xp,nativeRetreatConfirmed:true,otherCombatantsUnpaused:true};evidence.measurementStarted=Date.now();evidence.measurementProcessingCount=s.performance.tick.count;}
   }
  }
  const success=combat.length===(goal==='mixed'?3:1)&&combat.every(v=>{
   const m=v.activity.metrics;
   if(goal==='prepare')return v.activity.preparation?.done&&v.activity.preparation.breadBanked>0&&v.activity.preparation.carriedShrimp>0;
   if(goal==='injury')return v.activity.injuryPreparation?.done&&v.activity.injuryPreparation.breadBanked>0&&v.activity.injuryPreparation.carriedShrimp>0&&v.activity.hitpoints.current<9&&m.damageReceived>0;
   if(goal==='death')return v.activity.deathTest?.done&&m.deaths===1&&v.activity.reason==='NATIVE_DEATH';
   if(goal==='kill')return m.kills>=2&&m.nativeHitsObserved>0&&m.xpTenthsEarned.hitpoints>0;
   if(goal==='loot')return m.kills>=1&&m.itemsCollected.bones>0&&m.itemsCollected.raw_chicken>0&&m.bonesBuried>=m.itemsCollected.bones&&v.activity.loot.bones===0&&m.xpTenthsEarned.prayer>0;
   if(goal==='food')return m.damageReceived>0&&m.foodConsumed>=1&&m.hitpointsHealed>0;
   if(goal==='retreat')return m.retreats>=1&&v.activity.state==='ACTIVITY_WAITING'&&v.activity.reason==='NO_FOOD';
   if(goal==='loop')return m.completedCombatLoops>=1&&m.itemsDeposited>0&&m.foodWithdrawn>0;
   if(goal==='autosave')return s.tick>=1520&&m.kills>0&&m.completedCombatLoops>0&&m.itemsDeposited>0&&m.foodWithdrawn>0;
   return assignment&&m.kills>=1&&m.xpTenthsEarned.hitpoints>fullBaseline.get(v.id).xp;
  })&&(goal!=='mixed'||assignment&&s.active===25&&s.sessions.filter(v=>['woodcutting','fishing','mining'].includes(v.activity?.activity)).every(v=>v.activity.metrics.xpTenthsEarned>fullBaseline.get(v.id).xp)&&combat.some(v=>v.activity.metrics.completedCombatLoops>fullBaseline.get(v.id).loops))
  &&(!endurance||s.tick>=1520&&combat.every(v=>autosaved.has(v.id)&&Date.now()-activeSince.get(v.id)>=900000))
  &&(!requireFood||combat.some(v=>v.activity.metrics.foodConsumed>0&&v.activity.metrics.hitpointsHealed>0));
  const held=(!validatePause||pauseCheck?.phase==='done')&&(!minimumFullMs||evidence.fullPopulationStarted&&Date.now()-(evidence.measurementStarted??evidence.fullPopulationStarted)>=minimumFullMs);
  if(success&&held){evidence.completed=anonymous(s);evidence.autosaves=[...autosaved.values()];evidence.ownedDurations=[...activeSince].map(([id,at])=>({character:identity.get(id).character,ms:Date.now()-at}));evidence.fullPopulationDurationMs=evidence.fullPopulationStarted?Date.now()-evidence.fullPopulationStarted:undefined;evidence.drain=await drain();const db=new DatabaseSync(path.join(runtime,'engine/db.sqlite'),{readOnly:true});try{evidence.unreleasedOwners=db.prepare('SELECT count(*) n FROM account_login WHERE logged_in<>0').get().n;assert.equal(evidence.unreleasedOwners,0);}finally{db.close();}evidence.result='PASS';save();console.log('PASS: '+goal+'; anonymous evidence '+dir);process.exit(0);}
  await delay(200);
 }
 throw new Error('Combat '+goal+' acceptance timeout');
}catch(error){evidence.result='FAIL';evidence.error=error.message;evidence.autosaves=[...autosaved.values()];evidence.ownedDurations=[...activeSince].map(([id,at])=>({character:identity.get(id).character,ms:Date.now()-at}));try{evidence.drain=await drain();}catch(e){evidence.drainError=e.message;}save();throw error;}
