import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toBase37, fromBase37, toSafeName, toDisplayName } from '../../engine/src/util/JString.ts';

export const distribution = Object.freeze({ combat: 180, skiller: 180, merchant: 100, adventurer: 130, ordinary: 160, casual: 120, social: 80, wilderness: 50 });
export { toSafeName, toDisplayName, toBase37 };

export function validateCatalog(catalog) {
    assert.equal(catalog.length, 1000);
    const seen = new Set(), counts = {};
    for (const entry of catalog) {
        assert(Object.hasOwn(distribution, entry.archetype), 'Unknown archetype');
        assert(/^[a-z0-9](?:[a-z0-9_]{0,10}[a-z0-9])?$/.test(entry.username), `Invalid username: ${entry.username}`);
        assert(!entry.username.includes('__'), 'Repeated separator');
        assert(/^[A-Za-z0-9](?:[A-Za-z0-9 ]{0,10}[A-Za-z0-9])?$/.test(entry.name) && !entry.name.includes('  '), 'Invalid catalog spelling');
        assert.equal(entry.username, toSafeName(entry.name));
        assert.equal(fromBase37(toBase37(entry.username)), entry.username);
        assert.equal(entry.displayName, toDisplayName(entry.username));
        const encoded = toBase37(entry.username).toString();
        assert(!seen.has(encoded), `Canonical collision: ${entry.username}`);
        seen.add(encoded);
        counts[entry.archetype] = (counts[entry.archetype] ?? 0) + 1;
    }
    assert.deepEqual(counts, { ...distribution });
    return catalog;
}

export function loadCatalog() {
    return validateCatalog(JSON.parse(readFileSync(new URL('./catalog.json', import.meta.url))));
}
