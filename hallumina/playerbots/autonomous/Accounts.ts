import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash, createDecipheriv } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import Environment from '#/util/Environment.js';
import { RuntimePaths } from './paths.mjs';
import { populationEnabled } from './Population.js';

export const pilotEnabled = () => process.env.HALLUMINA_PLAYERBOT_PILOT === '1' || populationEnabled();
export const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export type RosterIdentity = { id: string; username: string; archetype?: string; preferences?: string[] };
export type Identity = { id: string; username: string; account_id: number; account_fingerprint: string; credential_sealed: string; save_ref: string };

export function requirePilot() {
    assert(pilotEnabled(), 'pilot_disabled');
    assert(Environment.login.enabled && Environment.node.production && !Environment.node.debug && Environment.db.backend === 'sqlite' && !Environment.db.verbose && Environment.node.profile === 'main' && Environment.login.host === '127.0.0.1', 'unsupported_pilot_configuration');
    // gameplay-entry suppresses the login worker's management listener by setting
    // its in-memory easyStartup. The authoritative runtime must still disable it.
    assert.equal(JSON.parse(fs.readFileSync('data/config/world.json', 'utf8')).easyStartup, false, 'easy_startup_forbidden');
    assert(!process.env.HALLUMINA_UPSTREAM_TUTORIAL_FIXTURE, 'tutorial_fixture_forbidden');
}

// Separate read-only runtime API. Provisioning's stopped-world lock is never bypassed.
export function registeredBot(id: string, credential = false): Identity & { password?: string } {
    requirePilot(); assert(uuid(id), 'invalid_identity');
    const runtime = path.dirname(process.cwd());
    const paths = new RuntimePaths(runtime);
    let registry: DatabaseSync | undefined, accounts: DatabaseSync | undefined;
    try {
        const state = path.join(runtime, 'playerbots');
        assert.equal(paths.stat(state)!.mode & 0o077, 0, 'registry_directory_not_private');
        const registryFile = path.join(state, 'registry.sqlite'), accountFile = path.join(process.cwd(), 'db.sqlite');
        paths.pinDatabase(registryFile); paths.pinDatabase(accountFile);
        registry = new DatabaseSync(paths.entry(registryFile), { readOnly: true });
        accounts = new DatabaseSync(paths.entry(accountFile), { readOnly: true });
        registry.exec('PRAGMA busy_timeout=5000'); accounts.exec('PRAGMA busy_timeout=5000');
        assert.equal(registry.prepare('PRAGMA user_version').get()!.user_version, 1, 'registry_version');
        const row = registry.prepare('SELECT * FROM playerbot WHERE id=?').get(id) as (Identity & { enabled: number; provisioning_state: string }) | undefined;
        assert(row && row.enabled === 1 && row.provisioning_state === 'ready', 'ineligible_identity');
        assert(/^[a-z0-9](?:[a-z0-9_]{0,10}[a-z0-9])?$/.test(row.username), 'invalid_username');
        assert.equal(row.save_ref, `data/players/main/${row.username}.sav`, 'invalid_save_reference');
        const account = accounts.prepare('SELECT * FROM account WHERE id=?').get(row.account_id);
        assert(account && account.username === row.username, 'account_missing_or_replaced');
        assert.equal(createHash('sha256').update(JSON.stringify([account.id, account.username, account.password])).digest('hex'), row.account_fingerprint, 'account_fingerprint_changed');
        assert.equal(account.staffmodlevel, 0, 'privileged_account');
        assert(!account.banned_until || new Date(String(account.banned_until)).getTime() <= Date.now(), 'banned_account');
        const save = paths.stat(path.join(process.cwd(), row.save_ref));
        assert(save?.isFile() && save.nlink === 1, 'existing_native_save_required');
        const result: Identity & { password?: string } = { ...row };
        if (credential) {
            const keyFile = path.join(state, 'credentials.key'), stat = paths.stat(keyFile);
            assert(stat?.isFile() && stat.nlink === 1 && (stat.mode & 0o077) === 0, 'credential_key_not_private');
            const key = paths.read(keyFile); assert.equal(key.length, 32, 'credential_key_length');
            const raw = Buffer.from(row.credential_sealed, 'base64');
            const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
            decipher.setAAD(Buffer.from(row.id + ':' + row.username)); decipher.setAuthTag(raw.subarray(12, 28));
            result.password = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
        }
        paths.validate();
        return result;
    } finally { registry?.close(); accounts?.close(); paths.close(); }
}

export function readNativeSave(username: string): Buffer {
    assert(/^[a-z0-9_]{1,12}$/.test(username));
    const paths = new RuntimePaths(path.dirname(process.cwd()));
    try { return paths.read(path.join(process.cwd(), `data/players/main/${username}.sav`)); }
    finally { paths.close(); }
}

