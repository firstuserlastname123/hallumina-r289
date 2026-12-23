// Accelerated native fixtures with explicit in-memory prerequisites. No account
// or character save is written; these are not authenticated population evidence.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
assert.deepEqual(JSON.parse(fs.readFileSync('../playerbot-disposable.json')),{schemaVersion:1});
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World'),{default:Player}=await at('engine/entity/Player'),{default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType'),{default:Font}=await at('cache/config/FontType'),{default:Vars}=await at('cache/config/VarPlayerType');
const {trainingSites,trainingSite}=await at('hallumina/TrainingSites'),{characterFacts,observeSite}=await at('hallumina/PlanObservation'),{Mining}=await at('hallumina/Mining'),{Fishing}=await at('hallumina/Fishing'),{Combat}=await at('hallumina/Combat'),{validateActivities}=await at('hallumina/ActivityConfig'),{fishingMethods}=await at('hallumina/FishingResources');
const {NavigationExecutor}=await at('hallumina/NavigationExecutor'),{worldGraph}=await at('hallumina/WorldGraph'),{reachableBank}=await at('hallumina/NavigationSources'),{cancelAction}=await at('hallumina/NativeActions');
const rsbuf=await at('network/rsbuf/index');
// Fix both native script rolls and NPC movement. These are positive native
// scenarios, not a guarantee that every combat roll/retreat yields a kill.
if(process.env.HALLUMINA_FIXTURE_SITE==='varrock-melee-guards'&&process.env.HALLUMINA_FIXTURE_LEVEL==='35'){
 const {default:JavaRandom}=await at('util/JavaRandom');JavaRandom.setSeed(289);
 let entropy=289;Math.random=()=>{entropy=(Math.imul(entropy,1664525)+1013904223)>>>0;return entropy/2**32;};
}
Font.load('data/pack');World.reload();World.gameMap.init();
let actor;
const step=controller=>{World.currentTick++;actor.resetEntity(false);World.processWorld();World.processNpcEventQueue();World.processNpcs();controller?.tick(actor,World.currentTick);World.processPlayers();World.processZones();World.processInfo();World.processCleanup();};
const result=[];
for(const original of trainingSites.filter(s=>s.enabled&&s.navigation==='graph'&&s.activity!=='woodcutting'&&(!process.env.HALLUMINA_FIXTURE_SITE||s.id===process.env.HALLUMINA_FIXTURE_SITE))){
 const site=process.env.HALLUMINA_FIXTURE_PRODUCT?{...original,products:[process.env.HALLUMINA_FIXTURE_PRODUCT]}:original;
 const p=actor=new Player('regional_fixture',1n,1n);p.slot=1;p.uid=((Number(p.username37&0x1fffffn)<<11)|1)>>>0;p.x=site.anchor.x;p.z=site.anchor.z;p.level=0;p.members=true;p.isActive=true;
 // Explicit fixture prerequisites. All subsequent changes use native actions.
 for(const i of [0,1,2,3,10,14])p.setLevel(i,Number(process.env.HALLUMINA_FIXTURE_LEVEL??80));
 p.invAdd(Inv.INV,Obj.getId('rune_pickaxe'),1);p.invAdd(Inv.INV,Obj.getId('shrimp'),10);
 const method=fishingMethods[site.fishingMethod??'small-net'];
 if(site.activity==='fishing'){p.invAdd(Inv.INV,Obj.getId(method.tool),1);if(method.bait)p.invAdd(Inv.INV,Obj.getId(method.bait),40);}
 World.players[1]=p;World.playerLoop.add(1n,p);World.gameMap.getZone(p.x,p.z,0).enter(p);rsbuf.addPlayer(1);
 // Ordinary login scripts calculate the native combat style, rolls and max hit.
 p.vars[Vars.getId('tutorial')]=1000;p.onLogin();for(let i=0;i<5;i++)step();
 const events=[],event=(name,extra)=>{if(events.length<200)events.push({name,...extra});};
 let observation=observeSite(site,p,characterFacts(p,2),0);const initialObservation=observation??null;const bank=reachableBank(p,site.anchor,site.anchor,site.bankArea);
 const config=validateActivities({enabled:true}),before=[...p.stats],baitBefore=method.bait?p.invTotal(Inv.INV,Obj.getId(method.bait)):0;
 const controller=site.activity==='mining'?new Mining(p,config.mining,()=>true,()=>true,event,()=>0,World.currentTick,site):site.activity==='fishing'?new Fishing(p,config.fishing,()=>true,()=>true,event,()=>0,World.currentTick,site):new Combat(p,config.combat,()=>true,()=>true,event,()=>0,World.currentTick,undefined,site,'balanced');
 let productive=false;
 for(let i=0;i<1200;i++){if(!observation&&i%20===0)observation=observeSite(site,p,characterFacts(p,2),0);step(controller);if(site.activity==='combat'?controller.metrics.kills>0&&p.stats[0]+p.stats[1]+p.stats[2]>before[0]+before[1]+before[2]:p.stats[site.activity==='mining'?14:10]>before[site.activity==='mining'?14:10]){productive=true;break;}if(controller.reason&&controller.state==='ACTIVITY_WAITING'&&!Number.isFinite(controller.next))break;}
 step(controller);controller.stop(p);cancelAction(p);
 // Wait for the last native protected action/retaliation to finish before travel.
 for(let i=0;i<12;i++)step();
 let outward=false,returned=false,bankResult;
 if(productive&&bank){
  const go=new NavigationExecutor(bank.bank.anchor,worldGraph(),()=>true,()=>true,event);
  for(let i=0;i<1600;i++){step(go);if(go.state==='ARRIVED'){outward=true;break;}if(['ROUTE_BLOCKED','MANUAL_INTERVENTION_REQUIRED'].includes(go.state))break;}
  if(outward){
   const {Banking}=await at('hallumina/Banking');
   const resources=site.activity==='mining'?(await at('hallumina/MiningResources')).miningProducts():site.activity==='fishing'?(await at('hallumina/FishingResources')).fishingCatch():(await at('hallumina/Looting')).lootIds();
   const banking=new Banking(()=>true,()=>true,event,{resources,tools:()=>[],area:bank.bank.area,permitted:controller.locationSupported.bind(controller)});
   for(let i=0;i<300;i++){World.currentTick++;p.resetEntity(false);bankResult=banking.tick(p,World.currentTick,false);World.processPlayers();World.processZones();if(bankResult!=='working')break;}
   const back=new NavigationExecutor(site.anchor,worldGraph(),()=>true,()=>true,event);
   for(let i=0;i<1600;i++){step(back);if(back.state==='ARRIVED'){returned=true;break;}if(['ROUTE_BLOCKED','MANUAL_INTERVENTION_REQUIRED'].includes(back.state))break;}
  }
 }
 const row={site:site.id,setupLevel:Number(process.env.HALLUMINA_FIXTURE_LEVEL??80),productPolicy:site.products,initialObservation,observation:observation??null,productive,outward,bankResult,returned,xpTenthsDelta:[...p.stats].map((x,i)=>x-before[i]),baitConsumed:method.bait?baitBefore-p.invTotal(Inv.INV,Obj.getId(method.bait)):0,snapshot:controller.snapshot(p),events};
 result.push(row);console.log('SITE='+JSON.stringify(row));
 cancelAction(p);World.players[1]=null;rsbuf.removePlayer(1);p.unlink();p.cleanup();
}
console.log('HALLUMINA_REGIONAL_ACTIVITIES='+JSON.stringify(result));process.exit(result.every(r=>r.observation&&r.productive&&r.outward&&r.returned&&r.bankResult==='complete')?0:1);
