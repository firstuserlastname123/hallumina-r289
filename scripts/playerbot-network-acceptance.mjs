import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID, createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { runtimeInfo, lock, assertStopped } from './runtime-lib.mjs';
import { root } from './verify-upstreams.mjs';
const info = runtimeInfo(), { runtime, engine, config } = info;
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime, 'playerbot-acceptance-marker.json'))).purpose, 'fresh-playerbot-acceptance');
const release = lock(runtime); await assertStopped(config);
const state = new DatabaseSync(path.join(runtime, 'playerbots/registry.sqlite'), { readOnly: true });
const identity = state.prepare('SELECT * FROM playerbot ORDER BY username LIMIT 1').get(); state.close();
const database = new DatabaseSync(path.join(engine, 'db.sqlite'), { readOnly: true });
assert.equal(database.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n, 0);
const owner = () => database.prepare('SELECT logged_in FROM account_login WHERE account_id=? AND profile=?').get(identity.account_id, 'main')?.logged_in ?? 0;
const hash = () => createHash('sha256').update(fs.readFileSync(path.join(engine, identity.save_ref))).digest('hex');
const file = path.join(runtime, `session-network-acceptance-${Date.now()}.log`), fd = fs.openSync(file, 'wx', 0o600);
const child = spawn(process.execPath, ['--import', path.join(root, 'hallumina/loopback.mjs'), '--import', 'tsx', path.join(root, 'scripts/fixtures/playerbot-network-world.mjs')], { cwd: engine, env: { ...process.env, HALLUMINA_PLAYERBOT_PILOT: '1' }, stdio: ['ignore', fd, fd, 'ipc'] }); fs.closeSync(fd);
const closed = new Promise(resolve => child.once('close', resolve));
const pending = new Map(); child.on('message', message => { if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); } });
async function rpc(operation, extra = {}) {
    return new Promise((resolve, reject) => {
        const id = randomUUID(), timer = setTimeout(() => { pending.delete(id); reject(new Error('Private fixture IPC timed out')); }, 10_000);
        pending.set(id, message => { clearTimeout(timer); message.error ? reject(new Error(message.error)) : resolve(message.result); });
        child.send({ id, operation, ...extra });
    });
}
async function control(command, id) {
    return new Promise((resolve, reject) => {
        const socket = net.createConnection(path.join(runtime, 'playerbot-control.sock')); let result = '';
        socket.setTimeout(5000, () => socket.destroy(new Error('Control timeout'))); socket.on('error', reject);
        socket.on('connect', () => socket.write(JSON.stringify({ command, ...(id ? { id } : {}) }) + '\n'));
        socket.on('data', data => { result += data; }); socket.on('end', () => { try { resolve(JSON.parse(result)); } catch (error) { reject(error); } });
    });
}
async function poll(label, fn, timeout = 30_000) {
    const until = Date.now() + timeout;
    while (Date.now() < until) { assert(child.exitCode === null && child.signalCode === null, `${label}: world exited; see ${file}`); const result = await fn(); if (result) return result; await delay(100); }
    throw new Error(`${label} timed out; see ${file}`);
}
async function cancelRequest(token) {
    return new Promise((resolve, reject) => {
        const socket = new WebSocket(`ws://127.0.0.1:${config.login.port}`), replyTo = randomUUID();
        const timer = setTimeout(() => { socket.close(); reject(new Error('Cancellation RPC timed out')); }, 10_000);
        socket.onopen = () => socket.send(JSON.stringify({ type: 'headless_abort', headlessSession: token, headlessId: identity.id, nodeId: config.node.id, profile: 'main', replyTo }));
        socket.onmessage = async event => {
            try {
                const response = JSON.parse(typeof event.data === 'string' ? event.data : await event.data.text());
                if (response.replyTo === replyTo) { clearTimeout(timer); socket.close(); resolve(response.response); }
            } catch (error) { clearTimeout(timer); socket.close(); reject(error); }
        };
        socket.onerror = () => { clearTimeout(timer); reject(new Error('Cancellation transport failed')); };
    });
}
const results = [];
try {
    await poll('native world and login barrier', async () => { try { return (await control('status')).ready; } catch { return false; } }, 90_000);
    const backend = (await rpc('snapshot')).backendThread;
    const unchanged = hash();
    await rpc('configure', { settings: { holdLogin: true } });
    assert((await control('activate', identity.id)).ok);
    await poll('withheld authentication request', async () => (await rpc('snapshot')).heldLogins === 1);
    assert.equal(owner(), 0);
    await rpc('advance', { milliseconds: 30_001 });
    await poll('username-free timeout cancellation', async () => (await control('status')).state === 'OFFLINE');
    await rpc('configure', { settings: { holdLogin: false } }); await rpc('releaseLogins'); await delay(1200);
    assert.equal(owner(), 0); assert.equal((await rpc('snapshot')).players, 0); assert.equal(hash(), unchanged);
    results.push('real WS: late authentication request after timeout cancellation cannot acquire');

    await rpc('configure', { settings: { holdReply: true } }); assert((await control('activate', identity.id)).ok);
    const held = await poll('acquisition with login reply withheld', async () => { const snapshot = await rpc('snapshot'); return snapshot.heldReplies.length ? snapshot.heldReplies[0] : false; });
    assert.equal(owner(), config.node.id); assert.equal((await control('status')).active, 0);
    assert((await control('deactivate')).ok); await poll('acquired cancellation acknowledgement', async () => (await control('status')).state === 'OFFLINE');
    assert.equal(owner(), 0); assert.equal(hash(), unchanged);
    assert.deepEqual(await Promise.all([cancelRequest(held.token), cancelRequest(held.token)]), [0, 0]);
    await rpc('configure', { settings: { holdReply: false } }); assert((await control('activate', identity.id)).ok);
    await poll('newer genuine native session admission', async () => (await control('status')).active === 1);
    await rpc('releaseReplies'); await delay(1200);
    assert.equal(owner(), config.node.id); assert.equal((await rpc('snapshot')).players, 1);
    assert.equal((await control('status')).metrics.successfulActivations, 1);
    assert.equal(await cancelRequest(held.token), 0); assert.equal(owner(), config.node.id);
    await poll('native autonomous walking', async () => (await control('status')).metrics.completedMoves > 0);
    await control('deactivate'); await poll('normal acknowledged logout', async () => (await control('status')).state === 'OFFLINE'); assert.equal(owner(), 0);
    results.push('real WS: acquired-but-unanswered login canceled, duplicate cancellation and obsolete reply cannot affect a newer walking session');

    const saved = hash(); await rpc('configure', { settings: { holdReply: true } }); assert((await control('activate', identity.id)).ok);
    await poll('unknown acquired operation before disconnect', async () => (await rpc('snapshot')).heldReplies.length === 1);
    assert.equal(owner(), config.node.id); await rpc('configure', { settings: { unavailable: true } });
    await rpc('advance', { milliseconds: 30_001 });
    await poll('explicit unresolved ownership', async () => (await control('status')).ownershipUnresolved);
    const before = await control('status'); assert.equal(before.state, 'DEACTIVATING'); assert(before.recovery); assert.equal(before.active, 0);
    assert.equal((await control('activate', identity.id)).ok, false);
    await delay(1200); assert.equal((await control('status')).cancellationAttempts, before.cancellationAttempts, 'Cancellation spam while the clock was unchanged');
    child.kill('SIGTERM'); await delay(1200);
    assert.equal(child.exitCode, null, 'Shutdown falsely completed while ownership was unknown'); assert.equal(owner(), config.node.id);
    assert.equal((await rpc('snapshot')).backendThread, backend, 'Authoritative service restarted during recovery');
    await rpc('configure', { settings: { unavailable: false, holdReply: false } }); await rpc('advance', { milliseconds: 60_000 });
    let timer;
    try { await Promise.race([closed, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Recovery shutdown timed out')), 35_000); })]); }
    finally { clearTimeout(timer); }
    assert.equal(child.exitCode, 0); assert.equal(owner(), 0); assert.equal(hash(), saved);
    assert(fs.readFileSync(file, 'utf8').includes('Server shutdown complete'));
    results.push('real WS disconnect/reconnect: same service retains unknown ownership; shutdown waits, then finishes after verified cancellation');
    fs.writeFileSync(path.join(runtime, 'session-network-result.json'), JSON.stringify({ result: 'PASS', checks: results }, null, 2) + '\n', { mode: 0o600 });
    console.log(JSON.stringify({ result: 'PASS', checks: results }, null, 2));
} finally {
    if (child.exitCode === null && child.signalCode === null) { child.kill('SIGTERM'); await Promise.race([closed, delay(5000)]); if (child.exitCode === null) child.kill('SIGKILL'); }
    database.close(); release();
}
