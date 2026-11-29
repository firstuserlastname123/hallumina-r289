import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { externalPath } from './runtime-lib.mjs';
import { assertAncestry } from '../hallumina/playerbots/paths.mjs';

const [command, id, ...extra] = process.argv.slice(2);
assert(['status', 'activate', 'deactivate'].includes(command) && !extra.length && (command === 'activate' ? /^[0-9a-f-]{36}$/i.test(id ?? '') : id === undefined), 'Usage: playerbot-runtime.mjs status|activate UUID|deactivate');
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR); assertAncestry(runtime);
assert.equal(fs.statSync(runtime).mode & 0o077, 0, 'Runtime directory must be private.');
const socketPath = path.join(runtime, 'playerbot-control.sock'); assertAncestry(socketPath);
const stat = fs.lstatSync(socketPath);
assert(stat.isSocket() && (stat.mode & 0o077) === 0, 'Expected a private pilot control socket.');
const response = await new Promise((resolve, reject) => {
    const socket = net.createConnection(socketPath); let buffer = '';
    socket.setTimeout(7000, () => { socket.destroy(); reject(new Error('Pilot control timed out.')); });
    socket.on('error', reject);
    socket.on('connect', () => socket.write(JSON.stringify({ command, ...(id ? { id } : {}) }) + '\n'));
    socket.on('data', data => { buffer += data.toString(); if (buffer.length > 32_768) socket.destroy(new Error('Oversized control response')); });
    socket.on('end', () => { try { resolve(JSON.parse(buffer)); } catch (error) { reject(error); } });
});
console.log(JSON.stringify(response, null, 2));
if (!response.ok) process.exitCode = 1;
