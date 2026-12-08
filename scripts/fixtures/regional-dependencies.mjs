// Explicit in-memory prerequisite fixtures; no registered account/save mutation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
assert.deepEqual(JSON.parse(fs.readFileSync('../playerbot-disposable.json')),{schemaVersion:1});
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World'),{default:Player}=await at('engine/entity/Player'),{default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType'),{default:Vars}=await at('cache/config/VarPlayerType'),{default:Font}=await at('cache/config/FontType');
const {trainingSite}=await at('hallumina/TrainingSites'),{Fishing}=await at('hallumina/Fishing'),{Banking}=await at('hallumina/Banking'),{fishingCatch,fishingSupplies}=await at('hallumina/FishingResources'),{validateActivities}=await at('hallumina/ActivityConfig'),{worldGraph}=await at('hallumina/WorldGraph'),{navigationAccess}=await at('hallumina/NavigationSafety'),{reachableBank}=await at('hallumina/NavigationSources'),{characterFacts}=await at('hallumina/PlanObservation'),{siteEligibility}=await at('hallumina/AutonomousPlans'),{combatSuitability,nativeAccuracy}=await at('hallumina/CombatSuitability');
const rsbuf=await at('network/rsbuf/index');Font.load('data/pack');World.reload();World.gameMap.init();
const site=trainingSite('lumbridge-fly'),tool=Obj.getId('fly_fishing_rod'),bait=Obj.getId('feather'),bankId=Inv.getId('bank');
let p;
function create(level,position){p=new Player('dependency_fixture',1n,1n);p.slot=1;p.uid=((Number(p.username37&0x1fffffn)<<11)|1)>>>0;Object.assign(p,position,{members:true,isActive:true});for(const i of [0,1,2,3,10,14])p.setLevel(i,level);p.vars[Vars.getId('tutorial')]=1000;World.players[1]=p;World.playerLoop.add(1n,p);World.gameMap.getZone(p.x,p.z,0).enter(p);rsbuf.addPlayer(1);return p;}
function step(controller){World.currentTick++;p.resetEntity(false);World.processWorld();World.processNpcEventQueue();World.processNpcs();controller?.tick(p,World.currentTick);World.processPlayers();World.processZones();World.processInfo();World.processCleanup();}
function clean(){p.clearPendingAction();p.clearWaypoints();World.players[1]=null;rsbuf.removePlayer(1);p.unlink();p.cleanup();}
const rows=[];
create(80,site.anchor);const bank=reachableBank(p,p,p);assert(bank);clean();
create(80,bank.bank.anchor);p.invAdd(bankId,tool,1);p.invAdd(bankId,bait,3);p.onLogin();for(let i=0;i<5;i++)step();
assert.equal(fishingSupplies(p,'fly').carried,false);assert.equal(fishingSupplies(p,'fly').banked,true);
const receipts=[],banking=new Banking(()=>true,()=>true,(name,extra)=>receipts.push({name,...extra}),{resources:fishingCatch(),tools:()=>[tool],area:bank.bank.area,permitted:navigationAccess(worldGraph(),p).tile,stock:{items:[bait],minimum:1,target:3,kind:'bait'}});
let result;
for(let i=0;i<200;i++){World.currentTick++;p.resetEntity(false);result=banking.tick(p,World.currentTick,p.invTotal(Inv.INV,tool)===0);World.processPlayers();World.processZones();if(result!=='working')break;}
assert.equal(result,'complete');assert.equal(p.invTotal(Inv.INV,tool),1);assert.equal(p.invTotal(Inv.INV,bait),3);assert.equal(p.invTotal(bankId,tool)+p.invTotal(bankId,bait),0);rows.push({case:'banked-fishing-kit',toolWithdrawals:receipts.filter(r=>r.name==='native_tool_withdrawn').length,baitWithdrawals:banking.withdrawn,receipts});clean();
create(80,site.anchor);p.invAdd(Inv.INV,tool,1);p.invAdd(Inv.INV,bait,1);p.invAdd(bankId,bait,2);p.onLogin();for(let i=0;i<5;i++)step();
const events=[],fishing=new Fishing(p,validateActivities({}).fishing,()=>true,()=>true,(name,extra)=>events.push({name,...extra}),()=>0,World.currentTick,site);
for(let i=0;i<2400;i++){step(fishing);if(fishing.metrics.completedBankTrips&&fishing.metrics.suppliesConsumed>=2)break;}
assert(fishing.metrics.completedBankTrips>=1,JSON.stringify(fishing.snapshot(p)));assert.equal(fishing.metrics.suppliesWithdrawn,2);assert(fishing.metrics.suppliesConsumed>=2);assert.equal(p.invTotal(Inv.INV,tool),1,'bait exhaustion must not withdraw another rod');rows.push({case:'native-bait-exhaustion-resupply-return',snapshot:fishing.snapshot(p),events:events.filter(e=>['native_resource_gain','native_supply_withdrawn','bank_cycle_completed','activity_waiting'].includes(e.name))});clean();
create(5,site.anchor);p.invAdd(Inv.INV,tool,1);p.invAdd(Inv.INV,bait,1);p.onLogin();for(let i=0;i<5;i++)step();
assert.equal(siteEligibility(site.id,characterFacts(p,2)),'SKILL_REQUIRED');
const {default:NpcType}=await at('cache/config/NpcType');const guard=[...World.npcs].find(n=>NpcType.get(n.type).debugname==='guard1');assert(guard);const unsafe=combatSuitability(p,guard,'adventurous',30);assert(!unsafe.eligible);
// Exhaustive small native roll spaces verify the inclusive, strict comparison.
for(let a=0;a<12;a++)for(let d=0;d<12;d++){let hits=0;for(let x=0;x<=a;x++)for(let y=0;y<=d;y++)if(x>y)hits++;assert(Math.abs(nativeAccuracy(a,d)-hits/((a+1)*(d+1)))<1e-12);}
rows.push({case:'unsafe-enemy-and-level-rejection',risk:unsafe,exactInclusiveRolls:true});clean();
console.log('HALLUMINA_REGIONAL_DEPENDENCIES='+JSON.stringify({result:'PASS',syntheticInitialPrerequisites:true,noRegisteredSaveWrites:true,cases:rows}));process.exit(0);
