// Explicit synthetic setup: positions, supplies and near-threshold XP change
// only in memory. Captured transport, no authenticated progression claim.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=p=>import(pathToFileURL(`${process.cwd()}/src/${p}.ts`));
const {default:World}=await at('engine/World');const {default:Font}=await at('cache/config/FontType');const {default:runtime}=await at('hallumina/PlayerbotRuntime');const {validateActivities}=await at('hallumina/ActivityConfig');
const {default:InvType}=await at('cache/config/InvType');const {default:ObjType}=await at('cache/config/ObjType');const {getExpByLevel}=await at('engine/entity/Player');
const {Fishing,fishingMethod}=await at('hallumina/Fishing');const {Mining,miningMethod}=await at('hallumina/Mining');const {usablePickaxe,rockMetadata,miningProducts}=await at('hallumina/MiningResources');const {protectedItems}=await at('hallumina/Resources');const {npcAction,cancelAction}=await at('hallumina/NativeActions');const {Banking}=await at('hallumina/Banking');const {miningCircuit}=await at('hallumina/GatheringTravel');
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});const bot=db.prepare('SELECT id,username,save_ref FROM playerbot ORDER BY id LIMIT 1').get();db.close();
try{
 Font.load('data/pack');World.reload();World.gameMap.init();World.loginThread.postMessage=()=>{};runtime.assignments={read:()=>({activity:'fishing',region:'lumbridge'}),remember:()=>{}};runtime.world=World;runtime.ready=true;runtime.inventory=[bot];runtime.target=1;runtime.activities=validateActivities({enabled:true,fishing:{enabled:true}});
 runtime.control({command:'activate',id:bot.id});const session=runtime.sessions.get(bot.id);runtime.onMessage(World,{type:'headless_login',token:session.token,username:bot.username,reply:0,save:fs.readFileSync(bot.save_ref),staffmodlevel:0,members:true});World.processLogins();const p=session.player;assert(p?.isActive);
 const id=name=>ObjType.getId(name);const note=()=>{};
 let controller;const make=skill=>{cancelAction(p);controller=skill==='fishing'?new Fishing(p,{bankWhenFull:true},()=>true,()=>true,note,()=>0,World.currentTick):new Mining(p,{bankWhenFull:true,preferHigherRocks:true},()=>true,()=>true,note,()=>0,World.currentTick);session.controller=controller;return controller;};
 const step=()=>{World.currentTick++;p.resetEntity(false);World.processNpcs();controller.tick(p,World.currentTick);World.processPlayers();World.processZones();World.processInfo();World.processCleanup();};
 const tickUntil=(fn,max=1200)=>{for(let i=0;i<max&&!fn();i++)step();assert(fn(),JSON.stringify(controller.snapshot(p)));};
 p.invAdd(InvType.INV,id('rune_pickaxe'),1);p.invDel(InvType.INV,id('bronze_pickaxe'),1);assert.equal(usablePickaxe(p),undefined);p.levels[14]=40;assert.equal(usablePickaxe(p),undefined);p.levels[14]=41;assert.equal(usablePickaxe(p),id('rune_pickaxe'));p.invDel(InvType.INV,id('rune_pickaxe'),1);p.invAdd(InvType.INV,id('bronze_pickaxe'),1);p.levels[14]=1;
 p.teleport(2980,3245,0);assert(miningMethod().candidates(p).every(t=>rockMetadata().get(t.type).level<15));
 // Native iron reward at its proper level; XP setup is synthetic and explicit.
 p.stats[14]=getExpByLevel(15);p.levels[14]=p.baseLevels[14]=15;make('mining');const ore=p.invTotal(InvType.INV,id('iron_ore')),xp=p.stats[14];tickUntil(()=>p.invTotal(InvType.INV,id('iron_ore'))>ore);assert.equal(p.stats[14]-xp,350);
 p.teleport(3090,3225,0);p.stats[10]=getExpByLevel(15);p.levels[10]=p.baseLevels[10]=15;make('fishing');const anchovies=p.invTotal(InvType.INV,id('raw_anchovies'));tickUntil(()=>p.invTotal(InvType.INV,id('raw_anchovies'))>anchovies,1600);
 make('fishing');tickUntil(()=>Boolean(controller.target),500);const target=controller.target,npc=target.entity;assert.equal(npcAction(p,npc,4),false);assert.equal(npcAction(p,npc,5),false);for(const op of [0,6,1.5,NaN,Infinity])assert.equal(npcAction(p,npc,op),false);const old={x:npc.x,z:npc.z};npc.teleport(npc.x,npc.z===3227?3228:3227,0);assert.equal(fishingMethod().valid(target,p),false);controller.tick(p,++World.currentTick);assert.equal(p.target,null);assert.equal(controller.metrics.relocations,1);npc.teleport(old.x,old.z,0);
 p.invDel(InvType.INV,id('net'),1);controller.resume(World.currentTick,p);tickUntil(()=>controller.reason==='MISSING_TOOL',20);assert.equal(p.invTotal(InvType.INV,id('net')),0);
 p.teleport(3200,3500,0);controller.tick(p,++World.currentTick);assert.equal(controller.reason,'UNSUPPORTED_LOCATION');assert.deepEqual([p.x,p.z],[3200,3500]);
 // Protect a pre-existing gem quantity while depositing earned excess.
 p.teleport(3095,3250,0);p.invAdd(InvType.INV,id('uncut_sapphire'),2);cancelAction(p);p.activeScript=null;p.delayed=false;p.protect=false;
 const retain=new Map([[id('uncut_sapphire'),1]]),before=protectedItems(p,miningProducts(),retain),bankBefore=p.invTotal(InvType.getId('bank'),id('uncut_sapphire'));
 const banking=new Banking(()=>true,()=>true,note,{resources:miningProducts(),tools:()=>[],retain,area:miningCircuit.bankArea,permitted:miningCircuit.permitted});let result='working';
 for(let i=0;i<200&&result==='working';i++){World.currentTick++;p.resetEntity(false);result=banking.tick(p,World.currentTick,false);World.processPlayers();World.processZones();World.processInfo();World.processCleanup();}
 assert.equal(result,'complete');assert.equal(p.invTotal(InvType.INV,id('uncut_sapphire')),1);assert.equal(p.invTotal(InvType.getId('bank'),id('uncut_sapphire'))-bankBefore,1);assert.equal(protectedItems(p,miningProducts(),retain),before);
 console.log(JSON.stringify({type:'synthetic-native-progression-and-failure-fixture',pickaxeRequirements:true,ironXpTenths:350,anchovies:true,hiddenNpcOperationsRejected:true,relocationCancelled:true,missingNetWait:true,unsupportedLocationPreserved:true,baselineGemProtected:true}));process.exit(0);
}catch(error){console.error(error);process.exit(1);}
