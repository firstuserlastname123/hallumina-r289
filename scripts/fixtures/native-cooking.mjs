// Disposable in-memory prerequisites. Real handlers and world ticks own all tested gameplay.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

assert.deepEqual(JSON.parse(fs.readFileSync('../playerbot-disposable.json')), {schemaVersion:1});
const at = file => import(pathToFileURL(`${process.cwd()}/src/${file}.ts`));
const {default:World} = await at('engine/World');
const {default:Loc}=await at('cache/config/LocType');
const {useItemOnLocation}=await at('hallumina/NativeActions');
const {PlayerLoading}=await at('engine/entity/PlayerLoading');
const {default:Packet}=await at('io/Packet');
const {default:Player} = await at('engine/entity/Player');
const {default:Inv} = await at('cache/config/InvType');
const {default:Obj}=await at('cache/config/ObjType');
const {FoodSupply,foodSource}=await at('hallumina/FoodSupply');
const {default:Vars} = await at('cache/config/VarPlayerType');
const {default:Font} = await at('cache/config/FontType');
const {AutonomousPlans,createIntent,planDefaults}=await at('hallumina/AutonomousPlans');
const {PlayerbotRuntime}=await at('hallumina/PlayerbotRuntime');
const {Cooking,shrimpRecipe,draynorFireplace} = await at('hallumina/Cooking');
const {Banking} = await at('hallumina/Banking');
const {eatFood,foodHealing} = await at('hallumina/CombatSupplies');
const {distance} = await at('hallumina/Travel');
const {bankAnchor,fishingCircuit} = await at('hallumina/GatheringTravel');
const {NavigationExecutor}=await at('hallumina/NavigationExecutor');
const {worldGraph}=await at('hallumina/WorldGraph');
const {observeWith}=await at('hallumina/NativeObservation');
const rsbuf = await at('network/rsbuf/index');
const {default:JavaRandom}=await at('util/JavaRandom');

// Reproducible fixture inputs for the unchanged native rolls and NPC movement.
JavaRandom.setSeed(130289);
let seed=130289;
Math.random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/2**32;
};

Font.load('data/pack');
World.reload();
World.gameMap.init();

let player = new Player('cooking_fixture',1n,1n);
player.slot=1;
player.uid=((Number(player.username37&0x1fffffn)<<11)|1)>>>0;
Object.assign(player,bankAnchor,{isActive:true});
player.setLevel(3,10);
player.setLevel(7,1);
player.vars[Vars.getId('tutorial')]=1000;
const bankId=Inv.getId('bank');
const batch=24;
const fishChain=process.argv.includes('--fish-chain');
if (fishChain) {
    player.setLevel(10,1);
    player.invAdd(Inv.INV,Obj.getId('net'),1);
} else player.invAdd(bankId,shrimpRecipe.raw,batch);
World.players[1]=player;
World.playerLoop.add(1n,player);
World.gameMap.getZone(player.x,player.z,0).enter(player);
rsbuf.addPlayer(1);
player.onLogin();

function step(action) {
    World.currentTick++;
    player.resetEntity(false);
    World.processWorld();
    World.processNpcEventQueue();
    World.processNpcs();
    const result=action?.();
    World.processPlayers();
    World.processZones();
    World.processInfo();
    World.processCleanup();
    return result;
}
function until(action, expected, limit=250) {
    for (let i=0;i<limit;i++) {
        const result=step(action);
        if (result===expected) return;
        assert(['working','waiting','cooked','burnt'].includes(result), JSON.stringify({result,x:player.x,z:player.z}));
    }
    assert.fail('native fixture exceeded its tick bound');
}
const events=[];
const permitted=fishingCircuit.permitted;
const bank=(resources,stock)=>new Banking(()=>true,()=>true,(name,extra)=>events.push({name,...extra}),
    {resources,tools:()=>[],area:fishingCircuit.bankArea,permitted,stock});
