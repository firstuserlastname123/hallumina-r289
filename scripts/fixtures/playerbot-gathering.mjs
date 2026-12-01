// Captured transport simulation only. Ticks advance explicitly; this is neither
// real authentication nor a wall-clock endurance/performance measurement.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=p=>import(pathToFileURL(`${process.cwd()}/src/${p}.ts`));
const {default:World}=await at('engine/World');
const {default:Font}=await at('cache/config/FontType');
const {default:runtime}=await at('hallumina/PlayerbotRuntime');
const {validateActivities}=await at('hallumina/ActivityConfig');
const {protectedItems}=await at('hallumina/Resources');
const {fishingProducts}=await at('hallumina/Fishing');
const {miningProducts}=await at('hallumina/MiningResources');
const skill=process.env.HALLUMINA_FIXTURE_SKILL;assert(['fishing','mining'].includes(skill));
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});const bot=db.prepare('SELECT id,username,save_ref FROM playerbot ORDER BY id LIMIT 1').get();db.close();
try{
 Font.load('data/pack');World.reload();World.gameMap.init();const traffic=[];World.loginThread.postMessage=m=>traffic.push(m);
 runtime.assignments={read:()=>({activity:skill,region:'lumbridge'}),remember:()=>{}};
 runtime.world=World;runtime.ready=true;runtime.inventory=[bot];runtime.target=1;runtime.activities=validateActivities({enabled:true,[skill]:{enabled:true,maxActive:1}});
 runtime.control({command:'activate',id:bot.id});const session=runtime.sessions.get(bot.id);
 runtime.onMessage(World,{type:'headless_login',token:session.token,username:bot.username,reply:0,save:fs.readFileSync(bot.save_ref),staffmodlevel:0,members:true});World.processLogins();
 const player=session.player;assert(player?.isActive);assert.equal(session.controller.activity,skill);
 const signature=protectedItems(player,skill==='fishing'?fishingProducts():miningProducts());let result;
 for(let i=0;i<5000;i++){
  World.currentTick++;player.resetEntity(false);World.processNpcs();runtime.tick(World);World.processPlayers();World.processZones();World.processInfo();World.processCleanup();
  const snapshot=session.controller.snapshot(player);
  if(process.env.HALLUMINA_FIXTURE_TRACE==='1'&&i%50===0)console.log(JSON.stringify({tick:World.currentTick,location:{x:player.x,z:player.z},...snapshot}));
  if(snapshot.reason&&!Number.isFinite(session.controller.next))throw new Error(JSON.stringify({tick:World.currentTick,location:{x:player.x,z:player.z},snapshot}));
  if(snapshot.metrics.completedBankTrips>0&&Object.values(snapshot.metrics.itemsCollected).reduce((a,b)=>a+b,0)>snapshot.metrics.itemsDeposited){result=snapshot;break;}
 }
 assert(result,JSON.stringify(session.controller.snapshot(player)));assert(result.metrics.xpTenthsEarned>0);assert.equal(result.metrics.nativeScriptErrors,0);assert.equal(result.metrics.nativeThreats,0);assert.equal(protectedItems(player,skill==='fishing'?fishingProducts():miningProducts()),signature);
 World.savePlayers();assert(traffic.some(m=>m.type==='player_autosave'&&m.headlessSession===session.token));
 runtime.control({command:'activity-pause',id:bot.id});runtime.tick(World);assert.equal(player.target,null);assert.equal(session.controller.reason,'PAUSED');runtime.control({command:'activity-resume',id:bot.id});
 console.log(JSON.stringify({type:'captured-transport-native-gathering-loop',skill,tick:World.currentTick,location:{x:player.x,z:player.z},result}));process.exit(0);
}catch(error){console.error(error);process.exit(1);}
