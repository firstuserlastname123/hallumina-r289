// Captured transport, real pinned Players/saves/maps, synthetic in-memory fixture
// prerequisites and controller checkpoints. Not authenticated real-time evidence.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
assert.deepEqual(JSON.parse(fs.readFileSync('../playerbot-disposable.json')),{schemaVersion:1});
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World'),{default:Font}=await at('cache/config/FontType'),{default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType'),{PlayerLoading}=await at('engine/entity/PlayerLoading'),{default:Packet}=await at('io/Packet');
const {PlayerbotRuntime}=await at('hallumina/PlayerbotRuntime'),{ActivityAssignments}=await at('hallumina/ActivityAssignments'),{AutonomousPlans,validatePlanning,createIntent,beginPlan}=await at('hallumina/AutonomousPlans'),{characterFacts}=await at('hallumina/PlanObservation'),{validateActivities}=await at('hallumina/ActivityConfig');
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true}),row=db.prepare("SELECT id,username,save_ref FROM playerbot WHERE provisioning_state='ready' LIMIT 1").get();db.close();assert(row);const raw=fs.readFileSync(row.save_ref);
Font.load('data/pack');World.reload();World.gameMap.init();World.loginThread.postMessage=()=>{};
const {navigationCondition}=await at('hallumina/NavigationSafety'),{nativeAttacker,safeTile}=await at('hallumina/Safety');
const directory=fs.mkdtempSync(path.resolve('../regional-native-')),results=[];let now=1800000000000;
function scenario(name,fn){fn();results.push(name);}
function setup(){
 const rt=new PlayerbotRuntime(()=>now),id=randomUUID();rt.world=World;rt.ready=true;rt.config.localDensityLimit=1000;
 rt.planning=validatePlanning({enabled:true});rt.plans=new AutonomousPlans(path.join(directory,id,'plans'));rt.assignments=new ActivityAssignments(path.join(directory,id,'assignments'));
 rt.activities=validateActivities({enabled:true,woodcutting:{enabled:true,maxActive:100},fishing:{enabled:true,maxActive:100},mining:{enabled:true,maxActive:100},combat:{enabled:true,maxActive:100}});
 rt.inventory=[{...row,id,preferences:['woodcutting','fishing','mining','combat']}];rt.control({command:'activate',id});const s=rt.sessions.get(id);
 const p0=PlayerLoading.load(row.username,new Packet(raw),null);p0.teleport(3174,3416,0);const save=p0.save();p0.cleanup();
 rt.onMessage(World,{type:'headless_login',token:s.token,username:row.username,reply:0,save,staffmodlevel:0,members:true});assert(s.player);const p=s.player;
 p.teleport(3174,3416,0);for(const stat of [0,1,2,3,8,10,14])p.setLevel(stat,70);
 p.invClear(Inv.INV);p.invClear(Inv.WORN);p.invClear(Inv.getId('bank'));for(const name of ['bronze_axe','bronze_pickaxe','net'])p.invAdd(Inv.INV,Obj.getId(name),1);p.invAdd(Inv.INV,Obj.getId('shrimp'),6);
 rt.entered(p);s.plan=createIntent(row.username,['woodcutting'],rt.planning);beginPlan(s.plan,'varrock-west-trees',characterFacts(p,2),s.username,rt.planning);s.activity='woodcutting';s.approach=false;s.plan.stage='train';rt.installController(s,p);rt.plans.write(id,s.plan);rt.assignments.replace(id,rt.assignment(s));
 return {rt,id,s,p};
}
function review(t,tick=200){World.currentTick=tick;t.rt.discoveriesLeft=4;t.p.clearPendingAction();t.p.clearWaypoints();t.s.planReviewTick=0;t.rt.reviewGoal(t.s,t.p,tick);}
function clean(t){t.s.controller.stop?.(t.p);t.p.cleanup();}
try{
 scenario('productive bank checkpoint retains long session, goal and controller',()=>{const t=setup();t.s.plan.session.elapsedMs=60000;const goal={...t.s.plan.goal},controller=t.s.controller;t.s.reviewAfterBank=true;controller.state='RETURN_TO_TRAINING';review(t);assert.equal(t.s.controller,controller);assert.deepEqual(t.s.plan.goal,goal);clean(t);});
 scenario('safe completed session changes to another eligible native activity',()=>{const t=setup();t.p.teleport(3100,3253,0);t.s.plan.site='draynor-trees';t.rt.installController(t.s,t.p);t.s.plan.session.elapsedMs=t.s.plan.session.durationMs+1;t.s.reviewAfterBank=true;t.s.controller.state='RETURN_TO_TRAINING';review(t);assert.notEqual(t.s.activity,'woodcutting');assert.equal(t.s.plan.completedPlans,1);assert.equal(t.rt.planMetrics.activityChangesAfterSessions,1);clean(t);});
 scenario('sustained resource inactivity changes site while preserving long-term goal',()=>{const t=setup(),goal={...t.s.plan.goal};t.s.controller.state='ACTIVITY_WAITING';t.s.controller.reason='NO_REACHABLE_TREE';review(t,2000);assert.equal(t.s.activity,'woodcutting');assert.notEqual(t.s.plan.site,'varrock-west-trees');assert.deepEqual(t.s.plan.goal,goal);assert.equal(t.s.productivity.recovery.attempts,1);clean(t);});
 for(const block of ['operator','event','script','inventory','ownership'])scenario(block+' excludes automatic reassignment',()=>{const t=setup();t.s.plan.session.elapsedMs=t.s.plan.session.durationMs+1;t.s.reviewAfterBank=true;t.s.controller.state='RETURN_TO_TRAINING';const before=t.s.controller;
  if(block==='operator')t.s.operatorPaused=true;if(block==='event')t.s.events.snapshot=()=>({kind:'mime'});if(block==='script')t.s.controller.reason='NATIVE_SCRIPT_ERROR';if(block==='inventory')t.s.controller.reason='INVENTORY_CHANGED';if(block==='ownership')t.s.aborting=true;review(t);assert.equal(t.s.controller,before);clean(t);
 });
 scenario('a persisted PR13 shared-entry failure cooldown cannot be bypassed by choosing combat',()=>{const t=setup();for(const activity of ['woodcutting','fishing','mining'])t.rt.activities[activity].enabled=false;t.s.plan=createIntent('cooldown',['combat'],t.rt.planning);t.s.activity=undefined;t.s.routeRetryAfter=now+600000;t.rt.installController(t.s,t.p);review(t);assert.equal(t.s.activity,undefined);assert.equal(t.s.plan.stage,'blocked');assert.equal(t.rt.discoveriesLeft,4);clean(t);});
 scenario('revalidation preserves an unfinished goal and remaining commitment',()=>{const t=setup(),goal={...t.s.plan.goal};t.s.plan.session.elapsedMs=123000;const duration=t.s.plan.session.durationMs;t.s.plan.stage='blocked';t.s.activity=undefined;t.rt.installController(t.s,t.p);review(t);assert.equal(t.s.activity,'woodcutting');assert.deepEqual(t.s.plan.goal,goal);assert.equal(t.s.plan.session.durationMs,duration);assert.equal(t.s.plan.session.elapsedMs,123000);clean(t);});
 scenario('an unexplained inventory change cannot acquire a new protected baseline',()=>{const t=setup(),controller=t.s.controller;t.p.invClear(Inv.INV);t.s.plan.session.elapsedMs=t.s.plan.session.durationMs+1;t.s.reviewAfterBank=true;controller.state='RETURN_TO_TRAINING';review(t);assert.equal(t.s.controller,controller);assert.equal(t.s.plan.completedPlans,0);clean(t);});
 scenario('missing supplies yields blocked intent without manufacturing resources',()=>{const t=setup();t.p.invClear(Inv.INV);const before=Buffer.from(t.p.save());t.s.plan.site=undefined;t.s.plan.goal=undefined;t.s.plan.stage='select';t.s.activity=undefined;t.rt.installController(t.s,t.p);review(t);assert.equal(t.s.plan.stage,'blocked');assert(Buffer.from(t.p.save()).equals(before));clean(t);});
 scenario('banked axe creates a native withdrawal dependency and restart retains it',()=>{const t=setup();t.p.invClear(Inv.INV);t.p.invAdd(Inv.getId('bank'),Obj.getId('bronze_axe'),1);t.s.plan=createIntent('banked',['woodcutting'],t.rt.planning);t.s.activity=undefined;t.rt.installController(t.s,t.p);review(t);assert.equal(t.s.activity,'woodcutting');assert.equal(t.s.plan.dependencies[0].action,'native_tool_withdrawal');const saved=t.rt.plans.read(t.id);assert.deepEqual(saved,t.s.plan);assert.equal(t.p.invTotal(Inv.INV,Obj.getId('bronze_axe')),0);assert.equal(t.p.invTotal(Inv.getId('bank'),Obj.getId('bronze_axe')),1);clean(t);});
 scenario('exhausted PR13 recovery budget cannot be cleared by a regional plan',()=>{const t=setup();t.s.productivity.recovery.windowAt=now;t.s.productivity.recovery.attempts=2;t.s.controller.state='ACTIVITY_WAITING';t.s.controller.reason='NO_REACHABLE_TREE';review(t,2000);assert.equal(t.s.plan.reason,'STALLED_RECOVERY_LIMIT');assert(t.s.controller.paused);assert.equal(t.s.productivity.recovery.attempts,2);clean(t);});
 assert(fs.readFileSync(row.save_ref).equals(raw),'native_save_modified');console.log('HALLUMINA_REGIONAL_NATIVE='+JSON.stringify({result:'PASS',capturedTransport:true,syntheticFixturePrerequisites:true,nativeSaveUnchanged:true,scenarios:results}));
}finally{fs.rmSync(directory,{recursive:true,force:true});}
process.exit(0);