function navigate(destination) {
    const route=new NavigationExecutor(destination,worldGraph(),()=>true,()=>true,(name,extra)=>events.push({name,...extra}));
    observeWith((_p,name,aborted,source)=>route.nativeScript(name,aborted,source));
    for(let i=0;i<250;i++){
        const state=step(()=>route.tick(player,World.currentTick));
        if(state==='ARRIVED')return;
        assert(!['ROUTE_BLOCKED','MANUAL_INTERVENTION_REQUIRED'].includes(state),JSON.stringify(route.snapshot()));
    }
    assert.fail('navigation timeout');
}
for (let i=0;i<5;i++) step();
if (process.argv.includes('--review')) {
    const {reviewFood}=await import('./native-food-review.mjs');
    function restartPlayer() {
        player.clearPendingAction();player.clearWaypoints();
        const save=Buffer.from(player.save());
        const loaded=PlayerLoading.load(player.username,new Packet(save),null);
        assert.deepEqual(Buffer.from(loaded.save()),save);
        World.gameMap.getZone(player.x,player.z,player.level).leave(player);
        World.players[1]=null;rsbuf.removePlayer(1);player.unlink();player.cleanup();
        player=loaded;player.slot=1;
        player.uid=((Number(player.username37&0x1fffffn)<<11)|1)>>>0;
        player.isActive=true;World.players[1]=player;World.playerLoop.add(player.username37,player);
        World.gameMap.getZone(player.x,player.z,player.level).enter(player);rsbuf.addPlayer(1);
        player.onLogin();
        for(let i=0;i<5;i++)step();
        return player;
    }
    await reviewFood({at,player,World,step,navigate,Inv,Vars,events,restartPlayer});
    process.exit(0);
}
if (fishChain) {
    assert.equal(foodSource(player,2,false),undefined);
    assert.equal(foodSource(player,2,true),'fish');
    const supply=new FoodSupply(player,2,6,true,()=>true,()=>true,(name,extra)=>events.push({name,...extra}),()=>0.5);
    observeWith((_p,name,aborted,source)=>supply.nativeScript(name,aborted,source));
    for(let i=0;i<1050&&!supply.done&&!supply.reason;i++) step(()=>supply.tick(player,World.currentTick));
    assert(supply.done,JSON.stringify({state:supply.snapshot(),events:events.slice(-15)}));
    assert(events.some(e=>e.name==='native_resource_gain'));
    assert(events.some(e=>e.name==='native_cooking_result'&&e.result==='cooked'));
    assert(events.some(e=>e.name==='native_cooked_food_deposited'));
    assert(events.some(e=>e.name==='native_food_withdrawn'));
    assert(foodCountForFixture()>=2);
    console.log('HALLUMINA_NATIVE_FOOD_CHAIN='+JSON.stringify({events}));
    process.exit(0);
}
function foodCountForFixture(){return player.invTotal(Inv.INV,shrimpRecipe.cooked);}

const supply=bank([],{items:[shrimpRecipe.raw],minimum:batch,target:batch,kind:'raw'});
until(()=>supply.tick(player,World.currentTick,false),'complete');
assert.equal(supply.withdrawn,batch);
assert.equal(player.invTotal(bankId,shrimpRecipe.raw),0);

navigate({x:3099,z:3256,level:0});
assert(distance(player,draynorFireplace)<=15);
const rejected=new Cooking(()=>true,()=>false);
assert.equal(step(()=>rejected.tick(player,World.currentTick)),'COOKING_SITE_UNREACHABLE');
// An unavailable effective stat is an explicitly labelled fixture prerequisite.
player.levels[7]=0;
const insufficient=new Cooking(()=>true,permitted);
assert.equal(step(()=>insufficient.tick(player,World.currentTick)),'COOKING_LEVEL_REQUIRED');
assert.equal(player.invTotal(Inv.INV,shrimpRecipe.raw),batch);
player.levels[7]=1;
const surface=World.getLoc(draynorFireplace.x,draynorFireplace.z,draynorFireplace.level,Loc.getId('fireplace'));
assert(surface);
assert.equal(step(()=>useItemOnLocation(player,surface,28,shrimpRecipe.raw,permitted)),false);
assert.equal(player.invTotal(Inv.INV,shrimpRecipe.raw),batch);
const cooking=new Cooking(()=>true,permitted);
const startingXp=player.stats[7];
until(()=>cooking.tick(player,World.currentTick),'NO_RAW_FOOD',400);
const {successes,burns,rawConsumed,xpTenths}=cooking.metrics;
assert(successes>0 && burns>0,JSON.stringify(cooking.metrics));
assert.equal(rawConsumed,batch);
assert.equal(xpTenths,300*successes);
assert.equal(player.stats[7]-startingXp,xpTenths);
assert.equal(player.invTotal(Inv.INV,shrimpRecipe.cooked),successes);
assert.equal(player.invTotal(Inv.INV,shrimpRecipe.burnt),burns);
assert.equal(player.invTotal(Inv.INV,shrimpRecipe.raw),0);
const cookedAt={x:player.x,z:player.z};
assert(distance(player,draynorFireplace)<=1);

