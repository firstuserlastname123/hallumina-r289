// Deliberate disposable death test: ordinary inputs expose an authenticated
// character to a real jail guard. Production Combat never selects this target.
// No HP/damage/XP/item/position/clock injection or death recovery is performed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:runtime}=await at('hallumina/PlayerbotRuntime');
const {default:World}=await at('engine/World');
const {default:NpcType}=await at('cache/config/NpcType');
const {default:ObjType}=await at('cache/config/ObjType');
const {default:InvType}=await at('cache/config/InvType');
const {default:VarPlayerType}=await at('cache/config/VarPlayerType');
const {findPath}=await at('engine/GameMap');
const {CoordGrid}=await at('engine/CoordGrid');
const {heldAction,npcAction,cancelAction}=await at('hallumina/NativeActions');
const entered=runtime.entered.bind(runtime);
runtime.entered=p=>{
 if(!runtime.manages(p))return;entered(p);
 const session=runtime.players.get(p),normal=session.controller;assert.equal(normal.activity,'combat');
 const dagger=ObjType.getId('bronze_dagger'),deathVar=VarPlayerType.getId('death');
 const owned=()=>[InvType.INV,InvType.WORN,InvType.getId('bank')].reduce((n,inv)=>n+p.invTotal(inv,dagger),0);
 const initialOwned=owned();assert.equal(initialOwned,1);
 const route=process.env.HALLUMINA_COMBAT_DEATH_FROM_BANK==='1'?[{x:3100,z:3253},{x:3118,z:3244},{x:3128,z:3238}]:[{x:3223,z:3237},{x:3201,z:3237},{x:3184,z:3236},{x:3163,z:3238},{x:3142,z:3238},{x:3128,z:3238}];
 const history=[],scripts=new Set(),animations=new Set();
 let equipped=false,target,attackAt=0,lethalAt=0,deathTile,completeAt=0,done=false,previous='';
 const observeDeath=tick=>{
  if(!lethalAt){lethalAt=tick;deathTile={x:p.x,z:p.z};}
  if(p.levels[3]>0&&p.vars[deathVar]===0&&Math.max(Math.abs(p.x-3221),Math.abs(p.z-3218))<=5){
   completeAt ||= tick;
   if(tick-completeAt>=8){assert.equal(owned(),0,'Native death must actually lose the equipped dagger');assert.equal(controller.snapshot().deathTest.groundDagger,initialOwned,'Native ground drop conserves the lost item');assert(scripts.size>0);assert.equal(normal.reason,'NATIVE_DEATH');done=true;}
  }
  assert(tick-lethalAt<100,'Native death did not finish');
 };
 const controller={activity:'combat',state:'TRAVEL_TO_MONSTER',stop(){cancelAction(p);},nativeDamage:(...args)=>normal.nativeDamage(...args),nativeScript(name,aborted){normal.nativeScript(name,aborted);if(name.includes('death'))scripts.add(name);if(p.animId>=0)animations.add(p.animId);},snapshot(){return {...normal.snapshot(p),state:this.state,deathTest:{testOnly:true,done,equipped,initialOwned,remainingOwned:owned(),groundDagger:deathTile?[...World.gameMap.getZone(deathTile.x,deathTile.z,0).getAllObjsSafe()].filter(o=>o.type===dagger&&o.receiver64===-1n&&o.lastLifecycleTick>=lethalAt&&o.isValid(p.hash64)).reduce((n,o)=>n+o.count,0):0,history,scripts:[...scripts],animations:[...animations]}};},tick(player,tick){
  const sample=`${p.levels[3]}:${p.vars[deathVar]}`;
  if(sample!==previous){previous=sample;history.push({tick,hp:p.levels[3],death:p.vars[deathVar],x:p.x,z:p.z,damageReceived:normal.metrics.damageReceived});assert(history.length<64);}
  if(p.animId>=0)animations.add(p.animId);
  if(done){normal.tick(p,tick);assert.equal(normal.reason,'NATIVE_DEATH');assert.equal(p.invTotal(InvType.WORN,dagger),0);return;}
  if(normal.metrics.deaths>0){
   normal.tick(p,tick);this.state='ACTIVITY_WAITING';
   observeDeath(tick);return;
  }
  if(p.delayed||p.protect||p.activeScript)return;
  if(!equipped){
   if(p.invTotal(InvType.WORN,dagger)===1){equipped=true;return;}
   const slot=p.getInventory(InvType.INV).items.findIndex(i=>i?.id===dagger);assert(slot>=0);assert(heldAction(p,slot,dagger,2),'Native Wield rejected');return;
  }
  if(route.length){const t=route[0];if(p.x===t.x&&p.z===t.z){route.shift();return;}if(p.hasWaypoints())return;const path=findPath(p.level,p.x,p.z,t.x,t.z),end=path.length?CoordGrid.unpackCoord(path[path.length-1]):null;assert(end&&end.x===t.x&&end.z===t.z,'Death-test native route unreachable');p.clearPendingAction();p.run=0;p.queueWaypoints(path);return;}
  if(!target){target=[...World.npcs].filter(n=>n.isActive&&NpcType.get(n.type).debugname==='jailguard'&&Math.max(Math.abs(p.x-n.x),Math.abs(p.z-n.z))<=15).sort((a,b)=>Math.hypot(p.x-a.x,p.z-a.z)-Math.hypot(p.x-b.x,p.z-b.z))[0];assert(target);assert(npcAction(p,target,2),'Native guard Attack rejected');attackAt=tick;this.state='FIGHTING';}
  assert(tick-attackAt<300,'Real guard did not cause death within the bounded test');
 }};
 session.controller=controller;
 // Observe native death at the world-output phase even when the shared event
 // controller correctly suspends ordinary activity after the respawn teleport.
 // This hook only reads/asserts state; it sends no input or recovery action.
 const nativeScene=runtime.nativeScene.bind(runtime);
 runtime.nativeScene=world=>{nativeScene(world);if(!done&&normal.metrics.deaths>0)observeDeath(world.currentTick);};
};
await import('../../hallumina/gameplay-entry.mjs');
