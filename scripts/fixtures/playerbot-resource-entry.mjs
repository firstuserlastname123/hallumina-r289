// Test-only read-only save/restart observation and controlled native event entry.
// Requires the fresh-world marker; no resource, XP, HP or position injection.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:runtime}=await at('hallumina/PlayerbotRuntime'),{default:Scripts}=await at('engine/script/ScriptProvider'),{default:Runner}=await at('engine/script/ScriptRunner');
const {heldAction}=await at('hallumina/NativeActions'),{eventItems,reconcileItemReceipts}=await at('hallumina/RandomEventRecovery');
const {default:VarPlayerType}=await at('cache/config/VarPlayerType');
const {default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType');
const selected=JSON.parse(fs.readFileSync('../resource-test-identities.json')),first=selected[0];
// Read-only receipts include rewards that finish during native logout, after
// ordinary controller ticks stop. Count outer script frames once, including bank.
const monitored=process.env.HALLUMINA_RESOURCE_MONITOR==='1',frames=new WeakMap(),nativeReceipts={};
const nativeItems=p=>{const counts={};for(const type of [Inv.INV,Inv.WORN,Inv.getId('bank')])for(const item of p.getInventory(type)?.items??[])if(item){const key=Obj.get(item.id).debugname;counts[key]=(counts[key]??0)+item.count;}return counts;};
const persistReceipts=()=>{if(monitored)fs.writeFileSync('../resource-native-receipts.json',JSON.stringify(nativeReceipts),{mode:0o600});};
const beforeScript=runtime.beforeScript.bind(runtime);runtime.beforeScript=p=>{beforeScript(p);if(monitored&&runtime.players.has(p)){const stack=frames.get(p)??[];stack.push({items:nativeItems(p),xp:[...p.stats],location:{x:p.x,z:p.z,level:p.level}});frames.set(p,stack);}};
const nativeScript=runtime.nativeScript.bind(runtime);runtime.nativeScript=(p,...args)=>{
 nativeScript(p,...args);if(!monitored||!runtime.players.has(p))return;
 const stack=frames.get(p),before=stack?.pop();if(!before||stack.length)return;
 const character=selected.indexOf(runtime.players.get(p).id)+1;assert(character>0);
 const receipt=nativeReceipts[character]??={items:{},xpTenths:Array(p.stats.length).fill(0),scripts:0,teleports:[]};receipt.scripts++;
 const after=nativeItems(p);for(const item of new Set([...Object.keys(before.items),...Object.keys(after)]))receipt.items[item]=(receipt.items[item]??0)+(after[item]??0)-(before.items[item]??0);
 for(let i=0;i<p.stats.length;i++)receipt.xpTenths[i]+=p.stats[i]-before.xp[i];
 const to={x:p.x,z:p.z,level:p.level};if(to.level!==before.location.level||Math.max(Math.abs(to.x-before.location.x),Math.abs(to.z-before.location.z))>2){receipt.teleports.push({tick:runtime.world.currentTick,from:before.location,to,script:args[0],aborted:args[1],source:args[2]});persistReceipts();}
};
const event=process.env.HALLUMINA_RESOURCE_EVENT??'none';assert(['none','genie','boxes'].includes(event));
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const snapshot=(p,id)=>({inventory:hash(p.getInventory(Inv.INV)?.items),bank:hash(p.getInventory(Inv.getId('bank'))?.items),equipment:hash(p.getInventory(Inv.WORN)?.items),xp:hash([...p.stats]),location:{x:p.x,z:p.z,level:p.level},assignment:fs.existsSync('../playerbots/activity-assignments/'+id+'.json')?hash(fs.readFileSync('../playerbots/activity-assignments/'+id+'.json','utf8')):null,goals:hash(JSON.parse(fs.readFileSync('../playerbots/resource-goals/'+id+'.json')).goals.map(({state,...g})=>g))});
const save=runtime.saveSubmitted.bind(runtime);runtime.saveSubmitted=p=>{const s=runtime.players.get(p);if(s?.id===first)fs.writeFileSync('../resource-restart-baseline.json',JSON.stringify(snapshot(p,s.id)),{mode:0o600});persistReceipts();save(p);};
const entered=runtime.entered.bind(runtime);runtime.entered=p=>{entered(p);const s=runtime.players.get(p);if(s?.id===first&&process.env.HALLUMINA_RESOURCE_CHECK_INITIAL_FEATHER==='1'){const goal=s.controller.snapshot(p).resourceAcquisition.goals.find(g=>g.item==='feather');assert.equal(p.invTotal(Inv.INV,Obj.getId('feather')),0);assert.equal(p.invTotal(Inv.getId('bank'),Obj.getId('feather')),25);assert.equal(goal.targetQuantity,100);assert.equal(goal.remaining,75);fs.writeFileSync('../resource-existing-demand.json',JSON.stringify({result:'PASS',targetQuantity:100,inventory:0,bank:25,remaining:75,earnedNativeResources:true}),{mode:0o600});}if(s?.id===first&&process.env.HALLUMINA_RESOURCE_VERIFY_RESTART==='1'){const before=JSON.parse(fs.readFileSync('../resource-restart-baseline.json')),after=snapshot(p,s.id);assert.deepEqual(after,before,'Native inventory, bank, XP, equipment, location, goals or original assignment changed across restart');fs.writeFileSync('../resource-restart-confirmed.json',JSON.stringify({result:'PASS',inventory:true,bank:true,equipment:true,xp:true,location:true,goals:true,originalActivityAssignment:true}),{mode:0o600});}};
let triggered=false,replicated=false,equipped=process.env.HALLUMINA_RESOURCE_EQUIP_EXISTING!=='1',equipPending; const tick=runtime.tick.bind(runtime);runtime.tick=world=>{
 const s=runtime.sessions.get(first),p=s?.player,normal=s?.controller;
 if(!equipped&&p?.isActive&&s.desired&&p.canAccess()&&!p.activeScript&&!p.delayed&&!p.protect){
  assert.equal(runtime.sessions.size,1,'Equipment preparation requires an isolated native character');
  const sword=Obj.getId('bronze_dagger');
  if(equipPending){
   if(p.invTotal(Inv.WORN,sword)===1){assert(reconcileItemReceipts(equipPending,eventItems(p),[{inventory:Inv.INV,id:sword,count:-1},{inventory:Inv.WORN,id:sword,count:1}]));normal.resume(world.currentTick,p);s.events.capture(p);equipped=true;fs.writeFileSync('../resource-native-equipment.json',JSON.stringify({result:'PASS',existingStarterDaggerWielded:true,nativeReceipt:true}),{mode:0o600});}
   else return;
  }else{
   assert.equal(p.invTotal(Inv.INV,sword),1,'Only an existing legitimately owned starter dagger may be wielded');
   const before=eventItems(p),slot=p.getInventory(Inv.INV).items.findIndex(i=>i?.id===sword);
   assert(heldAction(p,slot,sword,2),'Native Wield rejected');equipPending=before;return;
  }
 }
 if(event!=='none'&&p?.isActive&&s.desired&&!p.loggingOut&&p.canAccess()&&!p.activeScript&&!p.delayed&&!p.protect&&normal?.metrics.kills>0&&(normal.metrics.itemsCollected.feather??0)>0){
  const run=(name,args=[])=>{const script=Scripts.getByName(name);assert(script,name);p.executeScript(Runner.init(script,p,null,args),true);};
  if(!triggered&&!s.events.snapshot(world.currentTick).kind&&p.vars[VarPlayerType.getId('macro_event')]<=0&&normal.snapshot(p).resourceAcquisition?.goals.some(g=>g.state==='active'&&g.remaining>0)){triggered=true;run('[proc,macro_event_general_spawn]',[event==='genie'?2:6]);fs.writeFileSync('../resource-controlled-event.json',JSON.stringify({kind:event,goal:normal.snapshot(p).resourceAcquisition.objective,carriedResources:normal.metrics.itemsCollected.feather}),{mode:0o600});}
  if(event==='boxes'&&triggered&&!replicated&&p.invTotal(Inv.INV,Obj.getId('macro_cube'))>0){for(let n=p.invTotal(Inv.INV,Obj.getId('macro_cube'));n<7;n++)run('[timer,macro_cube_add]');replicated=true;}
 }
 tick(world);
};
const observations={ticks:0,fullPopulationTicks:0,routeHistogram:{},discoveryHistogram:{},expiredUncollectedBones:0},tracked=[],seenDrops=new Set();
const scene=runtime.nativeScene.bind(runtime);runtime.nativeScene=world=>{
 scene(world);
 if(process.env.HALLUMINA_RESOURCE_MONITOR!=='1'||!equipped)return;
 const active=[...runtime.sessions.values()].filter(s=>s.player?.isActive).length,expected=Number(process.env.HALLUMINA_RESOURCE_EXPECT_POPULATION??1);
 if(active===expected){
  observations.ticks++;if(expected===25)observations.fullPopulationTicks++;
  const route=runtime.config.routeBudgetPerTick-runtime.routesLeft,discovery=runtime.activities.discoveryBudgetPerTick-runtime.discoveriesLeft;
  assert(route>=0&&route<=runtime.config.routeBudgetPerTick);assert(discovery>=0&&discovery<=runtime.activities.discoveryBudgetPerTick);
  observations.routeHistogram[route]=(observations.routeHistogram[route]??0)+1;observations.discoveryHistogram[discovery]=(observations.discoveryHistogram[discovery]??0)+1;
 }
 const p=runtime.sessions.get(first)?.player;
 if(process.env.HALLUMINA_RESOURCE_OBSERVE_EXPIRY==='1'&&p?.isActive){
  const bones=Obj.getId('bones');for(let x=3184;x<=3192;x+=8)for(let z=3272;z<=3280;z+=8)for(const o of world.gameMap.getZone(x,z,0).getAllObjsSafe())if(o.type===bones&&o.isActive&&o.receiver64===p.hash64&&!seenDrops.has(o)&&tracked.length<32){seenDrops.add(o);tracked.push({obj:o,at:world.currentTick,expired:false});}
  for(const sample of tracked){if(sample.obj.isActive){sample.removedAt=undefined;continue;}if(!sample.obj.isActive&&sample.removedAt===undefined)sample.removedAt=world.currentTick;if(!sample.expired&&sample.removedAt!==undefined&&sample.removedAt-sample.at>=195){sample.expired=true;observations.expiredUncollectedBones++;}}
 }
 if(world.currentTick%50===0){fs.writeFileSync('../resource-observation.json',JSON.stringify(observations),{mode:0o600});persistReceipts();}
};
await import('../../hallumina/gameplay-entry.mjs');
