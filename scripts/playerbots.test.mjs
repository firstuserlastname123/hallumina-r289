import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { loadCatalog, validateCatalog, distribution, toSafeName, toBase37 } from '../hallumina/playerbots/catalog.mjs';
import { RuntimePaths, assertAncestry } from '../hallumina/playerbots/paths.mjs';

test('exact catalog size/distribution, upstream normalization and base-37 uniqueness', () => {
    const catalog = loadCatalog();
    assert.equal(catalog.length, 1000);
    assert.equal(new Set(catalog.map(row => toBase37(row.name).toString())).size, 1000);
    for (const [archetype, count] of Object.entries(distribution)) assert.equal(catalog.filter(row => row.archetype === archetype).length, count);
    assert.equal(toSafeName('xX pwn3r Xx'), 'xx_pwn3r_xx');
    assert.equal(toSafeName('Shadow Elf'), toSafeName('shadow_elf'));
    assert(catalog.filter(row => row.name.includes(' ')).length > 250);
});

test('catalog rebuild is byte-for-byte reproducible', () => {
    const result = spawnSync(process.execPath, ['scripts/generate-playerbot-catalog.mjs', '--check'], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
});

test('catalog rejects canonical duplicates, long names, separators and invalid archetypes', () => {
    for (const mutation of [
        rows => { rows[1] = { ...rows[0] }; },
        rows => { rows[0].name = 'free stuff pl0x'; },
        rows => { rows[0].username = '_bad_name'; },
        rows => { rows[0].username = 'bad__name'; },
        rows => { rows[0].archetype = 'unknown'; }
    ]) { const rows = loadCatalog(); mutation(rows); assert.throws(() => validateCatalog(rows)); }
});

test('administrator parser rejects invalid/missing options before accessing any runtime', () => {
    for (const args of [['delete'], ['create', '--count', '1'], ['create', '--batch', 'x', '--count', '1001'], ['preview', '--count', '-1'], ['resume'], ['audit', '--batch', 'x'], ['disable'], ['enable'], ['enable', '--id', 'not-a-uuid'], ['enable', '--id', '00000000-0000-0000-0000-000000000000', '--count', '1']]) {
        const result = spawnSync(process.execPath, ['scripts/playerbots.mjs', ...args], { encoding: 'utf8', env: { ...process.env, HALLUMINA_RUNTIME_DIR: '/tmp/does-not-exist-playerbot-parser' } });
        assert.equal(result.status, 1);
        assert(!result.stderr.includes('ENOENT'), result.stderr);
    }
    assert(!fs.existsSync('/tmp/does-not-exist-playerbot-parser'));
});

test('runtime path operations reject symlinks, dangling aliases, escapes and replaced directories', () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hallumina-path-review-'));
    const runtime = path.join(base, 'world'), outside = path.join(base, 'outside');
    fs.mkdirSync(runtime, { mode: 0o700 }); fs.mkdirSync(outside, { mode: 0o700 });
    fs.writeFileSync(path.join(outside, 'human.sav'), 'protected outside fixture');
    let paths;
    try {
        fs.symlinkSync(runtime, path.join(base, 'root-alias'));
        assert.throws(() => new RuntimePaths(path.join(base, 'root-alias')), /symlink/);
        assert.throws(() => assertAncestry(path.join(base, 'root-alias/child')), /symlink/);
        assert.throws(() => assertAncestry(base + '/root-alias/../world'), /traversal/);
        paths = new RuntimePaths(runtime);
        assert.throws(() => paths.directory(runtime + '/../outside', true), /traversal/);
        for (const target of [outside, path.join(outside, 'missing')]) {
            fs.symlinkSync(target, path.join(runtime, 'players'));
            assert.throws(() => paths.directory(path.join(runtime, 'players/main'), true), /symlink/);
            fs.unlinkSync(path.join(runtime, 'players'));
        }
        assert.throws(() => paths.writeNew(path.join(outside, 'escape.sav'), 'bad'), /escapes/);
        const directory = path.join(runtime, 'players/main');
        paths.directory(directory, true);
        paths.writeNew(path.join(directory, 'bot.sav'), 'owned stage');
        fs.renameSync(directory, directory + '-held'); fs.symlinkSync(outside, directory);
        assert.throws(() => paths.writeNew(path.join(directory, 'human.sav'), 'bad'), /symlink|replaced/);
        fs.unlinkSync(directory); fs.mkdirSync(directory);
        assert.throws(() => paths.link(path.join(directory, 'bot.sav'), path.join(directory, 'new.sav')), /replaced/);
        fs.rmdirSync(directory); fs.renameSync(directory + '-held', directory);
        paths.writeNew(path.join(directory, 'existing.sav'), 'preserved target');
        assert.throws(() => paths.link(path.join(directory, 'bot.sav'), path.join(directory, 'existing.sav')), /EEXIST/);
        assert.equal(paths.read(path.join(directory, 'existing.sav')).toString(), 'preserved target');
        assert.deepEqual(fs.readdirSync(outside), ['human.sav']);
        assert.equal(fs.readFileSync(path.join(outside, 'human.sav'), 'utf8'), 'protected outside fixture');
    } finally { paths?.close(); fs.rmSync(base, { recursive: true }); }
});
