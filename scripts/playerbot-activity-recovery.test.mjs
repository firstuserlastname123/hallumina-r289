import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { root } from './verify-upstreams.mjs';
import { runtimeInfo, assertStopped, lock } from './runtime-lib.mjs';

test('native activity assignment recovery, regional approaches and safe goal transitions', { timeout: 60_000 }, async () => {
    const info = runtimeInfo(), release = lock(info.runtime);
    try {
        await assertStopped(info.config);
        const env = { ...process.env, HALLUMINA_PLAYERBOT_POPULATION: '1' };
        delete env.NODE_TEST_CONTEXT;
        const result = spawnSync(process.execPath, ['--import', 'tsx', path.join(root, 'scripts/fixtures/playerbot-activity-recovery.mjs')], {
            cwd: info.engine, env, encoding: 'utf8', timeout: 55_000, maxBuffer: 4 * 1024 * 1024
        });
        assert.equal(result.status, 0, result.stderr + result.stdout);
        const marker = 'HALLUMINA_RECOVERY_RESULT=';
        const summary = JSON.parse(result.stdout.slice(result.stdout.lastIndexOf(marker) + marker.length));
        assert.equal(summary.result, 'PASS');
        console.log(JSON.stringify(summary));
    } finally { release(); }
});
