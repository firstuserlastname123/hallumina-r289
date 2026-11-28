import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID, randomBytes, randomInt, createHash, createCipheriv, createDecipheriv } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { root } from '../../scripts/verify-upstreams.mjs';
import { loadCatalog, distribution, toSafeName } from './catalog.mjs';

export const digest = data => createHash('sha256').update(data).digest('hex');
const now = () => new Date().toISOString();
const fingerprint = row => digest(JSON.stringify([row.id, row.username, row.password]));
export const statePath = info => path.join(info.runtime, 'playerbots');

function noLinks(file) {
    const stat = fs.lstatSync(file);
    assert(!stat.isSymbolicLink(), `Refusing playerbot state symlink: ${file}`);
    if (stat.isDirectory()) for (const name of fs.readdirSync(file)) noLinks(path.join(file, name));
}
function syncDirectory(directory) {
    const fd = fs.openSync(directory, 'r');
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function privateWrite(file, data) {
    const fd = fs.openSync(file, 'wx', 0o600);
    try { fs.writeFileSync(fd, data); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    syncDirectory(path.dirname(file));
}
function makeDirectory(directory) {
    if (fs.existsSync(directory)) return;
    makeDirectory(path.dirname(directory));
    fs.mkdirSync(directory, { mode: 0o700 });
    syncDirectory(path.dirname(directory));
}
function transaction(db, fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); return result; }
    catch (error) { if (db.isTransaction) db.exec('ROLLBACK'); throw error; }
}

export function openStore(info, { write = false } = {}) {
    const { engine, config } = info;
    assert(config.db.backend === 'sqlite' && config.login.enabled && config.node.production && !config.node.debug && !config.db.verbose && !config.easyStartup, 'Use the normal authenticated production SQLite runtime.');
    assert.equal(config.node.profile, 'main', 'This foundation supports the main profile only.');
    assert(!process.env.HALLUMINA_UPSTREAM_TUTORIAL_FIXTURE, 'Playerbots never use the development tutorial fixture.');
    assert.equal(fs.readFileSync(path.join(info.runtime, '.hallumina-operation.lock'), 'utf8').trim(), String(process.pid), 'Acquire the Hallumina operation lock before opening playerbot state.');
    const accountFile = path.join(engine, 'db.sqlite');
    assert(fs.existsSync(accountFile), 'Initialize the upstream account database first.');
    const state = statePath(info), registry = path.join(state, 'registry.sqlite');
    if (fs.existsSync(state)) {
        noLinks(state);
        assert.equal(fs.statSync(state).mode & 0o077, 0, 'Playerbot directory must be private (0700).');
    }
    const db = new DatabaseSync(accountFile, { readOnly: !write });
    try {
        db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON');
        const columns = db.prepare('PRAGMA table_info(account)').all().map(row => row.name);
        for (const name of ['id', 'username', 'password', 'registration_date', 'staffmodlevel', 'members', 'banned_until']) assert(columns.includes(name), `Missing upstream account column: ${name}`);
        db.prepare('SELECT logged_in, account_id, profile FROM account_login LIMIT 0').all();
        if (write) {
            assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode, 'delete', 'Atomic attached provisioning requires DELETE journals. Review WAL conversion separately while stopped.');
            assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in <> 0').get().n, 0, 'Account service still reports online players; investigate stale/live sessions before provisioning.');
            db.exec('PRAGMA synchronous=FULL');
            makeDirectory(state);
            assert.equal(fs.statSync(state).dev, fs.statSync(engine).dev, 'Registry and native saves must share a filesystem for exclusive publication.');
        }
        let hasRegistry = fs.existsSync(registry);
        if (write || hasRegistry) {
            if (!hasRegistry) privateWrite(registry, '');
            // URI mode=ro also prevents recovery/schema writes by read-only tools.
            const uri = pathToFileURL(registry).href + (write ? '' : '?mode=ro');
            db.prepare('ATTACH DATABASE ? AS bots').run(uri);
            const version = db.prepare('PRAGMA bots.user_version').get().user_version;
            if (write && version === 0) {
                assert.equal(db.prepare("SELECT count(*) AS n FROM bots.sqlite_master WHERE type='table'").get().n, 0, 'Unrecognized registry; refusing to migrate.');
                const schema = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
                transaction(db, () => db.exec(schema.replace(/CREATE TABLE /g, 'CREATE TABLE bots.').replace('PRAGMA user_version', 'PRAGMA bots.user_version')));
            } else assert.equal(version, 1, 'Unsupported playerbot registry schema.');
            if (write) {
                assert.equal(db.prepare('PRAGMA bots.journal_mode').get().journal_mode, 'delete');
                db.exec('PRAGMA bots.synchronous=FULL');
            }
            hasRegistry = true;
        }
        return { ...info, state, db, hasRegistry, write, close: () => db.close() };
    } catch (error) { db.close(); throw error; }
}

