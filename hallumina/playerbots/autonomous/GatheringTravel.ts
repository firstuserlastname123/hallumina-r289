import { approach, distance, permittedTravel, type Tile } from './Travel.js';

export type Area={minX:number;maxX:number;minZ:number;maxZ:number};
export const within=(area:Area,tile:Tile)=>tile.level===0 && tile.x>=area.minX && tile.x<=area.maxX && tile.z>=area.minZ && tile.z<=area.maxZ;
export type Circuit={id:string;area:Area;bankArea:Area;path:Tile[];entry:Tile[];permitted:(tile:Tile)=>boolean};
const tile=(x:number,z:number):Tile=>({x,z,level:0});
export const bankAnchor=tile(3095,3250);
const entry=[...approach.slice(0,-1),bankAnchor];
const bankArea={minX:3090,maxX:3096,minZ:3240,maxZ:3246};
export const fishingCircuit:Circuit={
    id:'draynor-small-net',area:{minX:3084,maxX:3095,minZ:3224,maxZ:3229},bankArea,entry,
    path:[bankAnchor,tile(3095,3240),tile(3095,3225),tile(3090,3225)],
    permitted:p=>permittedTravel(p)||within({minX:3080,maxX:3100,minZ:3220,maxZ:3254},p)
};
export const miningCircuit:Circuit={
    id:'rimmington-draynor',area:{minX:2965,maxX:2990,minZ:3230,maxZ:3254},bankArea,entry,
    path:[bankAnchor,tile(3076,3260),tile(3054,3260),tile(3032,3255),tile(3010,3250),tile(2988,3250),tile(2980,3245)],
    permitted:p=>permittedTravel(p)||within({minX:2960,maxX:3000,minZ:3225,maxZ:3258},p)||within({minX:2988,maxX:3035,minZ:3240,maxZ:3260},p)||within({minX:3030,maxX:3105,minZ:3245,maxZ:3280},p)
};
// A saved native position joins the closest measured waypoint; it is never
// rewritten. Actual path endpoints, collision and hunt safety are still checked.
export function joinPath(player:Tile,path:Tile[]) {
    const nearest=path.reduce((best,p,i)=>distance(player,p)<distance(player,path[best])?i:best,0);
    return path.slice(nearest);
}
export function bankPath(player:Tile,circuit:Circuit) {
    const returning=joinPath(player,[...circuit.path].reverse());
    const entering=joinPath(player,circuit.entry);
    return distance(player,entering[0])<distance(player,returning[0])?entering:returning;
}
