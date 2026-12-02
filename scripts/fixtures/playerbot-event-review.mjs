// Focused PR10 review fixtures. Native world/actions, captured login/save
// transport, no on-disk character changes and no authenticated-gameplay claim.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
assert.equal(process.env.HALLUMINA_PLAYERBOT_POPULATION,'1');
const mode=process.env.HALLUMINA_REVIEW_CASE??'retry';
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World'),{default:Font}=await at('cache/config/FontType');
const {default:runtime}=await at('hallumina/PlayerbotRuntime'),{validateActivities}=await at('hallumina/ActivityConfig');
const {default:Scripts}=await at('engine/script/ScriptProvider'),{default:Runner}=await at('engine/script/ScriptRunner');
const {default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType');
const {default:Random}=await at('util/JavaRandom');
const {default:Packet}=await at('io/Packet'),{PlayerLoading}=await at('engine/entity/PlayerLoading');
const {CoordGrid}=await at('engine/CoordGrid'),{findPath}=await at('engine/GameMap');
const {default:MoveClick}=await at('network/game/client/model/MoveClick');
const {default:MoveClickHandler}=await at('network/game/client/handler/MoveClickHandler');
const {eventContinue}=await at('hallumina/RandomEventInteractions');
const {playerVar}=await at('hallumina/CombatTargets');
const {permittedTravel}=await at('hallumina/Travel');
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});
const bot=db.prepare('SELECT id,username,save_ref FROM playerbot ORDER BY id LIMIT 1').get();db.close();assert(bot);
const original=fs.readFileSync(bot.save_ref),traffic=[];
Font.load('data/pack');World.reload();World.gameMap.init();World.loginThread.postMessage=m=>traffic.push(m);
runtime.assignments={read:()=>({activity:'woodcutting',region:'lumbridge'}),remember:()=>{}};
runtime.world=World;runtime.ready=true;runtime.inventory=[bot];runtime.target=1;
runtime.activities=validateActivities({enabled:true,woodcutting:{enabled:true,maxActive:1}});
runtime.control({command:'activate',id:bot.id});const session=runtime.sessions.get(bot.id);
runtime.onMessage(World,{type:'headless_login',token:session.token,username:bot.username,reply:0,save:original,staffmodlevel:0,members:true});
World.processLogins();const p=session.player;assert(p?.isActive);
const cube=Obj.getId('macro_cube'),controller=session.controller;
function tick(decisions=true){World.currentTick++;p.resetEntity(false);World.processWorld();World.processNpcEventQueue();World.processNpcs();if(decisions)runtime.tick(World);World.processPlayers();World.processZones();World.processInfo();runtime.nativeScene(World);World.processCleanup();}
function native(name,args=[]){const script=Scripts.getByName(name);assert(script,name);Random.setSeed(289);p.executeScript(Runner.init(script,p,null,args),true);}
function items(){return [Inv.INV,Inv.WORN,Inv.getId('bank')].map(id=>[id,p.getInventory(id)?.items.map(i=>i?{id:i.id,count:i.count}:null)??[]]);}
function data(){return {items:items(),xp:Array.from(p.stats),levels:Array.from(p.levels)};}
function baseline(){return JSON.stringify([...session.events.baseline]);}
function retry(){assert(runtime.control({command:'event-retry',id:bot.id}).ok);}
function walk(destination){
 const route=Array.from(findPath(p.level,p.x,p.z,destination.x,destination.z),n=>CoordGrid.unpackCoord(n));
 assert(route.length);assert.deepEqual([route.at(-1).x,route.at(-1).z],[destination.x,destination.z]);
 assert(new MoveClickHandler().handle(new MoveClick(route,0,false),p),'Ordinary native human movement handler refused');
 for(let i=0;i<140&&(p.x!==destination.x||p.z!==destination.z);i++)tick(false);
 assert.deepEqual([p.x,p.z],[destination.x,destination.z]);
}
function unsupported(){
 const returnTo={x:p.x,z:p.z};
 // A fixed, bounded boundary search is fixture setup, not a new bot route.
 const out=Array.from({length:14},(_,i)=>({x:3220+i,z:3277})).find(t=>{
  const route=Array.from(findPath(p.level,p.x,p.z,t.x,t.z),n=>CoordGrid.unpackCoord(n));
  const back=Array.from(findPath(0,t.x,t.z,t.x,t.z-1),n=>CoordGrid.unpackCoord(n));
  return route.at(-1)?.x===t.x&&route.at(-1)?.z===t.z&&back.at(-1)?.x===t.x&&back.at(-1)?.z===t.z-1;
 });assert(out&&!permittedTravel({...out,level:0}));
 walk(out);tick();assert.equal(session.events.reason,'UNSUPPORTED_EVENT_DESTINATION');
 return returnTo;
}
for(let i=0;i<12;i++)tick(false);
const before=data(),initialBaseline=baseline();let assertions={};
if(['retry','mutation','pause','budget'].includes(mode)){
 const supported=unsupported(),waiting=data(),receipts=JSON.stringify(session.events.receipts);
 retry();for(let i=0;i<4;i++)tick();
 assert.equal(session.events.reason,'UNSUPPORTED_EVENT_DESTINATION');
 assert.equal(session.events.metrics.resumptions,0);assert.equal(baseline(),initialBaseline);
 assert.deepEqual(data(),waiting);assert.equal(JSON.stringify(session.events.receipts),receipts);
 if(mode==='mutation')p.invAdd(Inv.INV,Obj.getId('coins'),1); // explicit synthetic negative only
 if(mode==='pause')assert(runtime.control({command:'activity-pause',id:bot.id}).ok);
 walk(supported);retry();
 if(mode==='budget'){
  const discover=session.events.discover;session.events.discover=()=>false;
  for(let i=0;i<8;i++)tick();assert.equal(session.events.metrics.resumptions,0);assert.equal(baseline(),initialBaseline);
  session.events.discover=discover;
 }
 for(let i=0;i<4;i++)tick();
 if(mode==='mutation'){
  assert.equal(session.events.reason,'UNEXPLAINED_EVENT_INVENTORY_CHANGE');assert.equal(session.events.metrics.resumptions,0);
  assert.equal(baseline(),initialBaseline);retry();for(let i=0;i<3;i++)tick();assert.equal(session.events.reason,'UNEXPLAINED_EVENT_INVENTORY_CHANGE');
  assertions={syntheticNegative:true,mutationStillPresent:true,baselinePreserved:true,resumptionDenied:true};
 }else if(mode==='pause'){
  assert(controller.paused);assert.equal(session.events.metrics.resumptions,0);assert.equal(session.events.reason,null);
  assert(runtime.control({command:'activity-resume',id:bot.id}).ok);assert(!controller.paused);
  assertions={stillUnsupportedWait:true,recoveredWhilePausePreserved:true,ordinaryResumeStillWorks:true};
 }else{
  assert.equal(session.events.reason,null);assert.equal(session.events.metrics.resumptions,1);
  assert.deepEqual(data(),before);assert.equal(session.controller,controller);assert.equal(controller.activity,'woodcutting');
  const xp=p.stats[8];for(let i=0;i<1000&&p.stats[8]===xp;i++)tick();assert(p.stats[8]>xp);
  assertions={stillUnsupportedWait:true,nativeHumanMovement:true,inventoryEquipmentXpBankPreserved:true,originalActivityResumed:true,newNativeWoodcuttingXp:true};
 }
}else if(mode==='maze'){
 native('[proc,macro_event_general_spawn]',[8]);for(let i=0;i<12;i++)tick();
 assert.equal(session.events.snapshot(World.currentTick).kind,'maze');const position=[p.x,p.z,p.level],inventory=items();
 for(let i=0;i<4;i++){retry();for(let n=0;n<3;n++)tick();assert.equal(session.events.reason,'UNSUPPORTED_NATIVE_EVENT_MAZE');}
 assert.deepEqual([p.x,p.z,p.level],position);assert.deepEqual(items(),inventory);assert.equal(session.events.metrics.resumptions,0);assert.equal(session.events.metrics.solved,0);
 assertions={mazeStillUnresolved:true,noReturnOrReward:true,retries:4};
}else if(['delivery','seven','box_retry','pending_retry','receipt'].includes(mode)){
 assert.equal(p.invTotal(Inv.INV,cube),0);native('[proc,macro_event_general_spawn]',[6]);
 assert.equal(p.invTotal(Inv.INV,cube),0);assert.equal(playerVar(p,'macro_event'),6);
 let observed=false,replicated=false,retried=false,receiptChecked=false,zeroBoxTicks=0;
 for(let i=0;i<1200;i++){
  if(mode==='seven'&&observed&&!replicated&&!p.activeScript&&!p.delayed&&!p.protect){for(let n=1;n<7;n++)native('[timer,macro_cube_add]');assert.equal(p.invTotal(Inv.INV,cube),7);replicated=true;}
  tick();const count=p.invTotal(Inv.INV,cube);
  if(mode==='pending_retry'&&!retried&&count===0){assert(p.activeScript||p.delayed||p.protect);retry();retried=true;}
  if(!observed&&count===0){zeroBoxTicks++;assert.equal(session.events.metrics.solved,0);assert.equal(session.events.metrics.resumptions,0);}
  if(count>0)observed=true;
  if(mode==='box_retry'&&count>0&&!retried&&!p.activeScript&&!p.delayed&&!p.protect){
   const inventory=items(),receipts=JSON.stringify(session.events.receipts),base=baseline();retry();tick();
   assert.deepEqual(items(),inventory);assert.equal(session.events.metrics.solved,0);assert.equal(session.events.metrics.resumptions,0);
   assert.equal(JSON.stringify(session.events.receipts),receipts);assert.equal(baseline(),base);retried=true;
  }
  if(mode==='receipt'&&!receiptChecked&&session.events.metrics.boxesSolved===1&&session.events.metrics.resumptions===0){
   const receipts=JSON.stringify(session.events.receipts),base=baseline(),earned=data(),supported=unsupported();
   assert(session.events.receipts.some(c=>c.count>0));retry();tick();assert.equal(session.events.reason,'UNSUPPORTED_EVENT_DESTINATION');
   assert.equal(JSON.stringify(session.events.receipts),receipts);assert.equal(baseline(),base);
   walk(supported);retry();for(let n=0;n<4;n++)tick();assert.equal(session.events.reason,null);assert.deepEqual(data(),earned);receiptChecked=true;
  }
  if(session.events.metrics.resumptions>0){assert(observed);assert.equal(count,0);break;}
 }
 assert(observed&&zeroBoxTicks>0);assert.equal(session.events.metrics.resumptions,1);
 assert.equal(session.events.metrics.boxesSolved,mode==='seven'?7:1);
 if(mode==='seven')assert(replicated);
 if(mode==='box_retry'||mode==='pending_retry')assert(retried);if(mode==='receipt')assert(receiptChecked);
 assertions={ordinaryNativeDelivery:true,pendingZeroBoxTicks:zeroBoxTicks,noPrematureCompletion:true,visibleSolver:true,verifiedRemovals:session.events.metrics.boxesSolved,...(mode==='box_retry'?{retryRetainedUnresolvedBox:true}:{}),...(mode==='pending_retry'?{retryDuringProtectedDelivery:true}:{}),...(receiptChecked?{nativeRewardReceiptsSurvivedRetry:true,baselinePreservedUntilReconciliation:true}:{})};
}else throw new Error('Unknown review case '+mode);
const save=Buffer.from(p.save());assert(PlayerLoading.verify(new Packet(save)));
const loaded=PlayerLoading.load(bot.username,new Packet(save),null);assert(Buffer.from(loaded.save()).equals(save));
assert(fs.readFileSync(bot.save_ref).equals(original));assert.equal(runtime.metrics.controllerErrors,0);
console.log('HALLUMINA_EVENT_REVIEW='+JSON.stringify({case:mode,result:'PASS',transport:'captured',assertions,sources:Object.fromEntries(['RandomEvents.ts','RandomEventDetector.ts','RandomEventInteractions.ts'].map(f=>[f,createHash('sha256').update(fs.readFileSync('src/hallumina/'+f)).digest('hex')])),event:session.events.snapshot(World.currentTick),nativeSaveRoundTrip:true,originalSaveUnchanged:true}));process.exit(0);
