import assert from 'node:assert/strict';
import fs from 'node:fs';
import { populationEnabled } from './Population.js';

export const activityDefaults = { enabled: false, woodcutting: { enabled: false, maxActive: 1, bankWhenFull: true, preferHigherTrees: true, archetypes: [] as string[] }, fishing: { enabled: false, maxActive: 1, bankWhenFull: true, archetypes: [] as string[] }, mining: { enabled: false, maxActive: 1, bankWhenFull: true, preferHigherRocks: true, archetypes: [] as string[] }, combat: {enabled:false,maxActive:1,archetypes:[] as string[],targets:['chicken','cow'],lootEnabled:true,publicLoot:false,buryBones:true,bankWhenFull:true,eatBelowPercent:55,retreatBelowPercent:30,minimumFoodToFight:2,restockFood:4,bankAfterKills:0}, resourceGoals: {enabled:false,secondaryLoot:'none' as 'none'|'goals'|'bones'}, discoveryBudgetPerTick: 1 };
export type ActivityConfig = typeof activityDefaults;
export function validateActivities(value: unknown): ActivityConfig {
    assert(value && typeof value === 'object' && !Array.isArray(value), 'invalid_activities');
    const input = value as Record<string, unknown>;
    assert(Object.keys(input).every(k => Object.hasOwn(activityDefaults, k)), 'unknown_activity_config');
    const resourceGoals=input.resourceGoals??{};
    assert(resourceGoals&&typeof resourceGoals==='object'&&!Array.isArray(resourceGoals),'invalid_resource_goals_config');
    assert(Object.keys(resourceGoals).every(k=>['enabled','secondaryLoot'].includes(k)),'unknown_resource_goals_config');
    const resourcePolicy={...activityDefaults.resourceGoals,...resourceGoals};
    assert(typeof resourcePolicy.enabled==='boolean'&&['none','goals','bones'].includes(resourcePolicy.secondaryLoot),'invalid_resource_goals_config');
    const woodcutting = input.woodcutting ?? {};
    assert(woodcutting && typeof woodcutting === 'object' && !Array.isArray(woodcutting), 'invalid_woodcutting_config');
    assert(Object.keys(woodcutting).every(k => Object.hasOwn(activityDefaults.woodcutting,k)), 'unknown_woodcutting_config');
    const additions: Record<string,unknown> = {};
    for (const skill of ['fishing','mining'] as const) {
        const value=input[skill]??{};
        assert(value && typeof value==='object' && !Array.isArray(value),`invalid_${skill}_config`);
        assert(Object.keys(value).every(k=>Object.hasOwn(activityDefaults[skill],k)),`unknown_${skill}_config`);
        const policy={...activityDefaults[skill],...value};
        assert(typeof policy.enabled==='boolean' && typeof policy.bankWhenFull==='boolean', 'invalid_activity_flag');
        assert(Number.isSafeInteger(policy.maxActive) && policy.maxActive>=0 && policy.maxActive<=100,`invalid_${skill}_limit`);
        assert(Array.isArray(policy.archetypes) && policy.archetypes.length<=32 && policy.archetypes.every(a=>typeof a==='string' && /^[a-z0-9_-]{1,40}$/.test(a)),'invalid_activity_archetypes');
        additions[skill]=policy;
    }
    const combat=input.combat??{};
    assert(combat&&typeof combat==='object'&&!Array.isArray(combat),'invalid_combat_config');
    assert(Object.keys(combat).every(k=>Object.hasOwn(activityDefaults.combat,k)),'unknown_combat_config');
    const combatPolicy={...activityDefaults.combat,...combat};
    for(const key of ['enabled','lootEnabled','publicLoot','buryBones','bankWhenFull'] as const)assert(typeof combatPolicy[key]==='boolean','invalid_combat_flag');
    assert(Number.isSafeInteger(combatPolicy.maxActive)&&combatPolicy.maxActive>=0&&combatPolicy.maxActive<=100,'invalid_combat_limit');
    assert(Array.isArray(combatPolicy.archetypes)&&combatPolicy.archetypes.length<=32&&combatPolicy.archetypes.every(a=>typeof a==='string'&&/^[a-z0-9_-]{1,40}$/.test(a)),'invalid_activity_archetypes');
    assert(Array.isArray(combatPolicy.targets)&&combatPolicy.targets.length>0&&combatPolicy.targets.length<=2&&new Set(combatPolicy.targets).size===combatPolicy.targets.length&&combatPolicy.targets.every(t=>t==='chicken'||t==='cow'),'invalid_combat_targets');
    assert(Number.isSafeInteger(combatPolicy.retreatBelowPercent)&&Number.isSafeInteger(combatPolicy.eatBelowPercent)&&combatPolicy.retreatBelowPercent>=1&&combatPolicy.retreatBelowPercent<combatPolicy.eatBelowPercent&&combatPolicy.eatBelowPercent<=90,'invalid_combat_health_policy');
    assert(Number.isSafeInteger(combatPolicy.minimumFoodToFight)&&combatPolicy.minimumFoodToFight>=1&&combatPolicy.minimumFoodToFight<=20&&Number.isSafeInteger(combatPolicy.restockFood)&&combatPolicy.restockFood>=combatPolicy.minimumFoodToFight&&combatPolicy.restockFood<=20,'invalid_combat_food_policy');
    assert(Number.isSafeInteger(combatPolicy.bankAfterKills)&&combatPolicy.bankAfterKills>=0&&combatPolicy.bankAfterKills<=100,'invalid_combat_bank_policy');
    const config = { ...activityDefaults, ...input, ...additions,resourceGoals:resourcePolicy,combat:combatPolicy, woodcutting: { ...activityDefaults.woodcutting, ...woodcutting } } as ActivityConfig;
    assert(typeof config.mining.preferHigherRocks==='boolean','invalid_activity_flag');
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
