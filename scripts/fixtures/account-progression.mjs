// Only disposable, stopped runtimes. Read provisioned saves without modifying
// them. The fixture captures login transport, and runs actual server turns.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
assert.deepEqual(JSON.parse(fs.readFileSync('../playerbot-disposable.json')), { schemaVersion: 1 });
const at = f => import(pathToFileURL(process.cwd() + '/src/' + f + '.ts'));
const { default: World } = await at('engine/World'),
    { default: Font } = await at('cache/config/FontType'),
    { PlayerLoading } = await at('engine/entity/PlayerLoading'),
    { default: Packet } = await at('io/Packet');
const { default: Inv } = await at('cache/config/InvType'),
    { default: Obj } = await at('cache/config/ObjType');
const { default: JavaRandom } = await at('util/JavaRandom');
const { default: rt, PlayerbotRuntime } = await at('hallumina/PlayerbotRuntime'),
    { RecoveryRecords } = await at('hallumina/EnduranceRecovery'),
    { ActivityAssignments } = await at('hallumina/ActivityAssignments');
const { createIntent, beginPlan, validatePlanning, AutonomousPlans } = await at('hallumina/AutonomousPlans'),
    { characterFacts } = await at('hallumina/PlanObservation'),
    { validateActivities } = await at('hallumina/ActivityConfig');
const { eventItems } = await at('hallumina/RandomEventRecovery'),
    { updateNativeScene } = await at('hallumina/NativeScene');
const { param, changeHand, carried, stored, coins, NativeShop, bob, general } = await at('hallumina/NativeShop');
const { seededRandom } = await at('hallumina/Regions');
const { assessment } = await at('hallumina/AccountProgression');
const { cancelAction } = await at('hallumina/NativeActions');
const { NavigationExecutor } = await at('hallumina/NavigationExecutor'),
    { navigationAccess } = await at('hallumina/NavigationSafety'),
    { worldGraph } = await at('hallumina/WorldGraph');
const rsbuf = await at('network/rsbuf/index');
const scenario = process.argv[2] ?? 'progression';
const dir = fs.mkdtempSync(path.resolve('../pr19-'));
const db = new DatabaseSync('../playerbots/registry.sqlite', { readOnly: true });
const identities = db
    .prepare("SELECT id,username,save_ref FROM playerbot WHERE provisioning_state='ready' AND batch_id='progression-fixtures' ORDER BY username")
    .all();
db.close();
JavaRandom.setSeed(28919);
let entropy = 28919;
Math.random = () => {
    entropy = (Math.imul(entropy, 1664525) + 1013904223) >>> 0;
    return entropy / 2 ** 32;
};
Font.load('data/pack');
World.reload();
World.gameMap.init();
const actors = identities
    .map(row => {
        const raw = fs.readFileSync(row.save_ref);
        return { row, raw, p: PlayerLoading.load(row.username, new Packet(raw), null) };
    })
    .filter(a => a.p.baseLevels[0] >= 20 && a.p.baseLevels[1] >= 15)
    .sort((a, b) => b.p.baseLevels[2] - a.p.baseLevels[2]);
assert(actors.length >= 6, 'provision the progression fixture batch');
const bank = Inv.getId('bank'),
    bronze = Obj.getId('bronze_axe'),
    iron = Obj.getId('iron_axe');
