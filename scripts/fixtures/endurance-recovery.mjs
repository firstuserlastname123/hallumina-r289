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
p.invAdd(Inv.INV,Obj.getId('coins'),5);p.invAdd(Inv.getId('bank'),Obj.getId('feather'),10);
World.players[1]=p;World.playerLoop.add(1n,p);World.gameMap.getZone(p.x,p.z,0).enter(p);rsbuf.addPlayer(1);p.onLogin();
const id='00000000-0000-4000-8000-000000000017',plan=createIntent(id,['woodcutting'],rt.planning);
beginPlan(plan,'draynor-trees',characterFacts(p,2),id,rt.planning);
const s={id,token:randomUUID(),username:p.username,phase:'IDLE',player:p,plan,activity:'woodcutting',desired:true,loginReceived:true,requestedAt:now,leaseTick:10000,progressTick:0,lastPosition:'',aborting:false,abortAt:0,abortAttempts:0,retryAt:0,recovery:null,preferences:['woodcutting','mining','fishing']};
rt.sessions.set(id,s);rt.players.set(p,s);rt.inventory=[{id,username:p.username,archetype:'skiller',preferences:s.preferences}];
rt.entered(p);
const originalEvent=rt.controllerEvent.bind(rt);rt.controllerEvent=(session,name,extra)=>{events.push({name,...extra});originalEvent(session,name,extra);};
observation.observeBeforeWith(player=>rt.beforeScript(player));observation.observeWith((...args)=>rt.nativeScript(...args));observation.observeDamageWith((...args)=>rt.nativeDamage(...args));observation.observeMessagesWith((...args)=>rt.nativeMessage(...args));observation.observeNpcsWith((...args)=>rt.beforeNpcScript(...args));
function native(name,args=[],target=null){const script=Scripts.getByName(name);assert(script,name);p.executeScript(Runner.init(script,p,target,args),true);}
function step(action){World.currentTick++;now+=600;p.resetEntity(false);World.processWorld();World.processNpcEventQueue();World.processNpcs();const r=action?.();World.processPlayers();World.processZones();World.processInfo();World.processCleanup();return r;}
for(let i=0;i<12;i++)step();
const exactSave=()=>{const raw=Buffer.from(p.save());assert(PlayerLoading.verify(new Packet(raw)));const q=PlayerLoading.load(p.username,new Packet(raw),null);assert(Buffer.from(q.save()).equals(raw));assert.deepEqual(eventItems(q),eventItems(p));return raw;};
let details={};
if(scenario.startsWith('death')){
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
 if(['death-event-live','death-event-dwarf-live','death-event-unverified','death-event-limit-held','death-event-bank-after-handoff'].includes(scenario)){
  native('[proc,macro_event_general_spawn]',[scenario.includes('dwarf')?3:2]);s.events.tick(p,World.currentTick);
  s.events.wait(scenario==='death-event-limit-held'?'NATIVE_EVENT_INTERACTION_LIMIT':'OWNED_EVENT_NPC_UNAVAILABLE');
  if(scenario==='death-event-limit-held')s.events.attempts=4;
  if(scenario==='death-event-unverified'){World.removeNpc(s.events.current.npc,-1);p.vars[Vars.getId('macro_event')]=0;}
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
 }else p.applyDamage(999,0);
 assert.notEqual(s.deathRecovery.state,'idle');
 if(scenario==='death-stale-proof'){assert(!s.deathRecovery.snapshot().nativeStateVerified);assert(!s.deathRecovery.snapshot().nativeScriptCompleted);}
 const pending=rt.recoveryRecords.read(id);
 if(scenario==='death-restart'){
  const restored=new DeathRecovery(pending,()=>{},()=>{},()=>now);
  assert.equal(restored.state,'manual');assert.equal(restored.reason,'RESPAWN_EVIDENCE_INTERRUPTED');
 }else if(scenario==='death-timeout'){
  rt.deathRecoveryTick(s,p,World.currentTick+121);assert.equal(s.deathRecovery.reason,'NATIVE_RESPAWN_TIMEOUT');
 }else{
  if(!['death-event','death-event-held'].includes(scenario))p.enqueueScript(Scripts.getByName('[queue,player_death]'),PlayerQueueType.ENGINE);
  for(let i=0;i<30;i++)step();
  assert(p.levels[3]>0);assert.equal(p.vars[Vars.getId('death')],0);
  assert.equal(JSON.stringify(p.getInventory(Inv.getId('bank')).items),bank);assert.deepEqual([...p.stats],xp);
  if(scenario==='death-bank-mutation')p.invAdd(Inv.getId('bank'),Obj.getId('feather'),1);
  if(scenario==='death-item-mutation')p.invAdd(Inv.INV,Obj.getId('coins'),1);
  if(scenario==='death-xp-mutation')p.stats[8]++;
  if(scenario==='death-location')Object.assign(p,{x:3228,z:3228});
  if(scenario==='death-no-receipt')s.deathRecovery.completed=false;
  rt.deathRecoveryTick(s,p,World.currentTick);
  if(scenario.startsWith('death-hostile-')){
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
  else if(['death-event-live','death-event-dwarf-live','death-event-limit-held','death-event-bank-after-handoff'].includes(scenario)){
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
  const npc=s.events.current.npc;assert(npc);World.removeNpc(npc,-1);
  p.vars[Vars.getId('macro_event')]=0; // adversarial disappearance, NOT completion evidence
  for(let i=0;i<130;i++)step(()=>s.events.tick(p,World.currentTick));
  assert.equal(s.events.reason,'OWNED_EVENT_NPC_UNAVAILABLE');assert.equal(s.events.metrics.resumptions,0);
  const hold=rt.recoveryRecords.read(id).event;assert.equal(hold.kind,kind);
  const restored=new RandomEvents(p,activity,()=>true,()=>true,()=>{});restored.restoreHold(hold);assert.equal(restored.state,'MANUAL_INTERVENTION_REQUIRED');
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
 if(scenario==='bank-missing-tool'){p.invDel(Inv.INV,keep,1);}
 const bank=new Banking(()=>true,()=>true,(name,extra)=>events.push({name,...extra}),{resources:[ore],tools:()=>[keep],area:fishingCircuit.bankArea,permitted:fishingCircuit.permitted});
 let r,interrupted=false;
 for(let i=0;i<500;i++){
  r=step(()=>bank.tick(p,World.currentTick,scenario==='bank-missing-tool'));
  if(scenario==='bank-interrupted'&&!interrupted&&bank.deposited>0){cancelAction(p);interrupted=true;}
  if(scenario==='bank-unreachable'&&!bankVisible(p))cancelAction(p);
  if(scenario==='bank-mutation'&&bank.deposited>0&&!interrupted){p.invAdd(Inv.INV,keep,1);interrupted=true;}
  if(r!=='working')break;
 }
 if(scenario==='bank-protected-full'){assert.equal(r,'INVENTORY_BLOCKED');assert.equal(p.invTotal(Inv.INV,Obj.getId('logs')),28);}
 else if(scenario==='bank-missing-tool')assert.equal(r,'MISSING_TOOL');
 else if(scenario==='bank-unreachable')assert.equal(r,'BANK_UNREACHABLE');
 else if(scenario==='bank-mutation')assert.equal(r,'INVENTORY_CHANGED');
 else {assert.equal(r,'complete');assert.equal(p.invTotal(Inv.INV,ore),0);assert.equal(p.invTotal(Inv.INV,keep),protectedBefore);}
 if(scenario!=='bank-protected-full')assert.equal(p.invTotal(Inv.INV,ore)+p.invTotal(Inv.getId('bank'),ore),owned);
 if(scenario==='bank-interrupted')assert(events.some(e=>e.name==='bank_retry'));
 details={result:r,bankRetries:events.filter(e=>e.name==='bank_retry').length,oreConserved:true};exactSave();
}else if(scenario==='resource-alternate'){
 const goal=structuredClone(plan.goal),commitment=structuredClone(plan.session),oldSite=plan.site;
 s.controller.resume(World.currentTick,p);s.events.capture(p);
 for(let i=0;i<610;i++)step();
 for(let i=0;i<3;i++)s.productivity.failure('NO_REACHABLE_TREE');
 rt.discoveriesLeft=0;rt.reviewGoal(s,p,World.currentTick);
 assert.equal(s.productivity.recovery.attempts,0,'budget contention must not spend recovery attempts');assert.deepEqual(plan.failedSites,{});
 rt.discoveriesLeft=4;rt.routesLeft=8;rt.reviewGoal(s,p,World.currentTick+1);
 assert.notEqual(plan.site,oldSite,'blocked resource site must be excluded');assert.deepEqual(plan.goal,goal);assert.deepEqual(plan.session,commitment);
 assert(plan.failedSites[oldSite].until>now);assert.equal(rt.planMetrics.recoverySelections,1);assert.equal(rt.planMetrics.productiveRecoveries,0);
 const before=p.stats[8];
 for(let i=0;i<1600&&rt.planMetrics.productiveRecoveries===0;i++)step(()=>{rt.discoveriesLeft=4;rt.routesLeft=8;if(!s.events.tick(p,World.currentTick)){rt.reviewGoal(s,p,World.currentTick);s.controller.tick(p,World.currentTick);s.events.capture(p);}});
 assert(p.stats[8]>before,JSON.stringify(s.controller.snapshot(p)));assert.equal(rt.planMetrics.productiveRecoveries,1);assert.equal(s.productivity.recovery.switches,0,'same-activity site recovery is not an activity switch');
 details={nativeXpTenths:p.stats[8]-before,from:oldSite,to:plan.site,goalPreserved:true,budgetPreserved:true};exactSave();
}else if(scenario==='resource'){
 for(const reason of ['NO_SUITABLE_RESOURCE','NO_REACHABLE_RESOURCE','NO_REACHABLE_TREE']){
  const observation=new Productivity(0);for(let i=0;i<3;i++)observation.failure(reason);
  assert(!observation.exhausted(599));assert(observation.exhausted(600));
  assert(observation.attempt(now));assert(observation.attempt(now));assert(!observation.attempt(now));
 }
 details={boundedExhaustion:true};
}else throw Error('unknown scenario '+scenario);
console.log('HALLUMINA_ENDURANCE='+JSON.stringify({result:'PASS',scenario,syntheticInitialPrerequisites:true,sourceHashes:Object.fromEntries(['EnduranceRecovery.ts','RandomEvents.ts','PlayerbotRuntime.ts','NativeObservation.ts','EnduranceTimeline.ts'].map(f=>[f,createHash('sha256').update(fs.readFileSync('src/hallumina/'+f)).digest('hex')])),details}));
fs.rmSync(directory,{recursive:true});process.exit(0);
