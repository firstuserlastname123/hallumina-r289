// Native banking and tool-dependent training with explicit synthetic fixture
// prerequisites. No authentication, authoritative account/save writes or teleports
// during execution. Starting position and banked axe are fixture setup only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
assert.deepEqual(JSON.parse(fs.readFileSync('../playerbot-disposable.json')),{schemaVersion:1});
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World'),{default:Player}=await at('engine/entity/Player'),{default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType'),{default:Font}=await at('cache/config/FontType');
const {Banking}=await at('hallumina/Banking'),{Woodcutting}=await at('hallumina/Woodcutting'),{trainingSite}=await at('hallumina/TrainingSites'),{worldGraph}=await at('hallumina/WorldGraph'),{navigationAccess}=await at('hallumina/NavigationSafety'),{axes,resourceIds}=await at('hallumina/Resources');
Font.load('data/pack');World.reload();World.gameMap.init();
const site=trainingSite('varrock-west-trees'),graph=worldGraph(),bank=graph.index.banks.find(b=>b.loc.x>=3180&&b.loc.x<3190&&b.loc.z>=3430&&b.loc.z<3450);assert(bank);
const p=new Player('native_dependency_fixture',1n,1n);p.slot=1;p.uid=((Number(p.username37&0x1fffffn)<<11)|p.slot)>>>0;p.x=bank.anchor.x;p.z=bank.anchor.z;p.level=0;p.members=true;p.isActive=true;p.baseLevels[8]=p.levels[8]=70;p.baseLevels[3]=p.levels[3]=70;p.invAdd(Inv.getId('bank'),Obj.getId('bronze_axe'),1);World.players[1]=p;World.playerLoop.add(1n,p);World.gameMap.getZone(p.x,p.z,p.level).enter(p);
const receipts=[],access=navigationAccess(graph,p),controller=new Banking(()=>true,()=>true,(event,extra)=>receipts.push({event,...extra}),{resources:resourceIds(),tools:axes,area:bank.area,permitted:access.tile});
let result;for(let i=0;i<300;i++){World.currentTick++;p.resetEntity(false);result=controller.tick(p,World.currentTick,true);World.processPlayers();World.processZones();if(result!=='working')break;}
assert.equal(result,'complete');assert.equal(p.invTotal(Inv.INV,Obj.getId('bronze_axe')),1);assert.equal(p.invTotal(Inv.getId('bank'),Obj.getId('bronze_axe')),0);assert(receipts.some(r=>r.event==='native_tool_withdrawn'));
const xp=p.stats[8],wood=new Woodcutting(p,{enabled:true,maxActive:1,bankWhenFull:true,preferHigherTrees:true,archetypes:[]},()=>true,()=>true,(event,extra)=>receipts.push({event,...extra}),()=>0.1,World.currentTick,site);
for(let i=0;i<2000;i++){World.currentTick++;p.resetEntity(false);wood.tick(p,World.currentTick);World.processPlayers();World.processZones();if(p.stats[8]>xp)break;}
assert(p.stats[8]>xp,'tool_dependency_did_not_reach_native_training');assert(receipts.some(r=>r.event==='tree_interaction'));wood.stop(p);p.cleanup();console.log('HALLUMINA_REGIONAL_DEPENDENCY='+JSON.stringify({result:'PASS',syntheticInitialPrerequisites:true,bank:bank.id,site:site.id,nativeAxeWithdrawal:1,xpTenthsGained:p.stats[8]-xp,receipts}));process.exit(0);
