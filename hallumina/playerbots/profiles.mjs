import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export const tiers = [[3, 15], [16, 40], [41, 70], [71, 100], [101, 126]];
export const spawnBounds = {
    lumbridge: [3220, 3224, 3222, 3224],
    draynor: [3080, 3084, 3249, 3251],
    varrock: [3208, 3212, 3433, 3435],
    falador: [2960, 2964, 3377, 3379],
    'al-kharid': [3297, 3300, 3200, 3200],
    edgeville: [3090, 3094, 3490, 3492]
};

const priorities = {
    warrior: ['combat', 'mining', 'woodcutting', 'fishing'],
    ranger: ['woodcutting', 'fishing', 'mining'],
    mage: ['fishing', 'mining', 'woodcutting'],
    gatherer: ['mining', 'fishing', 'woodcutting'],
    hybrid: ['combat', 'woodcutting', 'fishing', 'mining']
};

export function seededRandom(seed) {
    let counter = 0;
    return limit => {
        const bytes = createHash('sha256').update(JSON.stringify([seed, counter++])).digest();
        return Math.floor(bytes.readUInt32BE() / 2 ** 32 * limit);
    };
}

function weights(defaults, overrides = {}, maximum = 1000) {
    assert(overrides && typeof overrides === 'object' && !Array.isArray(overrides), 'Expected a weight or cap map.');
    for (const [key, value] of Object.entries(overrides)) {
        assert(Object.hasOwn(defaults, key) && Number.isSafeInteger(value) && value >= 0 && value <= maximum, 'Invalid weight or cap: ' + key);
    }
    return { ...defaults, ...overrides };
}

export function profileConfig(input) {
    assert(input && typeof input === 'object' && !Array.isArray(input), 'Expected a diverse population configuration.');
    assert(Object.keys(input).every(key => ['mode', 'foodSupplyFixture', 'tierWeights', 'regionWeights', 'regionCaps', 'activityWeights'].includes(key)), 'Unknown population configuration field.');
    const mode = input.mode ?? 'persistent';
    assert(['persistent', 'disposable'].includes(mode), 'Expected persistent or disposable population mode.');
    assert(input.foodSupplyFixture===undefined || input.foodSupplyFixture===true && mode==='disposable', 'Food supply fixture requires disposable mode.');
    const tierWeights = input.tierWeights ?? [20, 30, 30, 15, 5];
    assert(Array.isArray(tierWeights) && tierWeights.length === tiers.length &&
        tierWeights.every(value => Number.isSafeInteger(value) && value >= 0 && value <= 1000) &&
        tierWeights.some(Boolean), 'Expected five nonnegative tier weights with at least one positive weight.');
    const regions = Object.keys(spawnBounds);
    return {
        mode, tierWeights, ...(input.foodSupplyFixture ? {foodSupplyFixture:true} : {}),
        regionWeights: weights(Object.fromEntries(regions.map(region => [region, 1])), input.regionWeights),
        regionCaps: weights(Object.fromEntries(regions.map(region => [region, 1000])), input.regionCaps),
        activityWeights: weights({ combat: 4, woodcutting: 4, fishing: 4, mining: 4, wander: 1 }, input.activityWeights)
    };
}

function pick(entries, random) {
    const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
    if (!total) return undefined;
    let value = random(total);
    for (const [key, weight] of entries) {
        if (value < weight) return key;
        value -= weight;
    }
}

export function populationProfiles(identities, seed, config) {
    const counts = new Map();
    return identities.map(({ username }) => {
        const profileSeed = JSON.stringify([seed, username]);
        const random = seededRandom(profileSeed);
        const region = pick(Object.entries(config.regionWeights).filter(([key]) => (counts.get(key) ?? 0) < config.regionCaps[key]), random);
        assert(region, 'Requested population exceeds the weighted regional caps.');
        counts.set(region, (counts.get(region) ?? 0) + 1);
        const tier = pick(config.tierWeights.map((weight, index) => [index, weight]), random);
        const archetype = Object.keys(priorities)[random(Object.keys(priorities).length)];
        const options = [...priorities[archetype], 'wander'].map((activity, index) =>
            [activity, config.activityWeights[activity] * (activity === 'wander' ? 3 : 5 - index)]);
        const activities = [];
        for (let choice; (choice = pick(options, random));) {
            activities.push(choice);
            options.find(([activity]) => activity === choice)[1] = 0;
        }
        return { seed: profileSeed, region, tier, archetype, activities, ...(config.foodSupplyFixture ? {foodSupplyFixture:true} : {}) };
    });
}

// The caller supplies the pinned world's native combat-level implementation.
export function profileLevels(profile, combatLevel) {
    const random = seededRandom(profile.seed + ':skills');
    const [minimum, maximum] = tiers[profile.tier];
    const target = minimum + random(maximum - minimum + 1);
    const emphasis = {
        warrior: [0, 18, 5, 6, 60, 62, 65],
        ranger: [56, 13, 59, 0, 38, 1, 61],
        mage: [60, 12, 61, 5, 42, 58, 1],
        gatherer: [19, 24, 20, 11, 70, 70, 70],
        hybrid: [9, 11, 14, 6, 39, 22, 28]
    }[profile.archetype].map(value => value + random(9));
    const start = [1, 1, 1, 10, 1, 1, 1];
    let best, distance = Infinity;
    for (let step = 0; step <= 120; step++) {
        const levels = start.map((base, stat) => {
            const progress = step / 120;
            return base + Math.floor((99 - base) * progress ** (1 + emphasis[stat] / 24));
        });
        const combat = combatLevel(levels);
        if (combat >= minimum && combat <= maximum && Math.abs(combat - target) < distance) {
            best = levels;
            distance = Math.abs(combat - target);
        }
    }
    assert(best, 'No native skill configuration reaches the chosen combat tier.');
    const level = combatLevel(best);
    return [...best, ...[7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map(stat => {
        if (![7, 8, 10, 11, 12, 13, 14, 20].includes(stat)) return 1;
        const ceiling = Math.min(99, 3 + Math.floor(level * (profile.archetype === 'gatherer' ? 1.15 : 0.65)));
        return 1 + random(ceiling);
    })];
}

export function loadout(archetype, levels) {
    const swords = [[1, 'bronze_sword'], [5, 'steel_sword'], [20, 'mithril_sword'], [30, 'adamant_sword'], [40, 'rune_sword']];
    const bows = [[1, 'shortbow'], [5, 'oak_shortbow']];
    const weapon = archetype === 'mage' ? 'staff_of_air'
        : archetype === 'ranger' ? bows.findLast(([level]) => levels[4] >= level)[1]
        : swords.findLast(([level]) => levels[0] >= level)[1];
    const supplies = [['bronze_axe', 1], ['bronze_pickaxe', 1], ['net', 1], ['shrimp', levels[3] >= 30 ? 10 : 6]];
    if (archetype === 'mage') supplies.push(['mindrune', 40]);
    const equipment = [[weapon, 1]];
    if (archetype === 'ranger') equipment.push(['bronze_arrow', 60]);
    return { equipment, supplies };
}