export function native(info, operation, items) {
    if (!items.length) return [];
    const env = { ...process.env };
    // Node's test runner propagates its binary child protocol in this variable.
    // Native helpers return ordinary JSON; inheriting it can deadlock large writes.
    delete env.NODE_TEST_CONTEXT;
    const result = spawnSync(process.execPath, ['--import', 'tsx', path.join(root, 'hallumina/playerbots/native.mjs')], {
        cwd: info.engine, input: JSON.stringify({ operation, items }), encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024, timeout: 180_000, env
    });
    const marker = '\nHALLUMINA_NATIVE_RESULT=';
    const offset = result.stdout?.lastIndexOf(marker) ?? -1;
    assert(!result.error && result.status === 0 && offset >= 0, `Native ${operation} failed: ${result.error?.message ?? result.stderr?.slice(-4000) ?? result.status}`);
    const rows = JSON.parse(result.stdout.slice(offset + marker.length).trim());
    assert.equal(rows.length, items.length);
    rows.forEach((row, index) => assert.equal(row.username, items[index].username));
    return rows;
}

function occupied(store) {
    const names = new Set(store.db.prepare('SELECT username FROM account').all().map(row => toSafeName(row.username)));
    if (store.hasRegistry) for (const row of store.db.prepare('SELECT username FROM bots.batch_item').all()) names.add(row.username);
    const walk = directory => {
        if (!fs.existsSync(directory)) return;
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
            const file = path.join(directory, entry.name);
            assert(!entry.isSymbolicLink(), 'Refusing save symlink');
            if (entry.isDirectory()) walk(file);
            else if (/\.sav$/i.test(entry.name)) names.add(toSafeName(entry.name.slice(0, -4)));
        }
    };
    walk(path.join(store.engine, 'data/players'));
    return names;
}

export function preview(store, { count = 25, archetype, seed = randomBytes(16).toString('hex') } = {}) {
    assert(Number.isInteger(count) && count >= 1 && count <= 1000, 'Count must be 1–1000.');
    assert(!archetype || Object.hasOwn(distribution, archetype), 'Unknown archetype');
    assert(typeof seed === 'string' && seed.length >= 1 && seed.length <= 128, 'Seed must be 1–128 characters.');
    const taken = occupied(store);
    const available = loadCatalog().filter(row => (!archetype || row.archetype === archetype) && !taken.has(row.username));
    available.sort((a, b) => digest(seed + ':' + a.username).localeCompare(digest(seed + ':' + b.username)));
    assert(available.length >= count, `Only ${available.length} eligible unused identities remain.`);
    return { seed, count, archetype: archetype ?? null, identities: available.slice(0, count) };
}

