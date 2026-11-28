// Only invoked by playerbot-acceptance.mjs on its fresh private runtime.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { root } from './verify-upstreams.mjs';
import { runtimeInfo, lock, assertStopped } from './runtime-lib.mjs';
import { loadCatalog, toSafeName } from '../hallumina/playerbots/catalog.mjs';
import { openStore, preview, provision, list, audit, disable, digest, loginCredential, native } from '../hallumina/playerbots/store.mjs';

test('disposable native SQLite provisioning and crash recovery', { timeout: 180_000 }, async t => {
    const info = runtimeInfo();
    assert.equal(JSON.parse(fs.readFileSync(path.join(info.runtime, 'playerbot-acceptance-marker.json'))).purpose, 'fresh-playerbot-acceptance');
    const release = lock(info.runtime);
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
    } finally { store?.close(); release(); }
});

function distributionFromCatalog() { return Object.fromEntries(loadCatalog().map(row => [row.archetype, true])); }
