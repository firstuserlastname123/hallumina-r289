// Test-only real World + real native login service separated by a controllable WS
// transport. No runtime fault endpoint is installed in production.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { pathToFileURL } from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose, 'fresh-playerbot-acceptance');
const at = file => import(pathToFileURL(`${process.cwd()}/src/${file}.ts`));
const { default: Environment } = await at('util/Environment');
if (!isMainThread) {
    Environment.easyStartup = true; Environment.login.port = workerData.port;
    const { default: LoginServer } = await at('server/login/LoginServer');
    new LoginServer(); parentPort.postMessage({ ready: true });
} else {
    assert(process.send, 'Network fixture requires private parent IPC');
    const { WebSocket, WebSocketServer } = createRequire(`${process.cwd()}/package.json`)('ws');
    const backendPort = 43509;
    const backend = new Worker(new URL(import.meta.url), { workerData: { port: backendPort } });
    await new Promise((resolve, reject) => { backend.once('message', resolve); backend.once('error', reject); });
    const front = new WebSocketServer({ host: '127.0.0.1', port: Environment.login.port });
    const pairs = new Set(), heldLogins = [], heldReplies = [], correlations = new Map();
    const settings = { holdLogin: false, holdReply: false, unavailable: false };
    let clock = Date.now(), aborts = 0;
    const forward = (pair, raw) => { if (pair.server.readyState === 1) pair.server.send(raw); else pair.queue.push(raw); };
    front.on('connection', client => {
        if (settings.unavailable) { client.terminate(); return; }
        const server = new WebSocket(`ws://127.0.0.1:${backendPort}`), pair = { client, server, queue: [] }; pairs.add(pair);
        server.on('open', () => { for (const raw of pair.queue.splice(0)) server.send(raw); });
        client.on('message', raw => {
            const message = JSON.parse(raw.toString());
            if (message.type === 'headless_abort') aborts++;
            if (message.type === 'player_login' && message.headlessId) {
                correlations.set(message.replyTo, { token: message.socket, id: message.headlessId });
                if (settings.holdLogin) { heldLogins.push({ pair, raw }); return; }
            }
            forward(pair, raw);
        });
        server.on('message', raw => {
            const message = JSON.parse(raw.toString());
            if (settings.holdReply && correlations.has(message.replyTo) && message.response === 0) { heldReplies.push({ pair, raw, ...correlations.get(message.replyTo) }); return; }
            if (client.readyState === 1) client.send(raw.toString());
        });
        client.on('close', () => { pairs.delete(pair); server.terminate(); });
        server.on('close', () => { if (client.readyState < 2) client.terminate(); });
        client.on('error', () => {}); server.on('error', () => {});
    });
    const { default: runtime } = await at('hallumina/PlayerbotRuntime');
    runtime.now = () => clock;
    const { default: World } = await at('engine/World');
    process.on('disconnect', () => {
        // Test-parent failure must not orphan its world. Restore this test
        // transport and request ordinary shutdown; never clear account ownership.
        settings.unavailable = false; clock += 60_000; process.kill(process.pid, 'SIGTERM');
    });
    process.on('message', message => {
        try {
            if (message.operation === 'configure') {
                Object.assign(settings, message.settings);
                if (settings.unavailable) for (const pair of pairs) { pair.client.terminate(); pair.server.terminate(); }
            }
            if (message.operation === 'advance') clock += message.milliseconds;
            if (message.operation === 'releaseLogins') for (const item of heldLogins.splice(0)) forward(item.pair, item.raw);
            if (message.operation === 'releaseReplies') for (const item of heldReplies.splice(0)) if (item.pair.client.readyState === 1) item.pair.client.send(item.raw.toString());
            process.send({ id: message.id, result: { heldLogins: heldLogins.length, heldReplies: heldReplies.map(({ token, id }) => ({ token, id })), aborts, players: World.getTotalPlayers(), settled: runtime.settled(), backendThread: backend.threadId } });
        } catch { process.send({ id: message.id, error: 'network_fixture_control_failed' }); }
    });
    await import(pathToFileURL(`${process.cwd()}/src/app.ts`));
    process.send({ ready: true });
}
