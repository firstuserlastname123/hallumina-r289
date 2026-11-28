import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { root } from './verify-upstreams.mjs';
import { applyTutorialOverlay, inspectTutorialOverlay, guidePath, originalGuide, patchedGuide } from '../hallumina/tutorial-skip.mjs';

test('exact pinned overlay is reversible/idempotent and refuses drift and aliases', () => {
    const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'hallumina-overlay-'));
    const guide = path.join(runtime, guidePath);
    const tutorial = path.join(runtime, 'content/scripts/tutorial/scripts/tutorial.rs2');
    try {
        fs.mkdirSync(path.dirname(guide), { recursive: true });
        fs.writeFileSync(guide, originalGuide);
        fs.copyFileSync(path.join(root, 'content/scripts/tutorial/scripts/tutorial.rs2'), tutorial);
        assert(applyTutorialOverlay(runtime));
        assert.equal(fs.readFileSync(guide, 'utf8'), patchedGuide);
        const modified = fs.statSync(guide).mtimeMs;
        assert(!applyTutorialOverlay(runtime));
        assert.equal(fs.statSync(guide).mtimeMs, modified);
        assert(applyTutorialOverlay(runtime, false));
        assert.equal(fs.readFileSync(guide, 'utf8'), originalGuide);
        fs.appendFileSync(guide, '// unexpected edit');
        assert.throws(() => applyTutorialOverlay(runtime), /Unexpected staged/);
        fs.writeFileSync(guide, originalGuide);
        fs.appendFileSync(tutorial, '// completion changed');
        assert.throws(() => applyTutorialOverlay(runtime), /completion changed/);
        fs.copyFileSync(path.join(root, 'content/scripts/tutorial/scripts/tutorial.rs2'), tutorial);
        fs.renameSync(path.dirname(guide), path.dirname(guide) + '-real');
        fs.symlinkSync(path.dirname(guide) + '-real', path.dirname(guide));
        assert.throws(() => inspectTutorialOverlay(runtime), /symlink/);
        assert.equal(fs.readFileSync(guide, 'utf8'), originalGuide);
        assert.throws(() => applyTutorialOverlay(root), /outside/);
    } finally { fs.rmSync(runtime, { recursive: true }); }
});

test('deployment CLI accepts the documented arguments and refuses missing/extra inputs', () => {
    const env = { ...process.env }; delete env.HALLUMINA_RUNTIME_DIR;
    for (const command of ['enable', 'disable']) {
        const result = spawnSync(process.execPath, [path.join(root, 'scripts/tutorial-skip.mjs'), command, '/tmp/unused-tutorial-backup'], { env, encoding: 'utf8' });
        assert.equal(result.status, 1);
        assert.match(result.stderr, /Set HALLUMINA_RUNTIME_DIR/);
    }
    for (const args of [[], ['enable'], ['other', '/tmp/unused-tutorial-backup'], ['enable', '/tmp/unused-tutorial-backup', 'extra']]) {
        const result = spawnSync(process.execPath, [path.join(root, 'scripts/tutorial-skip.mjs'), ...args], { env, encoding: 'utf8' });
        assert.equal(result.status, 1);
        assert.match(result.stderr, /Usage: tutorial-skip/);
    }
});
