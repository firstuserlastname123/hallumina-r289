// Read-only ownership assertions beside the real goal-driven Combat controller.
// Ordinary activity pause keeps this observer safe while human inputs continue.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:runtime}=await at('hallumina/PlayerbotRuntime'),{default:World}=await at('engine/World');
const {default:Obj}=await at('engine/entity/Obj'),{default:NpcType}=await at('cache/config/NpcType');
const {attackMonster,unclaimed,liveMonster}=await at('hallumina/CombatTargets'),{chickenCircuit}=await at('hallumina/CombatTravel');
const {visibleDrop,lootIds}=await at('hallumina/Looting'),{groundAction}=await at('hallumina/NativeActions');
const entered=runtime.entered.bind(runtime);runtime.entered=p=>{
 if(!runtime.manages(p))return;entered(p);const normal=runtime.players.get(p).controller,evidence={contestedRejected:false,privateRejected:false,pickedObjectRejected:false};let retained;
 const snapshot=normal.snapshot.bind(normal),tick=normal.tick.bind(normal);normal.snapshot=player=>({...snapshot(player),competitionTest:evidence});
 normal.tick=(player,clock)=>{
  const humans=[...World.playerLoop.all()].filter(other=>!runtime.manages(other)&&other.isActive&&other.level===0&&Math.max(Math.abs(other.x-3188),Math.abs(other.z-3277))<=8);
  if(humans.length&&p.x>=3176&&p.x<=3200&&p.z>=3268&&p.z<=3284)normal.paused=true;
  if(clock%5===0&&!p.target&&p.canAccess()&&!p.activeScript&&!p.protect&&!p.delayed){
   for(let x=3184;x<=3192;x+=8)for(let z=3272;z<=3280;z+=8){
    for(const n of World.gameMap.getZone(x,z,0).getAllNpcsSafe())if(!evidence.contestedRejected&&NpcType.get(n.type).debugname==='chicken'&&!unclaimed(p,n)){
     const target={entity:n,uid:n.uid,type:n.type,selectedAt:clock,heroPoints:0,lastProgress:clock};if(!liveMonster(p,target,chickenCircuit))continue;assert.equal(attackMonster(p,target,chickenCircuit),false);assert.equal(p.target,null);evidence.contestedRejected=true;
    }
    if(!retained)for(const o of World.gameMap.getZone(x,z,0).getAllObjsSafe())if(lootIds().includes(o.type)&&o.receiver64!==Obj.NO_RECEIVER&&o.receiver64!==p.hash64&&o.isValid(o.receiver64)){
     assert(!visibleDrop(p,o,false));assert(!visibleDrop(p,o,true));assert.equal(groundAction(p,o,chickenCircuit.permitted),false);retained=o;evidence.privateRejected=true;break;
    }
   }
   if(retained&&!evidence.pickedObjectRejected&&World.getObj(retained.x,retained.z,retained.level,retained.type,retained.receiver64)!==retained){assert.equal(groundAction(p,retained,chickenCircuit.permitted),false);evidence.pickedObjectRejected=true;}
  }
  tick(player,clock);
 };
};
await import('../../hallumina/gameplay-entry.mjs');
