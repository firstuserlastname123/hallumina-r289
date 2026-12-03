import {pathToFileURL} from 'node:url';
import fs from 'node:fs';
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World'),{default:Player}=await at('engine/entity/Player'),{default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType'),{default:Var}=await at('cache/config/VarPlayerType');
const {planResource}=await at('hallumina/ResourcePlanner'),{monsters}=await at('hallumina/CombatTargets'),{chickenCircuit}=await at('hallumina/CombatTravel'),{ownedResource}=await at('hallumina/ResourceInventory');
World.reload();World.gameMap.init();World.currentTick=100;
const p=new Player('perfmodel',1n,1n);p.x=3188;p.z=3277;p.level=0;p.members=true;p.baseLevels[0]=p.baseLevels[1]=p.baseLevels[2]=1;p.baseLevels[3]=p.levels[3]=10;p.vars[Var.getId('damagetype')]=2;p.vars[Var.getId('autocast_spell')]=-1;p.invAdd(Inv.INV,Obj.getId('shrimp'),4);
function bench(fn,n){for(let i=0;i<10;i++)fn();const samples=[];for(let i=0;i<n;i++){const t=performance.now();fn();samples.push(performance.now()-t);}samples.sort((a,b)=>a-b);return {count:n,meanMs:samples.reduce((a,b)=>a+b,0)/n,p50Ms:samples[Math.floor(n*.5)],p95Ms:samples[Math.floor(n*.95)],p99Ms:samples[Math.floor(n*.99)],maxMs:samples.at(-1)};}
const report={synthetic:true,kind:'read_only_query_microbenchmark',queries:{}};
for(const item of ['feather','bones','cow_hide']){const count=ownedResource(p,{id:item,item,targetQuantity:100,priority:1,state:'pending',countEquipment:false},[]);const run=()=>planResource(p,count,chickenCircuit,1);const result=run();report.queries[item]={candidateCount:result.candidateCount,...bench(run,item==='bones'?100:1000)};}
report.targetSelection={legalNativeTargets:monsters(p,chickenCircuit,['chicken']).length,...bench(()=>monsters(p,chickenCircuit,['chicken']),1000)};console.log('HALLUMINA_RESOURCE_PERFORMANCE='+JSON.stringify(report));process.exit(0);
