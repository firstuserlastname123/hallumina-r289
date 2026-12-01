// Read-only observations plus normal admission/drain, against the explicitly
// marked disposable authenticated world started with the event fixture entry.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {externalPath} from './runtime-lib.mjs';
const runtime=externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const mode=process.argv[2]??'mixed';assert(['mixed','hold','restart','quick','unsupported','penalty','wander100'].includes(mode));
const population=mode==='mixed'?25:mode==='wander100'?100:1;
const output=runtime+'-event-'+mode+'-'+Date.now();fs.mkdirSync(output,{mode:0o700});
const db=new DatabaseSync(path.join(runtime,'playerbots/registry.sqlite'),{readOnly:true}),identities=db.prepare('SELECT id,account_id,save_ref,archetype FROM playerbot ORDER BY id').all();db.close();
const ordinal=new Map(identities.map((r,i)=>[r.id,i+1])),before=new Map(identities.map(r=>[r.id,{mtime:fs.statSync(path.join(runtime,'engine',r.save_ref)).mtimeMs,hash:createHash('sha256').update(fs.readFileSync(path.join(runtime,'engine',r.save_ref))).digest('hex')}]));
const evidence={mode,result:'RUNNING',started:new Date().toISOString(),samples:[],sources:Object.fromEntries(['RandomEvents.ts','PlayerbotRuntime.ts','NativeScene.ts','ActivityAssignments.ts'].map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(runtime,'engine/src/hallumina',f))).digest('hex')]))};
const persist=()=>fs.writeFileSync(path.join(output,'result.json'),JSON.stringify(evidence,null,2)+'\n',{mode:0o600});
const summarize=s=>({tick:s.tick,active:s.active,unresolvedSessions:s.unresolvedSessions,metrics:s.metrics,performance:s.performance,sessions:s.sessions.map(v=>({character:ordinal.get(v.id),phase:v.phase,location:v.location,activity:v.activity,randomEvent:v.randomEvent}))});
async function control(command,target){return new Promise((resolve,reject)=>{const socket=net.createConnection(path.join(runtime,'playerbot-control.sock'));let data='';socket.setTimeout(7000,()=>socket.destroy(new Error('control timeout')));socket.on('error',reject);socket.on('connect',()=>socket.write(JSON.stringify({command,...(target===undefined?{}:typeof target==='string'?{id:target}:{target})})+'\n'));socket.on('data',c=>data+=c);socket.on('end',()=>{try{resolve(JSON.parse(data));}catch(e){reject(e);}});});}
async function drain(){assert((await control('target',0)).ok);for(let n=0;n<450;n++){const s=await control('status');if(!s.sessions.length&&!s.performance.nativeSaveQueue){assert.equal(s.unresolvedSessions,0);assert.equal(s.metrics.failedSaves,0);return summarize(s);}await delay(200);}throw new Error('acknowledged drain timeout');}
try{
 let s;for(let n=0;n<450;n++){try{s=await control('status');if(s.ready&&s.eligible)break;}catch{}await delay(200);}assert(s?.ready&&s.eligible);
 const selected=process.env.HALLUMINA_EVENT_ID??(population>1?undefined:identities.find(r=>r.archetype==='skiller')?.id);
 assert((await control(selected?'activate':'target',selected??population)).ok);
 const activeSince=new Map(),autosaves=new Map();let assignment,baseline,fullAt,last=-20,success=false,unresolvedSince;
 const until=Date.now()+(mode==='mixed'?1200000:300000);
 while(Date.now()<until){
  s=await control('status');assert.equal(s.metrics.controllerErrors,0);assert.equal(s.metrics.failedSaves,0);if(s.unresolvedSessions){unresolvedSince??=Date.now();assert(Date.now()-unresolvedSince<90000,'Native ownership acknowledgement remained unresolved for 90 seconds');}else unresolvedSince=undefined;
  for(const v of s.sessions)if(v.active&&!activeSince.has(v.id))activeSince.set(v.id,Date.now());
  if(s.tick>=last+50){last=s.tick;evidence.samples.push(summarize(s));persist();console.log(JSON.stringify({tick:s.tick,active:s.active,events:s.sessions.map(v=>({character:ordinal.get(v.id),kind:v.randomEvent?.kind,state:v.randomEvent?.state,reason:v.randomEvent?.reason,metrics:v.randomEvent?.metrics}))}));}
  if(mode==='mixed'&&s.active===25){
   const current=Object.fromEntries(s.sessions.map(v=>[v.id,v.activity?.activity??'wander']));
   if(!assignment){assignment=current;fullAt=Date.now();baseline=new Map(s.sessions.filter(v=>v.activity).map(v=>[v.id,v.activity.activity==='combat'?v.activity.metrics.xpTenthsEarned.hitpoints??0:v.activity.metrics.xpTenthsEarned]));for(const a of ['woodcutting','fishing','mining','combat'])assert.equal(Object.values(current).filter(v=>v===a).length,3);assert.equal(Object.values(current).filter(v=>v==='wander').length,13);evidence.fullPopulationAtTick=s.tick;}
   else assert.deepEqual(current,assignment,'Assigned activity changed after native event');
  }
  if(mode==='wander100'&&s.active===100&&!fullAt){assert(s.sessions.every(v=>!v.activity),'Wander regression must have no training controllers');fullAt=Date.now();baseline=s.metrics.completedMoves;evidence.fullPopulationAtTick=s.tick;}
  if(mode==='mixed'&&s.tick>=1500){
   const sql=new DatabaseSync(path.join(runtime,'engine/db.sqlite'),{readOnly:true});sql.exec('PRAGMA busy_timeout=5000');
   try{for(const v of s.sessions.filter(v=>v.active)){
    const row=identities.find(r=>r.id===v.id),file=path.join(runtime,'engine',row.save_ref),mtime=fs.statSync(file).mtimeMs;
    if(mtime>before.get(v.id).mtime&&!autosaves.has(v.id)){
     const owner=sql.prepare('SELECT logged_in FROM account_login WHERE account_id=?').get(row.account_id)?.logged_in;assert(owner>0,'Autosave must retain authenticated ownership');
     autosaves.set(v.id,{character:ordinal.get(v.id),tick:s.tick,ownerHeld:true,saveChanged:createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==before.get(v.id).hash});
    }
   }}finally{sql.close();}
  }
  const training=s.sessions.filter(v=>v.activity);
  if(mode==='hold')success=s.active===1&&s.sessions[0].randomEvent?.items.some(c=>c.item==='macro_cube'&&c.count>=7);
  else if(mode==='wander100')success=s.active===100&&Boolean(fullAt)&&Date.now()-fullAt>=90000&&s.metrics.completedMoves>baseline;
  else if(mode==='unsupported')success=s.active===1&&s.sessions[0].randomEvent?.state==='MANUAL_INTERVENTION_REQUIRED'&&s.sessions[0].randomEvent?.reason==='UNSUPPORTED_EVENT_DESTINATION'&&Boolean(s.sessions[0].activity);
  else if(mode==='penalty')success=s.active===1&&s.sessions[0].randomEvent?.metrics.failed>0&&s.sessions[0].randomEvent?.metrics.teleports>0&&s.sessions[0].randomEvent?.reason==='UNSUPPORTED_EVENT_DESTINATION';
  else if(mode==='restart'||mode==='quick')success=s.active===1&&s.sessions[0].randomEvent?.metrics.boxesSolved>=7&&s.sessions[0].randomEvent?.metrics.resumptions>=1&&s.sessions[0].activity?.metrics.xpTenthsEarned>0;
  else success=Boolean(assignment&&s.active===25&&training.length===12&&training.every(v=>v.randomEvent.metrics.resumptions>=1&&(v.activity.activity==='combat'?(v.activity.metrics.xpTenthsEarned.hitpoints??0):v.activity.metrics.xpTenthsEarned)>baseline.get(v.id))&&training.filter(v=>v.activity.activity==='woodcutting').every(v=>v.randomEvent.metrics.boxesSolved>=7)&&Date.now()-fullAt>=900000&&[...activeSince].some(([id,at])=>Date.now()-at>=900000&&autosaves.has(id)));
  if(success){evidence.completed=summarize(s);evidence.autosaves=[...autosaves.values()];evidence.fullPopulationDurationMs=fullAt?Date.now()-fullAt:undefined;evidence.drain=await drain();const sql=new DatabaseSync(path.join(runtime,'engine/db.sqlite'),{readOnly:true});try{evidence.unreleasedOwners=sql.prepare('SELECT count(*) n FROM account_login WHERE logged_in<>0').get().n;assert.equal(evidence.unreleasedOwners,0);}finally{sql.close();}evidence.result='PASS';persist();console.log('PASS: '+output);process.exit(0);}
  await delay(200);
 }
 throw new Error('Authenticated event '+mode+' acceptance timeout');
}catch(error){evidence.result='FAIL';evidence.error=error.message;try{evidence.drain=await drain();}catch(e){evidence.drainError=e.message;}persist();throw error;}
