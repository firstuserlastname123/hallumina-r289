// Deterministic native World/Player admission and real SQLite lease/save tests.
// Acquisition is synthetic here; the companion acceptance uses native bcrypt/WS.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose, 'fresh-playerbot-acceptance');
const at = file => import(pathToFileURL(`${process.cwd()}/src/${file}.ts`));
const { default: World } = await at('engine/World');
const { default: FontType } = await at('cache/config/FontType');
const { default: Packet } = await at('io/Packet');
const { PlayerLoading } = await at('engine/entity/PlayerLoading');
const { default: NullClientSocket } = await at('server/NullClientSocket');
const { default: Environment } = await at('util/Environment');
const { HeadlessSessions } = await at('hallumina/LoginSessions');
const { default: runtime } = await at('hallumina/PlayerbotRuntime');
const registry = new DatabaseSync('../playerbots/registry.sqlite', { readOnly: true });
const bots = registry.prepare("SELECT * FROM playerbot WHERE enabled=1 AND provisioning_state='ready' ORDER BY username LIMIT 10").all(); registry.close();
assert.equal(bots.length, 10, 'Ten fresh disposable identities required');
const db = new DatabaseSync('db.sqlite'), traffic = [], checks = [];
const base = { nodeId: Environment.node.id, profile: 'main' };
let clock = Date.now(), cursor = 0, failSave = false;
const service = new HeadlessSessions(stage => { if (failSave && stage === 'before_save') throw new Error('review_save_fault'); });
const owner = bot => db.prepare('SELECT logged_in FROM account_login WHERE account_id=? AND profile=?').get(bot.account_id, 'main')?.logged_in ?? 0;
function human() {
    const player = PlayerLoading.load('reviewhuman', new Packet(fs.readFileSync(bots[0].save_ref)), new NullClientSocket());
    assert(!runtime.manages(player)); return player;
}
async function begin(bot) {
    runtime.activate(bot.id); const session = runtime.sessions.get(bot.id);
    const message = { ...base, type: 'player_login', username: bot.username, headlessId: bot.id, socket: session.token };
    const account = db.prepare('SELECT * FROM account WHERE id=?').get(bot.account_id);
    await service.serial(message, async () => {
        assert(service.loginAllowed(message, account));
        const stamp = service.ownershipTime(message, account);
        db.prepare('INSERT INTO session(uuid,account_id,profile,world,timestamp,uid,ip) VALUES (?,?,?,?,?,?,?)').run(message.socket, account.id, 'main', base.nodeId, new Date().toISOString(), 0, '127.0.0.1');
        db.prepare('INSERT INTO account_login(account_id,profile,logged_in,login_time,logged_out) VALUES (?,?,?,?,0) ON CONFLICT(account_id,profile) DO UPDATE SET logged_in=excluded.logged_in,login_time=excluded.login_time').run(account.id, 'main', base.nodeId, stamp);
        service.acquired(message);
    });
    runtime.onMessage(World, { type: 'headless_login', token: session.token, username: bot.username, reply: 0, save: fs.readFileSync(bot.save_ref), staffmodlevel: 0, members: true });
    return session;
}
async function dispatch(request, deliver = true) {
    const message = request.type === 'headless_abort'
        ? { ...base, type: 'headless_abort', headlessId: request.id, headlessSession: request.token }
        : { ...base, type: 'player_logout', username: request.username, headlessSession: request.headlessSession, save: Buffer.from(request.save).toString('base64') };
    let response;
    await service.serial(message, () => service.handle(message, { send: value => { response = JSON.parse(value).response; } }));
    assert.notEqual(response, undefined);
    const acknowledgement = request.type === 'headless_abort'
        ? { type: 'headless_abort', token: request.token, success: response === 0 }
        : { type: 'player_logout', username: request.username, headlessSession: request.headlessSession, success: response === 0 };
    if (deliver) World.onLoginMessage(acknowledgement);
    return { response, acknowledgement };
}
async function pump() {
    while (cursor < traffic.length) {
        const request = traffic[cursor++];
        if (['headless_abort', 'player_logout'].includes(request.type)) await dispatch(request);
    }
}
function tick() {
    World.currentTick++; clock += 600;
    for (const player of World.playerLoop.all()) player.resetEntity(false);
    runtime.tick(World); World.processPlayers(); World.processLogouts();
}
async function drain() {
    World.newPlayers.clear(); runtime.target = 0;
    for (let i = 0; i < 80 && !runtime.settled(); i++) { tick(); await pump(); }
    assert(runtime.settled()); assert.equal(World.getTotalPlayers(), 0); assert.equal(World.logoutRequests.size, 0);
    assert.equal(service.stats().leases, 0); assert(bots.every(bot => owner(bot) === 0));
}
try {
    FontType.load('data/pack'); World.reload(); World.gameMap.init();
    World.loginThread.postMessage = request => traffic.push(request);
    runtime.world = World; runtime.ready = true; runtime.inventory = bots; runtime.now = () => clock; runtime.paused = true;

    // Both logins finish before native processLogins. The second must see the first.
    runtime.config.localDensityLimit = 1;
    const first = await begin(bots[0]), second = await begin(bots[1]);
    assert.equal(World.getTotalPlayers(), 0); assert.equal(World.newPlayers.size, 1);
    assert.equal(first.phase, 'ACTIVATING'); assert.equal(second.phase, 'DEACTIVATING'); assert(second.aborting);
    assert.equal(owner(bots[1]), base.nodeId, 'Refusal released ownership before cancellation acknowledgement');
    await pump(); assert.equal(owner(bots[1]), 0); assert(!runtime.sessions.has(second.id));
    World.processLogins(); assert.equal(runtime.status().active, 1); await drain();
    checks.push('concurrent authenticated arrivals count pending bots; refusal retains then verifies/releases its native lease');

    // A genuine unmanaged NetworkPlayer pending in the same radius counts too.
    const pendingHuman = human(); World.newPlayers.add(pendingHuman);
    const anchor = { x: pendingHuman.x, z: pendingHuman.z, level: pendingHuman.level };
    const refused = await begin(bots[0]), alsoRefused = await begin(bots[1]);
    assert(refused.aborting && alsoRefused.aborting); assert.equal(World.getTotalPlayers(), 0);
    assert.equal(owner(bots[0]), base.nodeId); assert.equal(owner(bots[1]), base.nodeId);
    await pump(); assert.equal(owner(bots[0]), 0); assert.equal(owner(bots[1]), 0);
    assert(World.newPlayers.has(pendingHuman)); World.newPlayers.clear();
    checks.push('pending human fills the radius and both incoming bots cancel safely without removing the human');

    // Radius and plane filters remain exact; a transition is counted once.
    runtime.config.localDensityLimit = 2;
    World.playerLoop.add(2130706433n, pendingHuman); World.newPlayers.add(pendingHuman);
    const accepted = await begin(bots[0]); assert(!accepted.aborting);
    assert(runtime.admit(World, accepted.player, true), 'Duplicate collections or self-counting rejected an available slot');
    pendingHuman.unlink(); World.newPlayers.delete(pendingHuman); World.processLogins(); await drain();
    runtime.config.localDensityLimit = 1;
    for (const [x, z, level] of [[anchor.x, anchor.z, (anchor.level + 1) % 4], [anchor.x + runtime.config.localDensityRadius + 1, anchor.z, anchor.level]]) {
        pendingHuman.x = x; pendingHuman.z = z; pendingHuman.level = level; World.newPlayers.add(pendingHuman);
        const admitted = await begin(bots[0]); assert(!admitted.aborting); World.newPlayers.delete(pendingHuman); World.processLogins(); await drain();
    }
    checks.push('deduplication, incoming-self exclusion, radius boundary and different planes preserve valid admissions');

    // Density changes after authentication: native admit must recheck it.
    Object.assign(pendingHuman, anchor);
    const late = await begin(bots[0]); assert(World.newPlayers.has(late.player)); World.newPlayers.add(pendingHuman);
    assert.equal(runtime.admit(World, late.player, true), false); assert(late.aborting); assert(!World.newPlayers.has(late.player));
    assert.equal(owner(bots[0]), base.nodeId); await pump(); assert.equal(owner(bots[0]), 0);
    World.newPlayers.clear();
    runtime.config.regionCapacity = 1; runtime.config.localDensityLimit = 10;
    const regionLate = await begin(bots[0]);
    runtime.sessions.set('region-fixture', { id: 'region-fixture', region: regionLate.region });
    assert.equal(runtime.admit(World, regionLate.player, true), false); runtime.sessions.delete('region-fixture'); await pump();
    assert.equal(owner(bots[0]), 0); runtime.config.regionCapacity = 200;
    checks.push('native final admission rechecks changed density and region capacity, using acknowledged cancellation');

    // Ten co-located pending bots exactly fit the unchanged production default.
    assert.equal(runtime.config.localDensityLimit, 10);
    for (const bot of bots) await begin(bot);
    assert.equal(World.newPlayers.size, 10); World.processLogins(); runtime.target = 10;
    assert.equal(runtime.status().active, 10); assert.equal(World.getTotalPlayers(), 10);
    const selected = runtime.sessions.get(bots[0].id), others = [...runtime.sessions.values()].filter(s => s !== selected);
    runtime.control({ command: 'deactivate', id: selected.id }); assert.equal(runtime.target, 9);
    for (let i = 0; i < 3; i++) runtime.control({ command: 'deactivate', id: selected.id });
    assert.equal(runtime.target, 9);
    // Native removal and save submission occur; withhold all acknowledgement.
    for (let i = 0; i < 20 && selected.player.isActive; i++) tick();
    assert(!selected.player.isActive); assert.equal(World.getTotalPlayers(), 9);
    const save = traffic.findLast(request => request.type === 'player_logout' && request.username === selected.username);
    assert(save); failSave = true; assert.equal((await dispatch(save)).response, 7); failSave = false;
    for (let i = 0; i < 3; i++) runtime.control({ command: 'deactivate', id: selected.id });
    assert.equal(runtime.target, 9); assert.equal(owner(bots[0]), base.nodeId); assert(World.logoutRequests.has(selected.username));
    const delayed = await dispatch(save, false); assert.equal(delayed.response, 0); assert.equal(owner(bots[0]), 0);
    runtime.control({ command: 'deactivate', id: selected.id }); assert.equal(runtime.target, 9);
    World.onLoginMessage(delayed.acknowledgement); await pump(); tick();
    assert.equal(runtime.target, 9); assert.equal(runtime.status().active, 9); assert.equal(runtime.sessions.size, 9);
    assert(others.every(session => session.desired && session.player.isActive && runtime.sessions.has(session.id)));
    assert.throws(() => runtime.control({ command: 'deactivate', id: selected.id }), /identity_not_active/);
    checks.push('ten-to-nine named deactivation is idempotent before removal, during failed save and delayed acknowledgement; all nine peers stay active');
    await drain(); assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n, 0);
    console.log('HALLUMINA_ADMISSION_REVIEW=' + JSON.stringify({ result: 'PASS', checks, nativeSlots: 10, finalOwnedAccounts: 0, service: service.stats() }));
    db.close(); process.exit(0);
} catch (error) {
    console.error(error);
    try { await drain(); } catch (cleanup) { console.error('Native fixture cleanup failed:', cleanup); }
    db.close(); process.exit(1);
}
