// Milestone gate only: one authenticated character, native movement/Attack.
// No XP, item, HP, position, NPC or clock injection.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:runtime}=await at('hallumina/PlayerbotRuntime');
const {default:World}=await at('engine/World');
const {default:NpcType}=await at('cache/config/NpcType');
const {default:VarNpcType}=await at('cache/config/VarNpcType');
const {default:LocType}=await at('cache/config/LocType');
const {nearbyLocations}=await at('hallumina/Resources');
const {findPath}=await at('engine/GameMap');
const {CoordGrid}=await at('engine/CoordGrid');
const {attackMonster,liveMonster,meleeEligible,unclaimed}=await at('hallumina/CombatTargets');
const {chickenCircuit}=await at('hallumina/CombatTravel');
const rsbuf=await at('network/rsbuf/index');
const {npcAction,locationAction,cancelAction,acknowledgeWoodcuttingLevel}=await at('hallumina/NativeActions');
const entered=runtime.entered.bind(runtime);
runtime.entered=player=>{
 if(!runtime.manages(player))return;
 entered(player);
 const survey=[...World.npcs].filter(n=>['chicken','cow'].includes(NpcType.get(n.type).debugname)&&n.x>=3170&&n.x<=3280&&n.z>=3220&&n.z<=3310).map(n=>({type:NpcType.get(n.type).debugname,x:n.x,z:n.z,level:n.level,hp:n.levels[3]}));
 console.log(JSON.stringify({event:'native_combat_survey',spawns:survey}));
 const route=[{x:3223,z:3237},{x:3201,z:3237},{x:3184,z:3236},{x:3184,z:3258},{x:3188,z:3280}];
 const nearest=route.reduce((best,p,i)=>Math.hypot(player.x-p.x,player.z-p.z)<Math.hypot(player.x-route[best].x,player.z-route[best].z)?i:best,0);route.splice(0,nearest);
 const initial=[...player.stats],scripts=new Set(),animations=new Set(),samples=[];
 let target,uid,requested=false,done=false,previousHp,moves=0,last='',selectedAt=0,gateAt=0,barrierChecked=false;
 const controller={activity:'combat',state:'TRAVEL_TO_MONSTER',nativeScript(name,aborted){assert(!aborted,name);scripts.add(name);if(player.animId>=0)animations.add(player.animId);},snapshot(){return {activity:'combat',state:this.state,milestone:{done,requested,moves,barrierChecked,target:target?{uid,type:NpcType.get(target.type).debugname,active:target.isActive,hp:target.levels[3]}:null,xpTenthsDelta:[...player.stats].map((x,i)=>x-initial[i]),hp:player.levels[3],maxHp:player.baseLevels[3],scripts:[...scripts],animations:[...animations],samples}};},stop(){cancelAction(player);},tick(p,tick){
  const pos=`${p.x},${p.z}`;if(last!==pos){moves++;last=pos;}
  if(p.animId>=0)animations.add(p.animId);
  if(done)return;
  if(target&&(target.levels[3]!==previousHp||!target.isActive)){
   previousHp=target.levels[3];samples.push({tick,hp:previousHp,active:target.isActive,x:target.x,z:target.z,animation:target.animId,playerAnimation:p.animId,xpTenthsDelta:[...p.stats].map((x,i)=>x-initial[i])});
   assert(samples.length<=64);
   if(!target.isActive){assert.equal(previousHp,0);assert(p.stats[0]+p.stats[1]+p.stats[2]>initial[0]+initial[1]+initial[2]);assert(p.stats[3]>initial[3]);assert(animations.size>0);done=true;this.state='ACTIVITY_WAITING';cancelAction(p);console.log(JSON.stringify({event:'authenticated_native_combat_milestone',...this.snapshot()}));return;}
  }
  if(acknowledgeWoodcuttingLevel(p)||!p.canAccess()||p.activeScript)return;
  if(route.length){const point=route[0];if(p.x===point.x&&p.z===point.z){route.shift();return;}if(p.hasWaypoints())return;const path=findPath(p.level,p.x,p.z,point.x,point.z);const end=path.length?CoordGrid.unpackCoord(path[path.length-1]):null;assert(end&&end.x===point.x&&end.z===point.z,`Unreachable milestone leg ${JSON.stringify(point)}`);p.clearPendingAction();p.run=0;p.queueWaypoints(path);return;}
  const gate=nearbyLocations(3188,3188,3279,3279).find(l=>LocType.get(l.type).op?.[0]==='Open');
  if(gate&&!barrierChecked){
   const n=[...World.npcs].find(n=>NpcType.get(n.type).debugname==='chicken'&&n.isActive&&!n.delayed&&n.x>=3187&&n.x<=3192&&n.z>=3276&&n.z<=3278&&unclaimed(p,n));assert(n,'No legal visible chicken behind the closed native gate');
   const t={entity:n,uid:n.uid,type:n.type,selectedAt:tick,heroPoints:0,lastProgress:tick};
   assert(meleeEligible(p)&&liveMonster(p,t,chickenCircuit));
   assert.equal(attackMonster(p,t,chickenCircuit),false,'Closed fence must reject the native combat adapter');
   assert(rsbuf.hasNpc(p.slot,n.nid),'Target was visible; collision was the blocker');assert.equal(p.target,null);
   assert.deepEqual([...p.stats],initial);barrierChecked=true;return;
  }
  if(gate){if(tick<gateAt)return;assert(locationAction(p,gate,1));gateAt=tick+10;return;}
  if(requested){assert(tick-selectedAt<500,'Native kill deadline');return;}
  target=[...World.npcs].filter(n=>n.isActive&&NpcType.get(n.type).debugname==='chicken'&&Math.max(Math.abs(n.x-p.x),Math.abs(n.z-p.z))<=15&&n.levels[3]>0).sort((a,b)=>Math.hypot(p.x-a.x,p.z-a.z)-Math.hypot(p.x-b.x,p.z-b.z))[0];
  assert(target,'No nearby chicken');uid=target.uid;previousHp=target.levels[3];selectedAt=tick;
  assert.equal(World.getNpc(target.nid),target);assert.equal(NpcType.get(target.type).op[1],'Attack');
  assert(target.getVar(VarNpcType.getId('npc_lastcombat'))+8<tick||target.getVar(VarNpcType.getId('npc_aggressive_player'))===p.uid);
  requested=npcAction(p,target,2);assert(requested);this.state='FIGHTING';
 }};
 const tick=controller.tick.bind(controller);controller.tick=(p,t)=>{try{tick(p,t);}catch(error){console.error(JSON.stringify({event:'native_combat_milestone_failure',error:error.message,position:{x:p.x,z:p.z},route}));throw error;}};
 runtime.sessions.get(runtime.players.get(player).id).controller=controller;
};
await import('../../hallumina/gameplay-entry.mjs');
