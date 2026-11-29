// Opt-in acceptance diagnostics. Observe responses without changing requests,
// assertions, limits or payloads. Never log passwords, saves, keys or raw tokens.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { parentPort, threadId } from 'node:worker_threads';
const runtime = process.env.HALLUMINA_RUNTIME_DIR;
if (process.env.HALLUMINA_ACCEPTANCE_LOGIN_TRACE === '1' && runtime &&
    path.resolve(process.cwd()) === path.join(runtime, 'engine') &&
    fs.existsSync(path.join(runtime, 'playerbot-acceptance-marker.json')) &&
    JSON.parse(fs.readFileSync(path.join(runtime, 'playerbot-acceptance-marker.json'))).purpose === 'fresh-playerbot-acceptance') {
    const { WebSocket, WebSocketServer } = await import('../../engine/node_modules/ws/wrapper.mjs');
    const hash = value => typeof value === 'string' ? createHash('sha256').update(value).digest('hex').slice(0, 12) : undefined;
    const trace = extra => console.log(JSON.stringify({ component: 'acceptance-login-trace', at: new Date().toISOString(), pid: process.pid, threadId, ...extra }));
    const requests = new Map(), connections = new WeakMap(); let nextConnection = 0;
    const request = message => {
        if (!message?.replyTo || !['player_login', 'player_logout', 'headless_abort', 'headless_ready', 'world_startup'].includes(message.type)) return;
        const info = { kind: message.type, request: hash(message.replyTo), user: hash(message.username), headless: Boolean(message.headlessId || message.headlessSession) };
        requests.set(message.replyTo, info); trace({ event: 'service_request', ...info });
    };
    const emit = WebSocketServer.prototype.emit;
    WebSocketServer.prototype.emit = function (event, ...args) {
        if (event === 'connection') {
            const socket = args[0], connection = ++nextConnection;
            connections.set(socket, { connection, greeting: false, decided: false });
            socket.on('message', data => { try { request(JSON.parse(data.toString())); } catch { /* native encrypted transport is not inspected */ } });
            socket.on('close', code => trace({ event: 'socket_closed', connection, code }));
        }
        return Reflect.apply(emit, this, [event, ...args]);
    };
    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (data, ...args) {
        try {
            if (typeof data === 'string') {
                const message = JSON.parse(data); request(message);
                if (typeof message.response === 'number' && message.replyTo) {
                    trace({ event: 'service_reply', ...requests.get(message.replyTo), request: hash(message.replyTo), code: message.response });
                    requests.delete(message.replyTo);
                }
            } else {
                const state = connections.get(this), bytes = Buffer.from(data);
                if (state && !state.decided) {
                    if (bytes.length === 8 && bytes.every(byte => byte === 0)) state.greeting = true;
                    else if (state.greeting && bytes.length === 1) {
                        trace({ event: 'native_login_reply', connection: state.connection, code: bytes[0] });
                        if (bytes[0] !== 0) state.decided = true;
                    } else if (state.greeting && bytes.length === 3 && bytes[0] === 2) {
                        trace({ event: 'native_login_reply', connection: state.connection, code: 2, staff: bytes[1] }); state.decided = true;
                    }
                }
            }
        } catch { /* observational only; original send behavior always runs */ }
        return Reflect.apply(send, this, [data, ...args]);
    };
    if (parentPort) {
        const post = parentPort.postMessage;
        parentPort.postMessage = function (message, ...args) {
            if (['player_login', 'headless_login'].includes(message?.type) && typeof message.reply === 'number') trace({ event: 'worker_login_reply', kind: message.type, user: hash(message.username), code: message.reply });
            return Reflect.apply(post, this, [message, ...args]);
        };
    }
}
