// Native regional movement using synthetic incoming saves at validated anchors.
// Captured login transport, no authentication claim or runtime placement policy.
// No on-disk save is changed. Actual authenticated benchmarks are separate.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose, 'fresh-playerbot-acceptance');
const at = file => import(pathToFileURL(`${process.cwd()}/src/${file}.ts`));
const { default: World } = await at('engine/World');
const { default: FontType } = await at('cache/config/FontType');
const { default: Packet } = await at('io/Packet');
const { PlayerLoading } = await at('engine/entity/PlayerLoading');
const { default: runtime } = await at('hallumina/PlayerbotRuntime');
const { inside } = await at('hallumina/Regions');
const { canTravel } = await at('engine/GameMap');
const registry = new DatabaseSync('../playerbots/registry.sqlite', { readOnly: true });
const bots = registry.prepare('SELECT id,username,save_ref FROM playerbot ORDER BY username LIMIT 5').all(); registry.close();
assert.equal(bots.length, 5);
const anchors = [[3230,3212], [3082,3249], [3202,3434], [2942,3372], [3292,3188]], positions = new Map(), hashes = new Map();
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
let clock = Date.now();
try {
    FontType.load('data/pack'); World.reload(); World.gameMap.init();
    World.loginThread.postMessage = () => {};
    runtime.world = World; runtime.ready = true; runtime.inventory = bots; runtime.now = () => clock;
    for (const [index, bot] of bots.entries()) {
        hashes.set(bot.id, hash(bot.save_ref));
        const fixture = PlayerLoading.load(bot.username, new Packet(fs.readFileSync(bot.save_ref)), null);
        [fixture.x, fixture.z] = anchors[index]; fixture.level = 0;
        runtime.control({ command: 'activate', id: bot.id }); const session = runtime.sessions.get(bot.id);
        runtime.onMessage(World, { type: 'headless_login', token: session.token, username: bot.username, reply: 0, staffmodlevel: 0, members: true, save: fixture.save() });
        World.processLogins(); assert(session.player?.isActive); assert.deepEqual([session.player.x, session.player.z], anchors[index]);
        positions.set(bot.id, new Set());
    }
    for (let tick = 0; tick < 160; tick++) {
        World.currentTick++; clock += 600; const previous = new Map();
        for (const session of runtime.sessions.values()) {
            const player = session.player; player.resetEntity(false);
            const legal = new Set();
            for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (canTravel(player.level, player.x, player.z, dx, dz, player.width, player.blockWalkFlag(), player.getCollisionStrategy())) legal.add(`${dx},${dz}`);
            previous.set(session.id, { x: player.x, z: player.z, legal });
        }
        runtime.tick(World); World.processPlayers();
        for (const session of runtime.sessions.values()) {
            const player = session.player, old = previous.get(session.id), dx = player.x - old.x, dz = player.z - old.z;
            if (dx || dz) assert(Math.max(Math.abs(dx),Math.abs(dz)) === 1 && old.legal.has(`${dx},${dz}`));
            assert(inside(session.region, player.x, player.z, player.level));
            positions.get(session.id).add(`${player.x},${player.z}`);
        }
    }
    assert.equal(runtime.status().active, 5);
    assert.equal(Object.keys(runtime.status().regions).length, 5);
    const movements = [...runtime.sessions.values()].map(s => ({ region: s.region.id, distinctTiles: positions.get(s.id).size }));
    assert(movements.every(value => value.distinctTiles >= 3));
    runtime.control({ command: 'target', target: 0 });
    for (let tick = 0; tick < 40 && !runtime.settled(); tick++) {
        World.currentTick++; clock += 600;
        for (const player of World.playerLoop.all()) player.resetEntity(false);
        runtime.tick(World); World.processPlayers(); World.processLogouts();
        for (const [username, request] of World.logoutRequests) World.onLoginMessage({ type: 'player_logout', username, headlessSession: request.headlessSession, success: true });
    }
    assert(runtime.settled()); assert.equal(World.getTotalPlayers(), 0);
    assert(bots.every(bot => hashes.get(bot.id) === hash(bot.save_ref)));
    console.log(JSON.stringify({ result: 'PASS', ticks: 160, movements, nativeSaveFilesUnchanged: true })); process.exit(0);
} catch (error) { console.error(error); process.exit(1); }
