// Read-only observations and ordinary control of a fresh authenticated world.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {externalPath} from './runtime-lib.mjs';
const runtime=externalPath(process.env.HALLUMINA_RUNTIME_DIR),mode=process.argv[2]??'acquire';assert(['acquire','partial','resume','event','mixed'].includes(mode));
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const selected=JSON.parse(fs.readFileSync(path.join(runtime,'resource-test-identities.json'))),ordinal=new Map(selected.map((id,i)=>[id,i+1]));
const output=runtime+'-resource-'+mode+'-'+Date.now()+'.json';
const evidence={mode,result:'RUNNING',started:new Date().toISOString(),transport:'authenticated',sources:Object.fromEntries(['NpcDropIndex.ts','npc-drop-index.json','Combat.ts','ResourceAcquisition.ts','ResourceGoals.ts','ResourceInventory.ts','ResourcePlanner.ts','ResourceSources.ts','Looting.ts','Banking.ts','RandomEvents.ts'].map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(runtime,'engine/src/hallumina',f))).digest('hex')])),samples:[],movement:[]};
const persist=()=>fs.writeFileSync(output,JSON.stringify(evidence,null,2)+'\n',{mode:0o600});
async function control(command,extra={}){return new Promise((resolve,reject)=>{const socket=net.createConnection(path.join(runtime,'playerbot-control.sock'));let data='';socket.setTimeout(7000,()=>socket.destroy(new Error('control_timeout')));socket.on('error',reject);socket.on('connect',()=>socket.write(JSON.stringify({command,...extra})+'\n'));socket.on('data',c=>data+=c);socket.on('end',()=>{try{resolve(JSON.parse(data));}catch(e){reject(e);}});});}
const clean=s=>({resourceKnowledge:s.resourceKnowledge,tick:s.tick,active:s.active,unresolvedSessions:s.unresolvedSessions,metrics:s.metrics,performance:s.performance,sessions:s.sessions.map(v=>({character:ordinal.get(v.id)??'other',phase:v.phase,location:v.location,activity:v.activity,randomEvent:v.randomEvent}))});
async function drain(){assert((await control('target',{target:0})).ok);for(let n=0;n<600;n++){const s=await control('status');if(!s.sessions.length&&!s.performance.nativeSaveQueue){assert.equal(s.unresolvedSessions,0);return clean(s);}await delay(200);}throw Error('native_save_ack_timeout');}
try{
 let ready;for(let n=0;n<600;n++){try{ready=await control('status');if(ready.ready&&ready.eligible)break;}catch{}await delay(200);}assert(ready?.ready&&ready.eligible);assert.equal(ready.sessions.length,0);
 if(mode==='acquire')for(const id of selected){let activated=false;for(let attempt=0;attempt<150;attempt++){const response=await control('activate',{id});if(response.ok){activated=true;break;}assert(['admission_capacity_reserved','identity_cooldown_or_blocked'].includes(response.error),response.error);await delay(200);}assert(activated,'admission_retry_timeout');}else if(mode==='mixed')assert((await control('target',{target:25})).ok);else assert((await control('activate',{id:selected[0]})).ok);
 let last=-10,completedAt,completeKills,initialXp,initialPicked,mixedAt;const previous=new Map(),seenCircuits=new Set();
 const until=Date.now()+Number(process.env.HALLUMINA_RESOURCE_TIMEOUT_MS??900000);
 while(Date.now()<until){
  const s=await control('status');assert.equal(s.metrics.controllerErrors,0);assert.equal(s.metrics.failedSaves,0);assert.equal(s.metrics.failedActivations,0);const bot=s.sessions.find(v=>v.id===selected[0]),resource=bot?.activity?.resourceAcquisition;
  if(bot?.active&&initialXp===undefined){initialXp=bot.activity.metrics.xpTenthsEarned.hitpoints??0;initialPicked=bot.activity.metrics.itemsCollected.feather??0;}
  for(const v of s.sessions.filter(v=>v.active&&ordinal.has(v.id))){const prev=previous.get(v.id);if(prev&&prev.tick!==s.tick){const gap=s.tick-prev.tick;assert.equal(v.location.level,prev.location.level,'Unexpected level transition');assert(Math.max(Math.abs(v.location.x-prev.location.x),Math.abs(v.location.z-prev.location.z))<=2*(gap+1),'Non-native coordinate jump');}if(!prev||prev.location.x!==v.location.x||prev.location.z!==v.location.z){if(evidence.movement.length<4096)evidence.movement.push({character:ordinal.get(v.id),tick:s.tick,...v.location,circuit:v.activity.trainingRegion});}previous.set(v.id,{tick:s.tick,location:v.location});if(v.id===selected[0])seenCircuits.add(v.activity.trainingRegion);}
  if(s.tick>=last+10){last=s.tick;if(evidence.samples.length<512)evidence.samples.push(clean(s));persist();console.log(JSON.stringify({tick:s.tick,active:s.active,bots:s.sessions.filter(v=>ordinal.has(v.id)).map(v=>({character:ordinal.get(v.id),state:v.activity?.state,reason:v.activity?.reason,goal:v.activity?.resourceAcquisition?.objective,npc:v.activity?.resourceAcquisition?.selectedNpc,kills:v.activity?.metrics.kills,bank:v.activity?.metrics.itemsBanked}))}));}
  let success=false;
  if(mode==='acquire'&&s.active===3&&resource){
   const cow=s.sessions.find(v=>v.id===selected[1]),herb=s.sessions.find(v=>v.id===selected[2]);
   assert.equal(herb.activity.metrics.kills,0);assert.equal(herb.activity.metrics.attacksInitiated,0);assert(herb.activity.resourceAcquisition.candidates.some(c=>c.npc==='chaos_druid'));assert(herb.activity.resourceAcquisition.candidates.some(c=>c.npc==='man'));
   success=resource.goals.every(g=>g.state==='complete'&&g.remaining===0&&g.bank>=g.targetQuantity)&&bot.activity.state==='ACTIVITY_WAITING'&&bot.activity.reason==='RESOURCE_GOALS_COMPLETE'&&bot.activity.metrics.itemsBanked.feather>0&&bot.activity.metrics.itemsBanked.cow_hide>0&&cow.activity.resourceAcquisition.goals.every(g=>g.state==='complete'&&g.bank>=g.targetQuantity)&&seenCircuits.has('fred-chickens-draynor')&&seenCircuits.has('lumbridge-cows-draynor');
  }else if(mode==='partial'&&resource)success=(bot.activity.metrics.itemsCollected.feather??0)>initialPicked&&resource.goals.some(g=>g.remaining>0);
  else if(['resume','event'].includes(mode)&&resource)success=resource.goals.every(g=>g.state==='complete'&&g.remaining===0&&g.bank>=g.targetQuantity)&&bot.activity.reason==='RESOURCE_GOALS_COMPLETE'&&(mode!=='event'||bot.randomEvent.metrics.resumptions>0&&bot.randomEvent.metrics.solved>0);
  else if(mode==='mixed'&&s.active===25){mixedAt??=Date.now();const kinds=s.sessions.map(v=>v.activity?.activity??'wander');for(const kind of ['combat','woodcutting','fishing','mining'])assert.equal(kinds.filter(k=>k===kind).length,3);assert.equal(kinds.filter(k=>k==='wander').length,13);success=Date.now()-mixedAt>=Number(process.env.HALLUMINA_RESOURCE_MIXED_HOLD_MS??900000)&&s.sessions.filter(v=>v.activity?.activity==='combat').every(v=>v.activity.metrics.kills>0&&v.activity.metrics.itemsDeposited>0)&&s.sessions.filter(v=>['woodcutting','fishing','mining'].includes(v.activity?.activity)).every(v=>v.activity.metrics.xpTenthsEarned>0&&v.activity.metrics.itemsDeposited>0);}
  if(success){if(!completedAt){completedAt=s.tick;completeKills=bot?.activity.metrics.kills;}if(mode==='partial'||mode==='mixed'||s.tick>=completedAt+15){if(mode!=='partial'&&mode!=='mixed')assert.equal(bot.activity.metrics.kills,completeKills,'New kill after completed goals');evidence.completed=clean(s);evidence.seenCircuits=[...seenCircuits];evidence.fullPopulationDurationMs=mixedAt?Date.now()-mixedAt:undefined;evidence.drain=await drain();const sql=new DatabaseSync(path.join(runtime,'engine/db.sqlite'),{readOnly:true});try{evidence.unreleasedOwners=sql.prepare('SELECT count(*) n FROM account_login WHERE logged_in<>0').get().n;assert.equal(evidence.unreleasedOwners,0);}finally{sql.close();}evidence.result='PASS';persist();console.log('PASS: '+output);process.exit(0);}}
  await delay(200);
 }
 throw Error('resource_'+mode+'_timeout');
}catch(error){evidence.result='FAIL';evidence.error=error.message;try{evidence.drain=await drain();}catch(e){evidence.drainError=e.message;}persist();throw error;}
