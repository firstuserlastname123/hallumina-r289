// Native metadata/players with explicit in-memory prerequisites. Never modifies
// registered characters. Risk thresholds and current combat style stay native.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
assert.deepEqual(JSON.parse(fs.readFileSync('../playerbot-disposable.json')),{schemaVersion:1});
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World'),{default:Player}=await at('engine/entity/Player'),{default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType'),{default:Vars}=await at('cache/config/VarPlayerType'),{default:Font}=await at('cache/config/FontType'),{default:NpcType}=await at('cache/config/NpcType');
const {characterFacts}=await at('hallumina/PlanObservation'),{combatSuitability}=await at('hallumina/CombatSuitability'),{foodHealing,foodMetadata,eatFood}=await at('hallumina/CombatSupplies'),{carriedHealing,monsters}=await at('hallumina/CombatTargets'),{trainingSite}=await at('hallumina/TrainingSites'),{regionalCircuit}=await at('hallumina/RegionalPolicy'),{beginPlan,createIntent,validatePlanning}=await at('hallumina/AutonomousPlans'),{Banking}=await at('hallumina/Banking'),{navigationAccess}=await at('hallumina/NavigationSafety'),{worldGraph}=await at('hallumina/WorldGraph'),{reachableBank}=await at('hallumina/NavigationSources');
const rsbuf=await at('network/rsbuf/index');Font.load('data/pack');World.reload();World.gameMap.init();
const site=trainingSite('varrock-melee-guards'),bankId=Inv.getId('bank'),rows=[];
let p;
function step(){World.currentTick++;p.resetEntity(false);World.processWorld();World.processNpcEventQueue();World.processNpcs();World.processPlayers();World.processZones();World.processInfo();World.processCleanup();}
function create(level,position=site.anchor){p=new Player('food_fixture',1n,1n);p.slot=1;p.uid=((Number(p.username37&0x1fffffn)<<11)|1)>>>0;Object.assign(p,position,{members:true,isActive:true});for(const i of [0,1,2,3])p.setLevel(i,level);p.vars[Vars.getId('tutorial')]=1000;World.players[1]=p;World.playerLoop.add(1n,p);World.gameMap.getZone(p.x,p.z,0).enter(p);rsbuf.addPlayer(1);p.onLogin();for(let i=0;i<5;i++)step();}
function clean(){p.clearPendingAction();p.clearWaypoints();World.players[1]=null;rsbuf.removePlayer(1);p.unlink();p.cleanup();}
let witnessedMismatch=null,dependencyCount=0;
for(const level of [10,15,20,25,30,35,50,80]){
 create(level);
 const guards=[...World.npcs].filter(n=>NpcType.get(n.type).debugname==='guard1'&&n.x>=site.area.minX&&n.x<=site.area.maxX&&n.z>=site.area.minZ&&n.z<=site.area.maxZ&&n.levels[3]>0&&n.isActive);
 assert(guards.length,'native guard presence');
 for(const risk of ['cautious','balanced','adventurous'])for(const food of ['shrimp','bread','mixed','banked-only','raw-only']){
  p.invClear(Inv.INV);p.invClear(bankId);
  if(food==='banked-only')p.invAdd(bankId,Obj.getId('bread'),10);
  else if(food==='raw-only')p.invAdd(Inv.INV,Obj.getId('raw_shrimp'),2);
  else if(food==='mixed'){p.invAdd(Inv.INV,Obj.getId('bread'),1);p.invAdd(Inv.INV,Obj.getId('shrimp'),1);}
  else p.invAdd(Inv.INV,Obj.getId(food),2);
  const healing=food==='banked-only'||food==='raw-only'?0:food==='mixed'?7:food==='bread'?8:6;
  assert.equal(foodHealing(p),healing);assert.equal(carriedHealing(p),healing);
  const facts=characterFacts(p,2,risk),suitable=guards.filter(n=>combatSuitability(p,n,risk,healing).eligible),supplies=facts.siteSupplies[site.id];
  assert.equal(supplies.carried,food!=='banked-only'&&food!=='raw-only'&&suitable.length>0);
  assert.equal(supplies.banked,food!=='raw-only'&&suitable.length>0);
  for(const n of monsters(p,regionalCircuit(site,p),site.products,126,risk))assert(combatSuitability(p,n,risk,healing).eligible);
  if(food==='banked-only'){
   if(supplies.banked){const config=validatePlanning({enabled:true}),plan=createIntent('fixture',[],config);beginPlan(plan,site.id,facts,'fixture',config);assert.equal(plan.stage,'dependencies');assert(plan.dependencies.some(d=>d.action==='native_food_withdrawal'&&d.state==='pending'));dependencyCount++;}
   const old=guards.some(n=>combatSuitability(p,n,risk,30).eligible);
   if(old&&!suitable.length)witnessedMismatch??={level,risk,oldBankHealing:30,carriedHealing:0,oldEligible:true,correctedEligible:false};
  }
  rows.push({level,risk,food,healing,carried:supplies.carried,banked:supplies.banked,safeTargets:suitable.length});
 }
 clean();
}
assert(witnessedMismatch,'must reproduce selected-site vs carried-risk inconsistency');assert(dependencyCount>0);
// Actual native prepared-food withdrawal, followed by authoritative revalidation.
create(80);const bank=reachableBank(p,p,p);assert(bank);clean();create(80,bank.bank.anchor);p.invAdd(bankId,Obj.getId('bread'),2);
const banking=new Banking(()=>true,()=>true,()=>{},{resources:[],tools:()=>[],area:bank.bank.area,permitted:navigationAccess(worldGraph(),p).tile,stock:{items:[...foodMetadata().keys()],minimum:2,target:2}});
let result;for(let i=0;i<200;i++){World.currentTick++;p.resetEntity(false);result=banking.tick(p,World.currentTick,false);World.processPlayers();World.processZones();if(result!=='working')break;}
assert.equal(result,'complete');assert.equal(foodHealing(p),8);assert.equal(foodHealing(p,bankId),0);assert.equal(banking.withdrawn,2);p.levels[3]-=10;const breadMeal=eatFood(p,World.currentTick,()=>true);assert.equal(breadMeal.result,'ate');assert.equal(breadMeal.healed,4);clean();
create(80);p.invAdd(Inv.INV,Obj.getId('shrimp'),1);p.levels[3]-=10;const shrimpMeal=eatFood(p,World.currentTick,()=>true);assert.equal(shrimpMeal.result,'ate');assert.equal(shrimpMeal.healed,3);clean();
console.log('HALLUMINA_COMBAT_FOOD='+JSON.stringify({result:'PASS',syntheticInitialPrerequisites:true,noRegisteredSaveWrites:true,witnessedMismatch,dependencyCount,nativeBreadWithdrawal:2,nativeEating:{bread:breadMeal.healed,shrimp:shrimpMeal.healed},cases:rows}));process.exit(0);
