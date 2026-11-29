// NEW external world only. Focused review safety evidence; run the original
// autonomous/tutorial/provisioning harnesses separately for gameplay regressions.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { externalPath, runtimeInfo } from './runtime-lib.mjs';
import { root } from './verify-upstreams.mjs';
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert(!fs.existsSync(runtime), 'Review acceptance requires a NEW disposable runtime.');
const evidence = runtime + '-evidence'; fs.mkdirSync(evidence, { mode: 0o700 });
const result = { result: 'RUNNING', started: new Date().toISOString(), phases: [] }, started = performance.now();
function command(script, args = [], { cwd = root, nodeArgs = [], env = {} } = {}) {
    const log = path.join(evidence, `${path.basename(script)}-${Date.now()}.log`), fd = fs.openSync(log, 'wx', 0o600);
    let child;
    try { child = spawnSync(process.execPath, [...nodeArgs, path.join(root, script), ...args], { cwd, env: { ...process.env, ...env }, stdio: ['ignore', fd, fd], timeout: 180_000 }); }
    finally { fs.closeSync(fd); }
    assert(!child.error && child.status === 0, `${script} failed (${child.error?.message ?? child.status}); see ${log}`);
}
function phase(name, operation) {
    console.log(`Review acceptance: ${name}`); const at = performance.now();
    try { operation(); result.phases.push({ name, result: 'PASS', durationMs: Math.round(performance.now() - at) }); }
    catch (error) { result.phases.push({ name, result: 'FAIL', error: error.message }); throw error; }
}
try {
    phase('fresh authenticated world and existing saved identities', () => {
        command('scripts/runtime.mjs', ['prepare']); command('scripts/runtime.mjs', ['build']); command('scripts/accounts.mjs', ['init', '--offline-sql']);
        command('scripts/playerbots.mjs', ['create', '--batch', 'review-safety', '--count', '2', '--seed', 'review-safety']);
        fs.writeFileSync(path.join(runtime, 'playerbot-acceptance-marker.json'), JSON.stringify({ purpose: 'fresh-playerbot-acceptance' }), { flag: 'wx', mode: 0o600 });
    });
    const { engine } = runtimeInfo();
    phase('staged strict typecheck', () => command('engine/node_modules/typescript/bin/tsc', ['--noEmit', '-p', engine]));
    phase('token cancellation and real SQLite ownership/save fault boundaries', () => command('scripts/fixtures/playerbot-session-safety.mjs', [], { cwd: engine, nodeArgs: ['--import', 'tsx'], env: { HALLUMINA_PLAYERBOT_PILOT: '1' } }));
    phase('real world/login-service WebSocket withholding, disconnection and recovery', () => command('scripts/playerbot-network-acceptance.mjs'));
    phase('authenticated stopped-world overlay install/rollback fault recovery', () => command('scripts/playerbot-overlay-recovery-acceptance.mjs'));
    result.result = 'PASS'; console.log(`PASS: ${evidence}`);
} catch (error) { result.result = 'FAIL'; result.error = error.message; process.exitCode = 1; }
finally { result.durationMs = Math.round(performance.now() - started); fs.writeFileSync(path.join(evidence, 'result.json'), JSON.stringify(result, null, 2) + '\n', { mode: 0o600 }); }
