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
const {default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType');
const first=JSON.parse(fs.readFileSync('../resource-test-identities.json'))[0];
const event=process.env.HALLUMINA_RESOURCE_EVENT??'none';assert(['none','genie','boxes'].includes(event));
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const snapshot=(p,id)=>({inventory:hash(p.getInventory(Inv.INV)?.items),bank:hash(p.getInventory(Inv.getId('bank'))?.items),equipment:hash(p.getInventory(Inv.WORN)?.items),xp:hash([...p.stats]),location:{x:p.x,z:p.z,level:p.level},assignment:fs.existsSync('../playerbots/activity-assignments/'+id+'.json')?hash(fs.readFileSync('../playerbots/activity-assignments/'+id+'.json','utf8')):null,goals:hash(JSON.parse(fs.readFileSync('../playerbots/resource-goals/'+id+'.json')).goals.map(({state,...g})=>g))});
const save=runtime.saveSubmitted.bind(runtime);runtime.saveSubmitted=p=>{const s=runtime.players.get(p);if(s?.id===first)fs.writeFileSync('../resource-restart-baseline.json',JSON.stringify(snapshot(p,s.id)),{mode:0o600});save(p);};
const entered=runtime.entered.bind(runtime);runtime.entered=p=>{entered(p);const s=runtime.players.get(p);if(s?.id===first&&process.env.HALLUMINA_RESOURCE_VERIFY_RESTART==='1'){const before=JSON.parse(fs.readFileSync('../resource-restart-baseline.json')),after=snapshot(p,s.id);assert.deepEqual(after,before,'Native inventory, bank, XP, equipment, location, goals or original assignment changed across restart');fs.writeFileSync('../resource-restart-confirmed.json',JSON.stringify({result:'PASS',inventory:true,bank:true,equipment:true,xp:true,location:true,goals:true,originalActivityAssignment:true}),{mode:0o600});}};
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
  if(!triggered&&normal.snapshot(p).resourceAcquisition?.goals.some(g=>g.remaining>0)){triggered=true;run('[proc,macro_event_general_spawn]',[event==='genie'?2:6]);fs.writeFileSync('../resource-controlled-event.json',JSON.stringify({kind:event,goal:normal.snapshot(p).resourceAcquisition.objective,carriedResources:normal.metrics.itemsCollected.feather}),{mode:0o600});}
  if(event==='boxes'&&triggered&&!replicated&&p.invTotal(Inv.INV,Obj.getId('macro_cube'))>0){for(let n=p.invTotal(Inv.INV,Obj.getId('macro_cube'));n<7;n++)run('[timer,macro_cube_add]');replicated=true;}
 }
 tick(world);
};
await import('../../hallumina/gameplay-entry.mjs');
