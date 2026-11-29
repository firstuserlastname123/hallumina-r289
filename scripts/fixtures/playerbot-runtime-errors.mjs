// Fault injection in a NEW disposable world's separate process. Never a production control path.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose, 'fresh-playerbot-acceptance');
const at = file => import(pathToFileURL(`${process.cwd()}/src/${file}.ts`));
const { default: World } = await at('engine/World');
const { default: FontType } = await at('cache/config/FontType');
const { default: Packet } = await at('io/Packet');
const { PlayerLoading } = await at('engine/entity/PlayerLoading');
const { default: runtime } = await at('hallumina/PlayerbotRuntime');
const { Wander } = await at('hallumina/Behavior');
const { canTravel } = await at('engine/GameMap');
const { username, save } = JSON.parse(fs.readFileSync(0, 'utf8'));
const raw = Buffer.from(save, 'base64'), requests = [], checks = [];
try {
    FontType.load('data/pack'); World.reload(); World.gameMap.init();
    // Capture worker traffic rather than connecting this fault process to another world.
    World.loginThread.postMessage = message => requests.push(message);
    runtime.world = World; runtime.ready = true;
    const begin = () => {
        World.currentTick = 0; World.shutdownTick = -1;
        const token = randomUUID();
        runtime.session = { id: randomUUID(), token, username: '', phase: 'ACTIVATING', desired: true, leaseTick: 10, requestedAt: Date.now(), abortAt: 0, aborting: false, progressTick: 0, lastPosition: '' };
        runtime.onMessage(World, { type: 'headless_login', token, username, reply: 0, save: raw, staffmodlevel: 0, members: true });
        return runtime.session.player;
    };
    const acknowledge = () => {
        const token = runtime.session.token;
        World.onLoginMessage({ type: 'player_logout', username, success: true, headlessSession: token });
        assert.equal(runtime.status().state, 'OFFLINE'); assert.equal(World.logoutRequests.size, 0);
    };
    const drain = () => {
        for (let tick = 0; tick < 20 && World.getTotalPlayers() > 0; tick++) {
            for (const current of World.playerLoop.all()) current.resetEntity(false);
            World.currentTick++; World.processPlayers(); World.processLogouts();
        }
        assert.equal(World.getTotalPlayers(), 0, 'Native logout did not finish after its queues drained');
    };

    let player = begin();
    // Occupy the actual slot table for one admission call, never process fake occupants.
    World.players.fill({ occupiedFixture: true });
    assert.equal(World.getNextPlayerSlot(), -1);
    World.processLogins(); World.players.fill(undefined);
    assert.equal(player.slot, -1); assert.equal(World.getTotalPlayers(), 0);
    assert.equal(requests.at(-1).type, 'headless_abort');
    assert.throws(() => runtime.control({ command: 'activate', id: randomUUID() }), /capacity_reserved/);
    runtime.onMessage(World, { type: 'headless_abort', token: runtime.session.token, success: true });
    checks.push('full native slot table refuses admission and retains reservation until abort acknowledgement');

    player = begin(); World.processLogins(); const slot = player.slot;
    assert(slot > 0 && World.players[slot] === player && player.isActive);
    runtime.session.controller = { state: 'IDLE', tick() { throw new Error('acceptance fault'); } };
    runtime.tick(World); assert.equal(runtime.status().state, 'DEACTIVATING');
    drain();
    assert(!World.players[slot]); assert.equal(World.getTotalPlayers(), 0); assert.equal(player.slot, -1);
    assert(PlayerLoading.verify(new Packet(World.logoutRequests.get(username).save)));
    assert.throws(() => runtime.control({ command: 'activate', id: randomUUID() }), /capacity_reserved/);
    // A failed save acknowledgement keeps the authoritative native buffer and reservation.
    World.onLoginMessage({ type: 'player_logout', username, success: false, headlessSession: runtime.session.token });
    assert.equal(World.logoutRequests.size, 1); assert.equal(runtime.status().state, 'DEACTIVATING');
    World.onLoginMessage({ type: 'player_logout', username, success: true, headlessSession: randomUUID() });
    assert.equal(World.logoutRequests.size, 1, 'Stale token acknowledgement discarded a newer save buffer');
    acknowledge();
    checks.push('throwing behavior stops through native logout, frees slot and keeps save until successful acknowledgement');

    player = begin(); World.processLogins(); runtime.session.leaseTick = -1;
    drain(); assert.equal(World.getTotalPlayers(), 0); acknowledge();
    checks.push('expired controller lease removes and saves an otherwise socketless player');

    player = begin(); World.processLogins(); runtime.session.controller = { state: 'IDLE', tick() {} };
    runtime.session.lastPosition = `${player.x},${player.z},${player.level}`; World.currentTick = 101;
    runtime.tick(World); drain(); assert.equal(World.getTotalPlayers(), 0); acknowledge();
    checks.push('non-progressing controller is stopped by bounded inactivity policy');

    // Exercise actual native steps and check each against collision before movement.
    player = begin(); World.processLogins(); let seed = 42, steps = 0;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
    runtime.session.controller = new Wander(() => {}, random);
    for (let tick = 0; tick < 40; tick++) {
        World.currentTick++; player.resetEntity(false);
        const x = player.x, z = player.z, legal = new Set();
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
            if (canTravel(player.level, x, z, dx, dz, player.width, player.blockWalkFlag(), player.getCollisionStrategy())) legal.add(`${dx},${dz}`);
        }
        runtime.tick(World); World.processPlayers();
        const dx = player.x - x, dz = player.z - z;
        if (dx || dz) { assert(Math.max(Math.abs(dx), Math.abs(dz)) === 1 && legal.has(`${dx},${dz}`), 'Wander took an illegal or faster-than-walking step'); steps++; }
        assert(player.x >= 3218 && player.x <= 3226 && player.z >= 3218 && player.z <= 3226);
    }
    assert(steps >= 3, 'Collision scenario did not execute real walking');
    runtime.control({ command: 'deactivate' }); drain(); acknowledge();
    checks.push(`bounded wander took ${steps} legal native walking steps inside the pilot region`);
    process.stdout.write('\nHALLUMINA_RUNTIME_CHECKS=' + JSON.stringify(checks) + '\n', () => process.exit(0));
} catch (error) { console.error(error); process.exit(1); }
