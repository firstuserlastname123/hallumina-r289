// Only invoked by playerbot-acceptance.mjs on its fresh private runtime.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { root } from './verify-upstreams.mjs';
import { runtimeInfo, lock, assertStopped } from './runtime-lib.mjs';
import { loadCatalog, toSafeName } from '../hallumina/playerbots/catalog.mjs';
import { spawnBounds, tiers, loadout } from '../hallumina/playerbots/profiles.mjs';
import { openStore, preview, provision, list, audit, disable, enable, digest, loginCredential, native } from '../hallumina/playerbots/store.mjs';

test('disposable native SQLite provisioning and crash recovery', { timeout: 300_000 }, async t => {
    const info = runtimeInfo();
    assert.equal(JSON.parse(fs.readFileSync(path.join(info.runtime, 'playerbot-acceptance-marker.json'))).purpose, 'fresh-playerbot-acceptance');
    let release = lock(info.runtime);
    await assertStopped(info.config);
    let store;
    const { hashSync, compareSync } = await import(pathToFileURL(path.join(root, 'engine/node_modules/bcrypt-ts/dist/node.js')));
    const catalog = loadCatalog();
    const accountFile = path.join(info.engine, 'db.sqlite');
    const humanFile = path.join(info.engine, 'data/players/main', catalog[1].username + '.sav');
    let humans;
    const open = write => { store?.close(); store = openStore(info, { write }); return store; };
    try {
        // Abort the entire suite before subtests if someone reruns it on an
        // already-used world. A failed subtest alone would let later tests run.
        const pristine = new DatabaseSync(accountFile, { readOnly: true });
        try { assert.equal(pristine.prepare('SELECT count(*) AS n FROM account').get().n, 0, 'Existing accounts are protected; integration requires a fresh database.'); }
        finally { pristine.close(); }
        assert(!fs.existsSync(path.join(info.runtime, 'playerbots')), 'Existing playerbot registry is protected.');
        assert(!fs.existsSync(path.join(info.engine, 'data/players')), 'Existing character saves are protected.');
        await t.test('canonical human account and orphan save collisions; preview writes nothing', () => {
            const db = new DatabaseSync(accountFile);
            assert.equal(db.prepare('SELECT count(*) AS n FROM account').get().n, 0, 'Existing accounts are protected; tests require a fresh database.');
            db.prepare('INSERT INTO account (username,password) VALUES (?,?)').run(catalog[0].displayName, hashSync('disposable-human', 10));
            humans = db.prepare('SELECT * FROM account').all();
            db.close();
            fs.mkdirSync(path.dirname(humanFile), { recursive: true, mode: 0o700 });
            fs.writeFileSync(humanFile, 'protected disposable save collision fixture', { flag: 'wx', mode: 0o600 });
            const before = digest(fs.readFileSync(accountFile));
            const plan = preview(open(false), { count: 998, seed: 'all-free' });
            assert.equal(plan.identities.length, 998);
            assert(!plan.identities.some(row => [catalog[0].username, catalog[1].username].includes(row.username)));
            assert.equal(digest(fs.readFileSync(accountFile)), before);
            assert(!fs.existsSync(path.join(info.runtime, 'playerbots')));
            assert.deepEqual(preview(store, { count: 25, seed: 'repeat' }), preview(store, { count: 25, seed: 'repeat' }));
        });
        await t.test('single account, ordinary permissions, secure credential, real native state', async () => {
            const report = await provision(open(true), { batch: 'single', count: 1, seed: 'single' });
            assert.equal(report.successful, 1); assert.equal(report.failed, 0);
            const row = store.db.prepare('SELECT * FROM bots.playerbot').get();
            const account = store.db.prepare('SELECT * FROM account WHERE id=?').get(row.account_id);
            assert.equal(account.staffmodlevel, 0);
            const credential = loginCredential(store, row);
            assert(compareSync(credential.password, account.password));
            assert(/^\$2[aby]\$10\$/.test(account.password));
            assert(!fs.readFileSync(path.join(info.runtime, 'playerbots/registry.sqlite')).includes(Buffer.from(credential.password)));
            assert.equal(fs.statSync(path.join(info.runtime, 'playerbots/credentials.key')).mode & 0o077, 0);
            const [save] = native(store, 'inspect', [{ username: row.username, file: path.join(info.engine, row.save_ref) }]);
            assert(save.valid); assert.equal(save.tutorial, 1000);
            assert.deepEqual(save.location, { x: 3222, z: 3222, level: 0 });
            assert.equal(save.levels[3], 10); assert.equal(save.xpTenths[3], 11540);
            assert(save.levels.every((level, id) => level === (id === 3 ? 10 : 1)));
            assert.equal(save.inventories.inv.filter(Boolean).length, 18);
            assert.equal(save.inventories.bank.filter(Boolean).length, 1);
            assert.equal(save.inventories.bank.find(Boolean).count, 25);
            assert.equal(save.inventories.worn.filter(Boolean).length, 0);
        });
        await t.test('batch provisioning and stable batch retries', async () => {
            const report = await provision(store, { batch: 'twenty', count: 20, seed: 'twenty' });
            assert.equal(report.successful, 20); assert.equal(report.failed, 0);
            const before = digest(fs.readFileSync(accountFile));
            const retry = await provision(store, { batch: 'twenty', count: 20, seed: 'twenty' });
            assert.equal(retry.existing, 20); assert.equal(retry.successful, 0);
            assert.equal(digest(fs.readFileSync(accountFile)), before);
            await assert.rejects(provision(store, { batch: 'twenty', count: 21 }), /different count/);
        });
        for (const hook of ['afterReservation', 'afterStage', 'afterPublish']) {
            await t.test(`interruption ${hook}, reopen both databases, resume without replacement`, async () => {
                const report = await provision(store, { batch: hook, count: 1, hooks: { [hook]: row => {
                    if (hook === 'afterStage') fs.writeFileSync(path.join(store.state, 'staging', row.id + '.sav'), 'partial staging write');
                    throw new Error('Injected interruption');
                } } });
                assert.equal(report.failed, 1);
                const row = store.db.prepare('SELECT * FROM bots.playerbot WHERE batch_id=?').get(hook);
                assert.equal(row.provisioning_state, 'pending');
                const id = row.account_id;
                assert(!audit(store).ok);
                if (hook === 'afterReservation') {
                    const target = path.join(info.engine, row.save_ref);
                    fs.writeFileSync(target, 'foreign publication collision fixture', { flag: 'wx', mode: 0o600 });
                    const blocked = await provision(open(true), { batch: hook, resume: true });
                    assert.equal(blocked.failed, 1);
                    assert.equal(fs.readFileSync(target, 'utf8'), 'foreign publication collision fixture');
                    // Preserve this synthetic collision fixture; only then retry.
                    fs.renameSync(target, path.join(info.runtime, 'preserved-publication-collision.sav'));
                }
                if (hook === 'afterStage') {
                    const directory = path.dirname(path.join(info.engine, row.save_ref));
                    const outside = fs.mkdtempSync(info.runtime + '-publication-outside-');
                    fs.writeFileSync(path.join(outside, 'human.sav'), 'outside save stays intact', { mode: 0o600 });
                    const blocked = await provision(store, { batch: hook, resume: true, hooks: { afterStage: () => {
                        fs.renameSync(directory, directory + '-held');
                        fs.symlinkSync(outside, directory);
                    } } });
                    try {
                        assert.equal(blocked.failed, 1);
                        assert.deepEqual(fs.readdirSync(outside), ['human.sav']);
                        assert.equal(fs.readFileSync(path.join(outside, 'human.sav'), 'utf8'), 'outside save stays intact');
                    } finally { fs.unlinkSync(directory); fs.renameSync(directory + '-held', directory); }
                }
                const result = await provision(open(true), { batch: hook, resume: true });
                assert.equal(result.successful, 1); assert.equal(result.failed, 0);
                assert.equal(store.db.prepare('SELECT account_id FROM bots.playerbot WHERE batch_id=?').get(hook).account_id, id);
                if (hook === 'afterStage') assert.equal(fs.readdirSync(path.join(store.state, 'quarantine')).length, 1);
            });
        }
        await t.test('ready retry removes a retained owned stage and preserves its save bytes', async () => {
            const row = store.db.prepare("SELECT * FROM bots.playerbot WHERE batch_id='single'").get();
            const file = path.join(info.engine, row.save_ref), before = digest(fs.readFileSync(file));
            fs.copyFileSync(file, path.join(store.state, 'staging', row.id + '.sav'), fs.constants.COPYFILE_EXCL);
            assert(!audit(store).ok);
            const report = await provision(store, { batch: 'single', resume: true });
            assert.equal(report.existing, 1); assert.equal(report.failed, 0);
            assert.equal(digest(fs.readFileSync(file)), before);
            assert(!fs.existsSync(path.join(store.state, 'staging', row.id + '.sav')));
        });
        await t.test('transaction rollback cannot leave an orphan native account', async () => {
            store.db.exec("CREATE TEMP TRIGGER reject_bot BEFORE INSERT ON bots.playerbot BEGIN SELECT RAISE(ABORT, 'Injected metadata failure'); END");
            const before = store.db.prepare('SELECT * FROM account').all();
            const report = await provision(store, { batch: 'rollback', count: 1 });
            assert.equal(report.failed, 1);
            assert.deepEqual(store.db.prepare('SELECT * FROM account').all(), before);
            store.db.exec('DROP TRIGGER reject_bot');
            const retry = await provision(store, { batch: 'rollback', resume: true });
            assert.equal(retry.successful, 1); assert.equal(retry.failed, 0);
        });
        await t.test('late human collision is skipped, preserved and never adopted', async () => {
            const report = await provision(store, { batch: 'late-collision', count: 1, hooks: { afterPlan: items => {
                store.db.prepare('INSERT INTO account (username,password) VALUES (?,?)').run(items[0].username, hashSync('late-human', 10));
                humans = store.db.prepare('SELECT * FROM account WHERE id NOT IN (SELECT account_id FROM bots.playerbot)').all();
            } } });
            assert.equal(report.skipped, 1); assert.equal(report.successful, 0); assert.equal(report.failed, 0);
        });
        await t.test('list filters, explicit disable, dormant state, no destructive command', () => {
            assert.equal(list(store).length, 25);
            for (const archetype of Object.keys(distributionFromCatalog())) assert(list(store, { archetype }).every(row => row.archetype === archetype));
            const row = list(store)[0];
            assert.equal(disable(store, row.id).enabled, false);
            assert.equal(list(store, { status: 'disabled' }).length, 1);
            assert(list(store).every(row => row.automation_state === 'dormant' && row.last_activation_at === null));
            assert(list(store).every(row => !('credential_sealed' in row)));
        });
        await t.test('stale runtime info cannot follow save/state directory symlinks before provisioning', async () => {
            const protectedFiles = [accountFile, path.join(store.state, 'registry.sqlite'), humanFile];
            const before = protectedFiles.map(file => digest(fs.readFileSync(file)));
            const outside = fs.mkdtempSync(info.runtime + '-directory-outside-');
            fs.writeFileSync(path.join(outside, 'human.sav'), 'outside human fixture', { mode: 0o600 });
            store.close(); store = null;
            for (const relative of ['engine', 'engine/data', 'engine/data/players', 'engine/data/players/main', 'playerbots', 'playerbots/staging']) {
                const directory = path.join(info.runtime, relative);
                fs.renameSync(directory, directory + '-held'); fs.symlinkSync(outside, directory);
                try {
                    await assert.rejects(async () => {
                        const suspect = openStore(info, { write: true });
                        try { await provision(suspect, { batch: 'twenty', resume: true }); }
                        finally { suspect.close(); }
                    }, /symlink|replaced|Unsafe/);
                    assert.deepEqual(fs.readdirSync(outside), ['human.sav']);
                    assert.equal(fs.readFileSync(path.join(outside, 'human.sav'), 'utf8'), 'outside human fixture');
                } finally { fs.unlinkSync(directory); fs.renameSync(directory + '-held', directory); }
                assert.deepEqual(protectedFiles.map(file => digest(fs.readFileSync(file))), before);
            }
            open(true);
        });
        await t.test('ready resume and enable accept native progression, reject corruption, and preserve all saves', async () => {
            // Use a later identity so the browser acceptance pair still starts at
            // the original Lumbridge position. Only this disposable bot is edited.
            const row = store.db.prepare("SELECT * FROM bots.playerbot WHERE batch_id='twenty' ORDER BY account_id DESC LIMIT 1").get();
            const file = path.join(info.engine, row.save_ref);
            const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
            const result = spawnSync(process.execPath, ['--import', 'tsx', path.join(root, 'scripts/fixtures/playerbot-progress.mjs')], {
                cwd: info.engine, env, encoding: 'utf8', timeout: 30_000,
                input: JSON.stringify({ username: row.username, save: fs.readFileSync(file).toString('base64') })
            });
            assert.equal(result.status, 0, result.stderr);
            const fixtures = JSON.parse(result.stdout.slice(result.stdout.lastIndexOf('\nHALLUMINA_FIXTURE=') + '\nHALLUMINA_FIXTURE='.length));
            const progressed = Buffer.from(fixtures.progressed, 'base64');
            assert.notEqual(digest(progressed), row.initial_save_sha256);
            fs.writeFileSync(file, progressed); // simulate a normal native save after progress
            const [state] = native(store, 'inspect', [{ username: row.username, file }]);
            assert(state.valid); assert.equal(state.xpTenths[8], 2000); assert.equal(state.levels[8], 3);
            assert.deepEqual(state.location, { x: 3223, z: 3222, level: 0 });
            assert.equal(state.permanentVars.cookquest, 1);
            assert.equal(state.inventories.bank.find(Boolean).count, 37);
            assert.equal(state.inventories.worn[3].id, 1351);
            const healthy = await provision(store, { batch: 'twenty', resume: true });
            assert.equal(healthy.existing, 20); assert.equal(healthy.failed, 0);
            assert.equal(digest(fs.readFileSync(file)), digest(progressed));
            disable(store, row.id);
            const before = store.db.prepare('SELECT * FROM bots.playerbot WHERE id=?').get(row.id);
            const accountBefore = store.db.prepare('SELECT * FROM account WHERE id=?').get(row.account_id);
            assert.equal(enable(store, row.id).enabled, true);
            assert.deepEqual({ ...store.db.prepare('SELECT * FROM bots.playerbot WHERE id=?').get(row.id) }, { ...before, enabled: 1 });
            assert.equal(enable(store, row.id).automation_state, 'dormant'); // repeated enable is harmless
            assert.deepEqual(store.db.prepare('SELECT * FROM account WHERE id=?').get(row.account_id), accountBefore);
            assert.equal(digest(fs.readFileSync(file)), digest(progressed));
            assert.throws(() => enable(store, 'ffffffff-ffff-ffff-ffff-ffffffffffff'), /Unknown playerbot ID/);
            assert.throws(() => enable(store, 'invalid-id'), /Unknown playerbot ID/);
            for (const kind of ['corrupt', 'structural']) {
                disable(store, row.id);
                const damaged = Buffer.from(fixtures[kind], 'base64'); fs.writeFileSync(file, damaged);
                const disabled = store.db.prepare('SELECT * FROM bots.playerbot WHERE id=?').get(row.id);
                assert.throws(() => enable(store, row.id), /checksum|payload|structurally invalid/);
                assert.deepEqual(store.db.prepare('SELECT * FROM bots.playerbot WHERE id=?').get(row.id), disabled);
                const report = await provision(store, { batch: 'twenty', resume: true });
                assert.equal(report.failed, 1); assert.equal(report.existing, 19);
                assert.equal(digest(fs.readFileSync(file)), digest(damaged));
                fs.writeFileSync(file, progressed); // restore only this owned test fixture
            }
            for (const [column, value, expected] of [['banned_until', '2999-01-01T00:00:00Z', /Banned/], ['staffmodlevel', 2, /staff privileges/]]) {
                store.db.prepare(`UPDATE account SET ${column}=? WHERE id=?`).run(value, row.account_id);
                try { assert.throws(() => enable(store, row.id), expected); }
                finally { store.db.prepare(`UPDATE account SET ${column}=? WHERE id=?`).run(accountBefore[column], row.account_id); }
                assert.equal(store.db.prepare('SELECT enabled FROM bots.playerbot WHERE id=?').get(row.id).enabled, 0);
            }
            enable(store, row.id);
            assert.equal(digest(fs.readFileSync(file)), digest(progressed));
        });
        await t.test('enable CLI validates IDs and saves, repeats safely, and respects the operation lock', () => {
            const row = store.db.prepare("SELECT * FROM bots.playerbot WHERE batch_id='single'").get();
            const file = path.join(info.engine, row.save_ref), original = fs.readFileSync(file);
            const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
            const invoke = args => spawnSync(process.execPath, [path.join(root, 'scripts/playerbots.mjs'), 'enable', ...args], { cwd: root, env, encoding: 'utf8', timeout: 45_000 });
            const locked = invoke(['--id', row.id]);
            assert.equal(locked.status, 1); assert(locked.stderr.includes('Runtime is locked'));
            const command = args => {
                store.close(); store = null; release();
                try { return invoke(args); }
                finally { release = lock(info.runtime); open(true); }
            };
            disable(store, row.id);
            for (let retry = 0; retry < 2; retry++) {
                const result = command(['--id', row.id]);
                assert.equal(result.status, 0, result.stderr);
                assert.deepEqual(JSON.parse(result.stdout), { id: row.id, enabled: true, automation_state: 'dormant' });
            }
            assert.equal(command(['--id', 'invalid']).status, 1);
            assert.equal(command(['--id', 'ffffffff-ffff-ffff-ffff-ffffffffffff']).status, 1);
            disable(store, row.id);
            const corrupt = Buffer.from(original); corrupt[10] ^= 1; fs.writeFileSync(file, corrupt);
            try {
                const result = command(['--id', row.id]);
                assert.equal(result.status, 1); assert(result.stderr.includes('checksum'));
                assert.equal(store.db.prepare('SELECT enabled FROM bots.playerbot WHERE id=?').get(row.id).enabled, 0);
                assert.equal(digest(fs.readFileSync(file)), digest(corrupt));
            } finally { fs.writeFileSync(file, original); }
        });
        await t.test('stale online accounts and playerbot state aliases refuse mutations', () => {
            const id = list(store)[0].account_id;
            store.db.prepare('INSERT INTO account_login (account_id,profile,logged_in) VALUES (?,\'main\',10)').run(id);
            store.close(); store = null;
            assert.throws(() => openStore(info, { write: true }), /online players/);
            const db = new DatabaseSync(accountFile);
            db.prepare('DELETE FROM account_login WHERE account_id=? AND profile=\'main\'').run(id); // disposable login-state fixture only
            db.close();
            const alias = path.join(info.runtime, 'playerbots/unsafe-alias');
            fs.symlinkSync(humanFile, alias);
            assert.throws(() => openStore(info, { write: true }), /symlink/);
            fs.unlinkSync(alias);
            open(true);
        });
        await t.test('read-only audit verifies every native save; corruption and missing-account diagnostics', () => {
            const files = [accountFile, path.join(info.runtime, 'playerbots/registry.sqlite'), ...list(store).map(row => path.join(info.engine, row.save_ref)), humanFile];
            const before = files.map(file => digest(fs.readFileSync(file)));
            const result = audit(open(false));
            assert(result.ok, JSON.stringify(result)); assert.equal(result.nativeSavesChecked, 25);
            assert.deepEqual(files.map(file => digest(fs.readFileSync(file))), before);
            assert.throws(() => store.db.prepare('UPDATE bots.playerbot SET enabled=1').run(), /readonly/);
            open(true).db.exec('BEGIN');
            store.db.prepare('UPDATE bots.playerbot SET account_id=999999 WHERE id=?').run(list(store)[0].id);
            assert(audit(store).issues.some(row => row.type === 'account_or_metadata'));
            store.db.exec('ROLLBACK');
            const row = list(store)[0], file = path.join(info.engine, row.save_ref), raw = fs.readFileSync(file);
            const corrupt = path.join(info.runtime, 'corrupt-fixture.sav');
            fs.writeFileSync(corrupt, Buffer.from(raw.map((byte, id) => id === 10 ? byte ^ 1 : byte)), { flag: 'wx', mode: 0o600 });
            assert.equal(native(store, 'inspect', [{ username: row.username, file: corrupt }])[0].valid, false);
            assert.deepEqual(store.db.prepare('SELECT * FROM account WHERE id NOT IN (SELECT account_id FROM bots.playerbot)').all(), humans);
            assert.equal(fs.readFileSync(humanFile, 'utf8'), 'protected disposable save collision fixture');
            assert(!list(store).some(row => toSafeName(humans[0].username) === row.username));
        });
        await t.test('diverse native saves cover all regions and tiers and resume without rewriting', async () => {
            const regions = Object.keys(spawnBounds);
            const diverse = { regionCaps: Object.fromEntries(regions.map(region => [region, 1])) };
            const config = { batch: 'diverse', count: regions.length, seed: 'integration-diverse', diverse };
            const generated = await provision(open(true), config);
            assert.equal(generated.successful, regions.length);
            const rows = store.db.prepare(`SELECT bot.*, item.ordinal FROM bots.playerbot bot
                JOIN bots.batch_item item USING(username) WHERE bot.batch_id='diverse' ORDER BY item.ordinal`).all();
            const published = rows.map(row => ({ username: row.username, file: path.join(info.engine, row.save_ref) }));
            const planned = JSON.parse(store.db.prepare("SELECT profiles_json FROM bots.profile_batch WHERE batch_id='diverse'").get().profiles_json);
            const coverage = regions.flatMap((region, offset) => tiers.map((_, tier) => ({
                region, tier, seed: `coverage-${offset}-${tier}`, archetype: ['warrior', 'ranger', 'mage', 'gatherer', 'hybrid'][(offset + tier) % 5]
            })));
            const requests = coverage.map((profile, index) => ({ username: 'testbot' + index, profile }));
            const samples = native(store, 'generate', requests);
            assert.deepEqual(native(store, 'generate', requests), samples);
            const states = native(store, 'inspect', samples);
            const ids = new Map(fs.readFileSync(path.join(root, 'content/pack/obj.pack'), 'utf8').trim().split(/\r?\n/).map(line => {
                const [id, name] = line.split('=');
                return [name, Number(id)];
            }));
            const xp = [0, 0];
            let points = 0;
            for (let level = 1; level < 99; level++) {
                points += Math.floor(level + 300 * 2 ** (level / 7));
                xp.push(Math.floor(points / 4) * 10);
            }
            function verify(state, profile) {
                assert(state.valid, state.error);
                assert.equal(state.tutorial, 1000);
                const [minimum, maximum] = tiers[profile.tier];
                assert(state.combatLevel >= minimum && state.combatLevel <= maximum);
                state.levels.forEach((level, stat) => assert.equal(state.xpTenths[stat], xp[level]));
                const [minX, maxX, minZ, maxZ] = spawnBounds[profile.region];
                const { x, z, level } = state.location;
                assert(level === 0 && x >= minX && x <= maxX && z >= minZ && z <= maxZ);
                const { equipment, supplies } = loadout(profile.archetype, state.levels);
                assert.deepEqual(state.inventories.worn.filter(Boolean).map(({ id, count }) => [id, count]), equipment.map(([item, count]) => [ids.get(item), count]));
                for (const [item, count] of supplies) {
                    assert.equal(state.inventories.inv.filter(entry => entry?.id === ids.get(item)).reduce((total, entry) => total + entry.count, 0), count);
                }
            }
            states.forEach((state, index) => verify(state, coverage[index]));
            native(store, 'inspect', published).forEach((state, index) => verify(state, planned[index]));
            const before = published.map(({ file }) => digest(fs.readFileSync(file)));
            const retry = await provision(open(true), { batch: 'diverse', resume: true });
            assert.equal(retry.existing, rows.length);
            assert.deepEqual(published.map(({ file }) => digest(fs.readFileSync(file))), before);
            await assert.rejects(provision(store, { ...config, diverse: {} }), /different profile configuration/);
            assert(audit(open(false)).ok);
        });
    } finally { store?.close(); release(); }
});

function distributionFromCatalog() { return Object.fromEntries(loadCatalog().map(row => [row.archetype, true])); }
