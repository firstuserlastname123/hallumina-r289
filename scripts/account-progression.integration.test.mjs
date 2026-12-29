import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { runtimeInfo, assertStopped, lock, externalPath } from './runtime-lib.mjs';
import { verifyPlayerbotOverlay, supportFiles } from '../hallumina/playerbot-overlay.mjs';
import { root, manifest, git } from './verify-upstreams.mjs';

const fixture = path.join(root, 'scripts/fixtures/account-progression.mjs');
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
for (const scenario of ['progression', 'counter', 'sale', 'restart', 'mutation', 'event', 'death', 'full', 'banked', 'uncertain'])
    test('native acquisition ' + scenario, { timeout: 190000 }, async () => {
        const { runtime, engine, config } = runtimeInfo(),
            release = lock(runtime);
        try {
            await assertStopped(config);
            verifyPlayerbotOverlay(runtime);
            const head = git(root, 'rev-parse', 'HEAD'),
                dirty = !!git(root, 'status', '--porcelain'),
                fixtureSha256 = hash(fixture);
            const env = { ...process.env, HALLUMINA_PLAYERBOT_POPULATION: '1' };
            delete env.NODE_TEST_CONTEXT;
            const run = spawnSync(process.execPath, ['--import', 'tsx', fixture, scenario], {
                cwd: engine,
                env,
                encoding: 'utf8',
                timeout: 180000,
                maxBuffer: 8 * 1024 * 1024
            });
            assert.equal(
                run.status,
                0,
                run.stderr +
                    run.stdout
                        .split('\n')
                        .filter(s => !s.includes('playerbot-runtime'))
                        .slice(-6)
                        .join('\n')
            );
            const line = run.stdout.split('\n').find(s => s.startsWith('HALLUMINA_PROGRESSION='));
            assert(line, 'missing native evidence');
            const result = JSON.parse(line.slice(line.indexOf('=') + 1));
            assert.equal(result.scenario, scenario);
            assert.equal(result.result, 'PASS');
            verifyPlayerbotOverlay(runtime);
            assert.equal(git(root, 'rev-parse', 'HEAD'), head);
            assert.equal(hash(fixture), fixtureSha256);
            const hashes = Object.fromEntries(supportFiles.map(f => [f, hash(path.join(engine, 'src/hallumina', f))]));
            const receipt = {
                ...result,
                sourceCommit: head,
                sourceDirty: dirty || !!git(root, 'status', '--porcelain'),
                upstreamPins: manifest.upstreams,
                fixtureSha256,
                stagedSupportSha256: hashes
            };
            if (process.env.HALLUMINA_EVIDENCE_DIR) {
                const dir = externalPath(process.env.HALLUMINA_EVIDENCE_DIR);
                fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
                fs.writeFileSync(path.join(dir, scenario + '.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
            }
            console.log(JSON.stringify(result));
        } finally {
            release();
        }
    });
