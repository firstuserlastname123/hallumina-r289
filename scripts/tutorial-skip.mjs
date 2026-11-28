import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './verify-upstreams.mjs';
import { runtimeInfo, lock, assertStopped, requireBuild, run } from './runtime-lib.mjs';
import { backupRuntime } from './persistence-lib.mjs';
import { inspectTutorialOverlay, applyTutorialOverlay, tutorialSkipEnabled, atomicWrite } from '../hallumina/tutorial-skip.mjs';

const [command, backup] = process.argv.slice(2);
assert(['enable', 'disable'].includes(command) && backup && process.argv.length === 4, 'Usage: tutorial-skip.mjs enable|disable /absolute/NEW/private-backup (stopped world only)');
const { runtime, engine, config } = runtimeInfo();
const release = lock(runtime);
try {
    await assertStopped(config);
    requireBuild(engine);
    inspectTutorialOverlay(runtime);
    tutorialSkipEnabled(runtime); // validate any existing setting before writes
    const destination = backupRuntime(runtime, backup);
    console.log(`Full stopped-world backup: ${destination}`);
    const guide = inspectTutorialOverlay(runtime).file;
    const settings = path.join(runtime, 'hallumina-content.json');
    const outputs = ['data/pack/server/script.dat', 'data/pack/server/script.idx'].map(file => path.join(engine, file));
    const previous = [guide, settings, ...outputs].map(file => ({ file, bytes: fs.existsSync(file) ? fs.readFileSync(file) : null }));
    try {
        applyTutorialOverlay(runtime, command === 'enable');
        // Recompile even on a repeat, repairing an interrupted/older compilation.
        run(process.execPath, ['--import', 'tsx', path.join(root, 'hallumina/compile-scripts.mjs')], engine);
        atomicWrite(settings, JSON.stringify({ tutorialSkip: command === 'enable' }, null, 2) + '\n');
    } catch (error) {
        for (const { file, bytes } of previous) {
            if (bytes === null) { if (fs.existsSync(file)) fs.unlinkSync(file); }
            else atomicWrite(file, bytes);
        }
        throw error;
    }
    console.log(`Tutorial skip ${command}d. Only the guide, server script.dat/script.idx and hallumina-content.json were updated. Saves, accounts, keys and world configuration were not written.`);
} finally { release(); }
