// Synthetic native model checks, separate from authenticated gameplay evidence.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World');
const {default:Player}=await at('engine/entity/Player');
const {default:VarPlayerType}=await at('cache/config/VarPlayerType');
const {default:VarNpcType}=await at('cache/config/VarNpcType');
const {default:Obj}=await at('engine/entity/Obj');
const {default:ObjType}=await at('cache/config/ObjType');
const {visibleDrop}=await at('hallumina/Looting');
const {default:Component}=await at('cache/config/Component');
const {health,foodMetadata}=await at('hallumina/CombatSupplies');
const {unclaimed,liveMonster,meleeEligible,pvpThreat}=await at('hallumina/CombatTargets');
const {chickenCircuit}=await at('hallumina/CombatTravel');
const {Combat}=await at('hallumina/Combat');
World.reload();World.gameMap.init();
assert(Component.getByName('inventory:inv')?.operable,'Pinned native held-item interface must be operable');
const p=new Player('fixture',1n,1n);p.x=3188;p.z=3278;p.level=0;p.uid=123;
assert(!pvpThreat(p,7),'Unset zero clock is not an observed PvP threat during startup');
p.levels[3]=2;p.baseLevels[3]=10;p.stats[3]=11540;
assert.deepEqual(health(p),{current:2,maximum:10,percent:20});
assert.equal(p.stats[3],11540,'HP observation must not change XP');
assert.equal(foodMetadata().size,2);
p.vars[VarPlayerType.getId('damagetype')]=2;p.vars[VarPlayerType.getId('autocast_spell')]=-1;assert(meleeEligible(p));
p.vars[VarPlayerType.getId('damagetype')]=3;assert(!meleeEligible(p));p.vars[VarPlayerType.getId('damagetype')]=2;
const n=[...World.npcs].find(n=>n.x>=3184&&n.x<=3192&&n.z>=3273&&n.z<=3279&&n.levels[3]===3);assert(n);
World.currentTick=100;
n.vars[VarNpcType.getId('npc_lastcombat')]=100;n.vars[VarNpcType.getId('npc_aggressive_player')]=124;
assert(!unclaimed(p,n),'Another player owns recent native combat');
n.vars[VarNpcType.getId('npc_aggressive_player')]=p.uid;assert(unclaimed(p,n));
p.uid=0xf1234567;n.vars[VarNpcType.getId('npc_aggressive_player')]=p.uid;
assert(unclaimed(p,n),'Signed native var must recognize the uint32 Player UID');
const target={entity:n,uid:n.uid,type:n.type,selectedAt:100,heroPoints:0,lastProgress:100};
assert(liveMonster(p,target,chickenCircuit));assert(!liveMonster(p,{...target,uid:n.uid+1},chickenCircuit));
assert(!liveMonster(p,{...target,entity:Object.create(n)},chickenCircuit),'Equal coordinates/type/UID do not register a different native object');
// Model the accepted-input interval before native retaliation is observable.
// No combat script, damage or XP is executed in this synthetic check.
p.vars[VarPlayerType.getId('lastcombat')]=0;p.vars[VarPlayerType.getId('aggressive_npc')]=-1;
const pausedCombat=new Combat(p,{targets:['chicken']},()=>false,()=>false,()=>{},()=>0,100);
pausedCombat.target=target;pausedCombat.state='FIGHTING';pausedCombat.paused=true;pausedCombat.tick(p,100);
assert.equal(pausedCombat.state,'RETREAT','Accepted encounter must be left before pause acknowledgement');
assert.equal(pausedCombat.metrics.retreats,1);assert.equal(pausedCombat.reason,'PAUSED');
n.levels[3]=0;assert(!liveMonster(p,target,chickenCircuit),'Dead NPC cannot be selected');
n.levels[3]=3;World.removeNpc(n,0);assert(!liveMonster(p,target,chickenCircuit),'A despawned native encounter cannot be reused');
const privateLoot=new Obj(0,p.x,p.z,2,ObjType.getId('bones'),1);World.addObj(privateLoot,2n,200);
assert(!visibleDrop(p,privateLoot,false));assert(!visibleDrop(p,privateLoot,true),'Public policy must not expose another private receiver');
World.removeObj(privateLoot,0);assert(!visibleDrop(p,privateLoot,true),'Removed object identity must stay invalid');
const ownLoot=new Obj(0,p.x,p.z,2,ObjType.getId('bones'),1);World.addObj(ownLoot,p.hash64,200);assert(visibleDrop(p,ownLoot,false));
const publicLoot=new Obj(0,p.x+1,p.z,2,ObjType.getId('bones'),1);World.addObj(publicLoot,-1n,200);assert(!visibleDrop(p,publicLoot,false));assert(visibleDrop(p,publicLoot,true));
// Native objects decrement their lifetime in turn(); an absolute clock change
// alone does not execute the engine's expiry mechanism. This is synthetic time.
const lifetime=Math.max(ownLoot.lifecycleTick,publicLoot.lifecycleTick);assert(lifetime>0&&lifetime<=1000);
for(let i=0;i<lifetime;i++){World.currentTick++;for(const o of [ownLoot,publicLoot])if(o.isActive&&o.lifecycleTick>0)o.turn();}
assert(!visibleDrop(p,ownLoot,true)&&!visibleDrop(p,publicLoot,true),'Native expiry must reject both private and public loot');
console.log('HALLUMINA_COMBAT_FIXTURE='+JSON.stringify({synthetic:true,hpXpSeparation:true,foodMetadata:true,meleeStyle:true,competition:true,uid:true,pauseBeforeRetaliation:true,deadTarget:true,despawnedTarget:true,registrationIdentity:true,privateLoot:true,disappearedLoot:true,expiredLoot:true,publicOptIn:true}));process.exit(0);
