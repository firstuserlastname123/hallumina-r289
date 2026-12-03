// Single-owner authenticated journey supervisor for a marked disposable world.
// Native state is observed only; all input uses existing private controls.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {spawn,spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {DatabaseSync} from 'node:sqlite';
import {runtimeInfo,assertStopped} from './runtime-lib.mjs';
import {root} from './verify-upstreams.mjs';
const {runtime,engine,config}=runtimeInfo();await assertStopped(config);
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const lock=path.join(runtime,'navigation-campaign.lock'),fd=fs.openSync(lock,'wx',0o600);fs.writeFileSync(fd,JSON.stringify({pid:process.pid,started:new Date().toISOString()}));fs.closeSync(fd);
const output=runtime+'-navigation-'+Date.now(),resultFile=output+'.json',serverLog=output+'-server.log',id=JSON.parse(fs.readFileSync(path.join(runtime,'navigation-test-identity.json'))),goal=JSON.parse(fs.readFileSync(path.join(runtime,'playerbots/navigation-goals',id+'.json')));
const hashes=()=>Object.fromEntries(fs.readdirSync(path.join(engine,'src/hallumina')).sort().map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(engine,'src/hallumina',f))).digest('hex')]));
const evidence={result:'RUNNING',started:new Date().toISOString(),pid:process.pid,sourceCommit:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),sources:hashes(),destination:goal.destination,serverLog,samples:[]};
const persist=()=>fs.writeFileSync(resultFile,JSON.stringify(evidence,null,2)+'\n',{mode:0o600});persist();console.log(JSON.stringify({pid:process.pid,resultFile,serverLog,frozenSource:evidence.sourceCommit}));
async function control(command,extra={}){return new Promise((resolve,reject)=>{const socket=net.createConnection(path.join(runtime,'playerbot-control.sock'));let data='';socket.setTimeout(7000,()=>socket.destroy(new Error('control_timeout')));socket.on('error',reject);socket.on('connect',()=>socket.write(JSON.stringify({command,...extra})+'\n'));socket.on('data',c=>data+=c);socket.on('end',()=>{try{resolve(JSON.parse(data));}catch(e){reject(e);}});});}
function saves(){const r=spawnSync(process.execPath,['--import','tsx',path.join(root,'scripts/fixtures/resource-population-saves.mjs')],{cwd:engine,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);}
let server,exitCode,drained=false;
async function drain(){await control('drain');for(let n=0;n<600;n++){const s=await control('status');if(!s.sessions.length&&!s.performance.nativeSaveQueue){assert.equal(s.unresolvedSessions,0);assert.equal(s.metrics.failedSaves,0);drained=true;return {metrics:s.metrics,performance:s.performance,unresolvedSessions:s.unresolvedSessions};}await delay(200);}throw Error('native_save_ack_timeout');}
try{
 evidence.before=saves();const log=fs.openSync(serverLog,'wx',0o600);server=spawn(process.execPath,[path.join(root,'scripts/runtime.mjs'),'start'],{cwd:root,env:{...process.env,HALLUMINA_PLAYERBOT_POPULATION:'1',HALLUMINA_PLAYERBOT_PILOT:'0'},stdio:['ignore',log,log]});fs.closeSync(log);server.on('exit',code=>{exitCode=code;});evidence.serverPid=server.pid;persist();
 let ready=false;for(let n=0;n<300;n++){try{const s=await control('status');if(s.ready&&s.eligible){ready=true;break;}}catch{}if(exitCode!==undefined)throw Error('server_exited_before_ready');await delay(200);}assert(ready,'native_readiness_timeout');assert((await control('activate',{id})).ok);
 let previous,last=-1,paused=false,resumed=false,pauseTick;const until=Date.now()+600000;
 while(Date.now()<until){const s=await control('status'),bot=s.sessions.find(v=>v.id===id);assert.equal(s.metrics.controllerErrors,0);assert.equal(s.metrics.failedSaves,0);
  if(bot?.active){assert.notEqual(bot.randomEvent?.state,'MANUAL_INTERVENTION_REQUIRED',bot.randomEvent?.reason);const nav=bot.activity.navigation;assert(nav,'expected_navigation_controller');
   if(previous&&s.tick!==previous.tick){const gap=s.tick-previous.tick,jump=bot.location.level!==previous.location.level||Math.max(Math.abs(bot.location.x-previous.location.x),Math.abs(bot.location.z-previous.location.z))>gap+1;if(jump){assert(nav.metrics.transitions>previous.transitions||nav.receipts.some(r=>!r.aborted&&/stairs|ladders|trapdoors/.test(r.source)),'unexplained_relocation');}}
   previous={tick:s.tick,location:bot.location,transitions:nav.metrics.transitions};
   if(!paused&&nav.metrics.routeAttempts>=2){assert((await control('activity-pause',{id})).ok);paused=true;pauseTick=s.tick;}
   else if(paused&&!resumed&&s.tick>=pauseTick+3){assert(bot.activity.paused);assert((await control('activity-resume',{id})).ok);resumed=true;}
   if(s.tick>=last+5){last=s.tick;evidence.samples.push({tick:s.tick,location:bot.location,activity:bot.activity,event:bot.randomEvent,performance:s.performance});persist();console.log(JSON.stringify({tick:s.tick,location:bot.location,state:nav.state,reason:nav.reason,leg:nav.leg,legs:nav.legs}));}
   assert(!['ROUTE_BLOCKED','MANUAL_INTERVENTION_REQUIRED'].includes(nav.state),nav.reason??nav.state);
   if(nav.state==='ARRIVED'){assert.deepEqual(bot.location,goal.destination);assert(resumed);evidence.arrived={tick:s.tick,location:bot.location,navigation:nav};break;}
  }
  await delay(200);
 }
 assert(evidence.arrived,'journey_timeout');evidence.drain=await drain();evidence.after=saves();
 const before=evidence.before[0],after=evidence.after[0];assert.deepEqual(after.location,goal.destination);assert.deepEqual(after.inventories,before.inventories);assert.deepEqual(after.xpTenths,before.xpTenths);assert.deepEqual(hashes(),evidence.sources);
 const db=new DatabaseSync(path.join(engine,'db.sqlite'),{readOnly:true});try{evidence.unreleasedOwners=db.prepare('SELECT count(*) n FROM account_login WHERE logged_in<>0').get().n;assert.equal(evidence.unreleasedOwners,0);}finally{db.close();}evidence.result='PASS';
}catch(error){evidence.result='FAIL';evidence.error=error.stack;try{if(server&&exitCode===undefined)evidence.drain=await drain();}catch(e){evidence.drainError=e.message;}}
finally{
 if(server&&exitCode===undefined){server.kill('SIGTERM');for(let n=0;n<300&&exitCode===undefined;n++)await delay(200);}
 evidence.serverExit=exitCode;assert(exitCode===undefined||exitCode===0,'unclean_native_shutdown');evidence.finished=new Date().toISOString();persist();fs.unlinkSync(lock);console.log(JSON.stringify({result:evidence.result,resultFile,serverExit:exitCode,drained}));
}
if(evidence.result!=='PASS')process.exitCode=1;
