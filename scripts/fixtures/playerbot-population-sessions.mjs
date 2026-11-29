// Marker-gated, real SQLite/native saves with synthetic acquisition, complementing
// the benchmark's real native bcrypt/WebSocket authentication. No production use.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose, 'fresh-playerbot-acceptance');
const at = file => import(pathToFileURL(`${process.cwd()}/src/${file}.ts`));
const { HeadlessSessions } = await at('hallumina/LoginSessions');
const { default: World } = await at('engine/World');
const { default: FontType } = await at('cache/config/FontType');
const { default: Environment } = await at('util/Environment');
const { default: Packet } = await at('io/Packet');
const { PlayerLoading } = await at('engine/entity/PlayerLoading');
const registry = new DatabaseSync('../playerbots/registry.sqlite', { readOnly: true });
const identities = registry.prepare('SELECT * FROM playerbot ORDER BY username LIMIT 2').all(); registry.close();
assert.equal(identities.length, 2);
const db = new DatabaseSync('db.sqlite');
const base = { nodeId: Environment.node.id, profile: 'main' }, records = [], checks = [];
let failSave = false;
const service = new HeadlessSessions(stage => { if (failSave && stage === 'before_save') throw new Error('one-save-fixture'); });
async function send(message, expect = 1) {
    const replies = [];
    await service.serial({ ...base, ...message }, () => service.handle({ ...base, ...message }, { send: raw => replies.push(JSON.parse(raw).response) }));
    assert.equal(replies.length, expect); return replies[0];
}
try {
    FontType.load('data/pack'); World.reload();
    for (const identity of identities) {
        const account = db.prepare('SELECT * FROM account WHERE id=?').get(identity.account_id);
        const raw = fs.readFileSync(identity.save_ref), player = PlayerLoading.load(identity.username, new Packet(raw), null); player.playtime += 10;
        const message = { ...base, type: 'player_login', username: identity.username, headlessId: identity.id, socket: randomUUID() };
        await service.serial(message, async () => {
            assert(service.loginAllowed(message, account));
            const stamp = service.ownershipTime(message, account);
            db.prepare('INSERT INTO session(uuid,account_id,profile,world,timestamp,uid,ip) VALUES (?,?,?,?,?,?,?)').run(message.socket, account.id, 'main', base.nodeId, new Date().toISOString(), 0, '127.0.0.1');
            db.prepare('INSERT INTO account_login(account_id,profile,logged_in,login_time,logged_out) VALUES (?,?,?,?,0) ON CONFLICT(account_id,profile) DO UPDATE SET logged_in=excluded.logged_in,login_time=excluded.login_time').run(account.id, 'main', base.nodeId, stamp);
            service.acquired(message);
        });
        records.push({ ...identity, account, raw, save: Buffer.from(player.save()), token: message.socket });
    }
    const [first, second] = records;
    const owner = bot => db.prepare('SELECT logged_in FROM account_login WHERE account_id=? AND profile=?').get(bot.account.id, 'main').logged_in;
    const logout = bot => ({ type: 'player_logout', username: bot.username, headlessSession: bot.token, save: bot.save.toString('base64') });
    assert.equal(service.stats().leases, 2); assert(records.every(bot => owner(bot) === base.nodeId));
    checks.push('two native ownership rows and independent token leases');
    await send({ ...logout(first), type: 'player_autosave' }, 0);
    assert.equal(owner(first), base.nodeId); assert(fs.readFileSync(first.save_ref).equals(first.save));
    assert.equal(owner(second), base.nodeId); assert(fs.readFileSync(second.save_ref).equals(second.raw));
    checks.push('tokened autosave updates only its character and retains both ownership rows');
    failSave = true; assert.equal(await send(logout(first)), 7); failSave = false;
    assert.equal(owner(first), base.nodeId);
    service.historyLimit = 3;
    const canceled = randomUUID(); assert.equal(await send({ type: 'headless_abort', headlessSession: canceled, headlessId: first.id }), 0);
    assert.equal(service.stats().operations, 3);
    assert.equal(await send(logout(second)), 0); assert.equal(owner(second), 0); assert.equal(owner(first), base.nodeId);
    checks.push('one failed save retains its lease while another saves successfully beyond history admission ceiling');
    const rejected = { ...base, type: 'player_login', username: second.username, headlessId: second.id, socket: randomUUID() };
    await service.serial(rejected, async () => assert(!service.loginAllowed(rejected, second.account)));
    assert.equal(await send({ type: 'headless_abort', headlessSession: rejected.socket, headlessId: second.id }), 0);
    assert(!service.operations.get(rejected.socket).request);
    assert.equal(await send({ ...logout(first), username: second.username }), 7);
    assert.equal(await send({ ...logout(second), username: first.username }), 7);
    assert.equal(owner(first), base.nodeId); assert.equal(owner(second), 0);
    assert.equal(await send(logout(first)), 0); assert.equal(owner(first), 0);
    assert.equal(await send(logout(second)), 0); assert.equal(service.stats().leases, 0);
    assert(records.every(bot => fs.readFileSync(bot.save_ref).equals(bot.save)));
    checks.push('cross-account tokens and duplicate acknowledgements cannot release or overwrite another session');
    console.log(JSON.stringify({ result: 'PASS', checks, metrics: service.stats() }));
    db.close(); process.exit(0);
} catch (error) { console.error(error); db.close(); process.exit(1); }
