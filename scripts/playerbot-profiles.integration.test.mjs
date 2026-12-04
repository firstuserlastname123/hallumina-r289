import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { root } from './verify-upstreams.mjs';
import { runtimeInfo, lock, assertStopped } from './runtime-lib.mjs';
import { spawnBounds, tiers, loadout } from '../hallumina/playerbots/profiles.mjs';
import { openStore, provision, native, digest, audit } from '../hallumina/playerbots/store.mjs';

test('diverse native saves cover all regions and tiers and resume without rewriting', { timeout: 120_000 }, async () => {
    const info = runtimeInfo();
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(info.runtime, 'playerbot-disposable.json'))), { schemaVersion: 1 });
    const release = lock(info.runtime);
    let store;
    try {
        await assertStopped(info.config);
        assert(!fs.existsSync(path.join(info.runtime, 'playerbots')), 'Test requires a new registry.');
        const accounts = new DatabaseSync(path.join(info.engine, 'db.sqlite'), { readOnly: true });
        try { assert.equal(accounts.prepare('SELECT count(*) AS n FROM account').get().n, 0, 'Test requires a new account database.'); }
        finally { accounts.close(); }
        store = openStore(info, { write: true });
        const regions = Object.keys(spawnBounds);
        const diverse = { mode: 'disposable', regionCaps: Object.fromEntries(regions.map(region => [region, 1])) };
        const config = { batch: 'diverse', count: regions.length, seed: 'integration-diverse', diverse };
        await assert.rejects(provision(store, {
            ...config, hooks: { afterPlan: () => { throw new Error('interrupted profile plan'); } }
        }), /interrupted profile plan/);
        store.close();
        store = undefined;
        store = openStore(info, { write: true });
        const generated = await provision(store, { batch: config.batch, resume: true });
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
        const retry = await provision(store, { batch: 'diverse', resume: true });
        assert.equal(retry.existing, rows.length);
        assert.deepEqual(published.map(({ file }) => digest(fs.readFileSync(file))), before);
        await assert.rejects(provision(store, { ...config, diverse: {} }), /different profile configuration/);
        assert(audit(store).ok);
    } finally {
        store?.close();
        release();
    }
});
