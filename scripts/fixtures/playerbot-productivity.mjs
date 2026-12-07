// Captured transport with real native Players, collision, interactions and XP.
// Faults model external action cancellation. Native saves on disk are unchanged.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
assert.deepEqual(JSON.parse(fs.readFileSync('../playerbot-disposable.json')), {schemaVersion:1});
const mode=process.argv[2];assert(['recover','blocked','safety'].includes(mode));
const at=n=>import(pathToFileURL(`${process.cwd()}/src/${n}.ts`));
const {default:JavaRandom}=await at('util/JavaRandom');
const {default:World}=await at('engine/World'),{default:Font}=await at('cache/config/FontType');
const {default:Packet}=await at('io/Packet'),{PlayerLoading}=await at('engine/entity/PlayerLoading');
const {default:Inv}=await at('cache/config/InvType'),{default:Obj}=await at('cache/config/ObjType');
const {default:runtime}=await at('hallumina/PlayerbotRuntime');
const {ActivityAssignments}=await at('hallumina/ActivityAssignments');
const {validateActivities}=await at('hallumina/ActivityConfig');
const {Productivity}=await at('hallumina/Productivity');
const {cancelAction,locationAction}=await at('hallumina/NativeActions');
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});
const bot=db.prepare('SELECT id,username,save_ref FROM playerbot ORDER BY username LIMIT 1').get();db.close();
const original=fs.readFileSync(bot.save_ref);let clock=1800000000000;
JavaRandom.setSeed(130289);
let seed=130289;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
try {
    Font.load('data/pack');World.reload();World.gameMap.init();World.loginThread.postMessage=()=>{};
    const setup=PlayerLoading.load(bot.username,new Packet(original),null);setup.members=true;
    setup.teleport(3100,3253,0);
    for(const stat of [0,1,2,3])setup.setLevel(stat,60);
    for(const stat of [8,14]){setup.setLevel(stat,1);setup.stats[stat]=0;}
    setup.invClear(Inv.INV);setup.invClear(Inv.WORN);
    for(const name of ['bronze_axe','bronze_pickaxe','net'])setup.invAdd(Inv.INV,Obj.getId(name),1);
    setup.invAdd(Inv.INV,Obj.getId('shrimp'),4);
    const incoming=setup.save();World.gameMap.getZone(setup.x,setup.z,setup.level).leave(setup);setup.cleanup();
    runtime.world=World;runtime.ready=true;runtime.now=()=>clock;
    // This fixture verifies the PR13 planning-disabled population contract.
    // Pin that mode explicitly when invoked from a regional acceptance world;
    // PR14 blocked intents and regional reassignment have separate fixtures.
    runtime.planning={...runtime.planning,enabled:false};
    runtime.activities=validateActivities({enabled:true,woodcutting:{enabled:true,maxActive:1},mining:{enabled:mode==='recover',maxActive:1}});
    runtime.assignments=new ActivityAssignments(fs.mkdtempSync(path.resolve('../productivity-fixture-')));
    runtime.assignments.remember(bot.id,{activity:'woodcutting',region:'draynor'});
    runtime.inventory=[{...bot,preferences:mode==='recover'?['woodcutting','mining']:['woodcutting']}];
    runtime.target=1;runtime.control({command:'activate',id:bot.id});const s=runtime.sessions.get(bot.id);
    runtime.onMessage(World,{type:'headless_login',token:s.token,username:bot.username,reply:0,save:incoming,staffmodlevel:0,members:true});
    World.processLogins();const p=s.player;assert(p?.isActive);
    assert.equal(locationAction(p,{x:p.x,z:p.z,type:-1},3,true),false,'invalid locations must be refused without touching native actions');
    const step=(interrupt=false)=>{
        World.currentTick++;clock+=600;p.resetEntity(false);World.processNpcs();runtime.tick(World);
        if(interrupt&&s.controller.activity==='woodcutting'&&p.target)cancelAction(p);
        World.processPlayers();World.processZones();World.processCleanup();
    };
    if(mode==='safety'){
        // Establish a real accepted target. The proposed recovery must leave it
        // available to native processing, even after the observation threshold.
        while(!p.target&&World.currentTick<50){World.currentTick++;p.resetEntity(false);runtime.tick(World);}
        assert(p.target);const target=p.target,controller=s.controller;
        s.productivity=new Productivity(-2000);for(let i=0;i<4;i++)s.productivity.failure('RESOURCE_INTERRUPTED');
        s.nextGoalReview=0;s.goalSwitchAfter=0;
        runtime.reviewGoal(s,p,World.currentTick);assert.equal(p.target,target);assert.equal(s.controller,controller);
        cancelAction(p);controller.target=undefined;controller.state='ACTIVITY_WAITING';controller.reason='RESOURCE_INTERRUPTED';
        for(const reason of ['NATIVE_EVENT_DEATH','UNSUPPORTED_NATIVE_EVENT_MAZE','OWNED_EVENT_NPC_UNAVAILABLE','EVENT_REFUGE_UNREACHABLE']){
            const snapshot=s.events.snapshot.bind(s.events);s.events.snapshot=()=>({kind:'maze',reason});
            runtime.reviewGoal(s,p,World.currentTick+2000);assert.equal(s.controller,controller);assert.equal(p.stats[8],0);
            s.events.snapshot=snapshot;
        }
        controller.reason='INVENTORY_CHANGED';runtime.reviewGoal(s,p,World.currentTick+2000);assert.equal(s.controller,controller);
        controller.reason='RESOURCE_INTERRUPTED';controller.bank={};runtime.reviewGoal(s,p,World.currentTick+2000);assert.equal(s.controller,controller);controller.bank=undefined;
        const script=p.activeScript;p.activeScript={};runtime.reviewGoal(s,p,World.currentTick+2000);assert.equal(s.controller,controller);p.activeScript=script;
        runtime.control({command:'activity-pause',id:bot.id});runtime.reviewGoal(s,p,World.currentTick+2000);assert.equal(s.controller,controller);
        runtime.control({command:'activity-resume',id:bot.id});
        s.productivity=new Productivity(World.currentTick);s.nextGoalReview=World.currentTick+100;
        const before=p.stats[8];for(let i=0;i<800&&p.stats[8]===before;i++)step();assert(p.stats[8]>before,'native gathering must resume after fixture safety checks');step();
    }else{
        for(let i=0;i<599;i++)step(true);
        assert.equal(s.activity,'woodcutting','one or a few interruptions must not abandon the activity');
        assert.equal(p.stats[8],0);assert(s.productivity.snapshot(World.currentTick).resourceInterruptions>=3);
        for(let i=0;i<300&&s.activity==='woodcutting'&&!s.stalled;i++)step(true);
        assert.equal(p.stats[8],0);
        if(mode==='recover'){
            assert.equal(s.activity,'mining');
            for(let i=0;i<2200&&p.stats[14]===0;i++)step();
            assert(p.stats[14]>0,'replacement must execute real native Mining');
            step(); // observe the native result on the following controller cycle
            assert.equal(runtime.productivityMetrics.confirmedProductiveSwitches,1);
            assert(s.goalCooldown.get('woodcutting')>clock);
            assert.equal(runtime.productivityMetrics.activitySwitches,1);
        }else{
            assert(s.stalled);assert.equal(s.goalStatus,'STALLED_NO_ELIGIBLE_ACTIVITY');
            const selections=s.controller.metrics.treesSelected;
            for(let i=0;i<200;i++)step();
            assert.equal(s.controller.metrics.treesSelected,selections,'blocked characters must stop issuing ineffective requests');
            const saved=new ActivityAssignments(runtime.assignments.directory).read(bot.id);
            assert(saved.stalled);assert(saved.cooldowns.woodcutting>clock);assert.equal(saved.productivityRecovery.attempts,1);
        }
    }
    const save=p.save();assert(PlayerLoading.verify(new Packet(save)));
    const loaded=PlayerLoading.load(bot.username,new Packet(save),null);assert(Buffer.from(loaded.save()).equals(Buffer.from(save)));
    let blockedRestart;
    if(mode==='blocked'){
        // Captured transport acknowledges the ordinary native logout, then loads
        // the native save with a fresh token and reopened assignment store.
        World.removePlayer(p);
        World.onLoginMessage({type:'player_logout',username:bot.username,headlessSession:s.token,success:true});
        assert(!runtime.sessions.has(bot.id));assert(!World.logoutRequests.has(bot.username));
        runtime.assignments=new ActivityAssignments(runtime.assignments.directory);
        clock=Math.max(clock,(runtime.cooldowns.get(bot.id)??clock)+1);
        runtime.control({command:'activate',id:bot.id});const restarted=runtime.sessions.get(bot.id);
        assert.notEqual(restarted.token,s.token);
        runtime.onMessage(World,{type:'headless_login',token:restarted.token,username:bot.username,reply:0,save,staffmodlevel:0,members:true});
        World.processLogins();assert(restarted.player?.isActive);
        assert(restarted.stalled);assert(restarted.controller.paused);
        assert.equal(restarted.productivity.recovery.attempts,1);
        assert.equal(restarted.goalCooldown.get('woodcutting'),s.goalCooldown.get('woodcutting'));
        assert.equal(restarted.player.stats[8],p.stats[8]);
        for(let i=0;i<200;i++){World.currentTick++;clock+=600;restarted.player.resetEntity(false);runtime.tick(World);World.processPlayers();World.processZones();World.processCleanup();}
        assert(restarted.stalled);assert.equal(restarted.controller.metrics.treesSelected,0);
        blockedRestart={stalled:true,recoveryAttempts:restarted.productivity.recovery.attempts,requests:restarted.controller.metrics.treesSelected};
    }
    assert(fs.readFileSync(bot.save_ref).equals(original));
    assert.equal(runtime.metrics.controllerErrors,0);
    console.log('HALLUMINA_PRODUCTIVITY_RESULT='+JSON.stringify({mode,result:'PASS',ticks:World.currentTick,activity:s.activity,stalled:!!s.stalled,xp:{woodcutting:p.stats[8],mining:p.stats[14]},productivity:s.productivity.snapshot(World.currentTick),metrics:runtime.productivityMetrics,blockedRestart,nativeSaveRoundTrip:true,originalSaveUnchanged:true}));process.exit(0);
}catch(error){console.error(error);process.exit(1);}
