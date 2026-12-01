// Captured transport only: real native character loading, no account mutation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose,'fresh-playerbot-acceptance');
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World');
const {PlayerbotRuntime}=await at('hallumina/PlayerbotRuntime'),{validateActivities}=await at('hallumina/ActivityConfig');
World.reload();World.gameMap.init();const traffic=[];World.loginThread.postMessage=m=>traffic.push(m);
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true}),[known,fresh]=db.prepare("SELECT id,username,save_ref,archetype FROM playerbot WHERE archetype='skiller' ORDER BY id LIMIT 2").all();db.close();assert(known&&fresh);
const originals=new Map([known,fresh].map(v=>[v.id,fs.readFileSync(v.save_ref)]));
function runtime(){const r=new PlayerbotRuntime(()=>1000000);r.world=World;r.ready=true;r.inventory=[fresh,known];r.assignments={read:id=>id===known.id?{activity:'woodcutting',region:'lumbridge'}:undefined,remember:()=>{}};r.activities=validateActivities({enabled:true,woodcutting:{enabled:true,maxActive:1},fishing:{enabled:true,maxActive:1}});return r;}
const r=runtime();r.savedActivities.set(known.id,'woodcutting');r.control({command:'activate',id:known.id});r.control({command:'activate',id:fresh.id});
assert.equal(r.sessions.get(known.id).reservedActivity,'woodcutting');
function load(v){const s=r.sessions.get(v.id);r.onMessage(World,{type:'headless_login',token:s.token,username:v.username,reply:0,save:originals.get(v.id),staffmodlevel:0,members:true});return s;}
assert.equal(load(fresh).activity,'fishing','Fresh character must respect the in-flight saved Woodcutting reservation');
assert.equal(load(known).activity,'woodcutting','Saved goal must survive later native response');
World.newPlayers.clear();const ordered=runtime();ordered.onMessage(World,{type:'headless_inventory',success:true,identities:[fresh,known]});ordered.target=1;ordered.cooldowns.set(known.id,999999);ordered.reconcile(World);assert(ordered.sessions.has(known.id),'Saved activity must be scheduled ahead of unassigned identities after its cooldown expires');
function admission(configuration,goal){
 World.newPlayers.clear();const remembered=[],r=new PlayerbotRuntime(()=>1000000);r.world=World;r.ready=true;r.inventory=[fresh];r.assignments={read:()=>goal,remember:(id,value)=>remembered.push(value)};r.activities=validateActivities(configuration);
 r.control({command:'activate',id:fresh.id});const s=r.sessions.get(fresh.id);r.onMessage(World,{type:'headless_login',token:s.token,username:fresh.username,reply:0,save:originals.get(fresh.id),staffmodlevel:0,members:true});assert(s.player&&s.loginReceived);r.entered(s.player);return {s,remembered};
}
const disabled=admission({});assert.equal(disabled.s.activity,undefined);assert(disabled.s.events);assert.equal(disabled.remembered.length,0,'Default-disabled Wander must remain eligible for later skilling enablement');
const enabled=admission({enabled:true,woodcutting:{enabled:true,maxActive:1}});assert.equal(enabled.s.activity,'woodcutting');assert.equal(enabled.remembered[0].activity,'woodcutting');
const paused=admission({}, {activity:'woodcutting',region:'lumbridge'});assert.equal(paused.s.activity,'woodcutting');assert(paused.s.controller.paused);assert.equal(paused.remembered[0].activity,'woodcutting');
const wander=admission({enabled:true});assert.equal(wander.s.activity,undefined);assert.equal(wander.remembered[0].activity,'wander','Enabled population Wander assignment must remain durable');
for(const v of [known,fresh])assert(fs.readFileSync(v.save_ref).equals(originals.get(v.id)));
console.log('HALLUMINA_EVENT_RESERVATIONS='+JSON.stringify({result:'PASS',transport:'captured',savedGoalPrioritized:true,pendingGoalReservesCapacity:true,responseOrderIndependent:true,defaultDisabledWanderUnassigned:true,enabledWanderDurable:true,disabledTrainingGoalPaused:true,nativeSavesUnchanged:true}));process.exit(0);