// The pinned Kysely adapter suppresses SQL exceptions. This connection is used
// only inside the authoritative login-service handler, so transaction failures
// throw instead of becoming apparent successful zero-row transaction commands.
export function ownershipDatabase(readOnly = false) {
    requirePilot();
    const paths = new RuntimePaths(path.dirname(process.cwd()));
    let database: DatabaseSync | undefined;
    try {
        const file = path.join(process.cwd(), 'db.sqlite'); paths.pinDatabase(file);
        database = new DatabaseSync(paths.entry(file), { readOnly });
        database.exec('PRAGMA busy_timeout=500');
        return { database, validate: () => paths.validate(), close: () => { try { database!.close(); } finally { paths.close(); } } };
    } catch (error) { database?.close(); paths.close(); throw error; }
}

// Only called inside the native login service after native-format validation.
export function durableSave(username: string, raw: Buffer, token: string) {
    assert(/^[a-z0-9_]{1,12}$/.test(username) && uuid(token));
    const paths = new RuntimePaths(path.dirname(process.cwd()));
    const file = path.join(process.cwd(), `data/players/main/${username}.sav`);
    const temporary = `${file}.${token}.pending`;
    try {
        const stat = paths.stat(file); assert(stat?.isFile() && stat.nlink === 1, 'save_replaced_or_missing');
        // A failed write is retained for diagnosis; a retry may replace only this token's stage.
        if (paths.stat(temporary)) paths.unlink(temporary);
        paths.writeNew(temporary, raw);
        paths.validate();
        fs.renameSync(paths.entry(temporary), paths.entry(file));
        fs.fsyncSync(paths.directory(path.dirname(file)).fd);
    } finally { paths.close(); }
}

// No credentials or native save decoding in the world tick. Full identity and
// ownership validation still runs separately for each authentication request.
export function populationInventory() {
    requirePilot();
    const paths = new RuntimePaths(path.dirname(process.cwd()));
    let registry: DatabaseSync | undefined, accounts: DatabaseSync | undefined;
    try {
        const file = path.join(path.dirname(process.cwd()), 'playerbots/registry.sqlite');
        const accountFile = path.join(process.cwd(), 'db.sqlite');
        paths.pinDatabase(file); paths.pinDatabase(accountFile);
        registry = new DatabaseSync(paths.entry(file), { readOnly: true });
        accounts = new DatabaseSync(paths.entry(accountFile), { readOnly: true });
        registry.exec('PRAGMA busy_timeout=500'); accounts.exec('PRAGMA busy_timeout=500');
        assert.equal(registry.prepare('PRAGMA user_version').get()!.user_version, 1, 'registry_version');
        const stored = Number(registry.prepare('SELECT count(*) AS n FROM playerbot').get()!.n);
        const enabled = Number(registry.prepare('SELECT count(*) AS n FROM playerbot WHERE enabled=1').get()!.n);
        const identities: RosterIdentity[] = [], ineligible: { id: string; reason: string }[] = [];
        const accountQuery = accounts.prepare('SELECT id,username,password,staffmodlevel,banned_until FROM account WHERE id=?');
        for (const row of registry.prepare("SELECT * FROM playerbot WHERE enabled=1 AND provisioning_state='ready' ORDER BY id").all()) {
            let reason = '';
            const account = accountQuery.get(row.account_id);
            if (!uuid(row.id) || typeof row.username !== 'string' || !/^[a-z0-9_]{1,12}$/.test(row.username) || row.save_ref !== `data/players/main/${row.username}.sav`) reason = 'invalid_identity';
            else if (!account || account.username !== row.username) reason = 'account_missing_or_replaced';
            else if (account.staffmodlevel !== 0) reason = 'privileged_account';
            else if (account.banned_until && new Date(String(account.banned_until)).getTime() > Date.now()) reason = 'banned_account';
            else if (createHash('sha256').update(JSON.stringify([account.id, account.username, account.password])).digest('hex') !== row.account_fingerprint) reason = 'account_fingerprint_changed';
            else {
                const stat = paths.stat(path.join(process.cwd(), String(row.save_ref)));
                if (!stat?.isFile() || stat.nlink !== 1) reason = 'existing_native_save_required';
            }
            if (reason) ineligible.push({ id: String(row.id), reason });
            else {
                const identity: RosterIdentity = { id: String(row.id), username: String(row.username), archetype: String(row.archetype) };
                if (row.personality_id === 'diverse-v1') {
                    const preferences: unknown = JSON.parse(String(row.activities_json));
                    if (!Array.isArray(preferences) || !preferences.every(activity => ['woodcutting', 'fishing', 'mining', 'combat', 'wander'].includes(activity))) {
                        ineligible.push({ id: identity.id, reason: 'invalid_activity_preferences' });
                        continue;
                    }
                    identity.preferences = preferences;
                }
                identities.push(identity);
            }
        }
        paths.validate(); return { stored, enabled, identities, ineligible };
    } finally { registry?.close(); accounts?.close(); paths.close(); }
}
