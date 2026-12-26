// Controlled INITIAL prerequisites and adversarial mutations in an unprovisioned,
// disposable world. Native scripts, inventory handlers, collision and world
// turns calculate outcomes. This is fixture evidence, not authenticated play.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
assert.deepEqual(JSON.parse(fs.readFileSync('../playerbot-disposable.json')),{schemaVersion:1});
assert(!fs.existsSync('../playerbots/registry.sqlite'),'requires unprovisioned fixture world');
const realStarted=performance.now();
const scenario=process.argv[2]??'death';
const at=f=>import(pathToFileURL(process.cwd()+'/src/'+f+'.ts'));
const {default:World}=await at('engine/World'),{default:Font}=await at('cache/config/FontType');
const {default:Player}=await at('engine/entity/Player'),{PlayerLoading}=await at('engine/entity/PlayerLoading'),{default:Packet}=await at('io/Packet');
const {default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType'),{default:Vars}=await at('cache/config/VarPlayerType');
const {default:Scripts}=await at('engine/script/ScriptProvider'),{default:Runner}=await at('engine/script/ScriptRunner');
const {PlayerQueueType}=await at('engine/entity/PlayerQueueRequest');
const {PlayerbotRuntime}=await at('hallumina/PlayerbotRuntime');
const {RecoveryRecords,DeathRecovery}=await at('hallumina/EnduranceRecovery');
const {RandomEvents}=await at('hallumina/RandomEvents'),{eventItems}=await at('hallumina/RandomEventRecovery');
const {createIntent,beginPlan,validatePlanning,AutonomousPlans}=await at('hallumina/AutonomousPlans'),{characterFacts}=await at('hallumina/PlanObservation');
const {validateActivities}=await at('hallumina/ActivityConfig'),{ActivityAssignments}=await at('hallumina/ActivityAssignments');
const {PlanningWait}=await at('hallumina/Behavior'),{Banking}=await at('hallumina/Banking');
const {NavigationExecutor}=await at('hallumina/NavigationExecutor'),{worldGraph}=await at('hallumina/WorldGraph'),{Fishing}=await at('hallumina/Fishing');
const {bankVisible,cancelAction,heldAction}=await at('hallumina/NativeActions'),{fishingCircuit,bankAnchor}=await at('hallumina/GatheringTravel');
const observation=await at('hallumina/NativeObservation');
const {Productivity}=await at('hallumina/Productivity');
const rsbuf=await at('network/rsbuf/index'),{default:JavaRandom}=await at('util/JavaRandom');
JavaRandom.setSeed(17289);
let entropy=17289;Math.random=()=>{entropy=(Math.imul(entropy,1664525)+1013904223)>>>0;return entropy/2**32;};
Font.load('data/pack');World.reload();World.gameMap.init();
let now=1800000000000;
const directory=fs.mkdtempSync(path.resolve('../endurance-fixture-'));
const rt=new PlayerbotRuntime(()=>now),events=[];
rt.world=World;rt.ready=true;rt.planning=validatePlanning({enabled:true});
rt.activities=validateActivities({enabled:true,woodcutting:{enabled:true,maxActive:100},fishing:{enabled:true,maxActive:100},mining:{enabled:true,maxActive:100},combat:{enabled:true,maxActive:100}});
rt.recoveryRecords=new RecoveryRecords(path.join(directory,'recovery'));rt.plans=new AutonomousPlans(path.join(directory,'plans'));rt.assignments=new ActivityAssignments(path.join(directory,'assignments'));
const p=new Player('endurance_fixture',1n,1n);p.slot=1;p.uid=((Number(p.username37&0x1fffffn)<<11)|1)>>>0;
Object.assign(p,{x:3100,z:3253,level:0,isActive:true});p.members=true;
for(const stat of [0,1,2,3,8,10,14])p.setLevel(stat,30);
p.vars[Vars.getId('tutorial')]=1000;
for(const item of ['bronze_axe','bronze_pickaxe','net','copper_ore','raw_shrimp'])p.invAdd(Inv.INV,Obj.getId(item),1);
if(scenario==='death-box-carried'){p.invClear(Inv.INV);p.invAdd(Inv.INV,Obj.getId('bronze_axe'),1);}
if(scenario==='resource-banked-route'){p.invDel(Inv.INV,Obj.getId('bronze_axe'),1);p.invAdd(Inv.getId('bank'),Obj.getId('bronze_axe'),1);}
if(scenario!=='death-box-carried')p.invAdd(Inv.INV,Obj.getId('coins'),5);
p.invAdd(Inv.getId('bank'),Obj.getId('feather'),10);
World.players[1]=p;World.playerLoop.add(1n,p);World.gameMap.getZone(p.x,p.z,0).enter(p);rsbuf.addPlayer(1);p.onLogin();
const id='00000000-0000-4000-8000-000000000017',plan=createIntent(id,['woodcutting'],rt.planning);
beginPlan(plan,'draynor-trees',characterFacts(p,2),id,rt.planning);
const s={id,token:randomUUID(),username:p.username,phase:'IDLE',player:p,plan,activity:'woodcutting',desired:true,loginReceived:true,requestedAt:now,leaseTick:10000,progressTick:0,lastPosition:'',aborting:false,abortAt:0,abortAttempts:0,retryAt:0,recovery:null,preferences:['woodcutting','mining','fishing']};
rt.sessions.set(id,s);rt.players.set(p,s);rt.inventory=[{id,username:p.username,archetype:'skiller',preferences:s.preferences}];
rt.entered(p);
const originalEvent=rt.controllerEvent.bind(rt);rt.controllerEvent=(session,name,extra)=>{events.push({name,...extra});originalEvent(session,name,extra);};
observation.observeBeforeWith(player=>rt.beforeScript(player));observation.observeWith((...args)=>rt.nativeScript(...args));observation.observeDamageWith((...args)=>rt.nativeDamage(...args));observation.observeMessagesWith((...args)=>rt.nativeMessage(...args));const delayedReceipts=[];
observation.observeNpcsWith((...args)=>{const receipt=rt.beforeNpcScript(...args);return completed=>{if(scenario==='death-hostile-shade-delayed'&&completed&&args[1]==='[ai_timer,_macro_event_shade]')delayedReceipts.push({at:World.currentTick+20,receipt});else receipt(completed);};});
function native(name,args=[],target=null){const script=Scripts.getByName(name);assert(script,name);p.executeScript(Runner.init(script,p,target,args),true);}
function step(action){World.currentTick++;now+=600;p.resetEntity(false);World.processWorld();World.processNpcEventQueue();World.processNpcs();for(const d of delayedReceipts.filter(d=>d.at===World.currentTick))d.receipt(true);const r=action?.();World.processPlayers();World.processZones();World.processInfo();World.processCleanup();return r;}
for(let i=0;i<12;i++)step();
const exactSave=()=>{const raw=Buffer.from(p.save());assert(PlayerLoading.verify(new Packet(raw)));const q=PlayerLoading.load(p.username,new Packet(raw),null);assert(Buffer.from(q.save()).equals(raw));assert.deepEqual(eventItems(q),eventItems(p));return raw;};
let details={};
if(scenario==='death-two-native'){
 const bank=JSON.stringify(p.getInventory(Inv.getId('bank')).items),xp=[...p.stats],goal=structuredClone(plan.goal);
 for(let death=1;death<=3;death++){
  s.controller.stop?.(p);for(let i=0;i<8;i++)step();
  p.applyDamage(999,0);p.enqueueScript(Scripts.getByName('[queue,player_death]'),PlayerQueueType.ENGINE);
  for(let i=0;i<30;i++)step();rt.deathRecoveryTick(s,p,World.currentTick);
  assert.equal(JSON.stringify(p.getInventory(Inv.getId('bank')).items),bank);assert.deepEqual([...p.stats],xp);assert.deepEqual(plan.goal,goal);
  if(death<3){assert.equal(s.deathRecovery.state,'idle');assert.equal(rt.enduranceMetrics.verifiedRespawns,death);}
  else {assert.equal(s.deathRecovery.reason,'DEATH_RECOVERY_LIMIT');assert.equal(rt.enduranceMetrics.verifiedRespawns,2);}
 }
 exactSave();details={genuineNativeDeaths:3,verifiedRecoveries:2,thirdDeathHeld:true,bankXpAndGoalPreserved:true};
}else if(scenario==='clock-native-windows'){
 // Small in-memory scenario only. Admission/transport are excluded; no login
 // workers, network listeners or account databases are started. Native world,
 // NPC, Player, zone and cleanup stages retain their existing relative order.
 // Client AFK/input sampling is excluded; event entry points are scheduled below.
 rt.reconcile=()=>{};rt.target=1;rt.ready=true;
 // Initial two-hour commitment isolates recovery from ordinary session rotation.
 plan.session.minimumMs=120*60000;plan.session.durationMs=120*60000;
 const startTick=World.currentTick,startNow=now,initialXp=p.stats[8],checkpoints=[];
 const {nearbyLocations,treeMetadata}=await at('hallumina/Resources');
 const {trainingSite}=await at('hallumina/TrainingSites');
 let interruptedBank=false,removed=0,heldAt=null,heldReason=null,xpAtHold=null,mazeZoneObserved=false;
 for(let n=1;n<=5200;n++){
  if(n===200||n===800)native('[proc,macro_event_general_spawn]',[n===200?2:3]);
  if(n===1200){
   const site=trainingSite(plan.site),metadata=treeMetadata();
   const trees=nearbyLocations(site.area.minX,site.area.maxX,site.area.minZ,site.area.maxZ).filter(l=>l.isValid()&&metadata.has(l.type));
   assert(trees.length);for(const loc of trees)World.removeLoc(loc,1200);removed=trees.length;
   rt.activities.discoveryBudgetPerTick=0;
  }
  if(n===1850){assert.equal(rt.planMetrics.recoverySelections,0,'discovery contention is not a selection');rt.activities.discoveryBudgetPerTick=4;}
  if([3190,3990,4390].includes(n))s.controller.stop?.(p);
  if(n===3200||n===4000){assert(!p.activeScript&&!p.delayed);p.applyDamage(999,0);p.enqueueScript(Scripts.getByName('[queue,player_death]'),PlayerQueueType.ENGINE);}
  if(n===4400){assert(!p.activeScript&&!p.delayed);native('[proc,start_macro_maze]');}
  step(()=>{
   // Explicit input quiet periods let the last native protected action settle.
   if(n>=3190&&n<3200||n>=3990&&n<4000||n>=4390&&n<4400)return;
   rt.tick(World);
   if(!interruptedBank&&s.controller.bank?.deposited>0){cancelAction(p);interruptedBank=true;}
  });
  if(n>=4400&&!mazeZoneObserved&&!p.activeScript&&!p.delayed&&p.canAccess()){
   // Zone entry follows the native introduction rather than interrupting its
   // suspended dialogue. No client/network map dispatcher runs in this fixture.
   native('[mapzone,0_45_71]');mazeZoneObserved=true;
   // Controlled missing-evidence fault, not an unsupported Maze claim: this
   // coordinator fixture deliberately retains a critical hold through expiry.
   s.events.wait('NATIVE_MAZE_COMPLETION_UNVERIFIED');
  }
  if(n%1000===0){checkpoints.push({ticks:n,xpTenths:p.stats[8]-initialXp,productiveRecoveries:rt.planMetrics.productiveRecoveries,verifiedRespawns:rt.enduranceMetrics.verifiedRespawns,held:s.events.reason});}
  if(n>=4400&&s.events.state==='MANUAL_INTERVENTION_REQUIRED'){
   heldAt??=World.currentTick;heldReason??=s.events.reason;xpAtHold??=p.stats[8];
   assert.equal(s.events.reason,heldReason,'a persistent safety hold must not disappear with timer expiry');
  }
  if(n%100===0)await new Promise(resolve=>setImmediate(resolve));
 }
 assert.equal(World.currentTick-startTick,5200);assert.equal(now-startNow,5200*600);
 assert(p.stats[8]>initialXp);assert(rt.planMetrics.productiveRecoveries>=1,JSON.stringify(checkpoints));
 assert.equal(rt.enduranceMetrics.verifiedRespawns,2,JSON.stringify({checkpoints,recovery:s.deathRecovery.snapshot(),event:s.events.snapshot(World.currentTick)}));
 assert(mazeZoneObserved,'native introduction must finish before zone entry');
 assert.equal(p.vars[Vars.getId('xplamp')],0,'native Maze reward timer must expire while the hold remains');
 assert(s.events.metrics.solved>=2);assert(interruptedBank);assert(rt.enduranceMetrics.bankRetries>=1);
 assert.equal(s.events.current.kind,'maze');assert.equal(heldReason,'NATIVE_MAZE_COMPLETION_UNVERIFIED');
 assert(World.currentTick-heldAt>600);assert.equal(p.stats[8],xpAtHold);assert(s.productivity.snapshot(World.currentTick).sustainedInactivity);
 assert.equal(rt.enduranceCategories().intervention,1);assert.equal(rt.metrics.controllerErrors,0);
 assert.equal(World.loginRequests.size,0);assert.equal(World.logoutRequests.size,0);
 exactSave();details={mode:'simulated native ticks; no authenticated population or real-time performance claim',actors:1,nativeTicks:5200,simulatedSeconds:(now-startNow)/1000,realElapsedMs:performance.now()-realStarted,nativeXpTenths:p.stats[8]-initialXp,nativeResourcesTemporarilyDepleted:removed,interruptedBank,verifiedRespawns:rt.enduranceMetrics.verifiedRespawns,productiveRecoveries:rt.planMetrics.productiveRecoveries,checkpoints,persistentHold:{reason:heldReason,ticks:World.currentTick-heldAt},saveRoundTrip:true};
}else if(scenario.startsWith('death')){

 let equipmentProof;
 if(scenario==='death'||scenario==='death-event'||scenario==='death-event-held'){
  // Controlled initial ownership, followed by the ordinary Wield handler.
  // The native death script must move this kept worn weapon back to inventory.
  const dagger=Obj.getId('bronze_dagger');p.invAdd(Inv.INV,dagger,1);
  const slot=p.getInventory(Inv.INV).items.findIndex(i=>i?.id===dagger);
  assert(heldAction(p,slot,dagger,2));for(let i=0;i<3;i++)step();assert.equal(p.invTotal(Inv.WORN,dagger),1);
  s.controller.resume(World.currentTick,p);s.events.capture(p);equipmentProof=dagger;
 }
 const ownedBefore=eventItems(p);
 const goal=structuredClone(plan.goal),commitment=structuredClone(plan.session),bank=JSON.stringify(p.getInventory(Inv.getId('bank')).items),xp=[...p.stats];
 if(scenario==='death-pause')s.operatorPaused=true;
 if(scenario==='death-limit'){s.recoveryRecord.attempts=2;s.recoveryRecord.windowAt=now;}
 if(scenario==='death-stale-proof'){s.deathRecovery.validated=true;s.deathRecovery.completed=true;}
 if(['death-unsafe','death-stale-proof'].includes(scenario))s.events.restoreHold({kind:'maze',id:8,reason:'UNSUPPORTED_NATIVE_EVENT_MAZE'});
 if(scenario==='death-restored-hold')s.events.restoreHold({kind:'genie',id:2,reason:'OWNED_EVENT_NPC_UNAVAILABLE'});
 if(scenario==='death-box-carried'){
  const {default:Component}=await at('cache/config/Component');
  native('[proc,give_strange_box]');
  for(let i=0;i<30&&!p.isComponentVisible(Component.getByName('macro_cube:question'));i++)step(()=>{rt.routesLeft=8;rt.discoveriesLeft=4;s.events.tick(p,World.currentTick);});
  assert.equal(s.events.current?.kind,'box');assert(p.isComponentVisible(Component.getByName('macro_cube:question')),'native puzzle must be open before death');
 }
 if(['death-event-live','death-event-dwarf-live','death-event-unverified','death-event-repeat-waiting','death-event-limit-held','death-event-bank-after-handoff'].includes(scenario)){
  native('[proc,macro_event_general_spawn]',[scenario.includes('dwarf')?3:2]);s.events.tick(p,World.currentTick);
  s.events.wait(scenario==='death-event-limit-held'?'NATIVE_EVENT_INTERACTION_LIMIT':'OWNED_EVENT_NPC_UNAVAILABLE');
  if(scenario==='death-event-limit-held')s.events.attempts=4;
  if(['death-event-unverified','death-event-repeat-waiting'].includes(scenario)){World.removeNpc(s.events.current.npc,-1);p.vars[Vars.getId('macro_event')]=0;}
 }
 if(scenario==='death-event-mutation'){native('[proc,macro_event_general_spawn]',[1]);s.events.tick(p,World.currentTick);p.invAdd(Inv.INV,Obj.getId('coins'),1);}
 if(scenario.startsWith('death-hostile-')){
  const kind=scenario.split('-')[2],proc={shade:'shade',zombie:'zombie',dryad:'dryad',troll:'river_troll',golem:'rock_golem',watchman:'watchman'}[kind];
  s.events.discover=()=>true;s.events.budget=()=>false;native(`[proc,macro_event_${proc}_spawn]`);
  for(let i=0;i<12&&!s.events.current;i++)step(()=>s.events.tick(p,World.currentTick));
  assert.equal(s.events.current?.kind,kind);const n=s.events.current.npc;assert(n);
  if(/unverified|wrong-source|incomplete|foreign-owner/.test(scenario)){
   if(scenario.endsWith('foreign-owner')){const {default:NpcVars}=await at('cache/config/VarNpcType');n.vars[NpcVars.getId('npc_macro_event_target')]=p.uid^2048;}
   const observed=scenario.endsWith('foreign-owner')?s.events.beforeNpcScript(n,'[ai_timer,_macro_event_shade]','macro_event_shade.rs2'):scenario.endsWith('wrong-source')?s.events.beforeNpcScript(n,'[ai_timer,_macro_event_shade]','unrelated.rs2'):scenario.endsWith('incomplete')?s.events.beforeNpcScript(n,'[ai_timer,_macro_event_shade]','macro_event_shade.rs2'):null;
   World.removeNpc(n,-1);observed?.(!scenario.endsWith('incomplete'));
  }
 }
 if(['death-event','death-event-held'].includes(scenario)){
  p.levels[3]=1;native('[proc,macro_event_general_spawn]',[1]);s.events.budget=()=>false;
  if(scenario==='death-event-held'){s.events.tick(p,World.currentTick);s.events.wait('OWNED_EVENT_NPC_UNAVAILABLE');}
  for(let i=0;i<350&&s.deathRecovery.state==='idle';i++)step(()=>s.events.tick(p,World.currentTick));
 }else if(scenario==='death-box-carried')native('[proc,damage_self]',[999]);
 else p.applyDamage(999,0);
 assert.notEqual(s.deathRecovery.state,'idle');
 if(scenario==='death-stale-proof'){assert(!s.deathRecovery.snapshot().nativeStateVerified);assert(!s.deathRecovery.snapshot().nativeScriptCompleted);}
 const pending=rt.recoveryRecords.read(id);
 if(scenario==='death-restart'){
  const restored=new DeathRecovery(pending,()=>{},()=>{},()=>now);
  assert.equal(restored.state,'manual');assert.equal(restored.reason,'RESPAWN_EVIDENCE_INTERRUPTED');
 }else if(scenario==='death-timeout'){
  rt.deathRecoveryTick(s,p,World.currentTick+121);assert.equal(s.deathRecovery.reason,'NATIVE_RESPAWN_TIMEOUT');
 }else{
  if(!['death-event','death-event-held','death-box-carried'].includes(scenario))p.enqueueScript(Scripts.getByName('[queue,player_death]'),PlayerQueueType.ENGINE);
  if(scenario==='death-interrupted'){s.deathRecovery.beforeScript(p);s.deathRecovery.script(p,'[queue,player_death]',true,'death.rs2',false);}
  for(let i=0;i<30;i++)step();
  assert(p.levels[3]>0);assert.equal(p.vars[Vars.getId('death')],0);
  assert.equal(JSON.stringify(p.getInventory(Inv.getId('bank')).items),bank);assert.deepEqual([...p.stats],xp);
  if(scenario==='death-bank-mutation')p.invAdd(Inv.getId('bank'),Obj.getId('feather'),1);
  if(scenario==='death-item-mutation')p.invAdd(Inv.INV,Obj.getId('coins'),1);
  if(scenario==='death-xp-mutation')p.stats[8]++;
  if(scenario==='death-location')Object.assign(p,{x:3228,z:3228});
  if(scenario==='death-no-receipt')s.deathRecovery.completed=false;
  if(scenario==='death-box-carried'){
   assert.equal(p.invTotal(Inv.INV,Obj.getId('macro_cube')),1,'native death must keep the carried puzzle');
   assert(s.events.canHandoffDeath(p),JSON.stringify(s.events.snapshot(World.currentTick)));
  }
  rt.deathRecoveryTick(s,p,World.currentTick);
  if(scenario==='death-event-repeat-waiting'){
   assert.equal(s.deathRecovery.state,'waiting');assert.equal(rt.enduranceMetrics.nativeRespawnProofs,1);
   p.applyDamage(999,0);p.enqueueScript(Scripts.getByName('[queue,player_death]'),PlayerQueueType.ENGINE);
   for(let i=0;i<30;i++)step();rt.deathRecoveryTick(s,p,World.currentTick);
   assert.equal(s.deathRecovery.reason,'REPEATED_DEATH_DURING_RECOVERY');assert.equal(rt.enduranceMetrics.verifiedRespawns,0);
  }else if(scenario.startsWith('death-hostile-')){
   const unsafe=/unverified|wrong-source|incomplete|foreign-owner/.test(scenario);
   if(unsafe){assert.equal(s.deathRecovery.state,'waiting');rt.deathRecoveryTick(s,p,World.currentTick+121);assert.equal(s.deathRecovery.reason,'UNRESOLVED_EVENT_AFTER_RESPAWN');assert.equal(rt.enduranceMetrics.verifiedRespawns,0);}
   else {
    for(let i=0;i<85&&s.deathRecovery.state==='waiting';i++)step(()=>rt.deathRecoveryTick(s,p,World.currentTick));
    assert.equal(s.deathRecovery.state,'idle',JSON.stringify({recovery:s.deathRecovery.snapshot(),event:s.events.snapshot(World.currentTick)}));assert.equal(rt.enduranceMetrics.verifiedRespawns,1);assert(events.some(e=>e.name==='random_event_native_termination'),'native hostile cleanup receipt required');
    assert.deepEqual(plan.goal,goal);assert.deepEqual(plan.session,commitment);const before=p.stats[8];
    for(let i=0;i<900&&p.stats[8]===before;i++)step(()=>{rt.discoveriesLeft=4;rt.routesLeft=8;if(!s.events.tick(p,World.currentTick)){rt.reviewGoal(s,p,World.currentTick);s.controller.tick(p,World.currentTick);s.events.capture(p);}});
    assert(p.stats[8]>before,JSON.stringify(s.controller.snapshot(p)));details.nativeXpTenthsAfterHostileDeath=p.stats[8]-before;
   }
  }else if(scenario==='death-event-unverified'){assert.equal(s.deathRecovery.state,'waiting');assert.equal(rt.enduranceMetrics.nativeRespawnProofs,1);rt.deathRecoveryTick(s,p,World.currentTick+121);assert.equal(s.deathRecovery.reason,'UNRESOLVED_EVENT_AFTER_RESPAWN');assert(s.events.current);assert.equal(rt.enduranceMetrics.verifiedRespawns,0);}
  else if(['death-event-live','death-event-dwarf-live','death-event-limit-held','death-event-bank-after-handoff','death-box-carried'].includes(scenario)){
   assert.equal(s.deathRecovery.state,'idle',JSON.stringify(s.deathRecovery.snapshot()));assert.equal(rt.enduranceMetrics.nativeRespawnProofs,1);assert.equal(rt.enduranceMetrics.verifiedRespawns,0,'event handoff is not a completed recovery');assert.equal(s.pendingEventDeathRecoveries,1);assert(s.events.current);assert(rt.recoveryRecords.read(id).event,'unresolved event intent must survive restart');
   assert.deepEqual(plan.goal,goal);assert.deepEqual(plan.session,commitment);
   if(scenario==='death-event-limit-held'){
    for(let i=0;i<10;i++)s.events.tick(p,World.currentTick);assert.equal(s.events.reason,'NATIVE_EVENT_INTERACTION_LIMIT');assert.equal(s.events.attempts,4);assert.equal(rt.enduranceMetrics.verifiedRespawns,0);
   }else{
    if(scenario==='death-event-bank-after-handoff')p.invAdd(Inv.getId('bank'),Obj.getId('feather'),1);
    for(let i=0;i<220&&s.events.metrics.resumptions===0&&s.events.reason!=='UNEXPLAINED_EVENT_BANK_CHANGE';i++)step(()=>{rt.discoveriesLeft=4;rt.routesLeft=8;s.events.tick(p,World.currentTick);});
    if(scenario==='death-event-bank-after-handoff'){assert.equal(s.events.reason,'UNEXPLAINED_EVENT_BANK_CHANGE');assert.equal(rt.enduranceMetrics.verifiedRespawns,0);assert(!s.events.deathEvidenceSafe(p));}
    else {
     assert.equal(s.events.metrics.resumptions,1,JSON.stringify(s.events.snapshot(World.currentTick)));assert.equal(rt.enduranceMetrics.verifiedRespawns,1);assert.equal(rt.enduranceMetrics.eventCompletedRespawns,1);assert.equal(s.pendingEventDeathRecoveries,0);assert(!rt.recoveryRecords.read(id).event);
     if(scenario==='death-box-carried'){assert.equal(s.events.metrics.boxesSolved,1);assert.equal(p.invTotal(Inv.INV,Obj.getId('macro_cube')),0);details.carriedBoxSolvedAfterNativeRespawn=true;}
     const before=p.stats[8];for(let i=0;i<900&&p.stats[8]===before;i++)step(()=>{rt.discoveriesLeft=4;rt.routesLeft=8;if(!s.events.tick(p,World.currentTick)){rt.reviewGoal(s,p,World.currentTick);s.controller.tick(p,World.currentTick);s.events.capture(p);}});
     assert(p.stats[8]>before,JSON.stringify({activity:s.controller.snapshot(p),event:s.events.snapshot(World.currentTick)}));details.nativeXpTenthsAfterEventDeath=p.stats[8]-before;
    }
   }
  }
  else if(['death','death-pause','death-event','death-event-held'].includes(scenario)){
   assert.equal(s.deathRecovery.state,'idle',JSON.stringify(s.deathRecovery.snapshot()));assert.equal(rt.enduranceMetrics.verifiedRespawns,1);
   assert.deepEqual(plan.goal,goal);assert.deepEqual(plan.session,commitment);assert.equal(plan.reason,'NATIVE_RESPAWN_REVIEW');
   assert(s.controller instanceof PlanningWait);assert.equal(s.controller.paused,scenario==='death-pause');
   if(equipmentProof!==undefined){
    assert.equal(p.invTotal(Inv.WORN,equipmentProof),0);assert.equal(p.invTotal(Inv.INV,equipmentProof),1);
    const quantity=items=>[...items.values()].reduce((n,c)=>n+c,0);
    const lost=quantity(ownedBefore)-quantity(eventItems(p));assert(lost>0,'native death must actually lose carried items');
    details.nativeItemLoss=lost;details.nativeKeptEquipmentReturnedToInventory=true;
   }
   if(scenario==='death'||scenario==='death-event'||scenario==='death-event-held'){
    rt.discoveriesLeft=4;rt.routesLeft=8;rt.reviewGoal(s,p,World.currentTick+1);
    assert.equal(plan.goal.activity,'woodcutting');assert.notEqual(plan.stage,'blocked',plan.reason);
    // Real collision, navigation and tree actions must produce native XP.
    const before=p.stats[8];
    for(let i=0;i<700&&p.stats[8]===before;i++)step(()=>{
     rt.discoveriesLeft=4;rt.routesLeft=8;
     if(!s.events.tick(p,World.currentTick)){rt.reviewGoal(s,p,World.currentTick);s.controller.tick(p,World.currentTick);s.events.capture(p);}
    });
    assert(p.stats[8]>before,JSON.stringify({activity:s.controller.snapshot(p),event:s.events.snapshot(World.currentTick)}));
    details.nativeXpTenthsAfterRecovery=p.stats[8]-before;
   }
  }else if(scenario==='death-no-receipt'){
   assert.equal(s.deathRecovery.state,'waiting');rt.deathRecoveryTick(s,p,World.currentTick+121);assert.equal(s.deathRecovery.reason,'NATIVE_RESPAWN_TIMEOUT');
  }else assert.equal(s.deathRecovery.state,'manual',scenario);
 }
 details={...details,recovery:s.deathRecovery.snapshot(),event:s.events.snapshot(World.currentTick),recoveryMetrics:{...rt.enduranceMetrics},pendingEventDeathRecoveries:s.pendingEventDeathRecoveries??0,nativeDeathQueue:true};exactSave();
}else if(scenario==='event-hostile-unverified-escape'){
 native('[proc,macro_event_shade_spawn]');s.events.discover=()=>true;
 for(let i=0;i<12&&!s.events.escape;i++)step(()=>s.events.tick(p,World.currentTick));
 assert(s.events.escape);World.removeNpc(s.events.current.npc,-1);s.events.tick(p,World.currentTick+2);
 assert.equal(s.events.reason,'OWNED_EVENT_THREAT_UNAVAILABLE');assert.equal(s.events.metrics.resumptions,0);details=s.events.snapshot(World.currentTick);exactSave();
}else if(scenario.startsWith('event')){
 const kind=scenario.includes('plant')?'plant':scenario.includes('dwarf')?'dwarf':'genie',spawn=kind==='plant'?5:kind==='genie'?2:3;
 const inNavigation=scenario.includes('in-navigation'),full=scenario.endsWith('-full'),penalty=scenario.endsWith('-native-penalty');
 if(full)p.invAdd(Inv.INV,Obj.getId('logs'),p.invFreeSpace(Inv.INV));
 let activity=inNavigation?s.controller:{activity:'woodcutting',state:'FIND_RESOURCE',locationSupported:()=>true};
 if(inNavigation&&kind==='dwarf')activity=new Fishing(p,rt.activities.fishing,()=>true,()=>true,()=>{},()=>0,World.currentTick);
 if(inNavigation){
  s.controller=activity;
  activity.navigator=new NavigationExecutor({x:3100,z:3256,level:0},worldGraph(),()=>true,()=>true);
  activity.navigator.tick(p,World.currentTick);
 }
 native('[proc,macro_event_general_spawn]',[spawn]);
 // Recreate only the observer to use a simple location policy while retaining
 // real native NPCs, interaction handlers, rewards and dialogues.
 s.events=new RandomEvents(p,activity,()=>true,()=>true,(name,extra)=>rt.controllerEvent(s,name,extra));
 if(scenario==='event-genie-restored-resolution'){s.events.restoreHold({kind:'genie',id:2,reason:'OWNED_EVENT_NPC_UNAVAILABLE'});assert(!s.events.deathEvidenceSafe(p));assert(rt.control({command:'event-retry',id}).ok);}
 if(penalty)s.events.budget=()=>false;
 s.events.tick(p,World.currentTick);if(penalty)s.events.wait('NATIVE_EVENT_INTERACTION_LIMIT');if(inNavigation)activity.suspendNavigation(p);
 const eventStep=()=>{rt.routesLeft=8;rt.discoveriesLeft=4;const held=s.events.tick(p,World.currentTick);if(held)activity.suspendNavigation?.(p);else {activity.tick?.(p,World.currentTick);s.events.capture(p);}};
 if(scenario.includes('unverified')){
  if(scenario.endsWith('outcome'))s.events.outcome='NATIVE_PENALTY_TELEPORT';
  if(scenario.endsWith('source')||scenario.endsWith('empty')){
   s.events.beforeScript(p);
   if(scenario.endsWith('source'))p.invAdd(Inv.INV,Obj.getId('macro_genilamp'),1); // adversarial item, never progress
   p.vars[Vars.getId('macro_event')]=0;
   s.events.nativeScript(p,'[opnpc1,macro_geni]',false,scenario.endsWith('source')?'unrelated.rs2':'macro_event_genie.rs2',false);
   assert(!s.events.rewardConfirmed,'a name or an empty flag transition is not a reward receipt');
  }
  const npc=s.events.current.npc;assert(npc);World.removeNpc(npc,-1);
  p.vars[Vars.getId('macro_event')]=0; // adversarial disappearance, NOT completion evidence
  for(let i=0;i<130;i++)step(()=>s.events.tick(p,World.currentTick));
  assert.equal(s.events.reason,'OWNED_EVENT_NPC_UNAVAILABLE');assert.equal(s.events.metrics.resumptions,0);
  const hold=rt.recoveryRecords.read(id).event;assert.equal(hold.kind,kind);
  const restored=new RandomEvents(p,activity,()=>true,()=>true,()=>{});restored.restoreHold(hold);assert.equal(restored.state,'MANUAL_INTERVENTION_REQUIRED');
 }else if(scenario==='event-genie-overlap'||scenario==='event-genie-aborted-reward'){
  for(let i=0;i<100&&!s.events.rewardConfirmed;i++)step(eventStep);
  assert(s.events.rewardConfirmed,'genuine native reward required before the fault');
  if(scenario.endsWith('overlap')){native('[proc,macro_event_shade_spawn]');for(let i=0;i<12;i++)step();for(let i=0;i<20&&s.events.reason!=='OVERLAPPING_NATIVE_EVENT';i++)step(eventStep);assert.equal(s.events.reason,'OVERLAPPING_NATIVE_EVENT');}
  else {s.events.beforeScript(p);s.events.nativeScript(p,'[opnpc1,macro_geni]',true,'macro_event_genie.rs2',false);for(let i=0;i<20;i++)step(eventStep);assert.equal(s.events.reason,'NATIVE_EVENT_SCRIPT_ERROR');}
  assert.equal(s.events.metrics.resumptions,0);assert(rt.recoveryRecords.read(id).event);
 }else if(penalty){
  for(let i=0;i<400&&!s.events.terminalConfirmed;i++)step(()=>s.events.tick(p,World.currentTick));
  assert(s.events.terminalConfirmed,'native expiry and completed native penalty required');
  assert.equal(p.vars[Vars.getId('macro_event')],0);assert.equal(s.events.metrics.solved,0);
  assert(events.some(e=>e.name==='random_event_native_penalty_completed'));
 }else if(scenario==='event-interrupted'){
  cancelAction(p);
  for(let i=0;i<200&&s.events.state!=='MANUAL_INTERVENTION_REQUIRED';i++){
   step(()=>{s.events.tick(p,World.currentTick);cancelAction(p);});
  }
  assert.equal(s.events.reason,'NATIVE_EVENT_INTERACTION_LIMIT');assert.equal(s.events.snapshot(World.currentTick).attempts,4);
 }else{
  for(let i=0;i<150&&s.events.metrics.resumptions===0;i++)step(eventStep);
  assert.equal(s.events.metrics.resumptions,1,JSON.stringify(s.events.snapshot(World.currentTick)));
  const reward=Obj.getId(kind==='plant'?'macro_triffidfruit':kind==='genie'?'macro_genilamp':'kebab');
  assert.equal(p.invTotal(Inv.INV,reward),full?0:1);
  if(full){assert.equal(p.invFreeSpace(Inv.INV),0);assert([...World.gameMap.getZone(p.x,p.z,p.level).getAllObjsSafe()].some(o=>o.type===reward),'native full-inventory reward must remain on ground');}
  assert.equal(s.events.metrics.solved,1);
  if(scenario==='event-genie-restored-resolution'){assert(s.events.deathEvidenceSafe(p),'completed native event retires its restored-hold context');p.applyDamage(999,0);p.enqueueScript(Scripts.getByName('[queue,player_death]'),PlayerQueueType.ENGINE);for(let i=0;i<30;i++)step();rt.deathRecoveryTick(s,p,World.currentTick);assert.equal(s.deathRecovery.state,'idle',JSON.stringify(s.deathRecovery.snapshot()));assert.equal(rt.enduranceMetrics.verifiedRespawns,1);}
 }
 details=s.events.snapshot(World.currentTick);
 if(inNavigation){
  const stat=kind==='dwarf'?10:8,before=p.stats[stat];
  for(let i=0;i<600&&p.stats[stat]===before;i++)step(eventStep);
  assert(p.stats[stat]>before,JSON.stringify({failure:'native training must resume after event navigation handoff',activity:activity.snapshot?.(p),event:s.events.snapshot(World.currentTick),location:{x:p.x,z:p.z,level:p.level}}));
  details.nativeXpTenthsAfterEvent=p.stats[stat]-before;
 }
 exactSave();
}else if(scenario==='resource-banked-route'){
 const {WorldNavigation}=await at('hallumina/WorldNavigation');const tool=Obj.getId('bronze_axe'),goal=structuredClone(plan.goal),before=p.stats[8];
 for(let i=0;i<3;i++){
  s.activity='woodcutting';s.approach=true;plan.stage='travel';s.planReviewTick=World.currentTick;
  s.controller=new WorldNavigation(id,{schemaVersion:1,revision:0,state:'active',destination:worldGraph().at(p)?{x:p.x,z:p.z,level:p.level}:{x:3100,z:3253,level:0}},undefined,()=>true,()=>true,()=>{});
  s.controller.state='ROUTE_BLOCKED';s.controller.journey.state='ROUTE_BLOCKED';s.controller.journey.reason='NO_SUPPORTED_PATH';
  rt.discoveriesLeft=4;rt.routesLeft=8;rt.reviewGoal(s,p,World.currentTick);
  assert.notEqual(plan.stage,'blocked',plan.reason);assert(plan.dependencies.length);assert.equal(plan.dependencies[0].attempts,0);assert.equal(plan.dependencies[0].state,'pending');assert.deepEqual(plan.goal,goal);
 }
 for(let i=0;i<2400&&p.stats[8]===before;i++)step(()=>{rt.discoveriesLeft=4;rt.routesLeft=8;if(!s.events.tick(p,World.currentTick)){rt.reviewGoal(s,p,World.currentTick);s.controller.tick(p,World.currentTick);s.events.capture(p);}});
 assert(p.stats[8]>before,JSON.stringify({plan,controller:s.controller.snapshot(p)}));assert.equal(p.invTotal(Inv.INV,tool),1);assert.equal(p.invTotal(Inv.getId('bank'),tool),0);assert(events.some(e=>e.name==='native_tool_withdrawn'));
 details={injectedTrainingRouteFailures:3,dependencyAttempts:plan.dependencies[0]?.attempts??0,nativeBankedToolRecovered:true,nativeXpTenths:p.stats[8]-before,goalPreserved:true};exactSave();
}else if(scenario==='bank-stack-full'){
 p.teleport(bankAnchor.x,bankAnchor.z,0);p.invClear(Inv.INV);
 const feather=Obj.getId('feather'),logs=Obj.getId('logs');p.invAdd(Inv.INV,feather,1);p.invAdd(Inv.INV,logs,27);
 assert.equal(p.invFreeSpace(Inv.INV),0);
 const bank=new Banking(()=>true,()=>true,()=>{},{resources:[],tools:()=>[],area:fishingCircuit.bankArea,permitted:fishingCircuit.permitted,allowFullStock:true,stock:{items:[feather],minimum:2,target:4,kind:'bait'}});
 let r;for(let i=0;i<250;i++){r=step(()=>bank.tick(p,World.currentTick,false));if(r!=='working')break;}
 assert.equal(r,'complete');assert.equal(p.invTotal(Inv.INV,feather),4);assert.equal(p.invTotal(Inv.getId('bank'),feather),7);assert.equal(p.invTotal(Inv.INV,logs),27);
 details={nativeStackWithdrawal:true,protectedItemsRetained:true};exactSave();
}else if(scenario.startsWith('bank')){
 p.teleport(bankAnchor.x,bankAnchor.z,0);
 const ore=Obj.getId('copper_ore'),keep=Obj.getId('bronze_axe');p.invAdd(Inv.INV,ore,5);
 const protectedBefore=p.invTotal(Inv.INV,keep),owned=p.invTotal(Inv.INV,ore)+p.invTotal(Inv.getId('bank'),ore);
 if(scenario==='bank-protected-full'){p.invClear(Inv.INV);p.invAdd(Inv.INV,Obj.getId('logs'),28);}
 if(['bank-missing-tool','bank-stored-tool'].includes(scenario)){p.invDel(Inv.INV,keep,1);if(scenario==='bank-stored-tool')p.invAdd(Inv.getId('bank'),keep,1);}
 let area=fishingCircuit.bankArea,otherBooth;
 if(['bank-single-booth-interrupted','bank-concurrent'].includes(scenario)){
  const {nearbyLocations}=await at('hallumina/Resources'),{default:LocType}=await at('cache/config/LocType');
  const booths=nearbyLocations(area.minX,area.maxX,area.minZ,area.maxZ).filter(l=>l.isValid()&&LocType.get(l.type).debugname==='bankbooth');
  const [booth,alternate]=booths;assert(booth);otherBooth=alternate;
  area={minX:booth.x,maxX:booth.x,minZ:booth.z,maxZ:booth.z};
 }
 let other,otherBank,otherResult='working',overlap=false;
 const allowInput=actor=>!other||overlap||!bankVisible(actor);
 const policy={resources:[ore],tools:()=>[keep],area,permitted:fishingCircuit.permitted};
 const bank=new Banking(()=>allowInput(p),()=>true,(name,extra)=>events.push({name,...extra}),policy);
 if(scenario==='bank-concurrent'){
  assert(otherBooth);
  const {default:LocType}=await at('cache/config/LocType'),{isMapBlocked,reachedLoc}=await at('engine/GameMap');
  const {x,z,level,width,length,angle,shape,type}=otherBooth;
  const firstStand=[[-1,0],[1,0],[0,-1],[0,1]].map(([dx,dz])=>({x:x+dx,z:z+dz,level})).find(t=>
   !isMapBlocked(t.x,t.z,level)&&fishingCircuit.permitted(t)&&reachedLoc(level,t.x,t.z,x,z,width,length,1,angle,shape,LocType.get(type).forceapproach));assert(firstStand);
  other=new Player('bank_other',2n,2n);
  Object.assign(other,{slot:2,uid:4098,isActive:true,members:true,...firstStand});
  // Match the first actor's initial eligibility for the Draynor hazard policy.
  for(const stat of [0,1,2,3])other.setLevel(stat,p.baseLevels[stat]);
  other.vars[Vars.getId('tutorial')]=1000;
  other.invAdd(Inv.INV,ore,3);other.invAdd(Inv.INV,keep,1);
  World.players[2]=other;World.playerLoop.add(other.username37,other);World.gameMap.getZone(other.x,other.z,other.level).enter(other);rsbuf.addPlayer(2);other.onLogin();
  for(let i=0;i<12;i++)step(()=>{other.resetEntity(false);if(other.containsModalInterface())cancelAction(other);});
  assert(other.canAccess(),'second native actor must have finished login before banking');
  otherBank=new Banking(()=>allowInput(other),()=>true,()=>{},{...policy,area:{minX:x,maxX:x,minZ:z,maxZ:z}});
 }
 let r,interrupted=false;
 for(let i=0;i<500;i++){
  r=step(()=>{
   // Delay deposits at the shared input budget until both ordinary opens land.
   overlap ||= Boolean(other&&bankVisible(p)&&bankVisible(other));
   const result=r==='complete'?r:bank.tick(p,World.currentTick,['bank-missing-tool','bank-stored-tool'].includes(scenario));
   if(other&&otherResult==='working'){other.resetEntity(false);otherResult=otherBank.tick(other,World.currentTick,false);}
   if(scenario==='bank-single-booth-interrupted'&&!interrupted&&events.some(e=>e.name==='bank_interaction')){cancelAction(p);interrupted=true;}
   return result;
  });
  if(scenario==='bank-interrupted'&&!interrupted&&bank.deposited>0){cancelAction(p);interrupted=true;}
  if(scenario==='bank-unreachable'&&!bankVisible(p))cancelAction(p);
  if(scenario==='bank-mutation'&&bank.deposited>0&&!interrupted){p.invAdd(Inv.INV,keep,1);interrupted=true;}
  if(r!=='working'&&(!other||otherResult!=='working'))break;
 }
 if(scenario==='bank-protected-full'){assert.equal(r,'INVENTORY_BLOCKED');assert.equal(p.invTotal(Inv.INV,Obj.getId('logs')),28);}
 else if(scenario==='bank-missing-tool')assert.equal(r,'MISSING_TOOL');
 else if(scenario==='bank-stored-tool'){assert.equal(r,'complete');assert.equal(p.invTotal(Inv.INV,keep),1);assert.equal(p.invTotal(Inv.getId('bank'),keep),0);}
 else if(scenario==='bank-unreachable')assert.equal(r,'BANK_UNREACHABLE');
 else if(scenario==='bank-mutation')assert.equal(r,'INVENTORY_CHANGED');
 else {assert.equal(r,'complete',JSON.stringify({second:otherResult,overlap,secondPosition:other?[other.x,other.z]:null,secondBankVisible:other?bankVisible(other):null}));assert.equal(p.invTotal(Inv.INV,ore),0);assert.equal(p.invTotal(Inv.INV,keep),protectedBefore);}
 if(scenario!=='bank-protected-full')assert.equal(p.invTotal(Inv.INV,ore)+p.invTotal(Inv.getId('bank'),ore),owned);
 if(['bank-interrupted','bank-single-booth-interrupted'].includes(scenario)){assert(interrupted);assert(events.some(e=>e.name==='bank_retry'));}
 let concurrent=null;
 if(other){
  assert(overlap,JSON.stringify({failure:'both native bank interfaces must be open on the same tick',first:r,second:otherResult,secondVisible:bankVisible(other)}));assert.equal(otherResult,'complete');
  assert.equal(other.invTotal(Inv.INV,ore),0);assert.equal(other.invTotal(Inv.getId('bank'),ore),3);assert.equal(other.invTotal(Inv.INV,keep),1);
  assert.equal(p.invTotal(Inv.getId('bank'),ore),owned);
  const bytes=Buffer.from(other.save());assert(PlayerLoading.verify(new Packet(bytes)));assert(Buffer.from(PlayerLoading.load(other.username,new Packet(bytes),null).save()).equals(bytes));
  concurrent={actors:2,overlappingBankInterfaces:true,independentNativeDeposits:true,saveRoundTrip:true};
 }
 details={result:r,bankRetries:events.filter(e=>e.name==='bank_retry').length,oreConserved:true,concurrent};exactSave();
}else if(['resource-alternate','resource-expired-cooldown','resource-regeneration'].includes(scenario)){
 const goal=structuredClone(plan.goal),commitment=structuredClone(plan.session),oldSite=plan.site;
 s.controller.resume(World.currentTick,p);s.events.capture(p);
 for(let i=0;i<610;i++)step();
 for(let i=0;i<3;i++)s.productivity.failure('NO_REACHABLE_TREE');
 rt.discoveriesLeft=0;rt.reviewGoal(s,p,World.currentTick);
 assert.equal(s.productivity.recovery.attempts,0,'budget contention must not spend recovery attempts');assert.deepEqual(plan.failedSites,{});
 rt.discoveriesLeft=4;rt.routesLeft=8;rt.reviewGoal(s,p,World.currentTick+1);
 assert.notEqual(plan.site,oldSite,'blocked resource site must be excluded');assert.deepEqual(plan.goal,goal);assert.deepEqual(plan.session,commitment);
 assert(plan.failedSites[oldSite].until>now);assert.equal(rt.planMetrics.recoverySelections,1);assert.equal(rt.planMetrics.productiveRecoveries,0);
 // A bank acknowledgement, replayed resource label, and progress at the old
 // location cannot confirm relocation. Only subsequent native training can.
 const selections=rt.planMetrics.recoverySelections;rt.controllerEvent(s,'bank_cycle_completed');rt.controllerEvent(s,'native_resource_gain',{xpTenthsDelta:1});
 assert.equal(rt.planMetrics.productiveRecoveries,0);assert.equal(rt.planMetrics.successfulSiteChanges,0);
 if(scenario==='resource-expired-cooldown'){
  s.controller.stop?.(p);s.controller=new PlanningWait();s.activity=undefined;s.approach=false;plan.stage='blocked';plan.cooldownUntil=now+60000;
  plan.failedSites[oldSite]={until:now+60000,attempts:1,reason:'NO_VERIFIED_TRAINING_ROUTE'};
  rt.reviewGoal(s,p,World.currentTick);assert.equal(s.activity,undefined);
  for(let i=0;i<101;i++)step();rt.discoveriesLeft=4;rt.routesLeft=8;rt.reviewGoal(s,p,World.currentTick);
  assert(s.activity,'expired cooldown must permit a fresh native route/resource observation');assert.notEqual(plan.stage,'blocked',plan.reason);
 }
 if(scenario==='resource-regeneration'){
  const {nearbyLocations,treeMetadata}=await at('hallumina/Resources');const {trainingSite}=await at('hallumina/TrainingSites');const {liveSiteResources}=await at('hallumina/PlanObservation');
  const site=trainingSite(oldSite),metadata=treeMetadata();const trees=nearbyLocations(site.area.minX,site.area.maxX,site.area.minZ,site.area.maxZ).filter(l=>metadata.has(l.type)&&l.isValid());assert(trees.length);
  for(const loc of trees)World.removeLoc(loc,10);assert.equal(liveSiteResources(site,p),0);
  for(let i=0;i<15;i++)step();assert(liveSiteResources(site,p)>0,'native zone lifecycle must restore depleted trees');
 }

 const before=p.stats[8];
 for(let i=0;i<1600&&rt.planMetrics.productiveRecoveries===0;i++)step(()=>{rt.discoveriesLeft=4;rt.routesLeft=8;if(!s.events.tick(p,World.currentTick)){rt.reviewGoal(s,p,World.currentTick);s.controller.tick(p,World.currentTick);s.events.capture(p);}});
 assert(p.stats[8]>before,JSON.stringify(s.controller.snapshot(p)));assert.equal(rt.planMetrics.productiveRecoveries,1);assert.equal(s.productivity.recovery.switches,0,'same-activity site recovery is not an activity switch');
 details={nativeXpTenths:p.stats[8]-before,from:oldSite,to:plan.site,goalPreserved:true,budgetPreserved:true,productiveRecoveries:rt.planMetrics.productiveRecoveries,sameActivityProductiveRecoveries:rt.planMetrics.sameActivityProductiveRecoveries,nativeRegenerationObserved:scenario==='resource-regeneration'};exactSave();
}else if(scenario==='navigation-stalled-leg'){
 const {WorldGraph,sameTile}=await at('hallumina/WorldGraph');
 const {navigationAccess,validateNavigationRoute}=await at('hallumina/NavigationSafety');
 const {findPath}=await at('engine/GameMap');
 const full=worldGraph(),node=full.at(p),access=navigationAccess(full,p);assert(node);
 const edge=full.outgoing.get(node.id).find(e=>e.status==='confirmed'&&!e.transition&&!sameTile(p,e.exit)&&access.tile(e.entry)&&
  validateNavigationRoute(p,findPath(p.level,p.x,p.z,e.exit.x,e.exit.z),e.exit,access));assert(edge);
 // Keep one real r289 walking edge in the test graph. All walking, access and
 // collision checks along it still use the pinned engine and world map.
 const graph=new WorldGraph({...full.index,nodes:[{...node,id:0},{...full.nodes[edge.to],id:1}],edges:[{...edge,id:0,from:0,to:1}]});
 const navigation=new NavigationExecutor(edge.entry,graph,()=>true,()=>true);
 let canceled=false,coolingUntil=0,waited=0;
 for(let i=0;i<150&&navigation.state!=='ARRIVED';i++)step(()=>{
  navigation.tick(p,World.currentTick);
  if(!canceled&&p.hasWaypoints()){cancelAction(p);canceled=true;}
  const cooling=navigation.snapshot().coolingEdges[0];if(cooling)coolingUntil=cooling[1];
  if(cooling&&World.currentTick<coolingUntil){assert.equal(navigation.state,'REPLANNING');assert(!p.hasWaypoints());waited++;}
 });
 assert(canceled&&waited>0);assert.equal(navigation.state,'ARRIVED',JSON.stringify(navigation.snapshot()));assert(sameTile(p,edge.entry));
 assert.equal(navigation.metrics.replans,1);exactSave();details={canceledNativeWaypoints:true,coolingTicksObserved:waited,arrivedViaNativeWalking:true,saveRoundTrip:true};
}else if(scenario==='resource-site-rescan'){
 const {trainingSites,atSite}=await at('hallumina/TrainingSites');
 const {nearbyLocations,treeMetadata}=await at('hallumina/Resources');
 const {liveSiteResources}=await at('hallumina/PlanObservation');
 const {scoreSite}=await at('hallumina/AutonomousPlans');
 const candidates=trainingSites.filter(site=>['draynor-trees','lumbridge-trees','varrock-west-trees'].includes(site.id));
 for(const site of trainingSites)site.enabled=candidates.includes(site);
 const goal=structuredClone(plan.goal),facts=characterFacts(p,2,plan.training?.risk);
 delete plan.site;plan.stage='select';s.planReviewTick=0;
 const estimates=candidates.map(site=>({site,score:scoreSite({siteId:site.id,travelCost:Math.max(Math.abs(p.x-site.anchor.x),Math.abs(p.z-site.anchor.z)),bankCost:30,resources:site.density,congestion:0,threat:0},plan,facts,p.username,rt.planning)}));
 estimates.sort((a,b)=>b.score-a.score||a.site.id.localeCompare(b.site.id));
 for(const {site} of estimates.slice(0,2)){
  const {minX,maxX,minZ,maxZ}=site.area;
  for(const loc of nearbyLocations(minX,maxX,minZ,maxZ))if(loc.isValid()&&treeMetadata().has(loc.type))World.removeLoc(loc,20);
  assert.equal(liveSiteResources(site,p),0,'native depletion must remove the preferred resources');
 }
 rt.routesLeft=8;rt.discoveriesLeft=4;rt.reviewGoal(s,p,World.currentTick);
 assert.equal(plan.reason,'WAITING_FOR_SITE_OBSERVATIONS');assert.equal(rt.planMetrics.observations,2);
 step(()=>{rt.routesLeft=8;rt.discoveriesLeft=4;rt.reviewGoal(s,p,World.currentTick);});
 const next=estimates[2].site;
 assert.equal(plan.site,next.id,JSON.stringify(plan));assert.equal(rt.planMetrics.observations,3);assert.deepEqual(plan.goal,goal);
 const before=p.stats[8];
 for(let i=0;i<1800&&p.stats[8]===before;i++)step(()=>{rt.discoveriesLeft=4;rt.routesLeft=8;if(!s.events.tick(p,World.currentTick)){rt.reviewGoal(s,p,World.currentTick);s.controller.tick(p,World.currentTick);s.events.capture(p);}});
 assert(p.stats[8]>before&&atSite(next,p),JSON.stringify({plan,state:s.controller.snapshot(p)}));
 exactSave();details={sitesDepleted:2,observationsBeforeNextTick:2,selectedRemainingSite:next.id,goalPreserved:true,nativeXpTenths:p.stats[8]-before,saveRoundTrip:true};
}else if(scenario==='resource'){
 for(const reason of ['NO_SUITABLE_RESOURCE','NO_REACHABLE_RESOURCE','NO_REACHABLE_TREE']){
  const observation=new Productivity(0);for(let i=0;i<3;i++)observation.failure(reason);
  assert(!observation.exhausted(599));assert(observation.exhausted(600));
  assert(observation.attempt(now));assert(observation.attempt(now));assert(!observation.attempt(now));
 }
 details={boundedExhaustion:true};
}else throw Error('unknown scenario '+scenario);
console.log('HALLUMINA_ENDURANCE='+JSON.stringify({result:'PASS',scenario,syntheticInitialPrerequisites:true,sourceHashes:Object.fromEntries(['EnduranceRecovery.ts','RandomEvents.ts','PlayerbotRuntime.ts','NativeObservation.ts','EnduranceTimeline.ts','EnduranceState.ts','AutonomousPlans.ts','Productivity.ts','PlanObservation.ts'].map(f=>[f,createHash('sha256').update(fs.readFileSync('src/hallumina/'+f)).digest('hex')])),details}));
fs.rmSync(directory,{recursive:true});process.exit(0);
