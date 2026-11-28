import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { loadCatalog, validateCatalog, distribution, toSafeName, toBase37 } from '../hallumina/playerbots/catalog.mjs';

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
    for (const args of [['delete'], ['create', '--count', '1'], ['create', '--batch', 'x', '--count', '1001'], ['preview', '--count', '-1'], ['resume'], ['audit', '--batch', 'x'], ['disable']]) {
        const result = spawnSync(process.execPath, ['scripts/playerbots.mjs', ...args], { encoding: 'utf8', env: { ...process.env, HALLUMINA_RUNTIME_DIR: '/tmp/does-not-exist-playerbot-parser' } });
        assert.equal(result.status, 1);
        assert(!result.stderr.includes('ENOENT'), result.stderr);
    }
    assert(!fs.existsSync('/tmp/does-not-exist-playerbot-parser'));
});
