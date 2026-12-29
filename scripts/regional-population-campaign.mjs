// Authenticated real-time observer. Only marked disposable runtimes; no gameplay
// state writes. Before/after evidence uses exact native save round trips.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {spawn,spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {runtimeInfo,assertStopped,lock,externalPath} from './runtime-lib.mjs';
import {assertAncestry} from '../hallumina/playerbots/paths.mjs';
import {root} from './verify-upstreams.mjs';
import {CampaignObservations} from './endurance-observations.mjs';
import {overlaySources,verifyPlayerbotOverlay} from '../hallumina/playerbot-overlay.mjs';
const {runtime,engine,config}=runtimeInfo();await assertStopped(config);
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-disposable.json'))),{schemaVersion:1});
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const count=Number(process.env.HALLUMINA_TEST_COUNT??25),seconds=Number(process.env.HALLUMINA_TEST_SECONDS??180);
assert(Number.isSafeInteger(count)&&count>0&&count<=100&&seconds>=10&&seconds<=14400);
const controlTimeoutMs=Number(process.env.HALLUMINA_TEST_CONTROL_TIMEOUT_MS??7000);assert(Number.isSafeInteger(controlTimeoutMs)&&controlTimeoutMs>=7000&&controlTimeoutMs<=30000);
const directory=externalPath(process.env.HALLUMINA_EVIDENCE_DIR??runtime+'-evidence');assertAncestry(directory);fs.mkdirSync(directory,{recursive:true,mode:0o700});
const resultFile=path.join(directory,'campaign.json'),serverLog=path.join(directory,'server.log');
assert(!fs.existsSync(resultFile),'fresh_evidence_directory_required');
const db=new DatabaseSync(path.join(runtime,'playerbots/registry.sqlite'),{readOnly:true});
const ids=db.prepare("SELECT id FROM playerbot WHERE enabled=1 AND provisioning_state='ready' ORDER BY id LIMIT ?").all(count).map(v=>v.id);db.close();assert.equal(ids.length,count);
fs.writeFileSync(path.join(runtime,'resource-test-identities.json'),JSON.stringify(ids),{mode:0o600});
const observations=new CampaignObservations(ids);
const profiling=process.env.HALLUMINA_TEST_PROFILE==='1';
if(profiling){const {instrument}=await import('./profile-regional-runtime.mjs');instrument(runtime);}
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const hashes=()=>({...Object.fromEntries(fs.readdirSync(path.join(engine,'src/hallumina')).sort().map(f=>[f,hash(path.join(engine,'src/hallumina',f))])),...Object.fromEntries(Object.keys(overlaySources).map(f=>['engine/'+f,hash(path.join(engine,f))]))});
const cgroup=()=>{try{return {cpuMax:fs.readFileSync('/sys/fs/cgroup/cpu.max','utf8').trim(),cpu:Object.fromEntries(fs.readFileSync('/sys/fs/cgroup/cpu.stat','utf8').trim().split('\n').map(line=>{const [k,v]=line.split(' ');return [k,Number(v)];})),memory:Object.fromEntries(fs.readFileSync('/sys/fs/cgroup/memory.events','utf8').trim().split('\n').map(line=>{const [k,v]=line.split(' ');return [k,Number(v)];}))};}catch{return null;}};
const campaignStartedMonotonic=performance.now();
const evidence={cgroupStart:cgroup(),result:'RUNNING',started:new Date().toISOString(),count,requestedHoldSeconds:seconds,controlTimeoutMs,sourceCommit:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),sourceDirty:execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8'}).trim().length>0,sources:hashes(),samples:[]};
evidence.gameplay={xpRate:config.node.xpRate,members:config.node.members,planning:JSON.parse(fs.readFileSync(path.join(engine,'data/config/playerbot-planning.json'))),activities:JSON.parse(fs.readFileSync(path.join(engine,'data/config/playerbot-activities.json')))};
const persist=()=>fs.writeFileSync(resultFile,JSON.stringify(evidence,null,2)+'\n',{mode:0o600});
const saves=()=>{const r=spawnSync(process.execPath,['--import','tsx',path.join(root,'scripts/fixtures/resource-population-saves.mjs')],{cwd:engine,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);};
async function control(command,extra={}){return new Promise((resolve,reject)=>{const s=net.createConnection(path.join(runtime,'playerbot-control.sock'));let data='';s.setTimeout(controlTimeoutMs,()=>s.destroy(new Error('control_timeout')));s.on('error',reject);s.on('connect',()=>s.write(JSON.stringify({command,...extra})+'\n'));s.on('data',c=>data+=c);s.on('end',()=>{try{const v=JSON.parse(data);assert(v.ok,v.error);resolve(v);}catch(e){reject(e);}});});}
let server,exitCode,release;

async function drain(){await control('drain');for(let n=0;n<600;n++){const s=await control('status');if(!s.sessions.length&&!s.performance.nativeSaveQueue){assert.equal(s.unresolvedSessions,0);assert.equal(s.metrics.failedSaves,0);return s;}await delay(200);}throw Error('native_save_ack_timeout');}
try{
 verifyPlayerbotOverlay(runtime);
 evidence.before=saves();persist();const fd=fs.openSync(serverLog,'wx',0o600);if(profiling)release=lock(runtime);server=spawn(process.execPath,profiling?['--import',path.join(root,'hallumina/loopback.mjs'),'--import','tsx',path.join(root,'hallumina/gameplay-entry.mjs')]:[path.join(root,'scripts/runtime.mjs'),'start'],{cwd:profiling?engine:root,env:{...process.env,HALLUMINA_PROFILE_OUTPUT:path.join(directory,'bounded-profile.json'),HALLUMINA_PLAYERBOT_POPULATION:'1',HALLUMINA_PLAYERBOT_PILOT:'0'},stdio:['ignore',fd,fd]});fs.closeSync(fd);server.on('exit',code=>exitCode=code);
 let ready;for(let n=0;n<450;n++){try{ready=await control('status');if(ready.ready&&ready.eligible>=count)break;}catch{}assert.equal(exitCode,undefined,'early_server_exit');await delay(200);}assert(ready?.ready);await control('target',{target:count});
 let holdAt,holdMonotonic,nextSample=0;const deadline=performance.now()+seconds*1000+240000;
 while(performance.now()<deadline){const s=await control('status');assert.equal(exitCode,undefined,'server_exit');assert.equal(s.metrics.controllerErrors,0,'controller_error');assert.equal(s.metrics.failedSaves,0);
  const traces=performance.now()>=nextSample||holdMonotonic!==undefined&&performance.now()-holdMonotonic>=seconds*1000;
  observations.timeline(await control('observe',{after:observations.after,traces}));
  const measured=observations.sample(s,Date.now());evidence.observations=observations.result();
  if(s.active===count&&!holdAt){holdAt=Date.now();holdMonotonic=performance.now();evidence.holdStarted=new Date(holdAt).toISOString();evidence.initial=s;persist();}
  if(performance.now()>=nextSample){evidence.samples.push({...measured,cgroup:cgroup(),productivity:s.productivity,endurance:s.endurance,cooking:s.cooking,nativeTotals:s.nativeTotals,simulation:s.simulation,planning:s.planning,performance:s.performance});nextSample=performance.now()+30000;persist();console.log(JSON.stringify({tick:s.tick,active:s.active,productive:s.productivity.progressWithinWindow,intervention:measured.intervention,reasons:measured.reasons}));}
  if(holdAt&&performance.now()-holdMonotonic>=seconds*1000){evidence.observedHoldSeconds=(performance.now()-holdMonotonic)/1000;for(const session of s.sessions)session.character=observations.ids.get(session.id);
   evidence.final=s;break;}await delay(1000);
 }
 assert(evidence.final,'population_or_hold_timeout');evidence.observationFinished=new Date().toISOString();evidence.drain=await drain();evidence.after=saves();assert.deepEqual(hashes(),evidence.sources,'source_drift');verifyPlayerbotOverlay(runtime);
 evidence.xpTenthsGained=evidence.after.reduce((sum,p,i)=>sum+p.xpTenths.reduce((n,x,j)=>n+x-evidence.before[i].xpTenths[j],0),0);
 evidence.xpTenthsBySkill=evidence.after[0].xpTenths.map((_,skill)=>evidence.after.reduce((sum,p,i)=>sum+p.xpTenths[skill]-evidence.before[i].xpTenths[skill],0));
 evidence.nativeSaveIntegrity=evidence.after.every(v=>v.exactNativeRoundTrip);assert(evidence.nativeSaveIntegrity,'native_save_integrity_failed');const owners=new DatabaseSync(path.join(engine,'db.sqlite'),{readOnly:true});try{evidence.unreleasedOwners=owners.prepare('SELECT count(*) n FROM account_login WHERE logged_in<>0').get().n;assert.equal(evidence.unreleasedOwners,0);}finally{owners.close();}evidence.result='PASS';
 assert.equal(evidence.drain.performance.overruns,0,'native_tick_budget_overrun');
}catch(error){evidence.result='FAIL';evidence.error=error.stack;try{if(server&&exitCode===undefined&&!evidence.drain)evidence.drain=await drain();}catch(e){evidence.drainError=e.message;}}
finally{if(server&&exitCode===undefined){server.kill('SIGTERM');for(let n=0;n<450&&exitCode===undefined;n++)await delay(200);}release?.();evidence.serverExit=exitCode;evidence.finished=new Date().toISOString();evidence.wallClockSeconds=(performance.now()-campaignStartedMonotonic)/1000;evidence.utcElapsedSeconds=(Date.parse(evidence.finished)-Date.parse(evidence.started))/1000;evidence.cgroupEnd=cgroup();persist();console.log(JSON.stringify({result:evidence.result,resultFile,hold:evidence.observedHoldSeconds,xpTenthsGained:evidence.xpTenthsGained}));}
if(evidence.result!=='PASS'||evidence.serverExit!==0)process.exitCode=1;