function keyFor(store, create = false) {
    const file = path.join(store.state, 'credentials.key');
    if (create && !fs.existsSync(file)) {
        assert.equal(store.db.prepare('SELECT count(*) AS n FROM bots.playerbot').get().n, 0, 'Credential key missing; restore it from the stopped backup.');
        privateWrite(file, randomBytes(32));
    }
    const stat = fs.lstatSync(file);
    assert(stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1 && (stat.mode & 0o077) === 0, 'Credential key must be a private regular file.');
    const key = fs.readFileSync(file);
    assert.equal(key.length, 32, 'Invalid credential key');
    return key;
}
function seal(key, password, identity) {
    const nonce = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, nonce);
    cipher.setAAD(Buffer.from(identity));
    const ciphertext = Buffer.concat([cipher.update(password, 'utf8'), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString('base64');
}
// Internal acceptance/future-runner API. Never send this return value to logs.
export function loginCredential(store, row) {
    const raw = Buffer.from(row.credential_sealed, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', keyFor(store), raw.subarray(0, 12));
    decipher.setAAD(Buffer.from(row.id + ':' + row.username));
    decipher.setAuthTag(raw.subarray(12, 28));
    const password = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
    return { username: row.username, password };
}

const preferences = {
    combat: ['melee', 'ranged', 'magic'], skiller: ['woodcutting', 'mining', 'fishing', 'crafting'],
    merchant: ['market', 'gathering'], adventurer: ['quests', 'exploration'], ordinary: ['quests', 'skills', 'combat'],
    casual: ['exploration', 'fishing'], social: ['social', 'skills'], wilderness: ['exploration', 'combat']
};
function ownedAccount(store, row) {
    const account = store.db.prepare('SELECT * FROM account WHERE id=?').get(row.account_id);
    assert(account && account.username === row.username && fingerprint(account) === row.account_fingerprint, 'Native account identity/hash differs; audit and recover from backup, never adopt an unrelated account.');
    assert.equal(account.staffmodlevel, 0, 'Playerbot account has staff privileges.');
    return account;
}
function saveLocation(store, row) {
    assert.equal(row.save_ref, `data/players/main/${row.username}.sav`, 'Unexpected save reference');
    assert(/^[a-z0-9](?:[a-z0-9_]{0,10}[a-z0-9])?$/.test(row.username));
    return path.join(store.engine, row.save_ref);
}

async function publish(store, row, generated, hooks) {
    ownedAccount(store, row);
    const raw = Buffer.from(generated.save, 'base64');
    assert.equal(digest(raw), row.initial_save_sha256, 'Regenerated native save differs; inspect pins/cache before retrying.');
    const target = saveLocation(store, row), directory = path.dirname(target);
    makeDirectory(directory);
    const stageDir = path.join(store.state, 'staging');
    makeDirectory(stageDir);
    const stage = path.join(stageDir, row.id + '.sav');
    if (fs.existsSync(target)) {
        assert.equal(digest(fs.readFileSync(target)), row.initial_save_sha256, 'Pending save differs; never overwrite it.');
    } else {
        if (fs.existsSync(stage) && digest(fs.readFileSync(stage)) !== row.initial_save_sha256) {
            // A crash can interrupt a private staging write. Preserve those bytes;
            // the pending row and native digest authorize regenerating only its stage.
            const quarantine = path.join(store.state, 'quarantine');
            makeDirectory(quarantine);
            fs.renameSync(stage, path.join(quarantine, row.id + '-' + randomUUID() + '.sav'));
            syncDirectory(quarantine); syncDirectory(stageDir);
        }
        if (!fs.existsSync(stage)) privateWrite(stage, raw);
        await hooks.afterStage?.(row);
        fs.linkSync(stage, target); // exclusive publication: EEXIST can never replace a human save
        syncDirectory(directory);
    }
    await hooks.afterPublish?.(row);
    transaction(store.db, () => store.db.prepare("UPDATE bots.playerbot SET provisioning_state='ready', last_error=NULL WHERE id=?").run(row.id));
    if (fs.existsSync(stage)) { fs.unlinkSync(stage); syncDirectory(stageDir); }
}

export async function provision(store, { batch, count, archetype, seed, resume = false, hooks = {}, progress = () => {} }) {
    assert(store.write && store.hasRegistry, 'Provisioning requires the stopped operation lock and a writable store.');
    assert(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(batch), 'Supply a stable --batch ID (1–64 letters/digits, underscore or hyphen).');
    const key = keyFor(store, true);
    let savedBatch = store.db.prepare('SELECT * FROM bots.batch WHERE id=?').get(batch);
    if (savedBatch) {
        if (count !== undefined) assert.equal(count, savedBatch.requested_count, 'Existing batch has a different count.');
        if (archetype !== undefined) assert.equal(archetype, savedBatch.archetype, 'Existing batch has a different archetype.');
        if (seed !== undefined) assert.equal(seed, savedBatch.seed, 'Existing batch has a different seed.');
    } else {
        assert(!resume, 'Unknown batch; use create with an explicit count.');
        assert(count !== undefined, 'Supply --count for a new batch.');
        const plan = preview(store, { count, archetype, seed });
        transaction(store.db, () => {
            store.db.prepare('INSERT INTO bots.batch VALUES (?,?,?,?,?)').run(batch, count, plan.seed, archetype ?? null, now());
            const insert = store.db.prepare('INSERT INTO bots.batch_item (batch_id,username,ordinal) VALUES (?,?,?)');
            plan.identities.forEach((entry, i) => insert.run(batch, entry.username, i));
        });
        savedBatch = store.db.prepare('SELECT * FROM bots.batch WHERE id=?').get(batch);
    }
    const items = store.db.prepare('SELECT * FROM bots.batch_item WHERE batch_id=? ORDER BY ordinal').all(batch);
    await hooks.afterPlan?.(items);
    const identities = new Map(loadCatalog().map(entry => [entry.username, entry]));
    const rows = new Map(store.db.prepare('SELECT * FROM bots.playerbot WHERE batch_id=?').all(batch).map(row => [row.username, row]));
    const todo = items.filter(item => item.outcome !== 'skipped' && rows.get(item.username)?.provisioning_state !== 'ready');
    const generated = new Map(native(store, 'generate', todo.map(item => ({ username: item.username, appearance: rows.has(item.username) ? JSON.parse(rows.get(item.username).appearance_json) : undefined }))).map(row => [row.username, row]));
    const { hashSync } = await import(pathToFileURL(path.join(root, 'engine/node_modules/bcrypt-ts/dist/node.js')));
    const report = { batch, requested: savedBatch.requested_count, successful: 0, existing: 0, skipped: 0, failed: 0, errors: [] };
    for (const item of items) {
        if (item.outcome === 'skipped') { report.skipped++; continue; }
        let row = rows.get(item.username);
        try {
            if (row?.provisioning_state === 'ready') {
                ownedAccount(store, row);
                assert(fs.existsSync(saveLocation(store, row)), 'Ready character save missing; audit, never reset.');
                const retainedStage = path.join(store.state, 'staging', row.id + '.sav');
                if (fs.existsSync(retainedStage)) {
                    assert.equal(digest(fs.readFileSync(retainedStage)), row.initial_save_sha256, 'Retained stage differs; investigate before removing it.');
                    fs.unlinkSync(retainedStage); syncDirectory(path.dirname(retainedStage));
                }
                report.existing++;
                continue;
            }
            if (!row) {
                const entry = identities.get(item.username);
                assert(entry, 'Reserved identity is absent from the catalog.');
                const id = randomUUID(), data = generated.get(item.username);
                const password = Array.from({ length: 20 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[randomInt(36)]).join('');
                const passwordHash = hashSync(password.toLowerCase(), 10); // pinned ordinary login format/cost
                const timestamp = now();
                const sealed = seal(key, password, id + ':' + item.username);
                // Account + metadata are one attached SQLite transaction. Never upsert an account.
                row = transaction(store.db, () => {
                    const collision = store.db.prepare('SELECT username FROM account').all().some(account => toSafeName(account.username) === item.username);
                    const files = occupied({ ...store, hasRegistry: false });
                    if (collision || files.has(item.username)) {
                        store.db.prepare("UPDATE bots.batch_item SET outcome='skipped', reason='Account or save collision' WHERE username=?").run(item.username);
                        return null;
                    }
                    const inserted = store.db.prepare('INSERT INTO account (username,password,registration_date,staffmodlevel,members) VALUES (?,?,?,0,?)').run(item.username, passwordHash, timestamp, store.config.node.members ? 1 : 0);
                    const account = { id: Number(inserted.lastInsertRowid), username: item.username, password: passwordHash };
                    store.db.prepare(`INSERT INTO bots.playerbot
                        (id,account_id,username,display_name,archetype,appearance_json,home_region,activities_json,personality_id,created_at,provisioning_state,save_ref,initial_save_sha256,account_fingerprint,credential_sealed,batch_id)
                        VALUES (?,?,?,?,?,?,?,?,?,?,'pending',?,?,?,?,?)`).run(
                        id, account.id, entry.username, entry.displayName, entry.archetype, JSON.stringify(data.appearance),
                        ['lumbridge', 'varrock', 'falador', 'draynor', 'al_kharid'][randomInt(5)], JSON.stringify(preferences[entry.archetype]),
                        'classic-' + (randomInt(16) + 1).toString().padStart(2, '0'), timestamp,
                        `data/players/main/${entry.username}.sav`, digest(Buffer.from(data.save, 'base64')), fingerprint(account), sealed, batch);
                    return store.db.prepare('SELECT * FROM bots.playerbot WHERE id=?').get(id);
                });
                if (!row) { report.skipped++; continue; }
            }
            await hooks.afterReservation?.(row);
            await publish(store, row, generated.get(item.username), hooks);
            report.successful++;
        } catch (error) {
            if (row) store.db.prepare('UPDATE bots.playerbot SET last_error=? WHERE id=?').run(error.message, row.id);
            report.failed++;
            report.errors.push({ username: item.username, error: error.message });
        } finally { progress({ processed: report.successful + report.existing + report.skipped + report.failed, total: items.length }); }
    }
    return report;
}

export function list(store, { archetype, status } = {}) {
    assert(!archetype || Object.hasOwn(distribution, archetype), 'Unknown archetype');
    assert(!status || ['enabled', 'disabled', 'pending', 'ready'].includes(status), 'Unknown status');
    if (!store.hasRegistry) return [];
    return store.db.prepare(`SELECT id,account_id,username,display_name,archetype,home_region,activities_json,personality_id,
        created_at,last_activation_at,enabled,automation_state,provisioning_state,save_ref,batch_id,last_error
        FROM bots.playerbot ORDER BY created_at,username`).all().filter(row => (!archetype || row.archetype === archetype) &&
        (!status || (['enabled', 'disabled'].includes(status) ? row.enabled === Number(status === 'enabled') : row.provisioning_state === status)));
}

export function disable(store, id) {
    assert(store.write && typeof id === 'string');
    assert.equal(store.db.prepare('UPDATE bots.playerbot SET enabled=0 WHERE id=?').run(id).changes, 1, 'Unknown playerbot ID');
    return { id, enabled: false, automation_state: 'dormant' };
}

export function audit(store) {
    const issues = [], checks = [];
    const checkDb = schema => {
        const integrity = store.db.prepare(`PRAGMA ${schema}.integrity_check`).all();
        if (!integrity.every(row => row.integrity_check === 'ok')) issues.push({ type: 'database_integrity', schema });
        if (store.db.prepare(`PRAGMA ${schema}.foreign_key_check`).all().length) issues.push({ type: 'database_foreign_keys', schema });
    };
    checkDb('main');
    const accounts = store.db.prepare('SELECT * FROM account').all();
    if (!store.hasRegistry) return { ok: issues.length === 0, accounts: accounts.length, playerbots: 0, unregisteredAccounts: accounts.length, issues };
    checkDb('bots');
    const rows = store.db.prepare('SELECT * FROM bots.playerbot').all();
    const names = new Set();
    const catalog = new Map(loadCatalog().map(entry => [entry.username, entry]));
    for (const row of rows) {
        try {
            ownedAccount(store, row);
            assert.equal(toSafeName(row.username), row.username, 'Noncanonical username');
            const identity = catalog.get(row.username);
            assert(identity && identity.archetype === row.archetype && identity.displayName === row.display_name, 'Catalog identity metadata differs');
            assert.equal(accounts.filter(account => toSafeName(account.username) === row.username).length, 1, 'Native canonical account collision');
            assert.equal(row.automation_state, 'dormant', 'Unexpected automation state');
            assert.equal(store.db.prepare('SELECT batch_id FROM bots.batch_item WHERE username=?').get(row.username)?.batch_id, row.batch_id, 'Batch reservation metadata differs');
            assert(!names.has(row.username), 'Duplicate canonical identity');
            names.add(row.username);
            loginCredential(store, row); // authenticate encrypted credential, never print it
            const file = saveLocation(store, row);
            if (row.provisioning_state !== 'ready') issues.push({ type: 'pending_provisioning', username: row.username, batch: row.batch_id });
            if (!fs.existsSync(file)) issues.push({ type: 'missing_save', username: row.username });
            else checks.push({ username: row.username, file });
        } catch (error) { issues.push({ type: 'account_or_metadata', username: row.username, error: error.message }); }
    }
    for (const result of native(store, 'inspect', checks)) if (!result.valid) issues.push({ type: 'invalid_native_save', username: result.username, error: result.error });
    const staging = path.join(store.state, 'staging');
    if (fs.existsSync(staging)) for (const file of fs.readdirSync(staging)) {
        const row = rows.find(row => file === row.id + '.sav');
        issues.push({ type: row ? 'retained_staging' : 'orphan_staging', file, batch: row?.batch_id });
    }
    const reservations = store.db.prepare("SELECT * FROM bots.batch_item WHERE outcome='selected'").all();
    for (const item of reservations) if (!rows.some(row => row.username === item.username)) issues.push({ type: 'unfinished_reservation', username: item.username, batch: item.batch_id });
    return { ok: issues.length === 0, accounts: accounts.length, playerbots: rows.length,
        ready: rows.filter(row => row.provisioning_state === 'ready').length, nativeSavesChecked: checks.length,
        unregisteredAccounts: accounts.filter(account => !rows.some(row => row.account_id === account.id)).length,
        quarantinedFiles: fs.existsSync(path.join(store.state, 'quarantine')) ? fs.readdirSync(path.join(store.state, 'quarantine')).length : 0, issues };
}
