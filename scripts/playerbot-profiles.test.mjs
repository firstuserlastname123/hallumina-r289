import assert from 'node:assert/strict';
import test from 'node:test';
import { loadout, populationProfiles, profileConfig, profileLevels, tiers } from '../hallumina/playerbots/profiles.mjs';

const identities = Array.from({ length: 1000 }, (_, index) => ({ username: 'bot' + index }));
function combatLevel([attack, defence, strength, hitpoints, ranged, prayer, magic]) {
    return Math.floor((defence + hitpoints + Math.floor(prayer / 2)) / 4 +
        0.325 * Math.max(attack + strength, Math.floor(1.5 * ranged), Math.floor(1.5 * magic)));
}

test('population policy is deterministic, honors disabled weights and enforces caps', () => {
    const config = profileConfig({
        tierWeights: [0, 0, 0, 0, 1],
        regionWeights: { lumbridge: 1, draynor: 1, varrock: 0, falador: 0, 'al-kharid': 0, edgeville: 0 },
        regionCaps: { lumbridge: 3, draynor: 7 },
        activityWeights: { combat: 0, woodcutting: 0, fishing: 0, mining: 0 }
    });
    const profiles = populationProfiles(identities.slice(0, 10), 'seed', config);
    assert.deepEqual(profiles, populationProfiles(identities.slice(0, 10), 'seed', config));
    assert.notDeepEqual(profiles, populationProfiles(identities.slice(0, 10), 'different', config));
    assert.equal(profiles.filter(profile => profile.region === 'lumbridge').length, 3);
    assert.equal(profiles.filter(profile => profile.region === 'draynor').length, 7);
    assert(profiles.every(profile => profile.tier === 4 && profile.activities.join() === 'wander'));
    assert.throws(() => populationProfiles(identities.slice(0, 11), 'seed', config), /regional caps/);
    assert.throws(() => profileConfig({ tierWeights: [0, 0, 0, 0, 0] }), /tier weights/);
    assert.throws(() => profileConfig({ regionWeights: { karamja: 3 } }), /Invalid weight/);
    assert.throws(() => profileConfig({ activityWeights: { magic: 3 } }), /Invalid weight/);
});

test('every tier and archetype yields diverse levels and an eligible loadout', () => {
    const profiles = populationProfiles(identities, 'tier-coverage', profileConfig({}));
    const archetypes = ['warrior', 'ranger', 'mage', 'gatherer', 'hybrid'];
    const swordLevels = { bronze_sword: 1, steel_sword: 5, mithril_sword: 20, adamant_sword: 30, rune_sword: 40 };
    for (const [tier, [minimum, maximum]] of tiers.entries()) {
        assert(profiles.filter(profile => profile.tier === tier).length > 20);
        for (const archetype of archetypes) {
            const variations = new Set();
            for (let index = 0; index < 50; index++) {
                const profile = { tier, archetype, seed: String(index) };
                const levels = profileLevels(profile, combatLevel);
                assert.deepEqual(levels, profileLevels(profile, combatLevel));
                assert(levels.every(level => Number.isInteger(level) && level >= 1 && level <= 99));
                assert(levels[3] >= 10);
                const actual = combatLevel(levels);
                assert(actual >= minimum && actual <= maximum);
                variations.add(actual);
                const { equipment } = loadout(archetype, levels);
                const [[weapon]] = equipment;
                if (archetype === 'ranger') {
                    assert(levels[4] >= (weapon === 'oak_shortbow' ? 5 : 1));
                    assert.deepEqual(equipment[1], ['bronze_arrow', 60]);
                } else if (archetype === 'mage') {
                    assert.equal(weapon, 'staff_of_air');
                    assert(levels[6] >= 1 && levels[0] >= 1);
                } else {
                    assert(levels[0] >= swordLevels[weapon]);
                }
            }
            assert(variations.size > 5);
        }
    }
});
