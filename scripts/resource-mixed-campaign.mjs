// Supervise the existing mixed harness on a stopped, marked disposable world.
// Provisioning remains the ordinary CLI's job; native saves are only read here.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {root,manifest} from './verify-upstreams.mjs';
import {runtimeInfo,assertStopped} from './runtime-lib.mjs';
const info=runtimeInfo(),{runtime,engine}=info;
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
await assertStopped(info.config);
const directory=runtime+'-campaign';fs.mkdirSync(directory,{mode:0o700});
const output=path.join(directory,'result.json');
const evidence={result:'RUNNING',started:new Date().toISOString(),pins:manifest.upstreams,requiredHoldMs:900000};
const persist=()=>fs.writeFileSync(output,JSON.stringify(evidence,null,2)+'\n',{mode:0o600});
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function sources(){
 const files=spawnSync('git',['ls-files','hallumina','scripts'],{cwd:root,encoding:'utf8'});assert.equal(files.status,0);
 const repo=Object.fromEntries(files.stdout.trim().split('\n').map(file=>[file,hash(path.join(root,file))]));
 const staged=Object.fromEntries(fs.readdirSync(path.join(engine,'src/hallumina')).filter(f=>/\.(ts|json)$/.test(f)).map(f=>[f,hash(path.join(engine,'src/hallumina',f))]));
 return {repository:repo,staged};
}
function saves(){const r=spawnSync(process.execPath,['--import','tsx',path.join(root,'scripts/fixtures/resource-population-saves.mjs')],{cwd:engine,encoding:'utf8',timeout:30000});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);}
function metadata(){return JSON.parse(fs.readFileSync(path.join(runtime,'resource-test-identities.json'))).map((id,i)=>{const goalFile=path.join(runtime,'playerbots/resource-goals',id+'.json'),record=fs.existsSync(goalFile)?JSON.parse(fs.readFileSync(goalFile)):null;return {character:i+1,assignment:JSON.parse(fs.readFileSync(path.join(runtime,'playerbots/activity-assignments',id+'.json'))),goals:record?{enabled:record.enabled,reservations:record.reservations,goals:record.goals.map(({state,...goal})=>goal)}:null};});}
function totals(save){const counts={};for(const items of Object.values(save.inventories))for(const {item,count} of items)counts[item]=(counts[item]??0)+count;return counts;}
function summary(values){if(!values.length)return null;const a=[...values].sort((a,b)=>a-b);return {count:a.length,mean:a.reduce((a,b)=>a+b,0)/a.length,p95:a[Math.ceil(a.length*.95)-1],p99:a[Math.ceil(a.length*.99)-1],max:a.at(-1)};}
let server,closed;
try{
 evidence.commit=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).stdout.trim();
 evidence.sources=sources();evidence.metadata=metadata();evidence.initialSaves=saves();assert.equal(evidence.initialSaves.length,25);persist();
 const fd=fs.openSync(path.join(directory,'server.log'),'wx',0o600);
 server=spawn(process.execPath,[path.join(root,'scripts/combat-fixture-start.mjs'),'resources'],{cwd:root,env:{...process.env,HALLUMINA_RESOURCE_MONITOR:'1',HALLUMINA_RESOURCE_EXPECT_POPULATION:'25',HALLUMINA_RESOURCE_OBSERVE_EXPIRY:'1',HALLUMINA_RESOURCE_EVENT:'none'},stdio:['ignore',fd,fd]});fs.closeSync(fd);
 closed=new Promise(resolve=>server.once('close',resolve));
 const observerFd=fs.openSync(path.join(directory,'observer.log'),'wx',0o600);
 const observer=spawn(process.execPath,[path.join(root,'scripts/resource-acquisition-acceptance.mjs'),'mixed'],{cwd:root,env:{...process.env,HALLUMINA_RESOURCE_MIXED_HOLD_MS:'900000'},stdio:['ignore',observerFd,observerFd]});fs.closeSync(observerFd);
 const observerCode=await new Promise(resolve=>observer.once('close',resolve));
 const candidates=fs.readdirSync(path.dirname(runtime)).filter(f=>f.startsWith(path.basename(runtime)+'-resource-mixed-')&&f.endsWith('.json')).sort();assert(candidates.length);
 evidence.campaign=JSON.parse(fs.readFileSync(path.join(path.dirname(runtime),candidates.at(-1))));persist();
 assert.equal(observerCode,0,evidence.campaign.error??'Mixed observer failed');assert.equal(evidence.campaign.result,'PASS');
 assert.equal(evidence.campaign.drain.metrics.completedLogouts,25);assert.equal(evidence.campaign.drain.unresolvedSessions,0);
 assert.equal(evidence.campaign.drain.metrics.failedSaves,0);assert.equal(evidence.campaign.drain.metrics.controllerErrors,0);
 assert(evidence.campaign.fullPopulationDurationMs>=900000);
}catch(error){evidence.result='FAIL';evidence.error=error.message;process.exitCode=1;}
finally{
 if(server){
  server.kill('SIGTERM');let timer;
  try{await Promise.race([closed,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Graceful shutdown timeout')),90000);})]);assert.equal(server.exitCode,0);assert(fs.readFileSync(path.join(directory,'server.log'),'utf8').includes('Server shutdown complete'));assert(!/Invalid save file|Incorrect save checksum|Player script error|Uncaught exception|Unhandled Rejection/.test(fs.readFileSync(path.join(directory,'server.log'),'utf8')));evidence.cleanServerExit=true;}
  catch(error){evidence.result='FAIL';evidence.shutdownError=error.message;process.exitCode=1;}finally{clearTimeout(timer);}
 }
 try{
  await assertStopped(info.config);evidence.finalSaves=saves();
  const sql=new DatabaseSync(path.join(engine,'db.sqlite'),{readOnly:true});try{evidence.unreleasedOwners=sql.prepare('SELECT count(*) n FROM account_login WHERE logged_in<>0').get().n;assert.equal(evidence.unreleasedOwners,0);}finally{sql.close();}
  assert.deepEqual(sources(),evidence.sources,'Source changed during campaign');evidence.sourceUnchanged=true;
  assert.deepEqual(metadata(),evidence.metadata,'Resource goal definitions or immutable assignments changed');evidence.goalsAndAssignmentsPreserved=true;
  if(evidence.campaign?.result==='PASS'&&evidence.cleanServerExit&&evidence.result!=='FAIL'){
   evidence.integrity=[];
   for(const after of evidence.finalSaves){
    const before=evidence.initialSaves.find(v=>v.character===after.character),session=evidence.campaign.completed.sessions.find(v=>v.character===after.character),activity=session.activity;
    const delta=totals(after),initial=totals(before);for(const [item,count] of Object.entries(initial))delta[item]=(delta[item]??0)-count;
    const expected={...(activity?.metrics.itemsCollected??{})};if(activity?.activity==='woodcutting'){const logs=['logs','oak_logs','willow_logs'];assert.equal(logs.reduce((n,item)=>n+(delta[item]??0),0),activity.metrics.logsCollected,'Native log conservation');for(const item of logs)expected[item]=delta[item]??0;}
    if(activity?.metrics.foodConsumed){assert.equal(Object.keys(initial).filter(k=>['shrimp','trout','salmon','lobster','swordfish','tuna'].includes(k)).length,1,'Food conservation needs unambiguous native supply');const food=Object.keys(initial).find(k=>['shrimp','trout','salmon','lobster','swordfish','tuna'].includes(k));expected[food]=(expected[food]??0)-activity.metrics.foodConsumed;}
    if(activity?.metrics.bonesBuried)expected.bones=(expected.bones??0)-activity.metrics.bonesBuried;
    for(const event of session.randomEvent?.history??[])for(const {item,count} of event.items??[])expected[item]=(expected[item]??0)+count;
    if(session.randomEvent?.kind)for(const {item,count} of session.randomEvent.items??[])expected[item]=(expected[item]??0)+count;
    for(const item of new Set([...Object.keys(delta),...Object.keys(expected)]))assert.equal(delta[item]??0,expected[item]??0,`Unexplained item mutation for character ${after.character}: ${item}`);
    assert.deepEqual(after.inventories.equipment,before.inventories.equipment,'Unexpected equipped-item change');
    const skill={woodcutting:8,fishing:10,mining:14}[activity?.activity];
    if(skill!==undefined){assert(after.xpTenths[skill]>before.xpTenths[skill]);assert((activity.activity==='woodcutting'?activity.metrics.logsDeposited:activity.metrics.itemsDeposited)>0);}
    const goals=activity?.resourceAcquisition?.goals;if(goals)for(const goal of goals){const own=after.inventories.inventory.filter(v=>v.item===goal.item).reduce((a,v)=>a+v.count,0)+after.inventories.bank.filter(v=>v.item===goal.item).reduce((a,v)=>a+v.count,0);assert.equal(goal.ownedQuantity,own);}
    evidence.integrity.push({character:after.character,activity:activity?.activity??'wander',nativeItemConservation:true,equipmentPreserved:true,xpGains:after.xpTenths.map((v,i)=>v-before.xpTenths[i])});
   }
   const campaign=evidence.campaign,ticks=new Map();
   for(const sample of [...campaign.samples,campaign.completed])sample.performance.tickWindow.values.forEach((ms,i,a)=>{const tick=sample.tick-a.length+i;if(tick>=campaign.fullPopulationStartTick)ticks.set(tick,ms);});
   evidence.performance={worldTickMs:summary([...ticks.values()]),tickIntervalMs:campaign.completed.performance.tickIntervalMs,overruns:campaign.completed.performance.overruns,cpuPercent:summary(campaign.samples.map(v=>v.performance.cpuPercent)),rssBytes:summary(campaign.samples.map(v=>v.performance.memory.rss)),heapUsedBytes:summary(campaign.samples.map(v=>v.performance.memory.heapUsed)),controllers:campaign.completed.metrics,planners:campaign.completed.sessions.filter(v=>v.activity?.resourceAcquisition).map(v=>({character:v.character,...v.activity.resourceAcquisition.metrics})),authentication:campaign.completed.performance.authentication,logout:campaign.drain.performance.logout,admissionMs:campaign.admissionMs,logoutDrainMs:campaign.logoutDrainMs,nativeBudgets:campaign.nativeObservation,index:campaign.completed.resourceKnowledge};
   evidence.result='PASS';
  }
 }catch(error){evidence.result='FAIL';evidence.validationError=error.message;process.exitCode=1;}
 evidence.finished=new Date().toISOString();persist();console.log(evidence.result+': '+output);
}
