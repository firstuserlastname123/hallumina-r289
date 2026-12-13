// Explicit disposable in-memory prerequisites. Gameplay uses pinned handlers and World ticks.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

export async function reviewFood({at,player:p,World,step,navigate,Inv,Vars,events,restartPlayer}) {
    const {FoodSupply}=await at('hallumina/FoodSupply');
    const {AutonomousPlans,createIntent,beginPlan,dependencyEligible,selectSite,planDefaults}=await at('hallumina/AutonomousPlans');
    const {PlayerbotRuntime}=await at('hallumina/PlayerbotRuntime');
    const {Productivity}=await at('hallumina/Productivity');
    const {PlanningWait}=await at('hallumina/Behavior');
    const {foodCount}=await at('hallumina/CombatSupplies');
    const {PlayerLoading}=await at('engine/entity/PlayerLoading');
    const {default:Packet}=await at('io/Packet');
    const {default:Obj}=await at('cache/config/ObjType');
    const {observeWith}=await at('hallumina/NativeObservation');
    const directory=fs.mkdtempSync(path.resolve('../food-review-'));
    let now=1000000;
    const runtime=new PlayerbotRuntime(()=>now), plans=new AutonomousPlans(directory),id=randomUUID();
    runtime.world=World;runtime.plans=plans;
    runtime.planning={...planDefaults,nativeFoodSupply:true};
    runtime.activityCandidates=()=>[{activity:'combat'},{activity:'fishing'}];
    runtime.installController=s=>{s.controller=new PlanningWait();};
    p.vars[Vars.getId('damagetype')]=2;p.vars[Vars.getId('autocast_spell')]=-1;
    const facts={levels:{combat:10,woodcutting:1,fishing:1,mining:1},xp:{combat:0},resources:{combat:0},members:true,quests:{},
        supplies:{combat:{carried:false,banked:true},woodcutting:{carried:true,banked:false}},foodSupplyAvailable:true};
    const plan=createIntent(id,['combat'],planDefaults);
    beginPlan(plan,'lumbridge-melee',facts,id,planDefaults);
    const original={goal:structuredClone(plan.goal),session:structuredClone(plan.session),preferences:structuredClone(plan.preferences)};
    const session={id,plan,loginReceived:true,player:p,activity:'combat',controller:new PlanningWait(),
        productivity:new Productivity(World.currentTick),goalCooldown:new Map()};
    const blocked=[];
    const snapshot=()=>JSON.stringify({xp:[...p.stats],inv:[Inv.INV,Inv.getId('bank')].map(i=>p.getInventory(i)?.items)});
    function reload() {
        p.clearPendingAction();p.clearWaypoints();
        const save=Buffer.from(p.save());assert(PlayerLoading.verify(new Packet(save)));
        const loaded=PlayerLoading.load(p.username,new Packet(save),null);
        assert.deepEqual(Buffer.from(loaded.save()),save);
        assert.deepEqual([...loaded.stats],[...p.stats]);
        plans.write(id,plan);
        const intent=new AutonomousPlans(directory).read(id);assert.deepEqual(intent,plan);
        return {save,intent};
    }
    try {
        // Zero shared discovery/input budget is a controlled failure. Native stock and capability remain owned.
        for(let attempt=1;attempt<=runtime.planning.maxDependencyAttempts;attempt++) {
            assert.equal(runtime.startFoodSupply(session,p,World.currentTick),true);
            const controller=session.controller;
            runtime.routesLeft=runtime.discoveriesLeft=0;
            const before=snapshot();
            for(let i=0;i<=1000;i++)controller.tick(p,World.currentTick+i);
            assert.equal(controller.reason,'FOOD_SUPPLY_TIMEOUT');assert.equal(snapshot(),before);
            runtime.finishFoodSupply(session,p,controller.reason);
            const dep=plan.dependencies.find(d=>d.action==='native_food_supply');
            assert.equal(dep.attempts,attempt);assert.equal(dep.state,attempt===2?'blocked':'pending');
            blocked.push({attempt,reason:controller.reason,state:dep.state});
            now=plan.cooldownUntil+1;
        }
        const dep=plan.dependencies.find(d=>d.action==='native_food_supply');
        runtime.reviewRegionalGoal(session,p,World.currentTick+2000);
        assert.equal(dep.state,'blocked');assert.equal(dep.attempts,2);
        const alternate='lumbridge-goblins',observation={siteId:alternate,travelCost:1,bankCost:1,resources:1,congestion:0,threat:0};
        assert.equal(dependencyEligible(alternate,plan,facts),false);
        assert.equal(selectSite([observation],plan,facts,id,planDefaults,now,'combat'),undefined);
        assert.throws(()=>beginPlan(plan,alternate,facts,id,planDefaults,true),/blocked_dependency/);
        // An eligible different activity cannot remove the character's food recovery history.
        beginPlan(plan,'draynor-trees',facts,id,planDefaults);
        assert.equal(plan.dependencies.find(d=>d.action==='native_food_supply'),dep);
        assert.equal(dependencyEligible(alternate,plan,facts),false);
        Object.assign(plan,{goal:original.goal,session:original.session,site:'lumbridge-melee',stage:'blocked'});
        const saved=reload();
        p=restartPlayer();session.player=p;
        session.plan=saved.intent;session.controller=new PlanningWait();session.approach=false;
        now=session.plan.cooldownUntil+1;
        assert.equal(runtime.startFoodSupply(session,p,World.currentTick),false);
        assert.equal(dependencyEligible(alternate,session.plan,facts),false);
        // Banked prepared food cannot reset the exhausted production chain. Carried native withdrawal can.
        const {Banking}=await at('hallumina/Banking');
        const {fishingCircuit}=await at('hallumina/GatheringTravel');
        p.invAdd(Inv.getId('bank'),315,2); // Labelled starting ownership for the reset subtest.
        const bank=new Banking(()=>true,()=>true,(name,extra)=>events.push({name,...extra}),{
            resources:[],tools:()=>[],area:fishingCircuit.bankArea,permitted:fishingCircuit.permitted,
            stock:{items:[315],minimum:2,target:2}});
        navigate({x:3095,z:3250,level:0});
        assert.equal(runtime.startFoodSupply(session,p,World.currentTick),false);
        for(let i=0;i<200;i++){const result=step(()=>bank.tick(p,World.currentTick,false));if(result==='complete')break;assert.equal(result,'working');}
        assert.equal(foodCount(p),2);
        const beforeRecovery=structuredClone(session.productivity.recovery);
        session.plan.stage='dependencies';session.planReviewTick=0;session.controller=new PlanningWait();
        runtime.reviewRegionalGoal(session,p,World.currentTick);
        const recovered=session.plan.dependencies.find(d=>d.action==='native_food_supply');
        assert.equal(recovered.state,'complete');assert.equal(recovered.attempts,0);
        assert.deepEqual(session.productivity.recovery,beforeRecovery);
        assert.deepEqual(session.plan.goal,original.goal);assert.deepEqual(session.plan.session,original.session);

        // Separate fixture prerequisites for intervention and native conversion reconstruction.
        p.invClear(Inv.INV);p.invClear(Inv.getId('bank'));p.invAdd(Inv.INV,317,8);
        navigate({x:3099,z:3256,level:0});
        const progress={activeTicks:0,trips:0,fishingFailures:0,stage:'source'};
        const receipts=[],make=()=>new FoodSupply(p,2,4,false,()=>true,()=>true,(name,extra)=>receipts.push({name,...extra}),()=>0.5,progress);
        let supply=make();observeWith((_p,name,aborted,source)=>supply.nativeScript(name,aborted,source));
        for(let i=0;i<100&&p.invTotal(Inv.INV,317)===8;i++)step(()=>supply.tick(p,World.currentTick));
        assert.equal(p.invTotal(Inv.INV,317),7,'one actual native conversion');
        // Allow its native delayed script to settle, then hold activity for longer than its budget.
        for(let i=0;i<4;i++)step();
        supply.paused=true;step(()=>supply.tick(p,World.currentTick));
        const held=snapshot(),spent=progress.activeTicks,trips=progress.trips;
        for(let i=0;i<1100;i++)supply.tick(p,World.currentTick+i+1);
        assert.equal(progress.activeTicks,spent);assert.equal(snapshot(),held);
        supply.resume(World.currentTick+1200,p);
        supply.suspendNavigation(p); // Random-event/navigation suspension omits activity ticks.
        World.currentTick+=1200;
        assert.equal(progress.activeTicks,spent);
        const interventionPlan=createIntent(id,['combat'],planDefaults);
        interventionPlan.goal=structuredClone(original.goal);
        interventionPlan.site='lumbridge-melee';
        interventionPlan.dependencies=[{id:'food-supply',action:'native_food_supply',requires:[],state:'pending',attempts:0,
            completion:'food',fallback:'another_verified_plan',work:progress}];
        interventionPlan.foodHold={operator:true,event:true};plans.write(id,interventionPlan);
        const save=Buffer.from(p.save()),loaded=PlayerLoading.load(p.username,new Packet(save),null);
        assert.deepEqual(Buffer.from(loaded.save()),save);
        p=restartPlayer();
        const resumedPlan=plans.read(id);
        const heldSession={...session,player:p,plan:resumedPlan,controller:new PlanningWait()};
        assert.equal(runtime.startFoodSupply(heldSession,p,World.currentTick),false);
        assert.deepEqual(resumedPlan.foodHold,{operator:true,event:true});
        runtime.setFoodHold(heldSession,'operator',false);
        assert.equal(runtime.startFoodSupply(heldSession,p,World.currentTick),false);
        runtime.setFoodHold(heldSession,'event',false);
        assert.equal(runtime.startFoodSupply(heldSession,p,World.currentTick),true);
        heldSession.controller.stop(p);
        const rawBefore=p.invTotal(Inv.INV,317),xpBefore=p.stats[7];
        supply=make();
        step(()=>supply.tick(p,World.currentTick));
        assert.equal(progress.trips,trips,'resumption retains the current trip');
        for(let i=0;i<700&&!supply.done&&!supply.reason;i++)step(()=>supply.tick(p,World.currentTick));
        assert.equal(supply.reason,undefined);assert(supply.done);
        assert.equal(p.invTotal(Inv.INV,317),0);
        const results=receipts.filter(e=>e.name==='native_cooking_result');
        assert.equal(results.length,rawBefore,'completed pre-hold conversion must not replay');
        assert.equal(p.stats[7]-xpBefore,results.filter(e=>e.result==='cooked').length*300);
        assert(progress.trips<=3);assert(progress.activeTicks<1000);
        assert(receipts.some(e=>e.name==='native_cooked_food_deposited'));
        assert(receipts.some(e=>e.name==='native_food_withdrawn'));
        // Restart near the active limit retains both work and trip consumption.
        p.invAdd(Inv.getId('bank'),317,1); // Owned raw ingredient keeps the resumed source eligible at the budget boundary.
        const limit={activeTicks:999,trips:3,fishingFailures:0,stage:'resupply'};
        const timeout=new FoodSupply(p,28,28,false,()=>false,()=>false,()=>{},()=>0,limit);
        timeout.paused=true;timeout.tick(p,1);assert.equal(limit.activeTicks,999);
        timeout.resume(5000,p);timeout.tick(p,5000);timeout.tick(p,5001);
        assert.equal(timeout.reason,'FOOD_SUPPLY_TIMEOUT');assert.equal(limit.activeTicks,1000);
        assert.equal(limit.trips,3);
        console.log('HALLUMINA_NATIVE_FOOD_REVIEW='+JSON.stringify({blocked,plannerReselectionBlocked:true,exactSaveAndIntent:true,
            nativeFoodReset:true,operatorHoldTicks:1100,eventHoldTicks:1200,activeTicks:progress.activeTicks,trips:progress.trips,
            remainingConversions:results.length,timeout:timeout.reason,receipts}));
    } finally {fs.rmSync(directory,{recursive:true});}
}
