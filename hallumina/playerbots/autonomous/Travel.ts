import { CoordGrid } from '#/engine/CoordGrid.js';
import { findPath } from '#/engine/GameMap.js';
import type Player from '#/engine/entity/Player.js';
import { safeEscapeTile, safeTile } from './Safety.js';

export type Tile = { x: number; z: number; level: number };
export const training = { minX:3076,maxX:3110,minZ:3226,maxZ:3296 };
export const trainingAnchor: Tile = {x:3100,z:3253,level:0};
export const refuge: Tile = {x:3100,z:3264,level:0};
// One measured surface corridor. No permission for distant-city wanderers or
// stairs. Admission preserves saved coordinates; pathfinding handles collision.
export const approach: Tile[] = [
    {x:3223,z:3237,level:0}, {x:3201,z:3237,level:0},
    {x:3184,z:3236,level:0}, {x:3163,z:3238,level:0},
    {x:3142,z:3238,level:0}, {x:3142,z:3264,level:0},
    {x:3118,z:3264,level:0}, refuge, trainingAnchor
];
export const inTraining = (p: Tile) => p.level===0 && p.x>=training.minX && p.x<=training.maxX && p.z>=training.minZ && p.z<=training.maxZ;
export const permittedTravel = (p: Tile) => inTraining(p) || (p.level===0 && p.x>=3110 && p.x<=3250 && p.z>=3210 && p.z<=3276);
export const distance = (a: {x:number;z:number},b: {x:number;z:number}) => Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z));
export type TravelPolicy = (tile: Tile) => boolean;
export function routePermitted(player: Player, route: ArrayLike<number>,escaping=false,permitted: TravelPolicy=permittedTravel) {
    let previous: Tile = player;
    for (const packed of Array.from(route)) {
        const next=CoordGrid.unpackCoord(packed);
        let x=previous.x,z=previous.z;
        // rsmod returns turning points; validate every traversed tile as well.
        while (x!==next.x || z!==next.z) {
            const prior={x,z,level:next.level};
            x+=Math.sign(next.x-x); z+=Math.sign(next.z-z);
            const tile={x,z,level:next.level};
            if (!permitted(tile) || !(escaping ? safeEscapeTile(prior,tile,player) : safeTile(tile,player))) return false;
        }
        previous=next;
    }
    return true;
}
export class Travel {
    private target?: Tile;
    private deadline=0;
    constructor(private budget: ()=>boolean,private permitted: TravelPolicy=permittedTravel) {}
    tick(player: Player,tick: number,target: Tile,escaping=false): 'arrived'|'waiting'|'failed' {
        if (!this.permitted(player) || !this.permitted(target)) return 'failed';
        if (distance(player,target)===0) { this.target=undefined; return 'arrived'; }
        if (this.target) {
            if (tick>=this.deadline || !player.hasWaypoints()) { this.target=undefined; player.clearWaypoints(); return 'failed'; }
            return 'waiting';
        }
        if (!player.canAccess() || player.activeScript || !this.budget()) return 'waiting';
        const route=findPath(player.level,player.x,player.z,target.x,target.z);
        const end=route.length ? CoordGrid.unpackCoord(route[route.length-1]) : null;
        if (!end || end.x!==target.x || end.z!==target.z || !safeTile(target,player) || !routePermitted(player,route,escaping,this.permitted)) return 'failed';
        player.clearPendingAction(); player.run=0; player.queueWaypoints(route);
        this.target=target; this.deadline=tick+100;
        return 'waiting';
    }
    cancel() { this.target=undefined; }
}