let now = 1800000000000;
World.loginThread.postMessage = () => {};
World.friendThread.postMessage = () => {};
const events = [];
function setup() {
    Object.assign(
        rt,
        new PlayerbotRuntime(
            () => now,
            id => seededRandom('fixture-' + actors.findIndex(a => a.row.id === id))
        )
    );
    Object.assign(rt, {
        world: World,
        ready: true,
        target: 2,
        reconcile: () => {},
        planning: validatePlanning({ enabled: true, nativeAcquisition: true }),
        activities: validateActivities({
            enabled: true,
            discoveryBudgetPerTick: 4,
            woodcutting: { enabled: true, maxActive: 2 },
            combat: { enabled: true, maxActive: 2 }
        }),
        recoveryRecords: new RecoveryRecords(path.join(dir, 'holds')),
        assignments: new ActivityAssignments(path.join(dir, 'assignments')),
        plans: new AutonomousPlans(path.join(dir, 'plans'))
    });
    rt.inventory = actors.map(({ row }, i) => ({
        id: row.id,
        username: row.username,
        archetype: 'hybrid',
        preferences: [i ? 'combat' : 'woodcutting']
    }));
}
setup();
const emit = rt.controllerEvent.bind(rt);
rt.controllerEvent = (s, name, extra) => {
    if (/currency|purchase|equipment|objective|acquisition|native_kill|shop_reached|native_pickup|blocked|waiting/.test(name))
        events.push({ actor: actors.findIndex(a => a.row.id === s.id), tick: World.currentTick, name, ...extra });
    emit(s, name, extra);
};
function step(drive = true, action = () => {}) {
    World.currentTick++;
    now += 600;
    for (const p of World.playerLoop.all()) p.resetEntity(false);
    World.processWorld();
    World.processNpcEventQueue();
    World.processNpcs();
    if (drive) rt.tick(World);
    action();
    World.processPlayers();
    World.processZones();
    World.processInfo();
    for (const p of World.playerLoop.all()) updateNativeScene(p);
    World.processCleanup();
    assert.equal(rt.metrics.controllerErrors, 0);
}
function register(a, i, stand) {
    const { p } = a;
    // Controlled initial locations and shortages, before scene registration.
    // No stat/XP setup. Keep the provisioned levels and food.
    Object.assign(p, stand);
    p.slot = i + 1;
    p.uid = ((Number(p.username37 & 0x1fffffn) << 11) | p.slot) >>> 0;
    p.isActive = true;
    World.players[p.slot] = p;
    World.playerLoop.add(p.username37, p);
    World.gameMap.getZone(p.x, p.z, p.level).enter(p);
    rsbuf.addPlayer(p.slot);
    p.onLogin();
}
function start(a, i) {
    const { p, row } = a,
        activity = i ? 'combat' : 'woodcutting',
        site = i ? 'lumbridge-goblins' : 'lumbridge-trees';
    if (i) {
        const old = p.invGetSlot(Inv.WORN, 3).id;
        assert(changeHand(p, 'bronze_axe', true), 'ordinary wield as initial condition');
        // Controlled initial shortage. The provisioned sword would otherwise
        // already beat the advertised upgrade and veto the purchase.
        assert.equal(carried(p, old), 1);
        assert.equal(assessment(p, 'combat', {}), undefined, 'spare sword vetoes redundant purchase');
        p.invDel(Inv.INV, old, 1);
        assert.equal(stored(p, old) + carried(p, old), 0);
    }
    const plan = createIntent(row.id, [activity], rt.planning);
    plan.training.resource = 'xp';
    plan.training.risk = 'balanced';
    const facts = characterFacts(p, 2);
    facts.obtainable = { woodcutting: true };
    beginPlan(plan, site, facts, row.id, rt.planning);
    plan.session.minimumMs = 7200000;
    plan.session.durationMs = 7200000;
    a.goal = structuredClone(plan.goal);
    a.before = carried(p, coins()) + stored(p, coins());
    const s = (a.s = {
        id: row.id,
        token: randomUUID(),
        username: row.username,
        phase: 'IDLE',
        player: p,
        plan,
        activity,
        approach: false,
        desired: true,
        loginReceived: true,
        requestedAt: now,
        leaseTick: 10000,
        progressTick: 0,
        lastPosition: '',
        aborting: false,
        abortAt: 0,
        abortAttempts: 0,
        retryAt: 0,
        recovery: null,
        preferences: [activity]
    });
    rt.sessions.set(s.id, s);
    rt.tokens.set(s.token, s);
    rt.players.set(p, s);
    rt.entered(p);
}
const money = p => carried(p, coins()) + stored(p, coins());
function checkSave(a, bytes = Buffer.from(a.p.save())) {
    assert(PlayerLoading.verify(new Packet(bytes)));
    const q = PlayerLoading.load(a.row.username, new Packet(bytes), null);
    assert(Buffer.from(q.save()).equals(bytes));
    assert.deepEqual(eventItems(q), eventItems(a.p));
    assert.deepEqual([...q.stats], [...a.p.stats]);
    assert.equal(JSON.stringify(q.getInventory(bank).items), JSON.stringify(a.p.getInventory(bank).items));
    assert(fs.readFileSync(a.row.save_ref).equals(a.raw));
}
function restart(list) {
    for (const a of list) {
        const { s, p } = a;
        assert(!p.delayed && !p.protect && !p.activeScript && !s.events.kind);
        rt.stop('fixture_native_logout', s);
        World.removePlayer(p);
        const request = World.logoutRequests.get(p.username);
        assert(request?.save && request.headlessSession === s.token);
        a.bytes = Buffer.from(request.save);
        checkSave(a, a.bytes);
        assert(rt.sessions.has(s.id));
        World.onLoginMessage({ type: 'player_logout', username: p.username, headlessSession: s.token, success: true });
        assert(!rt.sessions.has(s.id));
        assert(!World.logoutRequests.has(p.username));
    }
    setup();
    for (const a of list) {
        const id = a.row.id;
        rt.control({ command: 'activate', id });
        const s = rt.sessions.get(id);
        assert(s);
        rt.onMessage(World, {
            type: 'headless_login',
            token: s.token,
            username: a.row.username,
            reply: 0,
            save: a.bytes,
            staffmodlevel: 0,
            members: true
        });
        World.processLogins();
        assert(s.player?.isActive);
        assert.deepEqual(s.plan.goal, a.goal);
        assert.deepEqual(eventItems(s.player), eventItems(a.p));
        assert.deepEqual([...s.player.stats], [...a.p.stats]);
        assert.equal(JSON.stringify(s.player.getInventory(bank).items), JSON.stringify(a.p.getInventory(bank).items));
        a.s = s;
        a.p = s.player;
    }
}
function diagnostic(a) {
    const { p, s } = a;
    return JSON.stringify({
        tile: [p.x, p.z],
        phase: s.phase,
        work: s.plan.acquisition,
        reason: s.plan.reason,
        controller: s.controller.snapshot(p)?.reason,
        combat: s.controller.combat?.reason,
        coins: money(p),
        event: s.events.kind
    });
}
function finish(details) {
    assert.equal(rt.metrics.controllerErrors, 0);
    console.log('HALLUMINA_PROGRESSION=' + JSON.stringify({ scenario, result: 'PASS', ticks: World.currentTick, details }));
    process.exit(0);
}
function idle(n) {
    for (let i = 0; i < n; i++) step(false);
}
function waitFor(a, condition, limit) {
    for (let t = 0; t < limit && !condition(); t++) step();
    assert(condition(), diagnostic(a));
}
if (scenario === 'progression') {
    const pair = actors.slice(0, 2);
    for (const [i, a] of pair.entries()) {
        const { p } = a;
        // Controlled loss of an initial tool and absence of money for actor 1.
        if (i === 0) {
            p.invDel(Inv.INV, bronze, 1);
            p.invDel(bank, coins(), stored(p, coins()));
        }
        register(a, i, { x: 3222, z: 3222, level: 0 });
    }
    idle(5);
    pair.forEach(start);
    for (let t = 0; t < 3000; t++) {
        step();
        if (pair.every(a => a.s.plan.acquisition?.state === 'productive')) break;
        if (pair.some(a => ['held', 'deferred'].includes(a.s.plan.acquisition?.state))) break;
    }
    const receipts = pair.map((a, i) => {
        const w = a.s.plan.acquisition;
        assert.equal(w?.state, 'productive', diagnostic(a));
        assert.deepEqual(a.s.plan.goal, a.goal);
        assert.equal(w.item, i ? 'iron_axe' : 'bronze_axe');
        const rows = events.filter(e => e.actor === i),
            matches = name => rows.filter(e => e.name === name);
        const purchases = matches('purchase_verified'),
            earned = matches('native_pickup');
        assert.equal(purchases.length, 1);
        assert.equal(matches('purchase_requested').length, 1);
        assert(earned.length > 0 && earned.every(e => e.ownedCoinReceipt && e.item === 'coins'));
        assert.equal(
            earned.reduce((n, e) => n + e.count, 0),
            w.earned
        );
        assert(a.before < w.spent);
        assert.equal(a.before + w.earned - w.spent, money(a.p));
        const xp = matches('acquisition_productive')[0];
        assert(xp.xpTenths > 0 && xp.tick > purchases[0].tick);
        if (i) {
            assert.equal(a.p.invGetSlot(Inv.WORN, 3)?.id, iron);
            assert(w.equipped);
            assert.equal(carried(a.p, iron), 0);
            assert.equal(matches('native_acquisition_withdrawal').length, a.before);
            assert(matches('native_kill').some(e => e.tick > purchases[0].tick));
        } else {
            assert.equal(a.before, 0);
            assert.equal(carried(a.p, bronze), 1);
            assert(a.p.stats[8] > a.goal.baseline);
        }
        const weapon = id => Object.fromEntries(['slashattack', 'strengthbonus', 'attackrate'].map(key => [key, param(Obj.get(id), key)]));
        const equipment = i
            ? {
                  before: weapon(bronze),
                  after: weapon(iron),
                  equipTick: matches('equipment_verified')[0].tick,
                  killTick: matches('native_kill').find(e => e.tick > purchases[0].tick).tick
              }
            : undefined;
        return {
            activity: a.goal.activity,
            need: w.need,
            equipment,
            withdrawn: matches('native_acquisition_withdrawal').length,
            ownedDrops: earned.map(e => e.count),
            purchase: purchases[0],
            equipped: w.equipped,
            xp,
            remaining: money(a.p)
        };
    });
    for (const a of pair) a.s.operatorPaused = a.s.controller.paused = true;
    for (let t = 0; t < 40 && pair.some(({ p }) => p.activeScript || p.protect || p.delayed); t++) step();
    restart(pair);
    for (let t = 0; t < 110; t++) step();
    assert.equal(events.filter(e => e.name === 'purchase_requested').length, 2);
    assert.equal(carried(pair[0].p, bronze), 1);
    assert.equal(pair[1].p.invGetSlot(Inv.WORN, 3)?.id, iron);
    for (const a of pair) checkSave(a);
    finish({ receipts, exactNativeLogouts: 2, reloaded: 2, noDuplicateRequests: true });
}
// A separate counter test uses controlled starting money, never counted as
// earned. Every unit removed from shared stock is bought by a distinct actor.
if (scenario === 'counter') {
    const buyers = actors.slice(0, 6);
    assert.equal(buyers.length, 6);
    for (const [i, a] of buyers.entries()) {
        a.p.invAdd(Inv.INV, coins(), 100);
        register(a, i, bob.stand);
    }
    idle(5);
    const shops = new Map(buyers.map(a => [a.p, new NativeShop(bob)]));
    const observe = rt.nativeScript.bind(rt);
    rt.nativeScript = (p, name, aborted, source, completed, ...rest) => {
        shops.get(p)?.observe(name, source, completed && !aborted);
        observe(p, name, aborted, source, completed, ...rest);
    };
    const open = p =>
        shops.get(p).open(
            p,
            World.currentTick,
            navigationAccess(worldGraph(), p).tile,
            () => true,
            () => true
        );
    for (const { p } of buyers) assert.equal(open(p), 'waiting');
    idle(5);
    const prices = [];
    for (const [i, { p }] of buyers.entries()) {
        assert.equal(open(p), 'ready');
        const result = shops.get(p).trade(p, iron, true, () => {});
        if (i < 5) {
            assert(result.receipt, JSON.stringify(result));
            prices.push(result.receipt.price);
            assert.equal(carried(p, iron), 1);
            assert.equal(carried(p, coins()), 100 - result.receipt.price);
        } else {
            assert.equal(result.reason, 'EMPTY_STOCK');
            assert.equal(carried(p, coins()), 100);
            assert.equal(carried(p, iron), 0);
        }
        checkSave(buyers[i]);
    }
    assert.deepEqual(prices, [56, 57, 58, 59, 60]);
    const p = buyers[5].p;
    assert.equal(shops.get(p).trade(p, Obj.getId('steel_axe'), true, () => {}).reason, 'INSUFFICIENT_FUNDS');
    assert.equal(shops.get(p).trade(p, Obj.getId('logs'), true, () => {}).reason, 'UNSUPPORTED_GOODS');
    cancelAction(p);
    assert.equal(shops.get(p).trade(p, iron, true, () => {}).reason, 'WRONG_INTERFACE');
    const bad = new NativeShop({ ...bob, keeper: 'generalshopkeeper1' });
    assert.equal(
        bad.open(
            p,
            World.currentTick,
            () => true,
            () => true,
            () => true
        ),
        'SHOP_UNAVAILABLE'
    );
    cancelAction(buyers[0].p);
    assert(changeHand(buyers[0].p, 'iron_axe', true));
    assert(changeHand(buyers[0].p, 'iron_axe', false));
    assert.equal(carried(buyers[0].p, iron), 1);
    assert(!changeHand(buyers[0].p, 'bronze_pickaxe', true));
    finish({
        buyers: 6,
        prices,
        emptyStock: true,
        interrupted: true,
        insufficientFunds: true,
        unknownGoods: true,
        invalidVendor: true,
        unequipped: true
    });
}

