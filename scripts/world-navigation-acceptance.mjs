// Single-supervisor authenticated acceptance with native save accounting.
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
const mode=process.argv[2]??'journey';assert(['journey','blocked','obstacle','acquire','mixed'].includes(mode));
const {runtime,engine,config}=runtimeInfo();await assertStopped(config);
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const lock=path.join(runtime,'navigation-campaign.lock'),lockFd=fs.openSync(lock,'wx',0o600);fs.writeFileSync(lockFd,JSON.stringify({pid:process.pid,mode,started:new Date().toISOString()}));fs.closeSync(lockFd);
const selected=JSON.parse(fs.readFileSync(path.join(runtime,'resource-test-identities.json'))),id=JSON.parse(fs.readFileSync(path.join(runtime,'navigation-test-identity.json'))),ordinal=selected.indexOf(id)+1;assert(ordinal>0);
const output=runtime+'-navigation-'+mode+'-'+Date.now(),resultFile=output+'.json';
const hashes=()=>Object.fromEntries(fs.readdirSync(path.join(engine,'src/hallumina')).sort().map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(engine,'src/hallumina',f))).digest('hex')]));
const evidence={result:'RUNNING',mode,started:new Date().toISOString(),pid:process.pid,sourceCommit:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),sources:hashes(),runs:[],samples:[]};
const persist=()=>fs.writeFileSync(resultFile,JSON.stringify(evidence)+'\n',{mode:0o600});persist();console.log(JSON.stringify({pid:process.pid,resultFile,source:evidence.sourceCommit}));
async function control(command,extra={}){return new Promise((resolve,reject)=>{const socket=net.createConnection(path.join(runtime,'playerbot-control.sock'));let data='';socket.setTimeout(7000,()=>socket.destroy(new Error('control_timeout')));socket.on('error',reject);socket.on('connect',()=>socket.write(JSON.stringify({command,...extra})+'\n'));socket.on('data',c=>data+=c);socket.on('end',()=>{try{resolve(JSON.parse(data));}catch(e){reject(e);}});});}
function saves(){const r=spawnSync(process.execPath,['--import','tsx',path.join(root,'scripts/fixtures/resource-population-saves.mjs')],{cwd:engine,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);}
const compact=s=>({tick:s.tick,active:s.active,unresolvedSessions:s.unresolvedSessions,metrics:s.metrics,performance:s.performance,navigation:s.navigation,sessions:s.sessions.map(v=>({character:selected.indexOf(v.id)+1,active:v.active,location:v.location,phase:v.phase,activity:v.activity??{activity:'wander'},event:v.randomEvent}))});
let server,serverExit,run,drained=false;
let stopRequested=false;for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{stopRequested=true;});
async function start(){
 run={serverLog:output+'-server-'+evidence.runs.length+'.log'};evidence.runs.push(run);const log=fs.openSync(run.serverLog,'wx',0o600);serverExit=undefined;
 server=spawn(process.execPath,[path.join(root,'scripts/combat-fixture-start.mjs'),'navigation'],{cwd:root,env:{...process.env,HALLUMINA_PLAYERBOT_POPULATION:'1',HALLUMINA_PLAYERBOT_PILOT:'0'},stdio:['ignore',log,log]});fs.closeSync(log);server.on('exit',code=>{serverExit=code;});run.pid=server.pid;persist();
 for(let n=0;n<400;n++){try{const s=await control('status');if(s.ready&&s.eligible){assert.equal(s.sessions.length,0);return;}}catch{}if(serverExit!==undefined)throw Error('server_exited_before_ready');await delay(200);}throw Error('native_readiness_timeout');
}
async function drain(){assert((await control('drain')).ok);for(let n=0;n<600;n++){const s=await control('status');if(!s.sessions.length&&!s.performance.nativeSaveQueue){assert.equal(s.unresolvedSessions,0);assert.equal(s.metrics.failedSaves,0);drained=true;run.drain=compact(s);return;}await delay(200);}throw Error('native_save_ack_timeout');}
async function stop(){if(server&&serverExit===undefined){server.kill('SIGTERM');for(let n=0;n<400&&serverExit===undefined;n++)await delay(200);}run.serverExit=serverExit;assert.equal(serverExit,0,'unclean_native_shutdown');run.native=JSON.parse(fs.readFileSync(path.join(runtime,'navigation-native-observation.json')));assert(fs.readFileSync(run.serverLog,'utf8').includes('Server shutdown complete'));}
function conservation(before,after,observation){
 for(const saved of after){const initial=before.find(v=>v.character===saved.character),receipt=observation.receipts[saved.character];const total=p=>{const counts={};for(const list of Object.values(p.inventories))for(const item of list)counts[item.item]=(counts[item.item]??0)+item.count;return counts;},old=total(initial),next=total(saved);
  for(const item of new Set([...Object.keys(old),...Object.keys(next),...Object.keys(receipt?.items??{})]))assert.equal((next[item]??0)-(old[item]??0),receipt?.items[item]??0,'unexplained_item_delta:'+saved.character+':'+item);
  saved.xpTenths.forEach((n,i)=>assert.equal(n-initial.xpTenths[i],receipt?.xpTenths[i]??0,'unexplained_xp_delta:'+saved.character+':'+i));assert.equal(receipt?.aborted??0,0,'native_script_abort');
 }
}
try{
 evidence.before=saves();await start();assert((await control(mode==='mixed'?'target':'activate',mode==='mixed'?{target:25}:{id})).ok);
 const goal=['journey','blocked','obstacle'].includes(mode)?JSON.parse(fs.readFileSync(path.join(runtime,'playerbots/navigation-goals',id+'.json'))):null;evidence.destination=goal?.destination;
 let last=-1,previous,paused=false,resumed=false,pauseTick,restarted=false,restartChecked=false,mixedAt;const positions=new Map(),recentPositions=new Map();
 const until=Date.now()+Number(process.env.HALLUMINA_NAVIGATION_TIMEOUT_MS??1500000);
 while(Date.now()<until){
  assert(!stopRequested,'acceptance_cancelled_safely');
  const status=await control('status'),s=compact(status),bot=s.sessions.find(v=>v.character===ordinal);assert.equal(status.metrics.controllerErrors,0);assert.equal(status.metrics.failedSaves,0);
  if(mode==='mixed'&&s.active===25&&mixedAt===undefined)mixedAt=Date.now();if(mixedAt!==undefined){assert.equal(s.active,25);assert.equal(s.sessions.length,25);assert.equal(s.unresolvedSessions,0);}
  for(const actor of s.sessions.filter(v=>v.active)){const position=`${actor.location.level}:${actor.location.x}:${actor.location.z}`;let seen=positions.get(actor.character);if(!seen){seen=new Set();positions.set(actor.character,seen);}seen.add(position);const recent=recentPositions.get(actor.character)??[];if(recent.at(-1)?.tick!==s.tick)recent.push({tick:s.tick,position});while(recent[0]?.tick<s.tick-100)recent.shift();recentPositions.set(actor.character,recent);}
  if(bot?.active){
   assert.notEqual(bot.event?.state,'MANUAL_INTERVENTION_REQUIRED',bot.event?.reason);const nav=bot.activity.navigation;
   if(mode==='blocked'){
    assert(nav,'expected_navigation_controller');assert.equal(nav.metrics.routeAttempts,0);assert.deepEqual(bot.location,evidence.before.find(v=>v.character===ordinal).location);if(nav.metrics.plans===0){assert.equal(nav.state,'ROUTE_REQUESTED');}else{assert.equal(nav.state,'ROUTE_BLOCKED');assert.equal(nav.reason,process.env.HALLUMINA_NAVIGATION_EXPECT_BLOCKED??'NO_SUPPORTED_PATH');assert.equal(nav.metrics.plans,1);if(pauseTick===undefined)pauseTick=s.tick;if(s.tick>=pauseTick+20){evidence.completed=s;break;}}
   }else if(mode==='obstacle'){
    assert(nav,'expected_navigation_controller');assert(nav.metrics.replans<=3);assert(nav.metrics.oscillations<=1);if(['ROUTE_BLOCKED','MANUAL_INTERVENTION_REQUIRED','ARRIVED'].includes(nav.state)){const native=JSON.parse(fs.readFileSync(path.join(runtime,'navigation-native-observation.json')));assert(native.dynamicObstacle?.nativeReceipt,'native_close_not_verified');assert(nav.metrics.replans>0,'dynamic_obstacle_did_not_replan');assert(nav.metrics.routeAttempts<100);if(pauseTick===undefined)pauseTick=s.tick;if(s.tick>=pauseTick+20){evidence.completed=s;break;}}
   }else if(mode==='journey'){
    assert(nav,'expected_navigation_controller');assert(!['ROUTE_BLOCKED','MANUAL_INTERVENTION_REQUIRED'].includes(nav.state),nav.reason??nav.state);
    if(previous&&s.tick!==previous.tick){const gap=s.tick-previous.tick,jump=bot.location.level!==previous.location.level||Math.max(Math.abs(bot.location.x-previous.location.x),Math.abs(bot.location.z-previous.location.z))>gap+1;if(jump)assert(nav.metrics.transitions>previous.transitions||nav.receipts.some(r=>!r.aborted&&/stairs|ladders|trapdoors/.test(r.source))||(bot.event?.metrics.teleports??0)>previous.teleports,'unexplained_relocation');}
    previous={tick:s.tick,location:bot.location,transitions:nav.metrics.transitions,teleports:bot.event?.metrics.teleports??0};
    if(!paused&&nav.metrics.routeAttempts>=2){assert((await control('activity-pause',{id})).ok);paused=true;pauseTick=s.tick;}
    else if(paused&&!resumed&&s.tick>=pauseTick+3){assert(bot.activity.paused);assert((await control('activity-resume',{id})).ok);resumed=true;}
    if(process.env.HALLUMINA_NAVIGATION_RESTART==='1'&&!restarted&&resumed&&nav.metrics.routeAttempts>=5&&!bot.event?.kind){
     await drain();run.after=saves();await stop();conservation(evidence.before,run.after,run.native);evidence.restart={saved:run.after.find(v=>v.character===ordinal),destination:goal.destination};persist();await start();assert((await control('activate',{id})).ok);restarted=true;previous=undefined;continue;
    }
    if(restarted&&!restartChecked){const native=JSON.parse(fs.readFileSync(path.join(runtime,'navigation-native-observation.json'))),entry=native.entries.find(v=>v.character===ordinal);assert(entry);assert.deepEqual(entry.location,evidence.restart.saved.location);assert.deepEqual(entry.xpTenths,evidence.restart.saved.xpTenths);assert.deepEqual(entry.inventories,evidence.restart.saved.inventories);assert.deepEqual(goal.destination,nav.destination);assert(nav.metrics.plans<=1,'stale_route_or_metrics_after_restart');evidence.restart.confirmed=true;restartChecked=true;}
    if(nav.state==='ARRIVED'){assert.deepEqual(bot.location,goal.destination);assert(resumed);if(process.env.HALLUMINA_NAVIGATION_RESTART==='1')assert(restartChecked);if(process.env.HALLUMINA_NAVIGATION_EVENT==='genie')assert(bot.event.metrics.resumptions>0);evidence.completed=s;break;}
   }else if(mode==='acquire'){
    assert(bot.activity.resourceAcquisition,'expected_resource_controller');assert(!['NATIVE_DEATH','BANK_UNREACHABLE','BANK_REJECTED','INVENTORY_CHANGED','NATIVE_SCRIPT_ERROR','UNSUPPORTED_LOCATION','NO_SUPPORTED_PATH','TARGET_NOT_REACHABLE'].includes(bot.activity.reason),bot.activity.reason);
    if(bot.activity.metrics.kills>0&&bot.activity.metrics.itemsDeposited>0&&bot.activity.resourceAcquisition.goals.every(g=>g.state==='complete')){evidence.completed=s;break;}
   }else if(mixedAt!==undefined&&Date.now()-mixedAt>=Number(process.env.HALLUMINA_NAVIGATION_MIXED_HOLD_MS??900000)){
    const counts={};for(const actor of s.sessions)counts[actor.activity.activity]=(counts[actor.activity.activity]??0)+1;assert.deepEqual(counts,{combat:3,woodcutting:3,fishing:3,mining:3,wander:13});
    for(const actor of s.sessions){const a=actor.activity;if(a.activity==='combat'){assert(a.metrics.kills>0);assert(a.metrics.itemsDeposited>0);assert(a.resourceAcquisition.goals.every(g=>g.state==='complete'));}else if(a.activity==='woodcutting'){assert(a.metrics.xpTenthsEarned>0);assert(a.metrics.logsDeposited>0);}else if(['fishing','mining'].includes(a.activity)){assert(a.metrics.xpTenthsEarned>0);assert(a.metrics.itemsDeposited>0);}else assert(positions.get(actor.character).size>1);}
    for(const actor of s.sessions.filter(v=>v.activity.activity==='wander'))assert(new Set(recentPositions.get(actor.character).map(v=>v.position)).size>1,'wander_stalled_in_last_100_ticks');
    const native=JSON.parse(fs.readFileSync(path.join(runtime,'navigation-native-observation.json')));assert.equal(new Set(native.autosaves.filter(v=>v.verifiedTick!==null).map(v=>v.character)).size,25,'all_native_autosaves_required');assert(native.journeys.some(v=>v.metrics.routeAttempts>0),'new_navigation_not_exercised');
    evidence.completed=s;evidence.fullPopulationMs=Date.now()-mixedAt;break;
   }
  }
  if(status.tick>=last+10){last=status.tick;assert(evidence.samples.length<2048);evidence.samples.push(s);persist();const nav=bot?.activity?.navigation;console.log(JSON.stringify({tick:status.tick,active:status.active,location:bot?.location,state:bot?.activity?.state,reason:bot?.activity?.reason,navigation:nav?{state:nav.state,reason:nav.reason,leg:nav.leg,legs:nav.legs}:null}));}
  await delay(200);
 }
 assert(evidence.completed,'acceptance_timeout');await drain();run.after=saves();await stop();conservation(evidence.runs.length>1?evidence.runs.at(-2).after:evidence.before,run.after,run.native);evidence.after=run.after;assert.deepEqual(hashes(),evidence.sources);
 const db=new DatabaseSync(path.join(engine,'db.sqlite'),{readOnly:true});try{evidence.unreleasedOwners=db.prepare('SELECT count(*) n FROM account_login WHERE logged_in<>0').get().n;assert.equal(evidence.unreleasedOwners,0);}finally{db.close();}evidence.result='PASS';
}catch(error){evidence.result='FAIL';evidence.error=error.stack;try{if(server&&serverExit===undefined){await drain();run.after=saves();await stop();}}catch(e){evidence.drainError=e.stack;}}
finally{if(server&&serverExit===undefined){try{await stop();}catch(e){evidence.shutdownError=e.stack;}}evidence.finished=new Date().toISOString();persist();if(!server||serverExit!==undefined)fs.unlinkSync(lock);console.log(JSON.stringify({result:evidence.result,resultFile,drained}));}
if(evidence.result!=='PASS')process.exitCode=1;
