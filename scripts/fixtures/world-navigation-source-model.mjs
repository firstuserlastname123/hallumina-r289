// Offline source eligibility only; authenticated acquisition is separate.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World'),{default:Player}=await at('engine/entity/Player'),{default:Var}=await at('cache/config/VarPlayerType'),{default:Obj}=await at('cache/config/ObjType'),{default:Inv}=await at('cache/config/InvType');
const {safeTile}=await at('hallumina/Safety');
const {navigationSourceFor,reachableBank}=await at('hallumina/NavigationSources'),{planResource}=await at('hallumina/ResourcePlanner'),{ownedResource}=await at('hallumina/ResourceInventory'),{chickenCircuit}=await at('hallumina/CombatTravel');
World.reload();World.gameMap.init();World.currentTick=100; // Synthetic mature-world observation; no authenticated clock change.
const p=new Player('navigation_source_model',1n,1n);p.x=3222;p.z=3222;p.level=0;p.baseLevels[0]=p.baseLevels[1]=p.baseLevels[2]=1;p.baseLevels[3]=p.levels[3]=10;p.vars[Var.getId('damagetype')]=2;p.vars[Var.getId('autocast_spell')]=-1;p.invAdd(Inv.INV,Obj.getId('shrimp'),4);
let discoveries=0;const discover=()=>{discoveries++;return true;};
const rat=navigationSourceFor(p,'rat',discover);assert(rat?.navigation,'safe rat source must pass source, spawn, route and bank checks');assert.equal(rat.maximumNpcLevel,2);const {default:Npc}=await at('cache/config/NpcType');const wander=Npc.get(rat.navigation.spawn.npc).wanderrange;assert.deepEqual(rat.circuit.area,{minX:rat.navigation.spawn.x-wander,maxX:rat.navigation.spawn.x+wander,minZ:rat.navigation.spawn.z-wander,maxZ:rat.navigation.spawn.z+wander});assert(rat.navigation.spawn.source.startsWith('maps/'));assert(rat.navigation.spawn.line>0);assert(safeTile(rat.navigation.bank.loc,p),'selected booth must pass the existing native Banking safety policy');assert(rat.navigation.bankCost>0&&rat.navigation.returnCost>0);
assert.equal(navigationSourceFor(p,'chaos_druid',discover),undefined,'navigation must retain the native combat ceiling');
const goal={id:'bones',item:'bones',targetQuantity:2,priority:1,countEquipment:false,state:'pending'},result=planResource(p,ownedResource(p,goal,[]),chickenCircuit,1,[],discover);assert(result.plan?.source.navigation,'resource planner must select a source with an independently checked bank return');
assert(reachableBank(p,rat.navigation.destination,rat.navigation.destination));
console.log('HALLUMINA_NAVIGATION_SOURCE_MODEL='+JSON.stringify({synthetic:true,spawnProvenance:true,navigationAndCombatEligibility:true,independentBankReturn:true,selectedNpc:result.plan.source.npc,rat:rat.navigation,discoveries}));process.exit(0);
