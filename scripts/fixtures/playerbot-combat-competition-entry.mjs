// Authenticated, test-only observer of another player's genuine fight/drops.
// Production adapters must refuse that player's contested NPC and private loot.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:runtime}=await at('hallumina/PlayerbotRuntime');
const {default:World}=await at('engine/World');
const {default:NpcType}=await at('cache/config/NpcType');
const {default:Obj}=await at('engine/entity/Obj');
const {attackMonster,unclaimed,npcVar,liveMonster,meleeEligible}=await at('hallumina/CombatTargets');
const {chickenCircuit}=await at('hallumina/CombatTravel');
const {visibleDrop,lootIds}=await at('hallumina/Looting');
const {groundAction,cancelAction}=await at('hallumina/NativeActions');
const entered=runtime.entered.bind(runtime);
runtime.entered=p=>{
 if(!runtime.manages(p))return;entered(p);const normal=runtime.players.get(p).controller;
 const evidence={contestedRejected:false,privateRejected:false,pickedObjectRejected:false};let retained;
 const controller={activity:'combat',state:'ACTIVITY_WAITING',reason:'TEST_OBSERVER',stop(){cancelAction(p);},nativeDamage:(...a)=>normal.nativeDamage(...a),nativeScript:(...a)=>normal.nativeScript(...a),snapshot(){return {...normal.snapshot(p),state:this.state,reason:this.reason,competitionTest:evidence};},tick(player,tick){
  if(tick%5!==0)return;
  if(!evidence.contestedRejected)for(const n of World.npcs){
   if(!n.isActive||n.levels[3]<=0||NpcType.get(n.type).debugname!=='chicken'||Math.max(Math.abs(p.x-n.x),Math.abs(p.z-n.z))>15||!npcVar(n,'npc_aggressive_player')||unclaimed(p,n))continue;
   const target={entity:n,uid:n.uid,type:n.type,selectedAt:tick,heroPoints:0,lastProgress:tick};if(!liveMonster(p,target,chickenCircuit))continue;assert(meleeEligible(p)&&p.canAccess());assert.equal(attackMonster(p,target,chickenCircuit),false);assert.equal(p.target,null);evidence.contestedRejected=true;evidence.contestedAt=tick;break;
  }
  if(!retained)for(let x=3184;x<=3192;x+=8)for(let z=3272;z<=3280;z+=8)for(const o of World.gameMap.getZone(x,z,0).getAllObjsSafe()){
   if(!lootIds().includes(o.type)||o.receiver64===Obj.NO_RECEIVER||o.receiver64===p.hash64||!o.isValid(o.receiver64))continue;
   assert(!visibleDrop(p,o,false));assert(!visibleDrop(p,o,true));assert.equal(groundAction(p,o,chickenCircuit.permitted),false);retained=o;evidence.privateRejected=true;evidence.privateAt=tick;
  }
  if(retained&&!evidence.pickedObjectRejected&&World.getObj(retained.x,retained.z,retained.level,retained.type,retained.receiver64)!==retained){assert.equal(groundAction(p,retained,chickenCircuit.permitted),false);evidence.pickedObjectRejected=true;evidence.pickedAt=tick;}
 }};runtime.players.get(p).controller=controller;
};
await import('../../hallumina/gameplay-entry.mjs');
