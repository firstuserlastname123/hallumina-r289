import assert from 'node:assert/strict';
import { runtimeInfo, lock, assertStopped } from './runtime-lib.mjs';
import { backupRuntime } from './persistence-lib.mjs';
import { applyPlayerbotOverlay, inspectPlayerbotOverlay } from '../hallumina/playerbot-overlay.mjs';

const [command, backup, ...extra] = process.argv.slice(2);
assert(['install', 'rollback'].includes(command) && backup && !extra.length, 'Usage: playerbot-overlay.mjs install|rollback /absolute/NEW/private-backup (stopped world)');
const { runtime, config } = runtimeInfo(); const release = lock(runtime);
try {
    await assertStopped(config); inspectPlayerbotOverlay(runtime);
    console.log(`Full stopped-world backup: ${backupRuntime(runtime, backup)}`);
    applyPlayerbotOverlay(runtime, command === 'install');
    console.log(`Playerbot overlay ${command} complete. Automatic activation remains off. Native saves and account data were preserved.`);
} finally { release(); }
