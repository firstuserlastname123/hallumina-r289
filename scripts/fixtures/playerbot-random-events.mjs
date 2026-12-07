// Disposable native outcomes with captured login/save transport; no authenticated
// or wall-clock endurance claim. Fixtures never write existing saves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
assert(process.env.HALLUMINA_PLAYERBOT_POPULATION==='1'||process.env.HALLUMINA_PLAYERBOT_PILOT==='1','Enable the controller explicitly for captured event fixtures');
const at=p=>import(pathToFileURL(`${process.cwd()}/src/${p}.ts`));
const {default:World}=await at('engine/World'),{default:Font}=await at('cache/config/FontType');
const {default:runtime}=await at('hallumina/PlayerbotRuntime'),{validateActivities}=await at('hallumina/ActivityConfig');
const {default:Scripts}=await at('engine/script/ScriptProvider'),{default:Runner}=await at('engine/script/ScriptRunner');
const {default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType');
const {default:Random}=await at('util/JavaRandom');
const {default:Var}=await at('cache/config/VarPlayerType'),{default:Packet}=await at('io/Packet'),{PlayerLoading}=await at('engine/entity/PlayerLoading');
const {eventItems,itemChanges,reconcileSignature}=await at('hallumina/RandomEventRecovery');
const {solveBox,eventContinue,eventButton}=await at('hallumina/RandomEventInteractions');
const requested=process.env.HALLUMINA_EVENT_SCENARIO??'box',scenario=requested.replace(/_worn$/,'');
const sources=()=>Object.fromEntries(['RandomEvents.ts','RandomEventDetector.ts','RandomEventInteractions.ts','RandomEventRecovery.ts','NativeScene.ts','PlayerbotRuntime.ts'].map(f=>[f,createHash('sha256').update(fs.readFileSync('src/hallumina/'+f)).digest('hex')]));
const skill=process.env.HALLUMINA_EVENT_ACTIVITY??(scenario==='genie_in_transit'?'fishing':['mining_gas','lost_pickaxe'].includes(scenario)?'mining':['whirlpool','big_fish'].includes(scenario)?'fishing':'woodcutting'),stat={woodcutting:8,mining:14,fishing:10,combat:0,wander:0}[skill];assert(stat!==undefined);
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});const bot=process.env.HALLUMINA_EVENT_ID?db.prepare('SELECT id,username,save_ref FROM playerbot WHERE id=?').get(process.env.HALLUMINA_EVENT_ID):db.prepare("SELECT id,username,save_ref FROM playerbot WHERE archetype='skiller' ORDER BY id LIMIT 1").get();db.close();assert(bot);
const original=fs.readFileSync(bot.save_ref),traffic=[];
Font.load('data/pack');World.reload();World.gameMap.init();World.loginThread.postMessage=m=>traffic.push(m);
// Captured fixture context selects the tested profession in memory. It never
// writes/reassigns the character's durable goal or changes its saved position.
runtime.assignments={read:()=>({activity:skill,region:'lumbridge'}),remember:()=>{},replace:()=>{}};runtime.world=World;runtime.ready=true;runtime.inventory=[{...bot,archetype:'skiller',...(process.env.HALLUMINA_EVENT_DIVERSE==='1'?{preferences:[skill]}:{})}];runtime.target=1;runtime.activities=validateActivities({enabled:true,...(skill==='wander'?{}:{[skill]:{enabled:true,maxActive:1}})});
runtime.control({command:'activate',id:bot.id});const s=runtime.sessions.get(bot.id);
runtime.onMessage(World,{type:'headless_login',token:s.token,username:bot.username,reply:0,save:original,staffmodlevel:0,members:true});World.processLogins();const p=s.player;assert(p?.isActive);
function tick(controller=true){World.currentTick++;p.resetEntity(false);World.processWorld();World.processNpcEventQueue();World.processNpcs();if(controller)runtime.tick(World);World.processPlayers();World.processZones();World.processInfo();runtime.nativeScene(World);World.processCleanup();}
function holdProtected(){
 const ticks=Number(process.env.HALLUMINA_EVENT_INACTIVE_TICKS??0);
 for(let i=0;i<ticks;i++)tick();
 if(ticks){
  assert.equal(runtime.productivityMetrics.recoveryAttempts,0);
  assert.equal(s.events.metrics.resumptions,0);
  assert.equal(s.controller.activity??'wander',skill);
  const raw=p.save(),restored=PlayerLoading.load(bot.username,new Packet(raw),null);
  assert(Buffer.from(restored.save()).equals(Buffer.from(raw)));
  assert(fs.readFileSync(bot.save_ref).equals(original));
 }
 return {ticks,event:s.events.snapshot(World.currentTick).reason,interventions:s.events.metrics.interventions};
}
function native(name,args=[],target=null){const script=Scripts.getByName(name);assert(script,name);Random.setSeed(289);p.executeScript(Runner.init(script,p,target,args),true);}
for(let i=0;i<12;i++)tick(false);
if(requested.endsWith('_worn')){
 assert(['lost_axe','lost_pickaxe'].includes(scenario));
 const {heldAction}=await at('hallumina/NativeActions'),id=Obj.getId(scenario==='lost_axe'?'bronze_axe':'bronze_pickaxe'),slot=p.getInventory(Inv.INV).items.findIndex(i=>i?.id===id);
 assert(heldAction(p,slot,id,2));for(let i=0;i<8;i++)tick(false);assert.equal(p.invTotal(Inv.WORN,id),1);
 // Accept only this explained native Wield as controlled fixture setup, before
 // the event baseline; no save or durable assignment is changed.
 s.controller.resume(World.currentTick,p);s.events.capture(p);
}
const savedBefore=eventItems(p);let xp=p.stats[stat];
if(['multiple','restart','box_with_genie','box_with_swarm'].includes(scenario)){
 native('[proc,give_strange_box]');for(let i=0;i<12;i++){tick(false);eventContinue(p);}for(let i=0;i<6;i++)native('[timer,macro_cube_add]');assert.equal(p.invTotal(Inv.INV,Obj.getId('macro_cube')),7);
 if(scenario==='restart'){const save=Buffer.from(p.save());assert(PlayerLoading.verify(new Packet(save)));const loaded=PlayerLoading.load(bot.username,new Packet(save),null);assert.equal(loaded.invTotal(Inv.INV,Obj.getId('macro_cube')),7);assert(Buffer.from(loaded.save()).equals(save));}
}else if(scenario==='replication'){
 native('[proc,give_strange_box]');for(let i=0;i<170;i++){tick(false);eventContinue(p);}assert(p.invTotal(Inv.INV,Obj.getId('macro_cube'))>=2);
}else if(['box','wrong'].includes(scenario))native('[proc,macro_event_general_spawn]',[6]);
else if(scenario==='box_during_gathering'){
 let collecting=false;for(let i=0;i<1600;i++){tick();if(p.stats[stat]>xp&&p.canAccess()&&!p.activeScript&&!p.delayed&&!p.protect){collecting=true;break;}}
 assert(collecting,'Box interruption requires an actual preceding native gathering gain');xp=p.stats[stat];native('[proc,macro_event_general_spawn]',[6]);
}
else if(scenario==='genie_in_transit'){let moving=false;for(let i=0;i<60;i++){tick();if(p.hasWaypoints()){moving=true;break;}}assert(moving);native('[proc,macro_event_general_spawn]',[2]);}
else if(scenario==='injured_swarm'){p.levels[3]=4;native('[proc,macro_event_general_spawn]',[1]);}
else if(scenario==='event_death'){
 // Controlled initial injury plus withheld inputs. The real Swarm attack and
 // native death queue calculate lethal damage, item drops and respawn.
 if(process.env.HALLUMINA_FIXTURE_TRACE==='1'){const observed=s.events.nativeScript.bind(s.events);s.events.nativeScript=(p,name,aborted,source)=>{if(name.includes('player_death'))console.log(JSON.stringify({deathSource:name,source}));observed(p,name,aborted,source);};}
 p.levels[3]=1;native('[proc,macro_event_general_spawn]',[1]);s.events.budget=()=>false;
 let respawned=false;
 for(let i=0;i<400;i++){tick();if(s.events.metrics.deaths>0&&p.levels[3]>0&&p.vars[Var.getId('death')]===0){for(let n=0;n<8;n++)tick();respawned=true;break;}}
 assert(respawned);const event=s.events.snapshot(World.currentTick);assert.equal(event.metrics.deaths,1);assert(event.metrics.failed>0);assert.equal(event.reason,'NATIVE_EVENT_DEATH');assert(event.damageReceived>0);assert(event.metrics.itemChanges>0);assert(event.items.some(c=>c.count<0));assert.equal(event.metrics.resumptions,0);assert.equal(s.controller.activity,skill);
 const save=Buffer.from(p.save()),loaded=PlayerLoading.load(bot.username,new Packet(save),null);assert(PlayerLoading.verify(new Packet(save)));assert(Buffer.from(loaded.save()).equals(save));assert.deepEqual(eventItems(loaded),eventItems(p));assert(fs.readFileSync(bot.save_ref).equals(original));
 const protectedInactivity=holdProtected();
 console.log('HALLUMINA_EVENT_FIXTURE='+JSON.stringify({scenario,protectedInactivity,result:'SAFE WAIT',transport:'captured',sources:sources(),controlledInitialHitpoints:1,inputsWithheld:true,nativeOutcomes:true,controller:event,nativeLethalDamage:true,goalPreserved:true,saveRoundTrip:true,position:{x:p.x,z:p.z,level:p.level},items:itemChanges(savedBefore,eventItems(p)).map(c=>({item:Obj.get(c.id).debugname,count:c.count}))}));process.exit(0);
}
else if(scenario==='penalty'){
 // Deliberately withhold ordinary input, retaining all native NPC timers,
 // warnings and the actual queued failure teleport. No destination is set.
 native('[proc,macro_event_general_spawn]',[2]);
 const start={x:p.x,z:p.z,level:p.level},budget=s.events.budget;s.events.budget=()=>false;
 let displaced=false;
 for(let i=0;i<200;i++){tick();if(p.level!==start.level||Math.max(Math.abs(p.x-start.x),Math.abs(p.z-start.z))>16){displaced=true;break;}}
 assert(displaced,'Ignored native Genie must calculate its own penalty destination');
 s.events.budget=budget;for(let i=0;i<8;i++)tick();
 const event=s.events.snapshot(World.currentTick);assert(event.metrics.failed>0);assert(event.metrics.teleports>0);assert.equal(event.reason,'UNSUPPORTED_EVENT_DESTINATION');assert.equal(event.metrics.resumptions,0);
 const save=Buffer.from(p.save()),loaded=PlayerLoading.load(bot.username,new Packet(save),null);assert(Buffer.from(loaded.save()).equals(save));assert.deepEqual([loaded.x,loaded.z,loaded.level],[p.x,p.z,p.level]);assert.deepEqual(eventItems(p),savedBefore);assert.equal(s.controller.activity,skill);assert(fs.readFileSync(bot.save_ref).equals(original));
 const protectedInactivity=holdProtected();
 console.log('HALLUMINA_EVENT_FIXTURE='+JSON.stringify({scenario,protectedInactivity,result:'SAFE WAIT',transport:'captured',sources:sources(),nativeOutcomes:true,controller:event,penaltyFromNativeTimer:true,inventoryConserved:true,goalPreserved:true,saveRoundTrip:true,position:{x:p.x,z:p.z,level:p.level}}));process.exit(0);
}
else if(['genie','dwarf','old_man','plant','swarm','mime','maze'].includes(scenario))native('[proc,macro_event_general_spawn]',[{genie:2,dwarf:3,old_man:4,plant:5,swarm:1,mime:7,maze:8}[scenario]]);
else if(['dryad','troll','golem','zombie','shade','watchman'].includes(scenario))native(`[proc,macro_event_${{dryad:'dryad',troll:'river_troll',golem:'rock_golem',zombie:'zombie',shade:'shade',watchman:'watchman'}[scenario]}_spawn]`);
else if(['ent','lost_axe','mining_gas','lost_pickaxe','whirlpool','big_fish'].includes(scenario)){
 let target;for(let i=0;i<1600;i++){tick();if(p.target&&!p.activeScript&&!p.delayed&&!p.protect){target=p.target;if((skill==='fishing')===('nid' in target))break;target=null;}}assert(target,'No native resource target');
 const proc={ent:'macro_event_ent_spawn',lost_axe:'macro_event_lost_axe_spawn',mining_gas:'macro_event_gas_spawn',lost_pickaxe:'macro_event_lost_pickaxe_spawn',whirlpool:'macro_event_whirlpool_spawn',big_fish:'macro_event_bigfish_spawn'}[scenario];native(`[proc,${proc}]`,scenario==='big_fish'?[Obj.getId('net')]:[],target);
}
else if(scenario==='chest_gas'){
 const {default:Loc}=await at('engine/entity/Loc'),{default:LocType}=await at('cache/config/LocType'),{EntityLifeCycle}=await at('engine/entity/EntityLifeCycle');
 // Controlled disposable hazard loc; the pinned native chest procedure and
 // timers calculate all damage, duration and cleanup. No outcome is injected.
 const loc=new Loc(p.level,p.x+1,p.z,1,1,EntityLifeCycle.DESPAWN,LocType.getId('chest_macro_gas'),10,0);World.addLoc(loc,120);native('[proc,macro_event_macro_gas_chest]',[],loc);
}
else throw new Error('Unknown fixture scenario '+scenario);
let result,wrongAnswerConfirmed=false,safeWait=false,overlapTriggered=false,resumedPosition,wanderMoved=false;
for(let i=0;i<1600;i++){
 if(scenario.startsWith('box_with_')&&!overlapTriggered&&s.events.metrics.boxesSolved===1&&p.canAccess()&&!p.activeScript&&!p.delayed){native('[proc,macro_event_general_spawn]',[scenario==='box_with_genie'?2:1]);overlapTriggered=true;}
 if(scenario==='wrong'&&!wrongAnswerConfirmed){const answer=s.events.view.boxAnswer(p);if(answer!==null){const before=p.invTotal(Inv.INV,Obj.getId('macro_cube'));assert(eventButton(p,`macro_cube:answer_button${(answer+1)%3+1}`));assert.equal(p.invTotal(Inv.INV,Obj.getId('macro_cube')),before+1);wrongAnswerConfirmed=true;}}
 tick();const event=s.events.snapshot(World.currentTick);
 if(process.env.HALLUMINA_FIXTURE_TRACE==='1'&&i%25===0)console.log(JSON.stringify({trace:i,position:[p.x,p.z],script:p.activeScript?.script.name,protect:p.protect,delayed:p.delayed,event}));
 if(event.state==='MANUAL_INTERVENTION_REQUIRED'){if(scenario==='maze'||['big_fish','lost_pickaxe','lost_axe'].includes(scenario)&&/OUTSIDE_APPROVED_ROUTE|UNAVAILABLE/.test(event.reason??'')){safeWait=true;result=event;for(let n=0;n<200;n++)tick();assert.equal(s.events.metrics.resumptions,0);break;}throw new Error(JSON.stringify(event));}
 if(skill==='wander'&&event.metrics.resumptions>0){resumedPosition??={x:p.x,z:p.z};wanderMoved=p.x!==resumedPosition.x||p.z!==resumedPosition.z;}
 if(event.metrics.resumptions>0&&(p.stats[stat]>xp||scenario==='injured_swarm'||wanderMoved)){result=event;break;}
}
if(scenario==='wrong')assert(wrongAnswerConfirmed);
if(scenario.startsWith('box_with_')){assert(overlapTriggered);assert.equal(s.events.metrics.boxesSolved,7);assert.equal(s.events.metrics.encountered,2);assert.equal(s.events.metrics.resumptions,1);}
if(scenario==='injured_swarm'){assert(p.invTotal(Inv.INV,Obj.getId('bread'))+p.invTotal(Inv.INV,Obj.getId('shrimp'))<2);assert(p.levels[3]>4,'Native food must heal controlled initial injury');}
assert(result,JSON.stringify(s.events.snapshot(World.currentTick)));
assert.equal(p.invTotal(Inv.INV,Obj.getId('macro_cube')),0);assert.equal(p.invTotal(Inv.INV,Obj.getId('bronze_axe')),1);
assert.equal(s.controller.activity??'wander',skill);if(!safeWait)assert.equal(s.controller.reason??null,null);assert.equal(runtime.metrics.controllerErrors,0);if(skill!=='wander')assert.equal(s.controller.metrics.nativeScriptErrors,0);
const earned=itemChanges(savedBefore,eventItems(p)),visible=['macro_cube_redtriangle','macro_cube_bluesquare','macro_cube_yellowstar'];
// Counterfactual hidden-answer values cannot affect the solver API.
for(let hidden=0;hidden<3;hidden++){p.vars[Var.getId('xplamp')]=hidden;assert.equal(solveBox('What colour is the Square?',['Red','Blue','Yellow'],visible),1);assert.equal(solveBox('Which shape is Red?',['Triangle','Square','Star'],visible),0);}
assert.equal(solveBox('Unknown?',['a','b','c'],visible),null);
assert(!reconcileSignature('[[0,[[1,1]]]]','[[0,[[1,1],[2,1],[3,1]]]]',[{inventory:0,id:2,count:1}]),'Unknown reward-adjacent item must fail');
const save=Buffer.from(p.save());assert(PlayerLoading.verify(new Packet(save)));const loaded=PlayerLoading.load(bot.username,new Packet(save),null);assert(Buffer.from(loaded.save()).equals(save));assert.deepEqual(eventItems(loaded),eventItems(p));assert(fs.readFileSync(bot.save_ref).equals(original));
const protectedInactivity=safeWait?holdProtected():undefined;
console.log('HALLUMINA_EVENT_FIXTURE='+JSON.stringify({scenario:requested,protectedInactivity,result:safeWait?'SAFE WAIT':'PASS',seed:289,transport:'captured',nativeOutcomes:true,sources:sources(),controller:result,items:earned.map(c=>({item:Obj.get(c.id).debugname,count:c.count})),activity:skill,newActivityXpTenths:p.stats[stat]-xp,...(skill==='wander'?{nativeWanderMovementResumed:wanderMoved}:{}),saveRoundTrip:true,hiddenAnswerIsolation:true,wrongAnswerConfirmed,unexplainedMutationRejected:true}));process.exit(0);
