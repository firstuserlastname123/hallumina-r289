// Captured authentication/save replies with real pinned native Players, handlers,
// world admission/removal, scripts and serialized saves. Synthetic initial skill,
// equipment, position and failure states are private fixture setup only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
assert.deepEqual(JSON.parse(fs.readFileSync('../playerbot-disposable.json')),{schemaVersion:1});
const at=f=>import(pathToFileURL(`${process.cwd()}/src/${f}.ts`));
const {default:World}=await at('engine/World');
const {default:Font}=await at('cache/config/FontType');
const {default:Inv}=await at('cache/config/InvType');
const {default:Obj}=await at('cache/config/ObjType');
const {default:NpcType}=await at('cache/config/NpcType');
const {default:VarPlayerType}=await at('cache/config/VarPlayerType');
const {worldGraph}=await at('hallumina/WorldGraph');
const {default:LocType}=await at('cache/config/LocType');
const {default:Packet}=await at('io/Packet');
const {default:ServerTriggerType}=await at('engine/script/ServerTriggerType');
const {PlayerLoading}=await at('engine/entity/PlayerLoading');
const {default:rt,PlayerbotRuntime}=await at('hallumina/PlayerbotRuntime');
const {AutonomousPlans,createIntent,beginPlan,siteEligibility,validatePlanning}=await at('hallumina/AutonomousPlans');
const {RecoveryRecords}=await at('hallumina/EnduranceRecovery');
const {ActivityAssignments}=await at('hallumina/ActivityAssignments');
const {characterFacts}=await at('hallumina/PlanObservation');
const {validateActivities}=await at('hallumina/ActivityConfig');
Font.load('data/pack');World.reload();World.gameMap.init();
// Transport boundaries are captured, not a real WebSocket authentication test.
World.loginThread.postMessage=()=>{};World.friendThread.postMessage=()=>{};
const db=new DatabaseSync('../playerbots/registry.sqlite',{readOnly:true});
const row=db.prepare("SELECT id,username,save_ref FROM playerbot WHERE provisioning_state='ready' LIMIT 1").get();db.close();assert(row);
const original=fs.readFileSync(row.save_ref),directory=fs.mkdtempSync(path.resolve('../blocked-restart-')),results=[];
let now;
const inventory=p=>JSON.stringify([Inv.INV,Inv.WORN,Inv.getId('bank')].map(i=>p.getInventory(i)?.items??[]));
function resetRuntime(t,planning=true){
    // Replace every session/cache/clock field to model a new runtime process,
    // keeping World's patched singleton hooks bound to the new runtime state.
    Object.assign(rt,new PlayerbotRuntime(()=>now));rt.world=World;rt.ready=true;
    rt.config.localDensityLimit=1000;rt.planning=validatePlanning({enabled:planning});
    rt.plans=t.plans;rt.assignments=t.assignments;rt.recoveryRecords=t.holds;
    rt.inventory=[{...row,id:t.id,preferences:['woodcutting','combat']}];
    rt.activities=validateActivities({enabled:true,woodcutting:{enabled:true,maxActive:100},fishing:{enabled:true,maxActive:100},mining:{enabled:true,maxActive:100},combat:{enabled:true,maxActive:100}});
}
function login(t,save,planning=true){
    resetRuntime(t,planning);rt.control({command:'activate',id:t.id});const s=rt.sessions.get(t.id);
    World.onLoginMessage({type:'headless_login',token:s.token,username:row.username,reply:0,save,staffmodlevel:0,members:true});
    World.processLogins();assert(s.player?.isActive,'native_admission_failed');return s;
}
function step(n){
    for(let i=0;i<n;i++){
        World.currentTick++;for(const p of World.playerLoop.all())p.resetEntity(false);
        rt.tick(World);World.processPlayers();World.processZones();
    }
}
function logout(t,s){
    rt.stop('captured_native_logout',s);World.removePlayer(s.player);
    const buffer=World.logoutRequests.get(row.username);assert(buffer?.save&&buffer.headlessSession===s.token);
    const save=Buffer.from(buffer.save);assert(PlayerLoading.verify(new Packet(save)));
    const file=path.join(t.directory,'native.sav');fs.writeFileSync(file,save,{mode:0o600});
    assert(rt.sessions.has(t.id),'ownership_released_before_ack');
    World.onLoginMessage({type:'player_logout',username:row.username,headlessSession:s.token,success:true});
    assert(!rt.sessions.has(t.id));assert(!World.logoutRequests.has(row.username));
    assert.equal(rt.metrics.completedLogouts,1);return fs.readFileSync(file);
}
function counters(p){
    const result={gathering:0,combat:0,banking:0,navigation:0};
    const interaction=p.setInteraction.bind(p),queue=p.queueWaypoints.bind(p),execute=p.executeScript.bind(p);
    p.setInteraction=(...args)=>{
        const stack=new Error().stack??'';
        if(/\/handler\/OpLocHandler\.ts/.test(stack)){
            if(LocType.get(args[1].type).debugname==='bankbooth')result.banking++;else result.gathering++;
        }else if(/\/handler\/OpNpcHandler\.ts/.test(stack)){if(args[2]===ServerTriggerType.APNPC2||args[2]===ServerTriggerType.OPNPC2)result.combat++;else result.gathering++;}
        return interaction(...args);
    };
    p.queueWaypoints=route=>{if(route.length)result.navigation++;return queue(route);};
    p.executeScript=(state,...args)=>{if(/^\[inv_button\d,bank_/.test(state.script.name))result.banking++;return execute(state,...args);};
    return result;
}
const total=counts=>Object.values(counts).reduce((a,b)=>a+b,0);
function setup(name){
    now=1800000000000;
    const dir=path.join(directory,name);fs.mkdirSync(dir,{mode:0o700});
    const t={id:randomUUID(),directory:dir,plans:new AutonomousPlans(path.join(dir,'plans')),assignments:new ActivityAssignments(path.join(dir,'assignments')),holds:new RecoveryRecords(path.join(dir,'holds'))};
    const template=PlayerLoading.load(row.username,new Packet(original),null);
    template.teleport(3174,3416,0);for(const stat of [0,1,2,3,8])template.setLevel(stat,70);
    for(const inv of [Inv.INV,Inv.WORN,Inv.getId('bank')])template.invClear(inv);
    for(const item of ['bronze_axe','bronze_pickaxe','net'])template.invAdd(Inv.INV,Obj.getId(item),1);
    template.invAdd(Inv.INV,Obj.getId('shrimp'),6);
    const intent=createIntent(row.username,['woodcutting'],validatePlanning({enabled:true}));
    beginPlan(intent,'varrock-west-trees',characterFacts(template,2),row.username,validatePlanning({enabled:true}));
    intent.stage='train';t.plans.write(t.id,intent);const initial=Buffer.from(template.save());template.cleanup();
    const s=login(t,initial),xp=s.player.stats[8];
    for(let i=0;i<800&&s.player.stats[8]===xp;i++)step(1);
    assert(s.player.stats[8]>xp,'starting_plan_not_native_productive');
    return {...t,first:s,initialXpTenthsGained:s.player.stats[8]-xp};
}
const cases=['eligible-gathering','fishing','mining','combat','navigation','navigation-safety','banking','missing-supplies','failed-destination','recovery-limit','unresolved-event','manual-pause','inventory-change','death','relocation','planning-disabled'];
try{
    for(const name of cases){
        const t=setup(name),first=t.first,p=first.player;
        // All changes below are explicit synthetic failure/prerequisite setup.
        if(name==='fishing'||name==='mining'){
            const site=name==='fishing'?'draynor-small-net':'rimmington-mine';
            beginPlan(first.plan,site,characterFacts(p,2),row.username,rt.planning);first.activity=name;first.approach=false;
            p.teleport(...(name==='fishing'?[3090,3225,0]:[2980,3245,0]));
        }
        if(name==='combat'){
            beginPlan(first.plan,'lumbridge-melee',characterFacts(p,2),row.username,rt.planning);
            first.activity='combat';first.approach=false;p.teleport(3188,3277,0);
        }
        if(name==='navigation')p.teleport(3100,3253,0);
        let attacker;
        if(name==='navigation-safety'){
            attacker=[...World.npcs].find(n=>n.isActive&&n.level===0&&NpcType.get(n.type).debugname==='cow'&&worldGraph().at({x:n.x+1,z:n.z,level:0}));assert(attacker);
            p.teleport(attacker.x+1,attacker.z,0);
        }
        if(name==='banking')p.invAdd(Inv.INV,Obj.getId('logs'),p.invFreeSpace(Inv.INV));
        if(name==='missing-supplies')for(const inv of [Inv.INV,Inv.WORN,Inv.getId('bank')])p.invClear(inv);
        if(name==='unresolved-event')p.teleport(2900,4560,0); // Native Maze detector coordinates.
        if(name==='planning-disabled'){p.teleport(3100,3253,0);first.region={id:'draynor'};}
        first.plan.stage='blocked';first.plan.reason='NO_VERIFIED_SITE';first.plan.cooldownUntil=now+30000;
        first.plan.history=[{at:now,reason:'UNPRODUCTIVE_SITE',site:first.plan.site}];
        first.plan.failedSites['gnome-magic']={until:now+600000,attempts:1,reason:'UNSUPPORTED_SITE'};
        if(name==='failed-destination')first.plan.failedSites[first.plan.site]={until:now+600000,attempts:1,reason:'NO_SUPPORTED_PATH'};
        if(name==='recovery-limit')first.productivity.recovery={windowAt:now,attempts:2,switches:1,confirmed:0}; // Deliberately no stalled flag.
        t.plans.write(t.id,first.plan);t.assignments.replace(t.id,rt.assignment(first));
        const oldToken=first.token,save=logout(t,first),persisted=t.plans.read(t.id),savedAssignment=t.assignments.read(t.id);
        // Maze is now supported. This case represents interrupted completion
        // evidence, which must remain a critical hold even inside its room.
        if(name==='unresolved-event')t.holds.write(t.id,{schemaVersion:1,windowAt:0,attempts:0,event:{kind:'maze',id:8,reason:'NATIVE_MAZE_COMPLETION_UNVERIFIED'}});
        const s=login(t,save,name!=='planning-disabled'),oldController=s.controller;
        assert.notEqual(s.token,oldToken);assert(PlayerLoading.verify(new Packet(save)));
        World.onLoginMessage({type:'player_logout',username:row.username,headlessSession:oldToken,success:true});
        assert.equal(rt.sessions.get(t.id),s,'stale_ack_released_fresh_session');
        const otherwiseEligible=siteEligibility(persisted.site,characterFacts(s.player,2))===null;
        if(name!=='missing-supplies')assert(otherwiseEligible);
        const input=counters(s.player),baseline=inventory(s.player),xp=s.player.stats[8];
        let safetyTicks=0;
        if(name==='navigation-safety'){
            s.player.vars[VarPlayerType.getId('lastcombat')]=World.currentTick+200;
            s.player.vars[VarPlayerType.getId('aggressive_npc')]=attacker.uid;
            const tick=s.controller.tick.bind(s.controller);s.controller.tick=(...args)=>{safetyTicks++;return tick(...args);};
        }
        if(name==='planning-disabled'){
            assert.equal(s.plan,undefined);step(80);assert(total(input)>0,'legacy_controller_frozen');
            logout(t,s);results.push({case:name,planningDisabled:true,nativeRequests:input});continue;
        }
        assert.equal(s.plan.stage,'blocked');assert(s.controller.paused,'blocked_controller_not_paused_at_install');
        if(name==='manual-pause')rt.control({command:'activity-pause',id:t.id});
        if(name==='inventory-change')s.player.invDel(Inv.INV,Obj.getId('bronze_axe'),1);
        if(name==='death')s.player.levels[3]=0;
        if(name==='relocation')s.player.teleport(3200,3400,0);
        step(80);
        if(name==='navigation-safety'){assert(safetyTicks>0,'native_escape_path_suppressed');assert.equal(input.gathering+input.combat+input.banking,0);}
        else assert.deepEqual(input,{gathering:0,combat:0,banking:0,navigation:0},'native_action_during_blocked_cooldown');
        const duringCooldown={...input};
        assert.equal(s.player.stats[8],xp);assert.equal(s.plan.stage,'blocked');
        const reloaded=t.plans.read(t.id);
        assert.equal(reloaded.cooldownUntil,persisted.cooldownUntil);assert.equal(reloaded.reason,persisted.reason);assert.deepEqual(reloaded.session,persisted.session);assert.deepEqual(reloaded.history,persisted.history);
        assert.deepEqual(reloaded.failedSites,persisted.failedSites);assert.deepEqual(reloaded.goal,persisted.goal);
        assert.deepEqual(reloaded.dependencies,persisted.dependencies);
        if(name!=='inventory-change')assert.equal(inventory(s.player),baseline,'inventory_mutated_while_blocked');
        assert.deepEqual(rt.assignment(s).productivityRecovery,savedAssignment.productivityRecovery);
        // Even an explicit resume during cooldown cannot unpause stale execution.
        if(name==='eligible-gathering'){
            rt.control({command:'activity-resume',id:t.id});step(5);assert.equal(total(input),0);
            s.controller.paused=false;step(5);assert.equal(total(input),0,'dispatch_gate_bypassed');
        }
        if(name==='navigation-safety'){
            s.player.vars[VarPlayerType.getId('lastcombat')]=-10000;s.player.vars[VarPlayerType.getId('aggressive_npc')]=-1;
            // An already-running native escape must still receive its completion
            // tick even when the original attacker no longer resolves.
            s.controller.state='EVADING_THREAT';const before=safetyTicks;step(1);
            assert.equal(safetyTicks,before+1,'native_escape_completion_suppressed');
        }
        now=persisted.cooldownUntil+1;
        step(160);
        if(['missing-supplies','recovery-limit','unresolved-event','manual-pause','inventory-change','death','relocation'].includes(name)){
            assert.equal(s.plan.stage,'blocked',name+'_unexpectedly_resumed');assert.equal(total(input),0);
        }else if(s.plan.stage!=='blocked'){
            assert.notEqual(s.controller,oldController,'stale_controller_resumed');
            assert.equal(siteEligibility(s.plan.site,characterFacts(s.player,2)),null);
        }
        if(name==='failed-destination')assert.notEqual(s.plan.stage==='blocked'?null:s.plan.site,persisted.site);
        if(name==='recovery-limit')assert.deepEqual(s.productivity.recovery,savedAssignment.productivityRecovery);
        if(name==='unresolved-event')assert.equal(s.events.snapshot(World.currentTick).state,'MANUAL_INTERVENTION_REQUIRED');
        if(name==='manual-pause'){
            rt.control({command:'activity-resume',id:t.id});step(160);
            if(s.plan.stage!=='blocked')assert.notEqual(s.controller,oldController);
        }
        const result={case:name,initialNativeXpTenths:t.initialXpTenthsGained,acknowledgedLogout:true,freshSession:true,otherwiseEligible,
            cooldownPreserved:true,duringCooldownRequests:duringCooldown,nativeThreatSafetyOnly:name==='navigation-safety',restoredController:oldController.constructor.name,afterExpiry:s.plan.stage,afterExpiryRequests:{...input},recoveryReason:s.plan.reason,eventState:s.events.snapshot(World.currentTick).state};
        logout(t,s);results.push(result);
    }
    assert(fs.readFileSync(row.save_ref).equals(original),'fixture_overwrote_account_save');
    console.log('HALLUMINA_BLOCKED_RESTART='+JSON.stringify({result:'PASS',capturedTransport:true,syntheticSetup:true,originalAccountSaveUnchanged:true,cases:results}));
}finally{fs.rmSync(directory,{recursive:true,force:true});}
process.exit(0);
