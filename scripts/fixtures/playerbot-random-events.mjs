// Disposable native outcomes with captured login/save transport; no authenticated
// or wall-clock endurance claim. Fixtures never write existing saves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=p=>import(pathToFileURL(`${process.cwd()}/src/${p}.ts`));
const {default:World}=await at('engine/World'),{default:Font}=await at('cache/config/FontType');
const {default:runtime}=await at('hallumina/PlayerbotRuntime'),{validateActivities}=await at('hallumina/ActivityConfig');
const {default:Scripts}=await at('engine/script/ScriptProvider'),{default:Runner}=await at('engine/script/ScriptRunner');
const {default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType');
const {default:Var}=await at('cache/config/VarPlayerType'),{default:Packet}=await at('io/Packet'),{PlayerLoading}=await at('engine/entity/PlayerLoading');
const {eventItems,itemChanges,reconcileSignature}=await at('hallumina/RandomEventRecovery');
const {solveBox,eventContinue,eventButton}=await at('hallumina/RandomEventInteractions');
const scenario=process.env.HALLUMINA_EVENT_SCENARIO??'box';
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});const bot=db.prepare("SELECT id,username,save_ref FROM playerbot WHERE archetype='skiller' ORDER BY id LIMIT 1").get();db.close();
const original=fs.readFileSync(bot.save_ref),traffic=[];
Font.load('data/pack');World.reload();World.gameMap.init();World.loginThread.postMessage=m=>traffic.push(m);
runtime.world=World;runtime.ready=true;runtime.inventory=[{...bot,archetype:'skiller'}];runtime.target=1;runtime.activities=validateActivities({enabled:true,woodcutting:{enabled:true,maxActive:1}});
runtime.control({command:'activate',id:bot.id});const s=runtime.sessions.get(bot.id);
runtime.onMessage(World,{type:'headless_login',token:s.token,username:bot.username,reply:0,save:original,staffmodlevel:0,members:true});World.processLogins();const p=s.player;assert(p?.isActive);
function tick(controller=true){World.currentTick++;p.resetEntity(false);World.processNpcs();if(controller)runtime.tick(World);World.processPlayers();World.processZones();World.processInfo();World.processCleanup();}
function native(name,args=[],target=null){const script=Scripts.getByName(name);assert(script,name);p.executeScript(Runner.init(script,p,target,args),true);}
const savedBefore=eventItems(p),xp=p.stats[8];
if(scenario==='multiple'||scenario==='restart'){
 native('[proc,give_strange_box]');for(let i=0;i<12;i++){tick(false);eventContinue(p);}for(let i=0;i<6;i++)native('[timer,macro_cube_add]');assert.equal(p.invTotal(Inv.INV,Obj.getId('macro_cube')),7);
 if(scenario==='restart'){const save=Buffer.from(p.save());assert(PlayerLoading.verify(new Packet(save)));const loaded=PlayerLoading.load(bot.username,new Packet(save),null);assert.equal(loaded.invTotal(Inv.INV,Obj.getId('macro_cube')),7);assert(Buffer.from(loaded.save()).equals(save));}
}else if(scenario==='replication'){
 native('[proc,give_strange_box]');for(let i=0;i<170;i++){tick(false);eventContinue(p);}assert(p.invTotal(Inv.INV,Obj.getId('macro_cube'))>=2);
}else if(['box','wrong'].includes(scenario))native('[proc,macro_event_general_spawn]',[6]);
else if(['genie','dwarf','old_man','plant','swarm','mime','maze'].includes(scenario))native('[proc,macro_event_general_spawn]',[{genie:2,dwarf:3,old_man:4,plant:5,swarm:1,mime:7,maze:8}[scenario]]);
else throw new Error('Unknown fixture scenario '+scenario);
let result,wrongAnswerConfirmed=false;
for(let i=0;i<1600;i++){
 if(scenario==='wrong'&&!wrongAnswerConfirmed){const answer=s.events.view.boxAnswer(p);if(answer!==null){const before=p.invTotal(Inv.INV,Obj.getId('macro_cube'));assert(eventButton(p,`macro_cube:answer_button${(answer+1)%3+1}`));assert.equal(p.invTotal(Inv.INV,Obj.getId('macro_cube')),before+1);wrongAnswerConfirmed=true;}}
 tick();const event=s.events.snapshot(World.currentTick);
 if(process.env.HALLUMINA_FIXTURE_TRACE==='1'&&i%25===0)console.log(JSON.stringify({trace:i,position:[p.x,p.z],script:p.activeScript?.script.name,protect:p.protect,delayed:p.delayed,event}));
 if(event.state==='MANUAL_INTERVENTION_REQUIRED')throw new Error(JSON.stringify(event));
 if(event.metrics.resumptions>0&&p.stats[8]>xp){result=event;break;}
}
if(scenario==='wrong')assert(wrongAnswerConfirmed);
assert(result,JSON.stringify(s.events.snapshot(World.currentTick)));
assert.equal(p.invTotal(Inv.INV,Obj.getId('macro_cube')),0);assert.equal(p.invTotal(Inv.INV,Obj.getId('bronze_axe')),1);
assert.equal(s.controller.activity,'woodcutting');assert.equal(s.controller.reason,null);assert.equal(runtime.metrics.controllerErrors,0);assert.equal(s.controller.metrics.nativeScriptErrors,0);
const earned=itemChanges(savedBefore,eventItems(p)),visible=['macro_cube_redtriangle','macro_cube_bluesquare','macro_cube_yellowstar'];
// Counterfactual hidden-answer values cannot affect the solver API.
for(let hidden=0;hidden<3;hidden++){p.vars[Var.getId('xplamp')]=hidden;assert.equal(solveBox('What colour is the Square?',['Red','Blue','Yellow'],visible),1);assert.equal(solveBox('Which shape is Red?',['Triangle','Square','Star'],visible),0);}
assert.equal(solveBox('Unknown?',['a','b','c'],visible),null);
assert(!reconcileSignature('[[0,[[1,1]]]]','[[0,[[1,1],[2,1],[3,1]]]]',[{inventory:0,id:2,count:1}]),'Unknown reward-adjacent item must fail');
const save=Buffer.from(p.save());assert(PlayerLoading.verify(new Packet(save)));const loaded=PlayerLoading.load(bot.username,new Packet(save),null);assert(Buffer.from(loaded.save()).equals(save));assert.deepEqual(eventItems(loaded),eventItems(p));assert(fs.readFileSync(bot.save_ref).equals(original));
console.log('HALLUMINA_EVENT_FIXTURE='+JSON.stringify({scenario,result:'PASS',transport:'captured',nativeOutcomes:true,controller:result,items:earned.map(c=>({item:Obj.get(c.id).debugname,count:c.count})),newWoodcuttingXpTenths:p.stats[8]-xp,saveRoundTrip:true,hiddenAnswerIsolation:true,wrongAnswerConfirmed,unexplainedMutationRejected:true}));process.exit(0);
