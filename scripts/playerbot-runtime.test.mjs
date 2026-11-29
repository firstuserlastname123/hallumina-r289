import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { root } from './verify-upstreams.mjs';
import { applyPlayerbotOverlay, inspectPlayerbotOverlay, verifyPlayerbotOverlay, overlaySources, supportFiles } from '../hallumina/playerbot-overlay.mjs';

function fixture() {
    const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'hallumina-playerbot-overlay-'));
    for (const [file, { original }] of Object.entries(overlaySources)) {
        fs.mkdirSync(path.dirname(path.join(runtime, 'engine', file)), { recursive: true });
        fs.writeFileSync(path.join(runtime, 'engine', file), original);
    }
    return runtime;
}
test('pinned overlay installs reproducibly, verifies support modules and restores pristine staged source', () => {
    const runtime = fixture();
    try {
        applyPlayerbotOverlay(runtime); verifyPlayerbotOverlay(runtime);
        assert(inspectPlayerbotOverlay(runtime).every(file => file.enabled));
        const before = Object.keys(overlaySources).map(file => fs.statSync(path.join(runtime, 'engine', file)).mtimeMs);
        applyPlayerbotOverlay(runtime);
        assert.deepEqual(Object.keys(overlaySources).map(file => fs.statSync(path.join(runtime, 'engine', file)).mtimeMs), before);
        const support = path.join(runtime, 'engine/src/hallumina', supportFiles[0]);
        const original = fs.readFileSync(support); fs.appendFileSync(support, '\n// drift\n');
        assert.throws(() => verifyPlayerbotOverlay(runtime), /differs/);
        assert.throws(() => applyPlayerbotOverlay(runtime), /Unexpected staged support/);
        fs.writeFileSync(support, original);
        applyPlayerbotOverlay(runtime, false);
        assert(inspectPlayerbotOverlay(runtime).every(file => !file.enabled));
        assert(!fs.existsSync(path.join(runtime, 'engine/src/hallumina')));
    } finally { fs.rmSync(runtime, { recursive: true }); }
});
test('overlay preflights all files before writes and refuses aliases, unknown edits and checkout destinations', () => {
    const runtime = fixture();
    try {
        const entries = Object.entries(overlaySources), last = path.join(runtime, 'engine', entries.at(-1)[0]);
        fs.appendFileSync(last, '\n// unknown\n');
        assert.throws(() => applyPlayerbotOverlay(runtime), /Unexpected staged source/);
        for (const [file, { original }] of entries.slice(0, -1)) assert.equal(fs.readFileSync(path.join(runtime, 'engine', file), 'utf8'), original);
        assert(!fs.existsSync(path.join(runtime, 'engine/src/hallumina')));
        fs.writeFileSync(last, entries.at(-1)[1].original);
        fs.renameSync(last, last + '.real'); fs.symlinkSync(last + '.real', last);
        assert.throws(() => applyPlayerbotOverlay(runtime), /symlink/);
        assert.throws(() => applyPlayerbotOverlay(root), /outside/);
    } finally { fs.rmSync(runtime, { recursive: true }); }
});
test('private runtime CLI rejects malformed requests before connecting', () => {
    for (const args of [[], ['activate'], ['activate', 'human'], ['status', 'extra'], ['deactivate', 'extra'], ['all']]) {
        const result = spawnSync(process.execPath, [path.join(root, 'scripts/playerbot-runtime.mjs'), ...args], { encoding: 'utf8' });
        assert.equal(result.status, 1); assert.match(result.stderr, /Usage:/);
    }
});
test('listener confinement permits only the opted-in private pilot Unix socket', () => {
    const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'hallumina-pilot-socket-'));
    const code = `import net from 'node:net'; import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
        const file = path.join(process.env.HALLUMINA_RUNTIME_DIR, 'playerbot-control.sock');
        assert.throws(() => net.createServer().listen({path:file+'.other'}), /private pilot/);
        const server=net.createServer(); await new Promise(r=>server.listen({path:file},r));
        fs.chmodSync(file,0o600); assert(fs.lstatSync(file).isSocket());
        await new Promise(r=>server.close(r));
        delete process.env.HALLUMINA_PLAYERBOT_PILOT;
        assert.throws(() => net.createServer().listen({path:file}), /private pilot/);`;
    try {
        const result = spawnSync(process.execPath, ['--import', path.join(root, 'hallumina/loopback.mjs'), '--input-type=module', '-e', code], { env: { ...process.env, HALLUMINA_RUNTIME_DIR: runtime, HALLUMINA_PLAYERBOT_PILOT: '1' }, encoding: 'utf8' });
        assert.equal(result.status, 0, result.stderr);
    } finally { fs.rmSync(runtime, { recursive: true }); }
});
