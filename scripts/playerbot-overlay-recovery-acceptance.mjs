import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { runtimeInfo, lock, assertStopped } from './runtime-lib.mjs';
import { backupRuntime } from './persistence-lib.mjs';
import { applyPlayerbotOverlay, inspectPlayerbotOverlay, verifyPlayerbotOverlay, overlaySources, supportFiles } from '../hallumina/playerbot-overlay.mjs';
const { runtime, config } = runtimeInfo();
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime, 'playerbot-acceptance-marker.json'))).purpose, 'fresh-playerbot-acceptance');
const release = lock(runtime);
try {
    await assertStopped(config);
    backupRuntime(runtime, runtime + '-overlay-recovery-backup');
    const protectedState = () => {
        const rows = [];
        const walk = file => {
            if (!fs.existsSync(file)) return;
            const stat = fs.lstatSync(file); assert(!stat.isSymbolicLink());
            if (stat.isDirectory()) for (const name of fs.readdirSync(file).sort()) walk(path.join(file, name));
            else rows.push([path.relative(runtime, file), stat.mode, createHash('sha256').update(fs.readFileSync(file)).digest('hex')]);
        };
        for (const relative of ['engine/data', 'engine/db.sqlite', 'playerbots']) walk(path.join(runtime, relative));
        return JSON.stringify(rows);
    };
    const protectedBefore = protectedState();
    const unrelated = path.join(runtime, 'engine/src/hallumina/review-unrelated.txt'); fs.writeFileSync(unrelated, 'unrelated test fixture', { flag: 'wx', mode: 0o600 });
    const sourceFiles = [...Object.keys(overlaySources).map(file => path.join(runtime, 'engine', file)), ...supportFiles.map(file => path.join(runtime, 'engine/src/hallumina', file)), unrelated];
    const snapshot = () => sourceFiles.map(file => fs.existsSync(file) ? [fs.statSync(file).mode, createHash('sha256').update(fs.readFileSync(file)).digest('hex')] : null);
    let checks = 0;
    for (const enabled of [true, false]) {
        applyPlayerbotOverlay(runtime, !enabled); const before = snapshot();
        for (const [point, index] of [['before_engine_write', 0], ['after_engine_write', 0], ['after_engine_write', 2], ['after_support_write', 2], ['before_verify', undefined]]) {
            assert.throws(() => applyPlayerbotOverlay(runtime, enabled, { fault(stage, info) { if (stage === point && (index === undefined || index === info.index)) throw new Error('deterministic filesystem fault'); } }), /automatically restored/);
            assert.deepEqual(snapshot(), before); assert.equal(protectedState(), protectedBefore); checks++;
        }
    }
    applyPlayerbotOverlay(runtime, false);
    assert.throws(() => applyPlayerbotOverlay(runtime, true, { fault(stage, info) { if ((stage === 'after_engine_write' && info.index === 2) || stage === 'before_restore') throw new Error('deterministic rollback fault'); } }), /rollback was incomplete/);
    assert.throws(() => inspectPlayerbotOverlay(runtime), /rollback failed/); checks++;
    applyPlayerbotOverlay(runtime, true); verifyPlayerbotOverlay(runtime);
    const before = sourceFiles.map(file => fs.statSync(file).mtimeMs);
    applyPlayerbotOverlay(runtime, true); assert.deepEqual(sourceFiles.map(file => fs.statSync(file).mtimeMs), before);
    assert.equal(protectedState(), protectedBefore); assert.equal(fs.readFileSync(unrelated, 'utf8'), 'unrelated test fixture');
    fs.unlinkSync(unrelated); checks++;
    console.log(JSON.stringify({ result: 'PASS', checks, backupRetained: fs.existsSync(runtime + '-overlay-recovery-backup') }));
} finally { release(); }
