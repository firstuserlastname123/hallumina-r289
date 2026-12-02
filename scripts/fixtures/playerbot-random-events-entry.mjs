// Controlled native event triggers in a marked authenticated disposable world.
// Production content/probabilities are unchanged. All outcomes remain native.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:runtime}=await at('hallumina/PlayerbotRuntime'),{default:Scripts}=await at('engine/script/ScriptProvider'),{default:Runner}=await at('engine/script/ScriptRunner');
const {default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType');
const {default:World}=await at('engine/World');
const humanMode=process.env.HALLUMINA_EVENT_HUMAN==='1';
const humans=humanMode?['observer','competitor'].map(label=>JSON.parse(fs.readFileSync('../combat-'+label+'.json')).username):[];
let humanTriggered=false;
const heldBots=new Set();
const {playerVar}=await at('hallumina/CombatTargets');
const mode=process.env.HALLUMINA_EVENT_CAMPAIGN??'mixed';assert(['mixed','hold','normal','penalty','interrupt'].includes(mode));
const triggered=new Set(),replicated=new Set();
const ignored=new Map();
const tick=runtime.tick.bind(runtime);
runtime.tick=world=>{
 if(humanMode){
  for(const s of runtime.sessions.values())if(s.player?.isActive&&!s.activity&&!heldBots.has(s.id)){s.controller.tick=()=>{};heldBots.add(s.id);}
  if(!humanTriggered&&world.currentTick>=20){const pair=humans.map(name=>[...World.playerLoop.all()].find(p=>p.username===name&&!runtime.manages(p)));if(pair.every(p=>p?.isActive&&p.canAccess()&&!p.activeScript)){humanTriggered=true;pair.forEach((p,i)=>{const script=Scripts.getByName('[proc,macro_event_general_spawn]');assert(script);p.executeScript(Runner.init(script,p,null,[i===0?2:6]),true);});}}
 }
 for(const s of runtime.sessions.values()){
  const p=s.player;if(!p?.isActive||!s.desired||p.loggingOut||!p.canAccess()||p.activeScript||p.delayed||p.protect||world.currentTick<20)continue;
  const run=(name,args=[])=>{const script=Scripts.getByName(name);assert(script,name);p.executeScript(Runner.init(script,p,null,args),true);};
  const withheld=ignored.get(s.id);if(withheld&&Math.max(Math.abs(p.x-withheld.x),Math.abs(p.z-withheld.z))>16){s.events.budget=withheld.budget;ignored.delete(s.id);}
  if(!triggered.has(s.id)&&mode!=='normal'&&(s.activity||mode==='hold')){
   const id=mode==='penalty'?2:mode==='hold'||mode==='interrupt'?6:({woodcutting:6,fishing:2,mining:4,combat:3}[s.activity]);
   if(playerVar(p,'macro_event')>0)continue;
   triggered.add(s.id);if(id!==6||p.invTotal(Inv.INV,Obj.getId('macro_cube'))===0)run('[proc,macro_event_general_spawn]',[id]);
   if(mode==='penalty'){ignored.set(s.id,{budget:s.events.budget,x:p.x,z:p.z});s.events.budget=()=>false;}
  }
  if(triggered.has(s.id)&&!replicated.has(s.id)&&(s.activity==='woodcutting'||mode==='hold')&&p.canAccess()&&!p.activeScript&&!p.delayed&&!p.protect&&p.invTotal(Inv.INV,Obj.getId('macro_cube'))>0){
   for(let i=p.invTotal(Inv.INV,Obj.getId('macro_cube'));i<7;i++)run('[timer,macro_cube_add]');replicated.add(s.id);
   if(mode==='hold'){
    // Withhold decisions solely to test a genuine unresolved save/restart.
    // This does not alter native vars, items, timers or save handling.
    s.events.tick=()=>true;
   }
  }
 }
 tick(world);
 if(mode==='interrupt')for(const s of runtime.sessions.values()){
  const p=s.player;if(!p?.isActive||!s.desired||!triggered.has(s.id))continue;
  // Ordinary administrator logout while the real MOM script is suspended,
  // before delivery. The native logout/save machinery chooses what persists.
  assert.equal(p.invTotal(Inv.INV,Obj.getId('macro_cube')),0);
  assert(p.activeScript||p.delayed||p.protect);
  const event=s.events.snapshot(world.currentTick);assert.equal(event.kind,'box');assert.equal(event.nativeId,6);
  assert.equal(event.metrics.solved,0);assert.equal(event.metrics.resumptions,0);
  fs.writeFileSync('../event-review-interrupted.json',JSON.stringify({tick:world.currentTick,event,inventory:p.getInventory(Inv.INV)?.items,xpTenths:Array.from(p.stats),logoutRequested:true}),{mode:0o600});
  assert(runtime.control({command:'deactivate',id:s.id}).ok);
 }
};
await import('../../hallumina/gameplay-entry.mjs');