if (scenario === 'sale') {
    const a = actors[0],
        p = a.p;
    register(a, 0, { x: 3224, z: 3240, level: 0 });
    idle(5);
    rt.planning.nativeAcquisition = false;
    rt.activities.woodcutting.preferHigherTrees = false;
    start(a, 0);
    const logs = Obj.getId('logs'),
        xp = p.stats[8];
    assert.equal(carried(p, logs), 0);
    waitFor(a, () => carried(p, logs) > 0, 500);
    assert(p.stats[8] > xp);
    a.s.controller.stop(p);
    idle(4);
    const nav = new NavigationExecutor(
        general.stand,
        worldGraph(),
        () => true,
        () => true
    );
    for (let t = 0; t < 200 && nav.state !== 'ARRIVED'; t++) step(false, () => nav.tick(p, World.currentTick));
    assert.equal(nav.state, 'ARRIVED', nav.reason);
    const shop = new NativeShop(general);
    const observe = rt.nativeScript.bind(rt);
    rt.nativeScript = (p, name, aborted, source, completed, ...rest) => {
        shop.observe(name, source, completed && !aborted);
        observe(p, name, aborted, source, completed, ...rest);
    };
    const open = () =>
        shop.open(
            p,
            World.currentTick,
            navigationAccess(worldGraph(), p).tile,
            () => true,
            () => true
        );
    assert.equal(open(), 'waiting');
    idle(5);
    assert.equal(open(), 'ready');
    const result = shop.trade(p, logs, false, () => {});
    assert(result.receipt, JSON.stringify(result));
    cancelAction(p);
    checkSave(a);
    finish({ product: 'logs', xpTenths: p.stats[8] - xp, verifiedSale: result.receipt });
}

