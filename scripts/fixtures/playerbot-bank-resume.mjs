// Synthetic full inventories and coordinates reproduce two real interrupted
// journeys. All subsequent movement, deposits and rewards use native mechanics.
import assert from 'node:assert/strict';import fs from 'node:fs';import {DatabaseSync} from 'node:sqlite';import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=p=>import(pathToFileURL(`${process.cwd()}/src/${p}.ts`));const {default:World}=await at('engine/World');const {default:Font}=await at('cache/config/FontType');const {default:runtime}=await at('hallumina/PlayerbotRuntime');const {validateActivities}=await at('hallumina/ActivityConfig');const {default:InvType}=await at('cache/config/InvType');const {default:ObjType}=await at('cache/config/ObjType');const {Mining}=await at('hallumina/Mining');const {bankPath,miningCircuit}=await at('hallumina/GatheringTravel');const {cancelAction}=await at('hallumina/NativeActions');
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});const bot=db.prepare('SELECT id,username,save_ref FROM playerbot ORDER BY id LIMIT 1').get();db.close();
try{
 Font.load('data/pack');World.reload();World.gameMap.init();World.loginThread.postMessage=()=>{};runtime.world=World;runtime.ready=true;runtime.inventory=[bot];runtime.target=1;runtime.activities=validateActivities({enabled:true,mining:{enabled:true}});runtime.control({command:'activate',id:bot.id});const session=runtime.sessions.get(bot.id);runtime.onMessage(World,{type:'headless_login',token:session.token,username:bot.username,reply:0,save:fs.readFileSync(bot.save_ref),staffmodlevel:0,members:true});World.processLogins();const p=session.player;assert(p?.isActive);
 const copper=ObjType.getId('copper_ore'),bank=InvType.getId('bank'),results=[];
 assert.equal(bankPath({x:3222,z:3222,level:0},miningCircuit)[0].x,3223);
 for(const [x,z,expectedX] of [[3022,3256,3032],[2992,3250,2988]]){
  cancelAction(p);p.invDel(InvType.INV,copper,p.invTotal(InvType.INV,copper));p.invAdd(InvType.INV,copper,p.invFreeSpace(InvType.INV));assert.equal(p.invFreeSpace(InvType.INV),0);p.teleport(x,z,0);
  assert.equal(bankPath(p,miningCircuit)[0].x,expectedX);
  const initialXp=p.stats[14],before=p.invTotal(bank,copper),controller=new Mining(p,{bankWhenFull:true,preferHigherRocks:true},()=>true,()=>true,()=>{},()=>0,World.currentTick);session.controller=controller;let completed=false;
  for(let tick=0;tick<1800;tick++){
   World.currentTick++;p.resetEntity(false);World.processNpcs();controller.tick(p,World.currentTick);World.processPlayers();World.processZones();World.processInfo();World.processCleanup();
   if(controller.reason&&!Number.isFinite(controller.next))throw new Error(JSON.stringify(controller.snapshot(p)));
   if(controller.metrics.completedBankTrips>0&&p.stats[14]>initialXp){completed=true;break;}
  }
  assert(completed);assert(p.invTotal(bank,copper)>before);assert.equal(controller.metrics.nativeThreats,0);assert.equal(controller.metrics.nativeScriptErrors,0);results.push({from:{x,z},firstWaypointX:expectedX,banked:p.invTotal(bank,copper)-before,xpTenths:p.stats[14]-initialXp});
 }
 console.log(JSON.stringify({type:'synthetic-native-interrupted-bank-route-regression',results}));process.exit(0);
}catch(error){console.error(error);process.exit(1);}
