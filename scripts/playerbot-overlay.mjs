import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { runtimeInfo, lock, assertStopped } from './runtime-lib.mjs';
import { backupRuntime } from './persistence-lib.mjs';
import { applyPlayerbotOverlay, preflightPlayerbotOverlay } from '../hallumina/playerbot-overlay.mjs';
import { assertAncestry } from '../hallumina/playerbots/paths.mjs';

const [command, backup, ...extra] = process.argv.slice(2);
assert(['install', 'rollback'].includes(command) && backup && !extra.length, 'Usage: playerbot-overlay.mjs install|rollback /absolute/NEW/private-backup (stopped world)');
assertAncestry(process.env.HALLUMINA_RUNTIME_DIR);
const { runtime, config } = runtimeInfo(); const release = lock(runtime);
try {
    await assertStopped(config); preflightPlayerbotOverlay(runtime); assertAncestry(backup);
    const protectedState = () => {
        const rows = [];
        const visit = file => {
            if (!fs.existsSync(file)) return;
            const stat = fs.lstatSync(file); assert(!stat.isSymbolicLink(), 'Persistence aliases are forbidden.');
            if (stat.isDirectory()) for (const name of fs.readdirSync(file).sort()) visit(path.join(file, name));
            else rows.push([path.relative(runtime, file), stat.mode, createHash('sha256').update(fs.readFileSync(file)).digest('hex')]);
        };
        for (const relative of ['engine/data', 'engine/db.sqlite', 'playerbots']) visit(path.join(runtime, relative));
        return JSON.stringify(rows);
    };
    const before = protectedState();
    console.log(`Full stopped-world backup: ${backupRuntime(runtime, backup)}`);
    applyPlayerbotOverlay(runtime, command === 'install', { verify: () => assert.equal(protectedState(), before, 'Protected persistence changed during overlay operation.') });
    console.log(`Playerbot overlay ${command} complete. Automatic activation remains off. Native saves and account data were preserved.`);
} finally { release(); }
