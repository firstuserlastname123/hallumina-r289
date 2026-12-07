import assert from 'node:assert/strict';
import fs from 'node:fs';
import { populationEnabled } from './Population.js';

export type Region = { id: string; minX: number; maxX: number; minZ: number; maxZ: number; level: number; activities: string[] };
export const pilotRegion: Region = { id: 'lumbridge-pilot', minX: 3218, maxX: 3226, minZ: 3218, maxZ: 3226, level: 0, activities: ['wander'] };
// Surface areas only. Admission never relocates a saved character. See the native
// collision validation fixture for exact reachable-tile and route measurements.
const builtInRegions: Region[] = [
    { id: 'lumbridge', minX: 3210, maxX: 3250, minZ: 3210, maxZ: 3250, level: 0, activities: ['wander'] },
    { id: 'draynor', minX: 3080, maxX: 3105, minZ: 3235, maxZ: 3255, level: 0, activities: ['wander'] },
    { id: 'varrock', minX: 3200, maxX: 3235, minZ: 3420, maxZ: 3440, level: 0, activities: ['wander'] },
    { id: 'falador', minX: 2940, maxX: 2965, minZ: 3370, maxZ: 3390, level: 0, activities: ['wander'] },
    { id: 'al-kharid', minX: 3290, maxX: 3310, minZ: 3180, maxZ: 3208, level: 0, activities: ['wander'] },
    { id: 'edgeville', minX: 3085, maxX: 3102, minZ: 3483, maxZ: 3500, level: 0, activities: ['wander'] }
];
export function validateRegions(value: unknown): Region[] {
    assert(Array.isArray(value) && value.length > 0 && value.length <= 256, 'invalid_regions');
    const ids = new Set<string>();
    for (const region of value) {
        assert(region && typeof region === 'object' && Object.keys(region).every(key => ['id', 'minX', 'maxX', 'minZ', 'maxZ', 'level', 'activities'].includes(key)), 'invalid_region');
        assert(typeof region.id === 'string' && /^[a-z0-9-]{1,40}$/.test(region.id) && !ids.has(region.id), 'invalid_region_id');
        ids.add(region.id);
        for (const key of ['minX', 'maxX', 'minZ', 'maxZ', 'level']) assert(Number.isSafeInteger(region[key]) && region[key] >= 0, 'invalid_region_coordinates');
        assert(region.level <= 3 && region.maxX >= region.minX && region.maxZ >= region.minZ && region.maxX < 16384 && region.maxZ < 16384 && region.maxX - region.minX <= 128 && region.maxZ - region.minZ <= 128, 'invalid_region_bounds');
        assert(Array.isArray(region.activities) && region.activities.length > 0 && region.activities.every((activity: unknown) => activity === 'wander'), 'unsupported_region_activity');
    }
    return value;
}
function configuredRegions() {
    const file = 'data/config/playerbot-regions.json';
    if (!populationEnabled() || !fs.existsSync(file)) return builtInRegions;
    const stat = fs.lstatSync(file); assert(stat.isFile() && stat.nlink === 1, 'unsafe_regions_config');
    return validateRegions(JSON.parse(fs.readFileSync(file, 'utf8')));
}
export const regions: Region[] = configuredRegions();
export const inside = (region: Region, x: number, z: number, level: number) => level === region.level && x >= region.minX && x <= region.maxX && z >= region.minZ && z <= region.maxZ;
export const regionAt = (x: number, z: number, level: number, activity = 'wander') => regions.find(region => region.activities.includes(activity) && inside(region, x, z, level));
export function seededRandom(identity: string) {
    let seed = 2166136261;
    for (const char of identity) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
    return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
}
