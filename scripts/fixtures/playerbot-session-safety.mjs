// Marker-gated fault tests in a fresh stopped authenticated runtime. Real SQLite,
// synthetic acquisition fixtures; transport/authentication are tested separately.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose, 'fresh-playerbot-acceptance');
const at = file => import(pathToFileURL(`${process.cwd()}/src/${file}.ts`));
const { HeadlessSessions } = await at('hallumina/LoginSessions');
const { PlayerbotRuntime } = await at('hallumina/PlayerbotRuntime');
const { default: World } = await at('engine/World');
const { default: FontType } = await at('cache/config/FontType');
const { default: Packet } = await at('io/Packet');
const { PlayerLoading } = await at('engine/entity/PlayerLoading');
const { default: Environment } = await at('util/Environment');
const registry = new DatabaseSync('../playerbots/registry.sqlite', { readOnly: true });
const identity = registry.prepare('SELECT * FROM playerbot ORDER BY username LIMIT 1').get(); registry.close();
const database = new DatabaseSync('db.sqlite');
const account = database.prepare('SELECT * FROM account WHERE id=?').get(identity.account_id);
const file = identity.save_ref, initial = fs.readFileSync(file), results = [];
const digest = () => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const owner = () => database.prepare('SELECT * FROM account_login WHERE account_id=? AND profile=?').get(account.id, 'main');
const base = { nodeId: Environment.node.id, profile: 'main' };
function request(token = randomUUID()) { return { ...base, type: 'player_login', username: identity.username, headlessId: identity.id, socket: token }; }
async function send(service, message) {
    const replies = [];
    await service.serial(message, () => service.handle(message, { send: raw => replies.push(JSON.parse(raw).response) }));
    assert.equal(replies.length, 1); return replies[0];
}
function acquire(service, message) {
    const stamp = service.ownershipTime(message, account);
    database.prepare('INSERT INTO session(uuid,account_id,profile,world,timestamp,uid,ip) VALUES (?,?,?,?,?,?,?)').run(message.socket, account.id, 'main', base.nodeId, new Date().toISOString(), 0, '127.0.0.1');
    database.prepare('INSERT INTO account_login(account_id,profile,logged_in,login_time,logged_out) VALUES (?,?,?,?,0) ON CONFLICT(account_id,profile) DO UPDATE SET logged_in=excluded.logged_in,login_time=excluded.login_time').run(account.id, 'main', base.nodeId, stamp);
    service.acquired(message);
}
async function seed(fault = () => {}) {
    const service = new HeadlessSessions(fault), message = request();
    await service.serial(message, async () => { assert(service.loginAllowed(message, account)); acquire(service, message); });
    assert(!service.operations.get(message.socket).request, 'Completed token retained the raw authentication request');
    return { service, message, token: message.socket, row: { ...owner() } };
}
const cancel = token => ({ ...base, type: 'headless_abort', headlessSession: token, headlessId: identity.id });
const logout = (token, save) => ({ ...base, type: 'player_logout', username: identity.username, headlessSession: token, save: save.toString('base64') });
function restoreRow(row) {
    database.prepare('DELETE FROM account_login WHERE account_id=?').run(account.id);
    const keys = Object.keys(row);
    database.prepare(`INSERT INTO account_login(${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...Object.values(row));
}
async function check(name, fn) { await fn(); results.push(name); console.log(`PASS: ${name}`); }
try {
    FontType.load('data/pack'); World.reload();
    const progressed = PlayerLoading.load(identity.username, new Packet(initial), null); progressed.playtime += 5;
    const saved = Buffer.from(progressed.save());
    await check('world: unanswered worker, timeout backoff, late replies, obsolete tokens and shutdown', async () => {
        let now = 100, requests = [];
        const runtime = new PlayerbotRuntime(() => now);
        const world = { currentTick: 1, shutdownSoon: false, lastCycleStats: new Uint16Array(12), newPlayers: new Set(), logoutRequests: new Map(), playerLoop: { *all() {} }, headlessRequest: message => requests.push(message) };
        runtime.world = world; runtime.ready = true;
        runtime.control({ command: 'activate', id: identity.id }); const token = requests[0].token;
        now += 30_001; runtime.tick(world);
        assert.equal(runtime.status().state, 'DEACTIVATING'); assert(runtime.status().ownershipUnresolved); assert(!runtime.settled());
        assert.equal(requests[1].type, 'headless_abort'); assert.equal(requests[1].id, identity.id); assert(!requests[1].username);
        for (let i = 0; i < 1000; i++) runtime.tick(world);
        assert.equal(requests.length, 2, 'Repeated cancellation every tick');
        now += 999; runtime.tick(world); assert.equal(requests.length, 2);
        now++; runtime.tick(world); assert.equal(requests.length, 3);
        runtime.onMessage(world, { type: 'headless_abort', token, success: false }); assert(runtime.status().recovery.includes('connectivity'));
        runtime.onMessage(world, { type: 'headless_login', token, username: identity.username, reply: 0, save: saved, staffmodlevel: 0, members: true });
        assert.equal(world.newPlayers.size, 0); assert(!runtime.settled());
        world.shutdownSoon = true; runtime.tick(world); assert(!runtime.settled());
        runtime.onMessage(world, { type: 'headless_abort', token, success: true }); assert(runtime.settled());
        world.shutdownSoon = false; runtime.control({ command: 'activate', id: identity.id }); const current = runtime.session.token;
        runtime.onMessage(world, { type: 'headless_abort', token, success: true });
        runtime.onMessage(world, { type: 'headless_login', token, username: identity.username, reply: 0, save: saved });
        assert.equal(runtime.session.token, current); assert.equal(world.newPlayers.size, 0);
        runtime.session.username = identity.username;
        world.logoutRequests.set(identity.username, { headlessSession: current, save: saved });
        assert(runtime.onMessage(world, { type: 'player_logout', username: identity.username, success: true }));
        assert.equal(world.logoutRequests.size, 1);
        // Unentered cancellation may coexist with a different, older human buffer.
        world.logoutRequests.set(identity.username, { save: saved });
        runtime.control({ command: 'deactivate' }); assert.equal(requests.at(-1).type, 'headless_abort');
        runtime.onMessage(world, { type: 'headless_abort', token: current, success: true }); assert(runtime.settled());
        assert.equal(world.logoutRequests.size, 1);
    });
    await check('service: cancellation before request arrival permanently fences its token', async () => {
        const service = new HeadlessSessions(), message = request();
        assert.equal(await send(service, cancel(message.socket)), 0);
        await service.serial(message, async () => assert(!service.loginAllowed(message, account)));
        assert.equal(await send(service, cancel(message.socket)), 0);
    });
    for (const acquiredFirst of [false, true]) await check(`service: cancellation during authentication (${acquiredFirst ? 'acquired just before cancel' : 'still awaiting authentication'})`, async () => {
        const service = new HeadlessSessions(), message = request(); let unblock, entered, done = false;
        const gate = new Promise(resolve => { unblock = resolve; }), ready = new Promise(resolve => { entered = resolve; });
        const login = service.serial(message, async () => {
            assert(service.loginAllowed(message, account)); if (acquiredFirst) acquire(service, message); entered(); await gate;
            assert(!service.canAcquire(message));
        });
        await ready;
        const abort = send(service, cancel(message.socket)).then(code => { done = true; return code; });
        await Promise.resolve(); assert(!done, 'Cancellation acknowledged while login could still acquire');
        unblock(); await login; assert.equal(await abort, 0);
        assert(!service.leases.has(identity.username)); assert(!owner() || owner().logged_in === 0);
        assert.equal(await send(service, cancel(message.socket)), 0);
    });
    for (const kind of ['account-missing', 'row-missing', 'other-world', 'other-profile', 'other-stamp', 'replacement-token']) await check(`SQLite: ${kind} cannot acknowledge or publish a save`, async () => {
        const { service, token, row } = await seed(); let replacement;
        const before = digest();
        if (kind === 'account-missing') database.prepare('DELETE FROM account WHERE id=?').run(account.id);
        if (kind === 'row-missing') database.prepare('DELETE FROM account_login WHERE account_id=?').run(account.id);
        if (kind === 'other-world') database.prepare('UPDATE account_login SET logged_in=999 WHERE account_id=?').run(account.id);
        if (kind === 'other-profile') database.prepare("UPDATE account_login SET profile='other' WHERE account_id=?").run(account.id);
        if (kind === 'other-stamp') database.prepare("UPDATE account_login SET login_time='1999-01-01 00:00:00' WHERE account_id=?").run(account.id);
        if (kind === 'replacement-token') {
            replacement = randomUUID(); database.prepare('INSERT INTO session(uuid,account_id,profile,world,timestamp,uid) VALUES (?,?,?,?,?,0)').run(replacement, account.id, 'main', base.nodeId, new Date().toISOString());
        }
        assert.equal(await send(service, logout(token, saved)), 7); assert(service.leases.has(identity.username)); assert.equal(digest(), before);
        if (kind === 'account-missing') { const keys = Object.keys(account); database.prepare(`INSERT INTO account(${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...Object.values(account)); }
        if (replacement) database.prepare('DELETE FROM session WHERE uuid=?').run(replacement);
        restoreRow(row); assert.equal(await send(service, cancel(token)), 0);
    });
    for (const kind of ['zero-row', 'write-failure', 'database-busy', 'commit-busy']) await check(`SQLite: real ${kind} retains the lease until a verified retry`, async () => {
        const { service, token } = await seed();
        if (kind === 'database-busy') database.exec('BEGIN IMMEDIATE');
        else if (kind === 'commit-busy') { database.exec('BEGIN'); owner(); } // SHARED reader prevents COMMIT's exclusive lock
        else database.exec(`CREATE TRIGGER review_release_fault BEFORE UPDATE ON account_login BEGIN SELECT RAISE(${kind === 'zero-row' ? 'IGNORE' : "ABORT, 'review write failure'"}); END;`);
        assert.equal(await send(service, logout(token, saved)), 7); assert(service.leases.has(identity.username)); assert.equal(owner().logged_in, base.nodeId);
        if (kind === 'database-busy' || kind === 'commit-busy') database.exec('ROLLBACK'); else database.exec('DROP TRIGGER review_release_fault');
        assert.equal(await send(service, logout(token, saved)), 0); assert.equal(owner().logged_in, 0);
    });
    for (const stage of ['before_save', 'after_save', 'before_update', 'after_update', 'before_commit', 'before_ack']) await check(`save/SQL boundary: ${stage}`, async () => {
        let fail = true;
        const { service, token } = await seed(point => { if (point === stage && fail) { fail = false; throw new Error('review injected failure'); } });
        assert.equal(await send(service, logout(token, saved)), 7);
        if (stage === 'before_ack') { assert.equal(owner().logged_in, 0); assert(!service.leases.has(identity.username)); }
        else { assert.equal(owner().logged_in, base.nodeId); assert(service.leases.has(identity.username)); }
        assert.equal(await send(service, logout(token, saved)), 0); assert.equal(owner().logged_in, 0);
        assert(fs.readFileSync(file).equals(saved)); const before = digest();
        assert.equal(await send(service, logout(token, initial)), 0, 'A proved completion should be idempotent without replaying old save data');
        assert.equal(digest(), before);
        assert.equal(await send(service, { ...logout(token, saved), nodeId: 999 }), 7);
        assert.equal(await send(service, { ...logout(token, saved), profile: 'other' }), 7);
        assert.equal(await send(service, { ...logout(token, saved), username: 'another_user' }), 7);
        const next = request(); await service.serial(next, async () => { assert(service.loginAllowed(next, account)); acquire(service, next); });
        assert.equal(await send(service, logout(token, initial)), 0); assert.equal(owner().logged_in, base.nodeId); assert.equal(digest(), before);
        assert.equal(await send(service, cancel(next.socket)), 0);
    });
    assert.equal(database.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n, 0);
    // This stopped, disposable test fixture restores only its own test character.
    fs.writeFileSync(file, initial);
    database.close(); console.log(JSON.stringify({ result: 'PASS', checks: results.length })); process.exit(0);
} catch (error) { console.error(error); database.close(); process.exit(1); }
