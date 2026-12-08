// Legacy event-controller regression with captured transport. Synthetic INITIAL
// native prerequisites only; registered saves remain unchanged. Not a replay of
// the two historical deaths and not authenticated population evidence.
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
const at=f=>import(pathToFileURL(process.cwd()+'/src/'+f+'.ts'));
const {default:runtime}=await at('hallumina/PlayerbotRuntime'),{PlayerLoading}=await at('engine/entity/PlayerLoading'),{default:Packet}=await at('io/Packet'),{default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType');
runtime.planning.enabled=false;
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});process.env.HALLUMINA_EVENT_ID=db.prepare("SELECT id FROM playerbot WHERE provisioning_state='ready' ORDER BY id LIMIT 1").get().id;db.close();
const receive=runtime.onMessage.bind(runtime);
runtime.onMessage=(world,message)=>{
 if(message.type==='headless_login'){
  const p=PlayerLoading.load(message.username,new Packet(message.save),null);
  // Set only the disposable fixture's initial state, before world admission.
  Object.assign(p,{x:3100,z:3253,level:0});for(const stat of [0,1,2,3,8])p.setLevel(stat,30);
  p.invClear(Inv.INV);p.invClear(Inv.WORN);p.invAdd(Inv.INV,Obj.getId('bronze_axe'),1);p.invAdd(Inv.INV,Obj.getId('bread'),1);p.invAdd(Inv.INV,Obj.getId('shrimp'),1);
  if(process.env.HALLUMINA_EVENT_SCENARIO==='event_death')p.invAdd(Inv.INV,Obj.getId('copper_ore'),1); // fourth initial item exercises native death loss
  message={...message,save:p.save()};p.cleanup();
 }
 return receive(world,message);
};
await import('./playerbot-random-events.mjs');
