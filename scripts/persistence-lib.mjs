import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { externalPath } from './runtime-lib.mjs';

// Caller must hold the runtime lock and verify all listeners are stopped.
export function backupRuntime(runtime, requested) {
    const destination = externalPath(requested);
    assert(!destination.startsWith(runtime + path.sep) && !runtime.startsWith(destination + path.sep) && destination !== runtime, 'Backup must be separate from the runtime.');
    assert(!fs.existsSync(destination), 'Refusing to overwrite an existing backup.');
    fs.cpSync(runtime, destination, { recursive: true, force: false, errorOnExist: true, filter: file => {
        const relative = path.relative(runtime, file);
        if (relative === '.hallumina-operation.lock' || /^(engine\/node_modules|rs2b0t-build-[^/]+)(\/|$)/.test(relative)) return false;
        assert(!fs.lstatSync(file).isSymbolicLink(), `Refusing backup symlink: ${relative}`);
        return true;
    } });
    fs.chmodSync(destination, 0o700);
    return destination;
}
