// Fresh provisioned native saves are initial state, never edited for progression.
// Captured in-memory transport only; no authenticated population/performance claim.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-disposable.json')).schemaVersion,1);
const at=f=>import(pathToFileURL(process.cwd()+'/src/'+f+'.ts'));
const {default:World}=await at('engine/World'),{default:Font}=await at('cache/config/FontType'),{default:Player}=await at('engine/entity/Player'),{PlayerLoading}=await at('engine/entity/PlayerLoading'),{default:Packet}=await at('io/Packet');
const {default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType'),{default:Vars}=await at('cache/config/VarPlayerType');
const {Travel,distance,routePermitted}=await at('hallumina/Travel'),{safeTile}=await at('hallumina/Safety');
const {default:Component}=await at('cache/config/Component'),{default:NpcType}=await at('cache/config/NpcType');
const {findPath,canTravel,reachedLoc,isMapBlocked,isLineOfWalk}=await at('engine/GameMap'),{CoordGrid}=await at('engine/CoordGrid');
const {navigationAccess}=await at('hallumina/NavigationSafety'),{worldGraph}=await at('hallumina/WorldGraph'),{default:Environment}=await at('util/Environment');
const {CollisionType}=await at('engine/routefinder/index');
const {default:LocType}=await at('cache/config/LocType');
const {default:Scripts}=await at('engine/script/ScriptProvider'),{default:Runner}=await at('engine/script/ScriptRunner'),{default:JavaRandom}=await at('util/JavaRandom');
const {default:rt,PlayerbotRuntime}=await at('hallumina/PlayerbotRuntime'),{RecoveryRecords}=await at('hallumina/EnduranceRecovery'),{ActivityAssignments}=await at('hallumina/ActivityAssignments');
const {createIntent,beginPlan,validatePlanning,AutonomousPlans}=await at('hallumina/AutonomousPlans'),{characterFacts}=await at('hallumina/PlanObservation'),{validateActivities}=await at('hallumina/ActivityConfig');
const {RandomEvents}=await at('hallumina/RandomEvents'),{inMaze}=await at('hallumina/MazeRecovery'),{eventItems}=await at('hallumina/RandomEventRecovery'),{updateNativeScene}=await at('hallumina/NativeScene');
const {eventContinue}=await at('hallumina/RandomEventInteractions');
const {cancelAction,npcAction,locationAction,inventoryAction,heldAction,bankVisible}=await at('hallumina/NativeActions');const observation=await at('hallumina/NativeObservation'),rsbuf=await at('network/rsbuf/index');
let nestedFishSource=null;
function nativeThrowRoll(){
 // Test-only control of one possible native random outcome. The unchanged
 // MAP_FINDSQUARE opcode still validates collision/line of walk and creates
 // the actual drop; no item, position or script result is injected.
 const candidates=[],origin={x:p.x,z:p.z,level:p.level};
 outer:for(let x=p.x-7;x<=p.x+7;x++)for(let z=p.z-7;z<=p.z+7;z++){
  if(x===p.x&&z===p.z||!Environment.node.members&&!World.gameMap.isFreeToPlay(x,z)||isMapBlocked(x,z,p.level)||!isLineOfWalk(p.level,x,z,p.x,p.z))continue;
  candidates.push({x,z,level:p.level});if(candidates.length===100)break outer;
 }
 const permitted=t=>distance(t,origin)<=15&&navigationAccess(worldGraph(),p).tile(t)&&safeTile(t,p);
 const safe=t=>{const path=findPath(p.level,p.x,p.z,t.x,t.z),end=path.length?CoordGrid.unpackCoord(path.at(-1)):p;return end.x===t.x&&end.z===t.z&&routePermitted(p,path,false,permitted);};
 const index=candidates.findIndex(t=>safe(t)!==(scenario==='fish-unsafe-drop'));assert(index>=0,'required native safe/unsafe throw candidate must exist');
 return (index+.5)/candidates.length;
}

const scenario=process.argv[2]??'maze',start=Number(process.argv[3]??0),started=performance.now();
JavaRandom.setSeed(28917);let entropy=28917;Math.random=()=>{entropy=(Math.imul(entropy,1664525)+1013904223)>>>0;return entropy/2**32;};
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true}),identity=db.prepare("SELECT id,username,save_ref FROM playerbot WHERE provisioning_state='ready' ORDER BY id LIMIT 1").get();db.close();assert(identity);
const original=fs.readFileSync(identity.save_ref),directory=fs.mkdtempSync(path.resolve('../maze-fish-fixture-'));
Font.load('data/pack');World.reload();World.gameMap.init();
let p=PlayerLoading.load(identity.username,new Packet(original),null);p.slot=1;p.uid=((Number(p.username37&0x1fffffn)<<11)|1)>>>0;p.isActive=true;
World.players[1]=p;World.playerLoop.add(p.username37,p);World.gameMap.getZone(p.x,p.z,p.level).enter(p);rsbuf.addPlayer(1);p.onLogin();
let now=1800000000000;Object.assign(rt,new PlayerbotRuntime(()=>now));const events=[];World.loginThread.postMessage=()=>{};World.friendThread.postMessage=()=>{};
rt.world=World;rt.ready=true;rt.target=1;rt.reconcile=()=>{};rt.planning=validatePlanning({enabled:true});
rt.activities=validateActivities({enabled:true,woodcutting:{enabled:true,maxActive:1},fishing:{enabled:true,maxActive:1},mining:{enabled:true,maxActive:1},combat:{enabled:true,maxActive:1}});
rt.recoveryRecords=new RecoveryRecords(path.join(directory,'holds'));rt.assignments=new ActivityAssignments(path.join(directory,'assignments'));rt.plans=new AutonomousPlans(path.join(directory,'plans'));
const goalActivity=scenario.startsWith('fish')?'fishing':'woodcutting';let plan=createIntent(identity.id,[goalActivity],rt.planning);beginPlan(plan,goalActivity==='fishing'?'draynor-small-net':'lumbridge-trees',characterFacts(p,2),identity.id,rt.planning);plan.session.minimumMs=7200000;plan.session.durationMs=7200000;
let s={id:identity.id,token:randomUUID(),username:p.username,phase:'IDLE',player:p,plan,activity:goalActivity,approach:true,desired:true,loginReceived:true,requestedAt:now,leaseTick:10000,progressTick:0,lastPosition:'',aborting:false,abortAt:0,abortAttempts:0,retryAt:0,recovery:null,preferences:[goalActivity]};
rt.sessions.set(s.id,s);rt.tokens.set(s.token,s);rt.players.set(p,s);rt.inventory=[{id:s.id,username:p.username,archetype:'skiller',preferences:s.preferences}];rt.entered(p);
const emit=rt.controllerEvent.bind(rt);rt.controllerEvent=(session,name,extra)=>{events.push({name,...extra});emit(session,name,extra);};
observation.observeBeforeWith((p,c)=>rt.beforeScript(p,c));observation.observeWith((...args)=>{if(args[5]?.calls.some(c=>c.name==='[proc,macro_event_bigfish_spawn]'&&c.source==='macro_event_big_fish.rs2'))nestedFishSource={name:args[1],source:args[3]};if(scenario==='maze-missing-root'&&args[1]==='[oploc1,macro_maze_complete]')args[4]=false;if(scenario==='maze-missing-exit'&&args[1]==='[mapzoneexit,0_45_71]')args[4]=false;if(scenario==='fish-missing-termination'&&args[4]&&s.events.originalTool!==undefined)args[4]=false;rt.nativeScript(...args);});observation.observeDamageWith((...args)=>rt.nativeDamage(...args));observation.observeMessagesWith((...args)=>rt.nativeMessage(...args));observation.observeNpcsWith((...args)=>rt.beforeNpcScript(...args));observation.observeInventoryWith((p,o)=>{if(scenario==='maze-missing-reward'&&o.operation==='add')return;if(scenario==='fish-unobserved'&&o.operation==='del')return;if(scenario==='fish-wrong-source'&&o.operation==='del')o={...o,context:{calls:[{name:'[proc,macro_event_bigfish_spawn]',source:'foreign.rs2'}]}};rt.nativeInventory(p,o);});
function native(name,args=[],actor=p){const script=Scripts.getByName(name);assert(script,name);actor.executeScript(Runner.init(script,actor,null,args),true);}
let afterController=()=>{};function step(drive=true){World.currentTick++;now+=600;for(const actor of World.playerLoop.all())actor.resetEntity(false);World.processWorld();World.processNpcEventQueue();World.processNpcs();if(drive)rt.tick(World);afterController();World.processPlayers();World.processZones();World.processInfo();for(const actor of World.playerLoop.all())updateNativeScene(actor);World.processCleanup();}
function walk(target,opened=0){
 const key=t=>t.x*16384+t.z,start=key(p),dest=key(target),queue=[{x:p.x,z:p.z,level:p.level}],parent=new Map([[start,null]]),tiles=new Map([[start,queue[0]]]);
 for(let i=0;i<queue.length&&!parent.has(dest);i++)for(const [dx,dz] of [[-1,0],[0,1],[1,0],[0,-1]]){const a=queue[i],t={x:a.x+dx,z:a.z+dz,level:0},k=key(t);if(parent.has(k)||t.x<3000||t.x>3120||t.z<3200||t.z>3300||!safeTile(t,p)||!canTravel(0,a.x,a.z,dx,dz,1,0,CollisionType.NORMAL))continue;parent.set(k,key(a));tiles.set(k,t);queue.push(t);}
 if(target.adjacent){const near=queue.find(t=>distance(t,target)===1);if(near)return walk(near,opened);}
 if(!parent.has(dest)&&opened<3){
  const doors=[];for(let x=(target.x-6)&~7;x<=target.x+6;x+=8)for(let z=(target.z-6)&~7;z<=target.z+6;z+=8)for(const loc of World.gameMap.getZone(x,z,0).getAllLocsSafe())if(loc.isValid()&&LocType.get(loc.type).op?.[0]==='Open')doors.push(loc);
  for(const loc of doors.sort((a,b)=>distance(a,target)-distance(b,target))){const face=queue.find(t=>distance(t,loc)<=2&&reachedLoc(0,t.x,t.z,loc.x,loc.z,loc.width,loc.length,1,loc.angle,loc.shape,LocType.get(loc.type).forceapproach));if(!face)continue;walk(face,3);assert(locationAction(p,loc,1,true));for(let i=0;i<8;i++)step(false);return walk(target,opened+1);}
 }
 assert(parent.has(dest),JSON.stringify({failure:'no safe observed native collision route',target,position:[p.x,p.z]}));const route=[];for(let k=dest;k!==start;k=parent.get(k))route.push(tiles.get(k));route.reverse();
 for(let i=0;i<route.length;i+=8){const part=route.slice(i,i+8),last=part.at(-1);cancelAction(p);p.run=0;p.queueWaypoints(part.map(t=>CoordGrid.packCoord(0,t.x,t.z)));for(let n=0;n<20&&distance(p,last)>0;n++)step(false);assert.equal(distance(p,last),0,'ordinary native walking must arrive');}
}
async function bankedSpare(){
 s.controller.stop?.(p);for(let i=0;i<8;i++)step(false);s.events.capture(p);
 const rng=JavaRandom.nextDouble;JavaRandom.nextDouble=()=>.125;const solved=s.events.metrics.resumptions;
 native('[proc,macro_event_general_spawn]',[8]);for(let i=0;i<30&&!inMaze(p);i++)step();JavaRandom.nextDouble=rng;
 const execute=p.executeScript.bind(p);p.executeScript=(script,...args)=>{const entry=script.fp>0?script.frames[0].script:script.script;const roll=JavaRandom.nextDouble;if(entry.name==='[oploc1,macro_maze_complete]')JavaRandom.nextDouble=()=>0;try{return execute(script,...args);}finally{JavaRandom.nextDouble=roll;}};
 for(let i=0;i<1250&&s.events.metrics.resumptions===solved;i++)step();p.executeScript=execute;
 assert.equal(s.events.metrics.resumptions,solved+1,'genuine native Maze reward funds the spare');assert(p.invTotal(Inv.INV,Obj.getId('coins'))>10);
 s.controller.stop?.(p);for(let i=0;i<8;i++)step(false);const origin={x:p.x,z:p.z,level:p.level};
 const gerrant=Array.from(World.npcs).find(n=>n.isActive&&n.type===NpcType.getId('gerrant'));assert(gerrant);
 walk({x:3095,z:3225,level:0});walk({x:3095,z:3240,level:0});walk({x:3095,z:3250,level:0});walk({x:3076,z:3260,level:0});walk({x:3054,z:3260,level:0});walk({x:3032,z:3255,level:0});walk({x:3017,z:3250,level:0});walk({x:gerrant.x,z:gerrant.z,level:0,adjacent:true});assert(npcAction(p,gerrant,3));
 for(let i=0;i<20&&!p.isComponentVisible(Component.getByName('shop_template:inv'));i++)step(false);
 assert(p.isComponentVisible(Component.getByName('shop_template:inv')));const shop=p.getInventory(p.vars[Vars.getId('shop')]),net=Obj.getId('net'),coins=p.invTotal(Inv.INV,Obj.getId('coins'));
 assert(inventoryAction(p,'shop_template:inv',shop.items.findIndex(i=>i?.id===net),net,2));for(let i=0;i<4;i++)step(false);
 assert.equal(p.invTotal(Inv.INV,net),2);assert(p.invTotal(Inv.INV,Obj.getId('coins'))<coins,'real shop charges coins');cancelAction(p);
 walk({x:3017,z:3250,level:0});walk({x:3032,z:3255,level:0});walk({x:3054,z:3260,level:0});walk({x:3076,z:3260,level:0});walk({x:3095,z:3250,level:0});walk({x:3095,z:3243,level:0});const {nearbyLocations}=await at('hallumina/Resources');const booth=nearbyLocations(3090,3096,3240,3246).find(l=>LocType.get(l.type).debugname==='bankbooth');assert(booth);assert(locationAction(p,booth,2));for(let i=0;i<20&&!bankVisible(p);i++)step(false);assert(bankVisible(p));
 const slot=p.getInventory(Inv.INV).items.findIndex(i=>i?.id===net);assert(inventoryAction(p,'bank_side:inv',slot,net,1));assert.equal(p.invTotal(Inv.INV,net),1);assert.equal(p.invTotal(Inv.getId('bank'),net),1);cancelAction(p);
 walk({x:3095,z:3240,level:0});walk({x:3095,z:3225,level:0});walk(origin);s.controller.resume(World.currentTick,p);s.events.capture(p);return {nativeMazeFunded:true,nativeShopPurchase:true,nativeBankDeposit:true};
}
function exactSave(){const bytes=Buffer.from(p.save());assert(PlayerLoading.verify(new Packet(bytes)));const q=PlayerLoading.load(p.username,new Packet(bytes),null);assert(Buffer.from(q.save()).equals(bytes));assert.deepEqual(eventItems(q),eventItems(p));assert(fs.readFileSync(identity.save_ref).equals(original));return bytes;}
function restart(){
 assert(!p.activeScript&&!p.delayed&&!p.protect,'restart only at a settled native script boundary');
 const goal=structuredClone(plan.goal),id=s.id,token=s.token,used=s.events.hold(World.currentTick);
 rt.stop('fixture_native_logout',s);World.removePlayer(p);
 const request=World.logoutRequests.get(p.username);assert(request?.save&&request.headlessSession===token);
 const bytes=Buffer.from(request.save);assert(PlayerLoading.verify(new Packet(bytes)));const loaded=PlayerLoading.load(identity.username,new Packet(bytes),null);assert(Buffer.from(loaded.save()).equals(bytes));const nativeState={items:eventItems(loaded),xp:[...loaded.stats],bank:JSON.stringify(loaded.getInventory(Inv.getId('bank')).items),position:[loaded.x,loaded.z,loaded.level]};assert(rt.sessions.has(id),'owner retained until save acknowledgement');
 const file=path.join(directory,'logout-'+World.currentTick+'.sav');fs.writeFileSync(file,bytes,{flag:'wx',mode:0o600});
 World.onLoginMessage({type:'player_logout',username:p.username,headlessSession:token,success:true});assert(!rt.sessions.has(id));assert(!World.logoutRequests.has(p.username));
 const planning=rt.planning,activities=rt.activities,inventory=rt.inventory;Object.assign(rt,new PlayerbotRuntime(()=>now));
 Object.assign(rt,{world:World,ready:true,target:1,planning,activities,inventory,reconcile:()=>{},recoveryRecords:new RecoveryRecords(path.join(directory,'holds')),assignments:new ActivityAssignments(path.join(directory,'assignments')),plans:new AutonomousPlans(path.join(directory,'plans'))});
 rt.control({command:'activate',id});s=rt.sessions.get(id);assert(s);
 rt.onMessage(World,{type:'headless_login',token:s.token,username:identity.username,reply:0,save:fs.readFileSync(file),staffmodlevel:0,members:true});World.processLogins();p=s.player;assert(p?.isActive);plan=s.plan;assert.deepEqual(plan.goal,goal);
 assert.deepEqual(eventItems(p),nativeState.items);assert.deepEqual([...p.stats],nativeState.xp);assert.equal(JSON.stringify(p.getInventory(Inv.getId('bank')).items),nativeState.bank);assert.deepEqual([p.x,p.z,p.level],nativeState.position); // Login legitimately resets music and other native vars.
 if(used?.maze){const restored=s.events.hold(World.currentTick);assert.equal(restored.maze.inputs,used.maze.inputs);assert.equal(restored.maze.ticks,used.maze.ticks);}
 assert(fs.readFileSync(identity.save_ref).equals(original));
 return {nativeLogout:true,capturedSaveAcknowledgement:true,newRuntimeAndNativeLoad:true,goalPreserved:true,budgetPreserved:Boolean(used?.maze)};
}
for(let i=0;i<12;i++)step(false);
const stress=scenario.endsWith('-pressure');
const workers=[],profile={},denied={route:0,discovery:0};
function measure(key,fn){
 const t=performance.now();
 try{return fn();}finally{
  const elapsed=performance.now()-t,stat=profile[key]??={calls:0,totalMs:0,maxMs:0};
  stat.calls++;stat.totalMs+=elapsed;stat.maxMs=Math.max(stat.maxMs,elapsed);
 }
}
if(stress){
 // Scale the shared budgets down with the cohort. Keep normal native training
 // live and saturate discovery by making each worker's nearby scan due.
 // Allow the ordinary initial journey to finish before the shared-spot
 // pressure begins. Otherwise the planner may legitimately switch skills.
 const fishing=goalActivity==='fishing';
 rt.config.routeBudgetPerTick=fishing?8:2;rt.activities.discoveryBudgetPerTick=fishing?4:1;
 const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});
 const trainees=db.prepare("SELECT id,username,save_ref FROM playerbot WHERE provisioning_state='ready' AND id<>? ORDER BY id LIMIT 14").all(identity.id);db.close();
 assert.equal(trainees.length,14);
 rt.target=15;rt.activities.woodcutting.maxActive=15;
 for(const [i,row] of trainees.entries()){
  const q=PlayerLoading.load(row.username,new Packet(fs.readFileSync(row.save_ref)),null);
  q.slot=i+2;q.uid=((Number(q.username37&0x1fffffn)<<11)|q.slot)>>>0;q.isActive=true;
  World.players[q.slot]=q;World.playerLoop.add(q.username37,q);World.gameMap.getZone(q.x,q.z,q.level).enter(q);rsbuf.addPlayer(q.slot);q.onLogin();
  const intent=createIntent(row.id,['woodcutting'],rt.planning);
  beginPlan(intent,'lumbridge-trees',characterFacts(q,2),row.id,rt.planning);
  const worker={...s,id:row.id,username:q.username,player:q,token:randomUUID(),plan:intent,controller:undefined,events:undefined,deathRecovery:undefined,trace:undefined,activity:'woodcutting',preferences:['woodcutting'],approach:true};
  rt.sessions.set(row.id,worker);rt.tokens.set(worker.token,worker);rt.players.set(q,worker);rt.inventory.push({id:row.id,username:q.username,archetype:'skiller',preferences:worker.preferences});rt.entered(q);
  workers.push({worker,xp:q.stats[8]});
 }
 for(let i=0;i<8;i++)step(false);
 const drive=rt.tick.bind(rt);
 const {detectEvent}=await at('hallumina/RandomEventDetector');
 let competing=false;
 for(const {worker} of workers){
  if(scenario==='fish-starved-pressure'){
   const tick=worker.events.tick.bind(worker.events);
   worker.events.tick=(actor,t)=>{
    if(competing){
     detectEvent(actor,worker.events.discover);
     if(worker.events.budget())findPath(actor.level,actor.x,actor.z,3200,3200);
    }
    return tick(actor,t);
   };
   continue;
  }
  const capture=worker.events.capture.bind(worker.events);
  worker.events.capture=actor=>{
   capture(actor);
   if(competing)detectEvent(actor,worker.events.discover);
  };
 }
 rt.tick=world=>{
  if(fishing&&rt.activities.discoveryBudgetPerTick===4&&s.events.kind==='big_fish'){
   rt.config.routeBudgetPerTick=2;rt.activities.discoveryBudgetPerTick=1;
   // Choose an initial cursor once. Subsequent grants rotate normally.
   rt.routeAfter=workers[0].worker.id;
  }
  competing=(s.events.maze?.metrics.doorCrossings>=7||s.events.kind==='big_fish'&&world.currentTick-s.events.detectedAt<115)&&!s.events.reason;
  measure('controllers',()=>drive(world));
  assert(rt.discoveriesLeft>=0&&rt.routesLeft>=0);
 };
 for(const [key,label] of [['budget','route'],['discover','discovery']]){
  const take=s.events[key];s.events[key]=()=>{const ok=take();if(!ok)denied[label]++;return ok;};
 }
 const {MazeRecovery}=await at('hallumina/MazeRecovery');
 for(const key of ['route','observe']){const f=MazeRecovery.prototype[key];MazeRecovery.prototype[key]=function(...args){return measure(key,()=>f.apply(this,args));};}
 for(const key of ['processWorld','processNpcs','processPlayers','processZones','processInfo','processCleanup']){
  const f=World[key].bind(World);World[key]=(...args)=>measure(key,()=>f(...args));
 }
 const record=rt.recordTrace.bind(rt);rt.recordTrace=(...args)=>measure('trace',()=>record(...args));
}
let other,otherIdentity,otherOriginal;
if(scenario==='maze-concurrent-pressure'){
 const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});
 other=workers.pop().worker;otherIdentity=db.prepare('SELECT username,save_ref FROM playerbot WHERE id=?').get(other.id);db.close();
 otherOriginal=fs.readFileSync(otherIdentity.save_ref);other.controller.stop?.(other.player);other.events.capture(other.player);
}
if(['maze-concurrent','maze-with-genie','fish-shared-spot'].includes(scenario)){
 const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});otherIdentity=db.prepare("SELECT id,username,save_ref FROM playerbot WHERE provisioning_state='ready' AND id<>? ORDER BY id LIMIT 1").get(identity.id);db.close();assert(otherIdentity,'requires two fresh native saves');otherOriginal=fs.readFileSync(otherIdentity.save_ref);
 const q=PlayerLoading.load(otherIdentity.username,new Packet(otherOriginal),null);q.slot=2;q.uid=((Number(q.username37&0x1fffffn)<<11)|2)>>>0;q.isActive=true;World.players[2]=q;World.playerLoop.add(q.username37,q);World.gameMap.getZone(q.x,q.z,q.level).enter(q);rsbuf.addPlayer(2);q.onLogin();
 const intent=createIntent(otherIdentity.id,[goalActivity],rt.planning);beginPlan(intent,goalActivity==='fishing'?'draynor-small-net':'lumbridge-trees',characterFacts(q,2),otherIdentity.id,rt.planning);intent.session.minimumMs=7200000;intent.session.durationMs=7200000;
 other={...s,id:otherIdentity.id,username:q.username,player:q,token:randomUUID(),plan:intent,controller:undefined,events:undefined,deathRecovery:undefined,trace:undefined,activity:goalActivity,approach:true};rt.sessions.set(other.id,other);rt.tokens.set(other.token,other);rt.players.set(q,other);rt.inventory.push({id:other.id,username:q.username,archetype:'skiller',preferences:[goalActivity]});rt.target=2;for(const a of ['woodcutting','fishing','mining','combat'])rt.activities[a].maxActive=2;rt.entered(q);
 for(let i=0;i<8;i++)step(false);other.controller.stop?.(q);other.events.capture(q);
}
function pressureReceipt(){
 if(!stress)return null;
 const producers=workers.filter(({worker,xp})=>worker.player.stats[8]>xp).length;
 return {actors:15,discoveryPerTick:1,routesPerTick:2,producers,denied,profile};
}
let details;
if(scenario.startsWith('maze')){
 const repetitions=[];for(let round=0;round<(scenario==='maze-repeat'?2:1);round++){
 if(process.env.HALLUMINA_MAZE_BASELINE==='1'){const {RandomEvents:Baseline}=await at('hallumina/BaselineRandomEvents');s.events=new Baseline(p,s.controller,()=>rt.routesLeft>0&&!!rt.routesLeft--,()=>rt.discoveriesLeft>0&&!!rt.discoveriesLeft--,(name,extra)=>rt.controllerEvent(s,name,extra));}
 s.controller.stop?.(p);for(let i=0;i<8;i++)step(false);s.events.capture(p);
 const goal=structuredClone(plan.goal),bank=JSON.stringify(p.getInventory(Inv.getId('bank')).items),xp=[...p.stats],origin={x:p.x,z:p.z,level:p.level};
 const rng=JavaRandom.nextDouble;JavaRandom.nextDouble=()=>[.125,.375,.625,.875][start];
 native('[proc,macro_event_general_spawn]',[8]);if(other)native('[proc,macro_event_general_spawn]',[scenario.startsWith('maze-concurrent')?8:2],other.player);
 for(let i=0;i<30&&!inMaze(p);i++)step();JavaRandom.nextDouble=rng;assert(inMaze(p),'native event entry required');
 const entered={x:p.x,z:p.z,level:p.level};let interrupted=false,restarted=false,restartReceipt,reverseIssued=false;
 if(scenario==='maze-restored-legacy')s.events.restoreHold({kind:'maze',id:8,reason:'UNSUPPORTED_NATIVE_EVENT_MAZE'});
 if(scenario==='maze-retry-limit'){s.events.restoreHold({kind:'maze',id:8,reason:'NATIVE_EVENT_INTERRUPTED_ON_LOGOUT',maze:{ticks:1201,inputs:64}});}
 let previousCross,desynced=false,overlap=false,reverseCooldown;
 const originalBudget=s.events.budget,originalDiscovery=s.events.discover;
 if(scenario==='maze-discovery-cutoff')s.events.discover=()=>s.events.maze?.metrics.doorCrossings>=7?false:originalDiscovery();
 if(scenario==='maze-aged-dialogue'){let gate=false;s.events.budget=()=>gate&&originalBudget();s.events.discover=()=>gate&&originalDiscovery();for(let i=0;i<650;i++)step();assert.notEqual(s.events.state,'MANUAL_INTERVENTION_REQUIRED');gate=true;}
 afterController=()=>{
  const maze=s.events.maze,q=maze?.pending;
  if(scenario==='maze-cancel-door'&&!interrupted&&q?.door&&!q.done){cancelAction(p);interrupted=true;}
  if(['maze-wrong-way','maze-backtrack','maze-backtrack-route'].includes(scenario)&&!reverseIssued&&previousCross&&World.currentTick-previousCross.at>=4){
   const d=previousCross.door,loc=World.getLoc(d.loc.x,d.loc.z,0,d.type);
   if(loc){reverseIssued=true;const route=maze.route.bind(maze);maze.route=()=>{maze.route=route;reverseIssued=true;return scenario==='maze-backtrack-route'?null:[{to:previousCross.from,door:d}];};}
  }
  if(['maze-shrine-cancel','maze-shrine-never'].includes(scenario)&&q&&!q.door&&!q.done&&!q.started&&(!interrupted||scenario==='maze-shrine-never')){cancelAction(p);interrupted=true;}
  if(scenario==='maze-desync'&&!desynced&&maze?.moving&&!p.activeScript&&!p.delayed){const side=[[-1,0],[0,1],[1,0],[0,-1]].find(([dx,dz])=>canTravel(0,p.x,p.z,dx,dz,1,0,CollisionType.NORMAL)&&inMaze({x:p.x+dx,z:p.z+dz,level:0}));assert(side);cancelAction(p);p.queueWaypoints([CoordGrid.packCoord(0,p.x+side[0],p.z+side[1])]);desynced=true;}
  if(scenario==='maze-unrelated-dialogue'&&!overlap&&maze?.metrics.doorCrossings>1&&!p.activeScript&&!p.delayed&&!p.protect){native('[proc,mesbox]',['Unrelated native dialogue must not be continued.']);overlap=true;}
  if(scenario==='maze-overlap'&&!overlap&&maze?.metrics.doorCrossings>1&&!p.activeScript&&!p.delayed&&!p.protect){native('[proc,macro_event_general_spawn]',[2]);assert.equal(p.vars[Vars.getId('macro_event')],8,'native content must reject overlapping general events');overlap=true;}
  if(q?.door&&q.done&&!previousCross&&(['maze-backtrack','maze-backtrack-route','maze-backtrack-cooldown'].includes(scenario)?LocType.get(q.door.type).debugname==='macro_maze_walllow':(LocType.get(q.door.type).debugname??'').includes('safe')))previousCross={...q,at:World.currentTick};
  if(scenario==='maze-backtrack-cooldown'&&previousCross&&!reverseCooldown&&World.currentTick-previousCross.at>=4){
   const {door,to}=previousCross;
   if(World.getLoc(door.loc.x,door.loc.z,0,door.type)){
    // Model the directional cooldown produced by two interrupted inputs. Suppress
    // the primary route during this interval to exercise the native fallback.
    const until=World.currentTick+12,id=door.id+':'+to,route=maze.route.bind(maze);
    maze.cooldowns.set(id,until);maze.route=actor=>World.currentTick<until?null:route(actor);
    reverseCooldown={until,doorInputs:maze.metrics.doorInputs,backtracks:maze.metrics.backtrackAttempts};
   }
  }else if(reverseCooldown&&World.currentTick<reverseCooldown.until){
   assert.equal(maze.metrics.doorInputs,reverseCooldown.doorInputs,'Maze fallback issued a native input during the directional door cooldown');
   assert.equal(maze.metrics.backtrackAttempts,reverseCooldown.backtracks,'Maze fallback selected an unavailable directional door');
  }
 };

 for(let i=0;i<1300&&s.events.metrics.resumptions===round&&s.events.state!=='MANUAL_INTERVENTION_REQUIRED';i++){
  step();
  if(scenario==='maze-restart'&&!restarted&&s.events.maze?.metrics.doorCrossings>=3&&!p.activeScript&&!p.protect&&!p.delayed){restartReceipt=restart();restarted=true;}
  if(process.env.HALLUMINA_FIXTURE_TRACE==='1'&&i%20===0)console.log('TRACE='+JSON.stringify({tick:World.currentTick,x:p.x,z:p.z,script:p.activeScript?.script.name,event:s.events.snapshot(World.currentTick)}));
 }
 afterController=()=>{};
 if(stress)console.log('PRESSURE='+JSON.stringify({pressure:pressureReceipt(),event:s.events.snapshot(World.currentTick),tile:[p.x,p.z]}));
 if(process.env.HALLUMINA_MAZE_BASELINE==='1'){assert.equal(s.events.reason,'NATIVE_EVENT_SCRIPT_TIMEOUT');assert.equal(s.events.metrics.resumptions,0);assert.deepEqual([...p.stats],xp);assert.deepEqual(plan.goal,goal);exactSave();console.log('HALLUMINA_MAZE_BASELINE='+JSON.stringify({baseline:'db9b1e4',result:'REPRODUCED',reason:s.events.reason,ageTicks:s.events.snapshot(World.currentTick).ageTicks,attempts:s.events.snapshot(World.currentTick).attempts,saveRoundTrip:true}));process.exit(0);}
 if(['maze-discovery-cutoff','maze-missing-root','maze-missing-exit','maze-missing-reward','maze-retry-limit','maze-shrine-never','maze-unrelated-dialogue'].includes(scenario)){
  assert.equal(s.events.metrics.resumptions,0);assert.equal(s.events.state,'MANUAL_INTERVENTION_REQUIRED');
  assert(['NATIVE_MAZE_COMPLETION_UNVERIFIED','NATIVE_MAZE_REWARD_UNVERIFIED','UNEXPLAINED_EVENT_INVENTORY_CHANGE','NATIVE_EVENT_RETRY_LIMIT','NATIVE_MAZE_DEADLINE','NATIVE_MAZE_INTERACTION_LIMIT','OVERLAPPING_NATIVE_EVENT','NATIVE_MAZE_UNRELATED_DIALOGUE','NATIVE_MAZE_RESYNC_LIMIT','NO_OBSERVED_MAZE_ROUTE'].includes(s.events.reason));const reason=s.events.reason;assert(s.events.snapshot(World.currentTick).attempts<=64);if(scenario==='maze-shrine-never'){assert(interrupted,'the native shrine input must actually be canceled');assert(s.events.maze.metrics.shrineInputs>0&&s.events.maze.metrics.shrineInputs<=6);assert.equal(s.events.maze.snapshot().nativeShrineCompleted,false);}if(scenario==='maze-unrelated-dialogue'){assert(overlap,'the unrelated native dialogue must actually be presented');assert.equal(reason,'NATIVE_MAZE_UNRELATED_DIALOGUE');}
  const firstHold=s.trace.snapshot().firstHold;
  if(scenario==='maze-discovery-cutoff'){
   assert.equal(reason,'NATIVE_EVENT_RETRY_LIMIT');assert.equal(firstHold.elapsedTicks,1201);
   assert(firstHold.attempts<64&&firstHold.maze.crossings===7&&firstHold.maze.discoveryDenied>400);
   assert.equal(firstHold.maze.stage,'discovery_budget');
  }
  for(let i=0;i<100;i++)step();assert.equal(s.events.reason,reason);assert.deepEqual(s.trace.snapshot().firstHold,firstHold);
  exactSave();details={held:true,reason,firstHold,nativeProgressNeverFabricated:true,saveRoundTrip:true,shrineInputs:s.events.maze?.metrics.shrineInputs??0,shrineInputCanceled:interrupted,unrelatedDialoguePresented:overlap,nativeShrineCompleted:s.events.maze?.snapshot().nativeShrineCompleted??false};
 }else{
 assert.equal(s.events.metrics.resumptions,round+1,JSON.stringify({position:{x:p.x,z:p.z,level:p.level},event:s.events.snapshot(World.currentTick)}));
 assert.deepEqual({x:p.x,z:p.z,level:p.level},origin);assert.equal(p.vars[Vars.getId('macro_event')],0);assert.deepEqual([...p.stats],xp);assert.equal(JSON.stringify(p.getInventory(Inv.getId('bank')).items),bank);assert.deepEqual(plan.goal,goal);
 const history=s.events.history.at(-1);assert(history.maze.nativeShrineCompleted&&history.maze.nativeExitCompleted);assert(history.maze.doorCrossings>0);if(scenario==='maze-cancel-door'){assert(interrupted);assert(history.maze.interruptedInputs>0);}if(scenario==='maze-wrong-way'){assert(reverseIssued);assert(history.maze.rejections>0);}if(scenario==='maze-restart')assert(restarted);
 if(stress){
  assert(history.ageTicks<=1200&&history.attempts<=64);
  assert(history.maze.discoveryDenied>0&&history.maze.rewardOperations===3);
  assert(pressureReceipt().producers>0&&rt.metrics.controllerErrors===0);
 }
 if(scenario==='maze-overlap')assert(overlap);
 if(scenario==='maze-aged-dialogue'){assert(history.ageTicks>=650);assert(history.maze.budgetWaits>0);}
 if(['maze-backtrack','maze-backtrack-route'].includes(scenario)){assert(reverseIssued);assert(history.maze.backtracks>0);if(scenario==='maze-backtrack-route')assert(history.maze.backtrackAttempts>0);}
 if(scenario==='maze-desync'){assert(desynced);assert(history.maze.walkRetries>0);}
 if(scenario==='maze-backtrack-cooldown')assert(reverseCooldown,'a live native door must enter the directional cooldown reproduction');
 if(scenario==='maze-shrine-cancel'){assert(interrupted);assert(history.maze.shrineRetries>0);assert(history.maze.shrineInputs>1);}
 if(other){for(let i=0;i<1200&&other.events.metrics.resumptions===0&&other.events.state!=='MANUAL_INTERVENTION_REQUIRED';i++)step();assert.equal(other.events.metrics.resumptions,1,JSON.stringify(other.events.snapshot(World.currentTick)));const xp=other.player.stats[8];for(let i=0;i<1200&&other.player.stats[8]===xp;i++)step();assert(other.player.stats[8]>xp);const bytes=Buffer.from(other.player.save()),loaded=PlayerLoading.load(otherIdentity.username,new Packet(bytes),null);assert(Buffer.from(loaded.save()).equals(bytes));assert(fs.readFileSync(otherIdentity.save_ref).equals(otherOriginal));}

 const before=p.stats[8];for(let i=0;i<1600&&p.stats[8]===before;i++)step();assert(p.stats[8]>before,JSON.stringify(s.controller.snapshot(p)));
 exactSave();details={entered,ageTicks:history.ageTicks,attempts:history.attempts,pressure:pressureReceipt(),nativeMaze:history.maze,nativeReturn:true,goalPreserved:true,nativeXpTenthsAfter:p.stats[8]-before,saveRoundTrip:true,backtrackCooldownExercised:Boolean(reverseCooldown),restart:restartReceipt??null,concurrent:other?{actors:2,otherEvent:scenario.startsWith('maze-concurrent')?'maze':'genie',nativeCompletion:true,subsequentNativeXp:true,saveRoundTrip:true}:null};
 }
 repetitions.push(details);
 }
 if(scenario==='maze-repeat')details={repetitions,saveRoundTrip:true};
}else if(scenario.startsWith('axe')){
 const axe=Obj.getId('bronze_axe'),handle=Obj.getId('macro_hatchethandle'),head=Obj.getId('macro_bronze_hatchethead');
 if(scenario==='axe-worn'){
  const slot=p.getInventory(Inv.INV).items.findIndex(i=>i?.id===axe);
  assert(heldAction(p,slot,axe,2));
  for(let i=0;i<5;i++)step(false);
  assert.equal(p.invTotal(Inv.WORN,axe),1);
  s.controller.resume(World.currentTick,p);s.events.capture(p);
 }
 const xp=p.stats[8];
 for(let i=0;i<1800&&!(p.stats[8]>xp&&p.target&&'shape' in p.target);i++)step();
 assert(p.stats[8]>xp&&p.target&&'shape' in p.target,'ordinary woodcutting required');
 const goal=structuredClone(plan.goal),bank=JSON.stringify(p.getInventory(Inv.getId('bank')).items);
 const opcodes=[];
 if(scenario==='axe-foreign-reattach'){
  const nativeScript=rt.nativeScript.bind(rt);
  rt.nativeScript=(actor,name,aborted,source,...args)=>{
   if(actor===p&&name.startsWith('[opheldu,macro_'))source='foreign.rs2';
   nativeScript(actor,name,aborted,source,...args);
  };
 }
 const observe=rt.nativeInventory.bind(rt);
 rt.nativeInventory=(actor,o)=>{
  if(actor===p&&[axe,head,handle].includes(o.item)){
   opcodes.push([o.operation,Obj.get(o.item).debugname,o.delta,o.context.calls.at(-1)]);
   if(o.item===axe&&o.operation==='del'){
    if(scenario==='axe-foreign')o={...o,context:{calls:[{name:'[proc,macro_event_lost_axe_spawn]',source:'foreign.rs2'}]}};
    if(scenario==='axe-duplicate')observe(actor,o);
   }
  }
  observe(actor,o);
 };
 const calls=[],receipt=s.events.receipt.bind(s.events);
 s.events.receipt=changes=>{calls.push(changes.map(c=>[c.inventory,Obj.get(c.id).debugname,c.count]));receipt(changes);};
 const rng=JavaRandom.nextDouble;JavaRandom.nextDouble=()=>.23;
 for(let i=0;i<40&&!p.invTotal(Inv.INV,handle)&&!p.invTotal(Inv.WORN,handle);i++){
  const timer=p.timers.get(Scripts.getByName('[timer,general_macro_events]').id);
  p.afkEventReady=!(timer&&World.currentTick+1>=timer.clock+timer.interval);
  step();
 }
 JavaRandom.nextDouble=rng;p.afkEventReady=false;
 assert.equal(p.invTotal(Inv.INV,handle)+p.invTotal(Inv.WORN,handle),1,JSON.stringify(s.events.snapshot(World.currentTick)));
 for(let i=0;i<180&&!s.events.metrics.resumptions&&!s.events.reason;i++)step();
 const event=s.events.history.at(-1)??s.events.snapshot(World.currentTick);
 console.log('AXE='+JSON.stringify({event,calls,opcodes}));
 if(['axe-foreign','axe-duplicate','axe-foreign-reattach'].includes(scenario)){
  assert.equal(s.events.metrics.resumptions,0);assert.equal(event.reason,'UNEXPLAINED_EVENT_INVENTORY_CHANGE');
  for(let i=0;i<40;i++)step();
  assert.equal(s.events.reason,event.reason);exactSave();
  if(scenario==='axe-foreign-reattach'){assert.equal(event.attempts,2);assert.equal(p.invTotal(Inv.INV,axe),1);}
  details={held:true,reason:event.reason,firstHold:s.trace.snapshot().firstHold,opcodes,calls,saveRoundTrip:true};
 }else{
 assert.equal(s.events.metrics.resumptions,1);
 assert.equal(p.invTotal(Inv.INV,axe),1);
 assert.equal(p.invTotal(Inv.WORN,axe),0);
 assert.equal(calls.length,scenario==='axe-worn'?4:3);
 assert.equal(event.attempts,scenario==='axe-worn'?3:2);
 if(scenario==='axe')assert(event.items.every(i=>i.count===0));
 for(const item of [head,handle])assert.equal(p.invTotal(Inv.INV,item)+p.invTotal(Inv.WORN,item),0);
 assert.deepEqual(plan.goal,goal);assert.equal(JSON.stringify(p.getInventory(Inv.getId('bank')).items),bank);
 const before=p.stats[8];for(let i=0;i<900&&p.stats[8]===before;i++)step();
 assert(p.stats[8]>before);exactSave();details={opcodes,calls,attempts:event.attempts,items:event.items,goalPreserved:true,saveRoundTrip:true,nativeXpTenthsAfter:p.stats[8]-before};
 }
}else if(scenario==='fish-ended-after-progress'){
 const before=p.stats[10];for(let i=0;i<2000&&p.stats[10]===before;i++)step();
 assert(p.stats[10]>before&&p.target&&'nid' in p.target,'initial native catch and target required');
 const goal=structuredClone(plan.goal),caught=p.stats[10],interruptions=s.controller.metrics.failedInteractions;
 cancelAction(p);
 for(let i=0;i<15&&!events.some(e=>e.name==='native_gathering_action_ended');i++)step();
 assert(events.some(e=>e.name==='native_gathering_action_ended'),'settled catch must end with a native progress observation');
 assert.equal(s.controller.metrics.failedInteractions,interruptions);
 for(let i=0;i<700&&p.stats[10]===caught;i++)step();
 assert(p.stats[10]>caught);assert.deepEqual(plan.goal,goal);exactSave();
 details={nativeXpBeforeInterruption:caught-before,nativeXpAfterInterruption:p.stats[10]-caught,goalPreserved:true,saveRoundTrip:true};
}else if(scenario.startsWith('fish')){
 const before=p.stats[10];
 for(let i=0;i<2000&&(p.stats[10]===before||!p.target||!('nid' in p.target)||other&&(!other.player.target||distance(other.player,p)>4));i++)step();
 assert(p.stats[10]>before,JSON.stringify({failure:'native fishing must precede the event',tools:p.getInventory(Inv.INV).items,plan,event:s.events.snapshot(World.currentTick),controller:s.controller.snapshot(p)}));assert(p.invTotal(Inv.INV,Obj.getId('net'))>0);
 const acquisition=scenario==='fish-banked'?await bankedSpare():null;
 if(acquisition){for(let i=0;i<600&&(!p.target||!('nid' in p.target));i++)step();assert(p.target&&'nid' in p.target);}
 const goal=structuredClone(plan.goal),bank=JSON.stringify(p.getInventory(Inv.getId('bank')).items),solved=s.events.metrics.resumptions;
 const {visibleDrop}=await at('hallumina/Looting');
 let dropReceipt;
 const add=World.addObj.bind(World);
 World.addObj=(o,receiver,lifetime)=>{
  add(o,receiver,lifetime);
  if(o.type===Obj.getId('net')&&receiver===p.hash64){
   assert(visibleDrop(p,o,false));if(other)assert(!visibleDrop(other.player,o,false));
   dropReceipt={tick:World.currentTick,lifetime,own:true,offset:[o.x-p.x,o.z-p.z],object:o};
  }
 };
 const executeFish=p.executeScript.bind(p);p.executeScript=(state,...args)=>{
  const calls=[state.script,...state.frames.slice(0,state.fp).map(f=>f.script)],random=Math.random;
  if(calls.some(s=>s.name==='[proc,macro_event_bigfish_spawn]'&&s.fileName==='macro_event_big_fish.rs2'))Math.random=()=>nativeThrowRoll();
  try{return executeFish(state,...args);}finally{Math.random=random;}
 };
 const rng=JavaRandom.nextDouble;JavaRandom.nextDouble=()=>0;
 const spot=p.target;cancelAction(p);assert(npcAction(p,spot,1),'ordinary Net click required');
 const bystanderXp=other?.player.stats[10];
 if(other){
  const q=other.player;cancelAction(q);assert(npcAction(q,spot,1),'second angler must use the same native spot');assert.equal(q.target,spot);
  // Observe the native variant on the second angler's target before either
  // controller gets another turn to invalidate the transformed fishing spot.
  const {detectEvent}=await at('hallumina/RandomEventDetector');
  const processInteraction=q.processInteraction.bind(q);
  q.processInteraction=()=>{};
  const advance=World.processPlayers.bind(World);let sawBigFish=false;
  World.processPlayers=()=>{
   advance();
   if(NpcType.get(spot.type).debugname==='macro_bigfish'&&q.target===spot){
    sawBigFish=true;
    assert.notEqual(detectEvent(q,()=>false)?.kind,'big_fish','shared native spot does not prove this angler lost their tool');
    q.processInteraction=processInteraction;
   }
  };
  afterController=()=>{if(sawBigFish){World.processPlayers=advance;afterController=()=>{};}};
  other.sharedSpotObserved=()=>sawBigFish;
 }
 for(let i=0;i<40&&!nestedFishSource;i++){const timer=p.timers.get(Scripts.getByName('[timer,general_macro_events]').id);p.afkEventReady=!(timer&&World.currentTick+1>=timer.clock+timer.interval);step();}
 JavaRandom.nextDouble=rng;p.afkEventReady=false;assert(nestedFishSource,'nested native Big Fish procedure must execute');
 if(other)assert(other.sharedSpotObserved(),'the second angler must observe the transformed spot while still targeting it');
 const nestedTick=World.currentTick;
 let cancelled=false,restartReceipt;
 if(scenario==='fish-delayed-scan')for(let i=0;i<45;i++)step(false);
 if(['fish-expired','fish-banked'].includes(scenario)){for(let i=0;i<180;i++)step(false);}
 if(scenario==='fish-restart'){for(let i=0;i<40&&(p.activeScript||p.delayed||p.protect);i++){eventContinue(p,true);step(false);}restartReceipt=restart();}
 afterController=()=>{if(scenario==='fish-cancel-pickup'&&!cancelled&&s.events.head){cancelAction(p);s.events.head.deadline=World.currentTick;cancelled=true;}};
 for(let i=0;i<180&&s.events.metrics.resumptions===solved&&s.events.state!=='MANUAL_INTERVENTION_REQUIRED';i++)step();
 afterController=()=>{};
 const drop=dropReceipt&&{tick:dropReceipt.tick,lifetime:dropReceipt.lifetime,own:dropReceipt.own,offset:dropReceipt.offset,
  delayFromSpawn:dropReceipt.tick-nestedTick,remaining:dropReceipt.object.lifecycleTick};
 if(scenario!=='fish-restart'){assert(drop?.own&&drop.delayFromSpawn>0);assert.equal(drop.lifetime,100);}
 if(stress)console.log('PRESSURE='+JSON.stringify({pressure:pressureReceipt(),event:s.events.snapshot(World.currentTick),drop}));
 if(['fish-expired','fish-unobserved','fish-wrong-source','fish-missing-termination','fish-restart','fish-unsafe-drop'].includes(scenario)){
  assert.equal(s.events.metrics.resumptions,0);assert.equal(s.events.state,'MANUAL_INTERVENTION_REQUIRED',JSON.stringify(s.events.snapshot(World.currentTick)));
  const reason=s.events.reason;if(scenario==='fish-expired'){
   assert.equal(reason,'OWNED_FISHING_TOOL_UNAVAILABLE');const hold=s.trace.snapshot().firstHold;
   assert.equal(hold.attempts,0);assert.equal(hold.tool.lossTick,drop.tick);assert.equal(hold.tool.bankSpare,false);
   assert.equal(hold.items.find(i=>i.item==='net').count,-1);
   assert.notEqual(hold.script?.name,'[timer,general_macro_events]');
  }
  if(scenario==='fish-unsafe-drop')assert.equal(reason,'FISHING_TOOL_OUTSIDE_APPROVED_ROUTE');assert(['OWNED_FISHING_TOOL_UNAVAILABLE','NATIVE_FISHING_TOOL_LOSS_UNOBSERVED','UNEXPLAINED_EVENT_INVENTORY_CHANGE','NATIVE_FISHING_EVENT_COMPLETION_UNVERIFIED','NATIVE_EVENT_INTERRUPTED_ON_LOGOUT','FISHING_TOOL_OUTSIDE_APPROVED_ROUTE'].includes(reason));for(let i=0;i<100;i++)step();assert.equal(s.events.reason,reason);exactSave();details={held:true,reason,drop,firstHold:s.trace.snapshot().firstHold,nestedFishSource,saveRoundTrip:true,restart:restartReceipt??null};
 }else{
 assert.equal(s.events.metrics.resumptions,solved+1,JSON.stringify({position:{x:p.x,z:p.z},event:s.events.snapshot(World.currentTick)}));
 if(stress){assert(pressureReceipt().producers>0);assert(denied.discovery+denied.route>0);}
 if(scenario==='fish-delayed-scan')assert(s.events.history.at(-1).ageTicks>=45);
 if(scenario!=='fish-banked')assert.equal(p.invTotal(Inv.INV,Obj.getId('net')),1);assert(events.some(e=>e.name==='native_big_fish_tool_loss'));assert.deepEqual(plan.goal,goal);if(scenario!=='fish-banked')assert.equal(JSON.stringify(p.getInventory(Inv.getId('bank')).items),bank);
 const after=p.stats[10];for(let i=0;i<700&&p.stats[10]===after;i++)step();assert(p.stats[10]>after,'native Fishing XP must resume after genuine tool recovery');
 if(scenario==='fish-banked'){assert.equal(p.invTotal(Inv.INV,Obj.getId('net')),1);assert.equal(p.invTotal(Inv.getId('bank'),Obj.getId('net')),0);assert(events.some(e=>e.name==='native_tool_withdrawn'));}
 let concurrent=null;
 if(other){
  const q=other.player;
  for(let i=0;i<700&&q.stats[10]===bystanderXp;i++)step();
  assert(q.stats[10]>bystanderXp,'the second angler must continue earning native Fishing XP');
  assert.equal(other.events.metrics.encountered,0);assert.equal(q.invTotal(Inv.INV,Obj.getId('net')),1);
  const bytes=Buffer.from(q.save());assert(Buffer.from(PlayerLoading.load(otherIdentity.username,new Packet(bytes),null).save()).equals(bytes));
  assert(fs.readFileSync(otherIdentity.save_ref).equals(otherOriginal));
  concurrent={actors:2,bystanderNativeXpTenths:q.stats[10]-bystanderXp,bystanderEventEncounters:0,bystanderSaveRoundTrip:true};
 }
 exactSave();details={drop,attempts:s.events.history.at(-1).attempts,ageTicks:s.events.history.at(-1).ageTicks,tool:s.events.history.at(-1).tool,pressure:pressureReceipt(),acquisition,nestedFishSource,nativeLossObserved:true,ownedDropRecovered:scenario!=='fish-banked',bankedSpareWithdrawn:scenario==='fish-banked',nativeXpTenthsAfter:p.stats[10]-after,goalPreserved:true,saveRoundTrip:true,cancelled,concurrent};
 }
}else if(scenario==='recovery-cross'){
 const initial=p.stats[8];for(let i=0;i<900&&p.stats[8]===initial;i++)step();assert(p.stats[8]>initial);
 s.controller.stop?.(p);for(let i=0;i<8;i++)step(false);s.events.capture(p);
 // Controlled coordinator exclusions model independently blocked same-skill
 // sites. Native navigation and actual subsequent Fishing still run unchanged.
 const {trainingSites}=await at('hallumina/TrainingSites');for(const site of trainingSites.filter(t=>t.activity==='woodcutting'))plan.failedSites[site.id]={until:now+600000,attempts:1,reason:'NO_VERIFIED_TRAINING_ROUTE'};
 rt.activities.mining.enabled=false;rt.activities.combat.enabled=false;s.approach=true;s.planReviewTick=0;s.controller.paused=false;s.controller.state='ROUTE_BLOCKED';s.controller.reason='ROUTE_UNREACHABLE';
 rt.discoveriesLeft=4;rt.routesLeft=8;rt.reviewGoal(s,p,World.currentTick);assert.equal(s.activity,'fishing',JSON.stringify({state:s.controller.snapshot(p),plan,phase:s.phase,approach:s.approach,recovery:s.recovery,planReview:s.planReviewTick,tick:World.currentTick,planningSafe:s.controller.planningSafe?.(p),active:p.activeScript?.script.name,delayed:p.delayed,access:p.canAccess(),waypoints:p.hasWaypoints()}));assert.equal(rt.productivityMetrics.activitySwitches,1);assert.equal(rt.productivityMetrics.confirmedProductiveSwitches,0);assert.equal(rt.planMetrics.productiveRecoveries,0);
 rt.controllerEvent(s,'bank_cycle_completed');rt.controllerEvent(s,'native_resource_gain',{xpTenthsDelta:1});assert.equal(rt.productivityMetrics.confirmedProductiveSwitches,0);assert.equal(rt.planMetrics.productiveRecoveries,0);
 const xp=p.stats[10];for(let i=0;i<1800&&rt.planMetrics.productiveRecoveries===0;i++)step();assert(p.stats[10]>xp);assert.equal(rt.planMetrics.productiveRecoveries,1);assert.equal(rt.productivityMetrics.confirmedProductiveSwitches,1);assert.equal(rt.planMetrics.sameActivityProductiveRecoveries,0);
 exactSave();details={controlledCoordinatorExclusions:true,nativeFishingXpTenths:p.stats[10]-xp,selectedCrossActivity:1,confirmedNativeRecovery:1,bankAndReplayedLabelCannotConfirm:true,saveRoundTrip:true};
}else throw Error('unknown scenario '+scenario);
console.log('HALLUMINA_MAZE_FISH='+JSON.stringify({result:'PASS',scenario,start,transport:'in-memory native character loaded from fresh provisioned save; stored save unchanged',realElapsedMs:performance.now()-started,details}));
fs.rmSync(directory,{recursive:true});process.exit(0);
