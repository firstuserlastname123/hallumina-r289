// Legacy event-controller regression with captured transport. Synthetic INITIAL
// native prerequisites only; registered saves remain unchanged. Not a replay of
// the two historical deaths and not authenticated population evidence.
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const at=f=>import(pathToFileURL(process.cwd()+'/src/'+f+'.ts'));
const {default:runtime}=await at('hallumina/PlayerbotRuntime'),{PlayerLoading}=await at('engine/entity/PlayerLoading'),{default:Packet}=await at('io/Packet'),{default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType');
const {RecoveryRecords}=await at('hallumina/EnduranceRecovery');
// A negative event fixture must not become the next case's persisted hold.
const temporary=fs.mkdtempSync(path.resolve('../event-regression-'));
runtime.recoveryRecords=new RecoveryRecords(temporary);
process.once('exit',()=>fs.rmSync(temporary,{recursive:true,force:true}));
runtime.planning.enabled=false;
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});process.env.HALLUMINA_EVENT_ID=db.prepare("SELECT id FROM playerbot WHERE provisioning_state='ready' ORDER BY id LIMIT 1").get().id;db.close();
const receive=runtime.onMessage.bind(runtime);
runtime.onMessage=(world,message)=>{
 if(message.type==='headless_login'){
  const p=PlayerLoading.load(message.username,new Packet(message.save),null);
  // Set only the disposable fixture's initial state, before world admission.
  Object.assign(p,{x:3100,z:3253,level:0});for(const stat of [0,1,2,3,8,10,14])p.setLevel(stat,30);
  p.invClear(Inv.INV);p.invClear(Inv.WORN);for(const name of ['bronze_axe','bronze_pickaxe','net','bread','shrimp'])p.invAdd(Inv.INV,Obj.getId(name),1);
  if(process.env.HALLUMINA_EVENT_SCENARIO==='event_death')p.invAdd(Inv.INV,Obj.getId('copper_ore'),1); // fourth initial item exercises native death loss
  message={...message,save:p.save()};p.cleanup();
 }
 return receive(world,message);
};
await import('./playerbot-random-events.mjs');