navigate(bankAnchor);
const deposits=bank([shrimpRecipe.cooked,shrimpRecipe.burnt]);
until(()=>deposits.tick(player,World.currentTick,false),'complete');
assert.equal(deposits.deposited,batch);
assert.equal(player.invTotal(bankId,shrimpRecipe.cooked),successes);
assert.equal(player.invTotal(bankId,shrimpRecipe.burnt),burns);
assert.equal(foodHealing(player),0);
const resupply=bank([],{items:[shrimpRecipe.cooked],minimum:1,target:1});
until(()=>resupply.tick(player,World.currentTick,false),'complete');
assert.equal(player.invTotal(bankId,shrimpRecipe.cooked),successes-1);
assert.equal(foodHealing(player),3);
player.levels[3]=5; // Initial injury prerequisite for the native consumption subtest.
const eaten=step(()=>eatFood(player,World.currentTick,()=>true));
assert.deepEqual(eaten,{result:'ate',item:shrimpRecipe.cooked,healed:3});
assert.equal(foodHealing(player),0);

const save=Buffer.from(player.save());
assert(PlayerLoading.verify(new Packet(save)));
const restored=PlayerLoading.load('cooking_fixture',new Packet(save),null);
assert.deepEqual(Buffer.from(restored.save()),save);
assert.equal(restored.stats[7],player.stats[7]);
assert.equal(restored.invTotal(bankId,shrimpRecipe.cooked),successes-1);
assert.equal(restored.invTotal(bankId,shrimpRecipe.burnt),burns);

const dir=fs.mkdtempSync(path.resolve('../cooking-plan-fixture-'));
try {
    const id=randomUUID(), plans=new AutonomousPlans(dir);
    const plan=createIntent(id,['combat'],planDefaults);
    plan.goal={activity:'combat',skill:'attack',kind:'skill',target:4,baseline:0};
    plan.site='lumbridge-melee';
    plan.session={elapsedMs:900,durationMs:600000,minimumMs:600000};
    const runtime=new PlayerbotRuntime(()=>1000);
    runtime.planning={...planDefaults,nativeFoodSupply:true};
    runtime.plans=plans;
    runtime.activityCandidates=()=>[{activity:'combat'},{activity:'fishing'}];
    const session={id,plan,controller:{canReassign:()=>true},goalCooldown:new Map([['combat',2000]]),
        productivity:{recovery:{attempts:0,windowAt:500}},player};
    // Assign native melee eligibility as an explicit in-memory fixture prerequisite.
    player.vars[Vars.getId('damagetype')]=2;
    player.vars[Vars.getId('autocast_spell')]=-1;
    assert.equal(runtime.startFoodSupply(session,player,World.currentTick),false);
    session.goalCooldown.clear();
    session.productivity.recovery.attempts=2;
    assert.equal(runtime.startFoodSupply(session,player,World.currentTick),false);
    session.productivity.recovery.attempts=0;
    session.routeRetryAfter=2000;
    assert.equal(runtime.startFoodSupply(session,player,World.currentTick),false);
    session.routeRetryAfter=0;
    const before=structuredClone(plan);
    assert.equal(runtime.startFoodSupply(session,player,World.currentTick),true);
    const intent=new AutonomousPlans(dir).read(id);
    assert.deepEqual(intent,plan);
    assert.deepEqual(intent.goal,before.goal);
    assert.deepEqual(intent.session,before.session);
    assert.deepEqual(intent.preferences,before.preferences);
    assert.equal(intent.dependencies[0].state,'pending');
    runtime.setFoodHold(session,'operator',true);
    runtime.setFoodHold(session,'event',true);
    const paused=new AutonomousPlans(dir).read(id);
    assert.deepEqual(paused.foodHold,{operator:true,event:true});
    const restarted={...session,plan:paused,controller:{canReassign:()=>true}};
    assert.equal(runtime.startFoodSupply(restarted,player,World.currentTick),false);
    runtime.setFoodHold(restarted,'operator',false);
    assert.equal(runtime.startFoodSupply(restarted,player,World.currentTick),false);
    runtime.setFoodHold(restarted,'event',false);
    assert.equal(runtime.startFoodSupply(restarted,player,World.currentTick),true);
    assert.deepEqual(restarted.plan.goal,before.goal);
    assert.deepEqual(restarted.plan.session,before.session);
} finally {
    fs.rmSync(dir,{recursive:true});
}
console.log('HALLUMINA_NATIVE_COOKING='+JSON.stringify({metrics:cooking.metrics,cookedAt,events,eaten}));
process.exit(0);
