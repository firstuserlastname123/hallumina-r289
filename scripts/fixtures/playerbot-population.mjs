// Real native map/Player tests with captured worker transport; this is not the
// authenticated population benchmark. Marker gates all disposable fixture work.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose, 'fresh-playerbot-acceptance');
const at = file => import(pathToFileURL(`${process.cwd()}/src/${file}.ts`));
const { default: World } = await at('engine/World');
const { default: FontType } = await at('cache/config/FontType');
const { default: runtime, PlayerbotRuntime } = await at('hallumina/PlayerbotRuntime');
const { defaults, validateConfiguration, Pressure, Samples } = await at('hallumina/Population');
const { regions, inside, validateRegions } = await at('hallumina/Regions');
const { findPath, canTravel } = await at('engine/GameMap');
const { CoordGrid } = await at('engine/CoordGrid');
const results = [], geography = [];
const database = new DatabaseSync('../playerbots/registry.sqlite', { readOnly: true });
const bots = database.prepare("SELECT id,username,save_ref FROM playerbot WHERE enabled=1 AND provisioning_state='ready' LIMIT 5").all(); database.close();
assert.equal(bots.length, 5);
let clock = Date.now(); const traffic = [];
try {
    FontType.load('data/pack'); World.reload(); World.gameMap.init();
    World.loginThread.postMessage = message => traffic.push(message);
    runtime.world = World; runtime.ready = true; runtime.now = () => clock;
    runtime.inventory = bots; runtime.config = { ...defaults, humanSlotReserve: 0, maxConcurrentActivations: 5, localDensityLimit: 100, activationIntervalSeconds: 1 };
    for (const bot of bots) {
        runtime.control({ command: 'activate', id: bot.id });
        const session = runtime.sessions.get(bot.id);
        runtime.onMessage(World, { type: 'headless_login', token: session.token, username: bot.username, reply: 0, save: fs.readFileSync(bot.save_ref), staffmodlevel: 0, members: true });
    }
    World.processLogins();
    assert.equal(World.getTotalPlayers(), 5); assert.equal(runtime.status().active, 5);
    assert.equal(new Set([...runtime.sessions.values()].map(s => s.token)).size, 5);
    assert.equal(new Set([...runtime.sessions.values()].map(s => s.player.slot)).size, 5);
    assert.throws(() => runtime.control({ command: 'activate', id: bots[0].id }), /reserved/);
    World.savePlayers();
    for (const bot of bots) { const request = traffic.find(t => t.type === 'player_autosave' && t.username === bot.username); assert.equal(request.headlessSession, runtime.sessions.get(bot.id).token); }
    results.push('native autosaves retain each independent session token');
    results.push('five native independent slots, tokens and duplicate-identity refusal');
    const locations = new Map(bots.map(bot => [bot.id, new Set()]));
    let routes = 0;
    for (let tick = 0; tick < 100; tick++) {
        World.currentTick++; clock += 600;
        for (const player of World.playerLoop.all()) player.resetEntity(false);
        const before = runtime.status().metrics.movementAttempts;
        runtime.tick(World); World.processPlayers();
        const used = runtime.status().metrics.movementAttempts - before;
        assert(used <= runtime.config.routeBudgetPerTick); routes += used;
        for (const s of runtime.sessions.values()) locations.get(s.id).add(`${s.player.x},${s.player.z}`);
    }
    assert([...locations.values()].every(value => value.size >= 3));
    assert(new Set([...runtime.sessions.values()].map(s => s.controller.nextDecision)).size > 1);
    results.push(`independent movement, collision and global route budget: ${routes} routes across 100 ticks`);
    World.shutdownTick = World.currentTick - 4; World.tickRate = 600;
    World.processShutdown(); assert.equal(World.tickRate, 600, 'Pending managed sessions entered accelerated shutdown simulation');
    World.shutdownTick = -1;
    results.push('native shutdown keeps normal simulation rate while multiple managed sessions remain');
    const failed = runtime.sessions.get(bots[0].id), healthy = runtime.sessions.get(bots[1].id);
    failed.controller = { state: 'IDLE', tick() { throw new Error('fixture'); } };
    runtime.tick(World); assert.equal(failed.phase, 'DEACTIVATING'); assert(healthy.desired);
    for (let tick = 0; tick < 20 && failed.player.isActive; tick++) {
        World.currentTick++; clock += 600;
        for (const player of World.playerLoop.all()) player.resetEntity(false);
        World.processPlayers(); World.processLogouts();
    }
    assert(!failed.player.isActive); assert.equal(World.getTotalPlayers(), 4);
    World.onLoginMessage({ type: 'player_logout', username: failed.username, headlessSession: healthy.token, success: true });
    assert(World.logoutRequests.has(failed.username));
    World.onLoginMessage({ type: 'player_logout', username: failed.username, headlessSession: failed.token, success: false });
    assert(runtime.sessions.has(failed.id)); assert(healthy.desired);
    World.onLoginMessage({ type: 'player_logout', username: failed.username, headlessSession: failed.token, success: true });
    assert(!runtime.sessions.has(failed.id)); assert(healthy.desired);
    results.push('controller exception and failed/stale save acknowledgements isolate one character');
    runtime.control({ command: 'target', target: 2 });
    clock += 1000; runtime.tick(World);
    assert.equal([...runtime.sessions.values()].filter(s => s.desired).length, 2);
    assert(!runtime.settled());
    results.push('4 to 2 reconciliation selects only two sessions and retains pending acknowledgements');

    // Scheduler state-machine tests capture requests and use deterministic wall time.
    const scheduler = new PlayerbotRuntime(() => clock); scheduler.world = World; scheduler.ready = true;
    scheduler.inventory = bots; scheduler.target = 5;
    scheduler.config = { ...defaults, humanSlotReserve: 0, activationBatchSize: 2, activationIntervalSeconds: 10, maxConcurrentActivations: 2 };
    const countLogins = () => traffic.filter(t => t.type === 'headless_login').length;
    let before = countLogins(); scheduler.tick(World); assert.equal(countLogins() - before, 1);
    scheduler.tick(World); assert.equal(countLogins() - before, 1);
    clock += 5000; scheduler.tick(World); assert.equal(countLogins() - before, 2);
    clock += 10000; scheduler.tick(World); assert.equal(countLogins() - before, 2);
    assert.equal(scheduler.inFlight(), 2);
    scheduler.paused = true; clock += 5000; scheduler.tick(World); assert.equal(countLogins() - before, 2);
    results.push('batch staggering, authentication concurrency ceiling and administrative pause');
    scheduler.config.humanSlotReserve = World.players.length;
    assert.equal(scheduler.capacity(), 0);
    scheduler.config.humanSlotReserve = 0;
    const pending = [...scheduler.sessions.values()][0];
    scheduler.recordFailure(pending, 'fixture'); scheduler.abort(pending);
    assert.equal(scheduler.inFlight(), 2, 'Unresolved cancellation released authentication concurrency');
    assert(scheduler.sessions.has(pending.id));
    scheduler.onMessage(World, { type: 'headless_abort', token: pending.token, success: true });
    assert(!scheduler.sessions.has(pending.id)); assert(scheduler.failures.get(pending.id).retryAt > clock);
    results.push('human capacity reserve and failed identity cooldown only after resolved cancellation');
    for (let i = 0; i < 4; i++) scheduler.recordFailure(pending, 'saved_location_density');
    assert(!scheduler.failures.get(pending.id).blocked, 'Temporary density exhausted the account failure allowance');
    scheduler.lastLocations.set(pending.id, { x: 3222, z: 3222, level: 0 });
    scheduler.config.localDensityRadius = 100; scheduler.config.localDensityLimit = 1;
    assert(!scheduler.locationAvailable(pending.id), 'Known congested position would reauthenticate');
    results.push('temporary density stays deferred and cached congestion prevents repeat authentication');

    const pressure = new Pressure({ ...defaults, pressureSamples: 3, recoverySeconds: 2 });
    pressure.observe(590, 600, 0, 0, 1000); assert(!pressure.paused);
    pressure.observe(590, 600, 0, 0, 1600); pressure.observe(590, 600, 0, 0, 2200); assert(pressure.paused);
    pressure.observe(10, 600, 0, 0, 2800); assert(pressure.paused);
    pressure.observe(10, 600, 0, 0, 4800); assert(!pressure.paused);
    const samples = new Samples(); for (let i = 0; i < 10000; i++) samples.add(i);
    assert.equal(samples.summary().window, 512); assert.equal(samples.summary().max, 9999);
    assert.throws(() => validateConfiguration({ maxConcurrentActivations: 0 }));
    assert.throws(() => validateConfiguration({ initialTarget: 1.5 }));
    assert.throws(() => validateConfiguration(JSON.parse('{"__proto__":{}}')));
    assert.throws(() => validateRegions([{ ...regions[0], maxX: -1 }]));
    results.push('sustained pressure, hysteresis, bounded samples and strict configuration');
    for (const [name, rss, age] of [['memory', 2 * 1048576, 0], ['save_queue', 0, 31000]]) {
        const gate = new Pressure({ ...defaults, maxRssMiB: 1, pressureSamples: 2 });
        gate.observe(1, 600, rss, age, 1000); gate.observe(1, 600, rss, age, 1600);
        assert(gate.paused); assert.equal(gate.reason, name);
    }
    const rotating = new PlayerbotRuntime(() => clock); rotating.world = World; rotating.ready = true;
    rotating.inventory = bots; rotating.target = 2; rotating.config = { ...defaults, humanSlotReserve: 0 };
    for (const bot of bots.slice(0, 2)) rotating.activate(bot.id);
    for (const session of rotating.sessions.values()) { session.phase = 'IDLE'; session.enteredAt = clock - 61000; }
    rotating.reconcile(World); assert([...rotating.sessions.values()].every(s => s.desired), 'Default rotation churned accounts');
    rotating.config.rotationMinutes = 1; rotating.reconcile(World);
    const retiring = [...rotating.sessions.values()].find(s => !s.desired);
    assert(retiring && rotating.sessions.has(retiring.id));
    assert.equal(rotating.sessions.size, 2, 'Replacement admitted before old ownership resolved');
    rotating.onMessage(World, { type: 'headless_abort', token: retiring.token, success: true });
    assert(rotating.cooldowns.get(retiring.id) > clock);
    results.push('memory/save-queue pressure and optional rotation retain cooldown/acknowledgement boundaries');
    const fair = new PlayerbotRuntime(() => clock); fair.world = World; fair.ready = true; fair.target = 1000;
    fair.config = { ...defaults, humanSlotReserve: 0, routeBudgetPerTick: 4 };
    const served = new Set();
    for (let index = 0; index < 1000; index++) {
        const id = `fair-${index}`, player = { x: 3222, z: 3222, level: 0, isActive: true, loggingOut: false, slot: index + 1 };
        const session = { id, player, token: id, phase: 'IDLE', desired: true, requestedAt: clock, progressTick: World.currentTick, lastPosition: '', leaseTick: World.currentTick + 10, aborting: false };
        fair.sessions.set(id, session); fair.players.set(player, session); fair.entered(player);
        const budget = session.controller.budget;
        session.controller = { state: 'IDLE', tick() { if (budget()) served.add(id); } };
    }
    for (let index = 0; index < 250; index++) { World.currentTick++; clock += 600; fair.tick(World); }
    assert.equal(served.size, 1000); assert.equal(fair.sessions.size, 1000);
    results.push('1000 synthetic waiting controllers receive fair bounded route turns without inactivity eviction (not a 1000-player capacity test)');



    const representative = healthy.player;
    const traversable = (x, z, dx, dz) => canTravel(0, x, z, dx, dz, 1, representative.blockWalkFlag(), representative.getCollisionStrategy());
    for (const region of regions) {
        let best;
        for (let ax = region.minX + 2; ax <= region.maxX - 2; ax += 6) for (let az = region.minZ + 2; az <= region.maxZ - 2; az += 6) {
            if (![[-1,0],[1,0],[0,-1],[0,1]].every(([dx,dz]) => traversable(ax, az, dx, dz))) continue;
            let reachable = 0, tested = 0;
            for (let x = region.minX; x <= region.maxX; x += 2) for (let z = region.minZ; z <= region.maxZ; z += 2) {
                tested++; const route = findPath(0, ax, az, x, z);
                const points = Array.from(route, point => CoordGrid.unpackCoord(point));
                if (points.length && points[points.length - 1].x === x && points[points.length - 1].z === z && points.every(p => inside(region, p.x, p.z, 0))) reachable++;
            }
            if (!best || reachable > best.reachable) best = { anchor: { x: ax, z: az }, tested, reachable };
        }
        assert(best, `No collision-valid anchor in ${region.id}`);
        const { anchor, tested, reachable } = best;
        console.log(JSON.stringify({ region: region.id, ...best }));
        assert(reachable >= 20, `Insufficient routes in ${region.id}`);
        geography.push({ id: region.id, anchor, tested, reachable });
    }
    results.push('all configured regions validated against actual pinned native collision/map routes');
    process.stdout.write('\nHALLUMINA_POPULATION_CHECKS=' + JSON.stringify({ results, geography }) + '\n', () => process.exit(0));
} catch (error) { console.error(error); process.exit(1); }
