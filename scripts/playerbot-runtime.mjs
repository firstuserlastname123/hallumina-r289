import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { externalPath } from './runtime-lib.mjs';
import { assertAncestry } from '../hallumina/playerbots/paths.mjs';

const [command, argument, ...extra] = process.argv.slice(2);
const usage = 'Usage: playerbot-runtime.mjs status|failures|target N|pause|resume|activate UUID|deactivate [UUID]|activity-pause UUID|activity-resume UUID|event-retry UUID|drain|shutdown SECONDS';
const identity = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
assert(!extra.length && (['status', 'failures', 'pause', 'resume', 'drain'].includes(command) ? argument === undefined : ['activate','activity-pause','activity-resume','event-retry'].includes(command) ? identity.test(argument ?? '') : command === 'deactivate' ? argument === undefined || identity.test(argument) : ['target', 'shutdown'].includes(command) && /^\d+$/.test(argument ?? '') && Number.isSafeInteger(Number(argument))), usage);
const request = { command, ...(['activate', 'deactivate','activity-pause','activity-resume','event-retry'].includes(command) && argument ? { id: argument } : {}), ...(command === 'target' ? { target: Number(argument) } : {}), ...(command === 'shutdown' ? { seconds: Number(argument) } : {}) };
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR); assertAncestry(runtime);
assert.equal(fs.statSync(runtime).mode & 0o077, 0, 'Runtime directory must be private.');
const socketPath = path.join(runtime, 'playerbot-control.sock'); assertAncestry(socketPath);
const stat = fs.lstatSync(socketPath);
assert(stat.isSocket() && (stat.mode & 0o077) === 0, 'Expected a private pilot control socket.');
const response = await new Promise((resolve, reject) => {
    const socket = net.createConnection(socketPath); let buffer = '';
    socket.setTimeout(7000, () => { socket.destroy(); reject(new Error('Pilot control timed out.')); });
    socket.on('error', reject);
    socket.on('connect', () => socket.write(JSON.stringify(request) + '\n'));
    socket.on('data', data => { buffer += data.toString(); if (buffer.length > 8 * 1024 * 1024) socket.destroy(new Error('Oversized control response')); });
    socket.on('end', () => { try { resolve(JSON.parse(buffer)); } catch (error) { reject(error); } });
});
console.log(JSON.stringify(response, null, 2));
if (!response.ok) process.exitCode = 1;
