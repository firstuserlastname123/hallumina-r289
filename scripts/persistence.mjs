import assert from 'node:assert/strict';
import path from 'node:path';
import { root } from './verify-upstreams.mjs';
import { runtimeInfo, lock, assertStopped, run } from './runtime-lib.mjs';
import { backupRuntime } from './persistence-lib.mjs';
const { runtime, engine, config } = runtimeInfo();
const release = lock(runtime);
try {
    await assertStopped(config);
    if (process.argv[2] === 'inspect') {
        run(process.execPath, ['--import', 'tsx', path.join(root, 'hallumina/inspect-save.mjs'), process.argv[3] ?? ''], engine);
    } else {
        assert.equal(process.argv[2], 'backup', 'Usage: persistence.mjs inspect USERNAME | backup /absolute/new/backup');
        const destination = backupRuntime(runtime, process.argv[3]);
        console.log(`Stopped runtime snapshot: ${destination}. Contains secrets and saves; keep private. Restore only to a new external directory, then reattach engine/node_modules.`);
    }
} finally { release(); }
