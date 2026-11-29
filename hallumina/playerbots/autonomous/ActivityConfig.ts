import assert from 'node:assert/strict';
import fs from 'node:fs';
import { populationEnabled } from './Population.js';

export const activityDefaults = { enabled: false, woodcutting: { enabled: false, maxActive: 1, bankWhenFull: true, preferHigherTrees: true, archetypes: [] as string[] }, discoveryBudgetPerTick: 1 };
export type ActivityConfig = typeof activityDefaults;
export function validateActivities(value: unknown): ActivityConfig {
    assert(value && typeof value === 'object' && !Array.isArray(value), 'invalid_activities');
    const input = value as Record<string, unknown>;
    assert(Object.keys(input).every(k => Object.hasOwn(activityDefaults, k)), 'unknown_activity_config');
    const woodcutting = input.woodcutting ?? {};
    assert(woodcutting && typeof woodcutting === 'object' && !Array.isArray(woodcutting), 'invalid_woodcutting_config');
    assert(Object.keys(woodcutting).every(k => Object.hasOwn(activityDefaults.woodcutting,k)), 'unknown_woodcutting_config');
    const config = { ...activityDefaults, ...input, woodcutting: { ...activityDefaults.woodcutting, ...woodcutting } } as ActivityConfig;
    assert(typeof config.enabled === 'boolean' && typeof config.woodcutting.enabled === 'boolean' && typeof config.woodcutting.bankWhenFull === 'boolean' && typeof config.woodcutting.preferHigherTrees === 'boolean', 'invalid_activity_flag');
    assert(Number.isSafeInteger(config.woodcutting.maxActive) && config.woodcutting.maxActive >= 0 && config.woodcutting.maxActive <= 100, 'invalid_woodcutter_limit');
    assert(Number.isSafeInteger(config.discoveryBudgetPerTick) && config.discoveryBudgetPerTick >= 1 && config.discoveryBudgetPerTick <= 8, 'invalid_discovery_budget');
    assert(Array.isArray(config.woodcutting.archetypes) && config.woodcutting.archetypes.length <= 32 && config.woodcutting.archetypes.every(a => typeof a === 'string' && /^[a-z0-9_-]{1,40}$/.test(a)), 'invalid_activity_archetypes');
    return config;
}
export function activityConfiguration(): ActivityConfig {
    const file = 'data/config/playerbot-activities.json';
    if (!populationEnabled() || !fs.existsSync(file)) return validateActivities({});
    const stat = fs.lstatSync(file); assert(stat.isFile() && stat.nlink === 1, 'unsafe_activity_config');
    return validateActivities(JSON.parse(fs.readFileSync(file,'utf8')));
}