const a = actors[0];
const p = a.p;
p.invDel(Inv.INV, bronze, 1);
if (scenario !== 'banked') p.invAdd(Inv.INV, coins(), 30);
if (scenario === 'banked') p.invAdd(bank, bronze, 1);
if (scenario === 'full') p.invAdd(Inv.INV, Obj.getId('shrimp'), p.invFreeSpace(Inv.INV));
register(a, 0, { x: 3222, z: 3222, level: 0 });
idle(5);
start(a, 0);
step();
if (scenario === 'full') {
    assert.equal(a.s.plan.acquisition.reason, 'INVENTORY_FULL');
    assert.equal(a.s.plan.acquisition.state, 'deferred');
    for (let i = 0; i < 25; i++) step();
    assert.equal(events.filter(e => e.name === 'objective_selected').length, 1);
    assert.equal(events.filter(e => e.name === 'purchase_requested').length, 0);
    finish({ deferred: true });
}
if (scenario === 'banked') {
    waitFor(a, () => carried(p, bronze) === 1, 1600);
    assert.equal(stored(p, bronze), 0);
    assert.equal(money(p), a.before);
    assert(!events.some(e => e.name === 'purchase_requested'));
    checkSave(a);
    finish({ ownedWithdrawal: true });
}
if (scenario === 'mutation') {
    p.invAdd(Inv.INV, Obj.getId('feather'), 1); // isolated, deliberately unexplained negative
    step();
    assert.equal(a.s.plan.acquisition.state, 'held');
    restart([a]);
    step();
    assert.equal(a.s.phase, 'MANUAL_INTERVENTION_REQUIRED');
    assert.equal(a.s.plan.acquisition.reason, 'INVENTORY_CHANGED');
    finish({ holdPreserved: true });
}
if (scenario === 'event' || scenario === 'death') {
    const { default: Scripts } = await at('engine/script/ScriptProvider'),
        { default: Runner } = await at('engine/script/ScriptRunner');
    const death = scenario === 'death';
    const script = Scripts.getByName(death ? '[proc,damage_self]' : '[proc,macro_event_general_spawn]');
    p.executeScript(Runner.init(script, p, null, death ? [999] : [3]), true);
    if (death) {
        assert.notEqual(a.s.deathRecovery.state, 'idle');
        waitFor(a, () => a.s.deathRecovery.state === 'idle', 120);
        assert.equal(a.s.plan.acquisition.reason, 'NATIVE_DEATH');
        assert(!events.some(e => e.name === 'purchase_requested'));
        finish({ nativeRespawn: true, purchaseRequests: 0 });
    }
    waitFor(a, () => a.s.events.metrics.resumptions > 0, 300);
    assert(!events.some(e => e.name === 'purchase_requested'));
    waitFor(a, () => a.s.plan.acquisition.state === 'productive', 700);
    finish({ resumptions: a.s.events.metrics.resumptions, purchases: events.filter(e => e.name === 'purchase_verified').length });
}
if (scenario === 'uncertain') {
    // Drop the observation only. The real shop and prices still run.
    const original = rt.nativeScript.bind(rt);
    rt.nativeScript = (p, name, ...args) => {
        if (name !== '[inv_button2,shop_template:inv]') original(p, name, ...args);
    };
    waitFor(a, () => a.s.plan.acquisition.state === 'held', 150);
    assert.equal(a.s.plan.acquisition.reason, 'UNCERTAIN_SHOP_RECEIPT');
    assert.equal(carried(p, bronze), 1);
    restart([a]);
    step();
    assert.equal(a.s.phase, 'MANUAL_INTERVENTION_REQUIRED');
    assert.equal(events.filter(e => e.name === 'purchase_requested').length, 1);
    assert.equal(events.filter(e => e.name === 'purchase_verified').length, 0);
    finish({ requested: 1, verified: 0, holdPreserved: true });
}
assert.equal(scenario, 'restart');
waitFor(a, () => events.some(e => e.name === 'shop_reached'), 200);
assert.equal(carried(p, bronze), 0);
assert.equal(money(p), a.before);
restart([a]);
waitFor(a, () => a.s.plan.acquisition.spent > 0, 240);
restart([a]);
waitFor(a, () => a.s.plan.acquisition.state === 'productive', 500);
assert.equal(events.filter(e => e.name === 'purchase_requested').length, 1);
assert.equal(events.filter(e => e.name === 'purchase_verified').length, 1);
assert.equal(carried(a.p, bronze), 1);
assert.equal(money(a.p), a.before - a.s.plan.acquisition.spent);
finish({ preSettlementReload: true, postSettlementReload: true, purchases: 1 });
