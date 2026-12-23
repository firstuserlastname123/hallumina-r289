import NpcType from '#/cache/config/NpcType.js';
import VarNpcType from '#/cache/config/VarNpcType.js';
import VarPlayerType from '#/cache/config/VarPlayerType.js';
import type Player from '#/engine/entity/Player.js';
import type Npc from '#/engine/entity/Npc.js';
import World from '#/engine/World.js';
import {CoordGrid} from '#/engine/CoordGrid.js';
import {reachedEntity} from '#/engine/GameMap.js';
import {within,type Circuit} from './GatheringTravel.js';
import {npcAction,cancelAction} from './NativeActions.js';
import {distance,routePermitted} from './Travel.js';
import {combatSuitability,type RiskPreference} from './CombatSuitability.js';
import {foodHealing} from './CombatSupplies.js';
export const carriedHealing=(p:Player)=>foodHealing(p);

export type Monster={entity:Npc;uid:number;type:number;selectedAt:number;heroPoints:number;lastProgress:number};
export const playerVar=(p:Player,name:string)=>p.vars[VarPlayerType.getId(name)];
export const npcVar=(n:Npc,name:string)=>n.getVar(VarNpcType.getId(name)) as number;
// Native script stacks/var arrays store signed int32; Player.uid is uint32.
export const ownedBy=(p:Player,n:Npc)=>(npcVar(n,'npc_aggressive_player')>>>0)===(p.uid>>>0);
export const pvpThreat=(p:Player,tick:number)=>playerVar(p,'lastcombat_pvp')>0&&playerVar(p,'lastcombat_pvp')+8>tick;
export function meleeEligible(p:Player){return [0,1,2].includes(playerVar(p,'damagetype'))&&playerVar(p,'autocast_spell')<=0;}
export function unclaimed(p:Player,n:Npc){
    // Conservatively avoid competition even inside native multicombat zones.
    return !(npcVar(n,'npc_lastcombat')+8>World.currentTick&&!ownedBy(p,n))
        && !(playerVar(p,'lastcombat_pvp')+8>World.currentTick)
        && !(playerVar(p,'lastcombat')+8>World.currentTick&&playerVar(p,'aggressive_npc')!==-1&&playerVar(p,'aggressive_npc')!==n.uid);
}
export function liveMonster(p:Player,t:Monster,circuit:Circuit){const n=t.entity;return World.getNpc(n.nid)===n&&n.uid===t.uid&&n.type===t.type&&n.isActive&&n.level===p.level&&within(circuit.area,n)&&n.levels[3]>0&&NpcType.get(n.type).op?.[1]?.toLowerCase()==='attack';}
export function monsters(p:Player,circuit:Circuit,allowed:string[],maximumLevel=2,risk?:RiskPreference):Npc[]{
    const found:{npc:Npc;reachable:boolean;score:number}[]=[];
    const healing=risk?carriedHealing(p):0,combatLevel=p.getCombatLevel();
    for(let x=circuit.area.minX&~7;x<=circuit.area.maxX;x+=8)for(let z=circuit.area.minZ&~7;z<=circuit.area.maxZ;z+=8)for(const n of World.gameMap.getZone(x,z,p.level).getAllNpcsSafe()){
        const type=NpcType.get(n.type),range=distance(p,n);
        if(!within(circuit.area,n)||!n.isActive||n.delayed||n.levels[3]<=0||!allowed.includes(type.debugname??'')||range>15||type.op?.[1]?.toLowerCase()!=='attack'||!unclaimed(p,n))continue;
        const suitability=risk?combatSuitability(p,n,risk,healing):undefined;
        if(suitability?!suitability.eligible:type.vislevel>Math.min(maximumLevel,combatLevel))continue;
        found.push({npc:n,reachable:reachedEntity(p.level,p.x,p.z,n.x,n.z,n.width,n.length,p.width),score:range-(suitability?.score??0)});
    }
    // Prefer an owned encounter or an in-reach target before asking the native
    // pathfinder for a route. Attack still rechecks live identity and ownership.
    return found.sort((a,b)=>Number(ownedBy(p,b.npc))-Number(ownedBy(p,a.npc))||Number(b.reachable)-Number(a.reachable)||a.score-b.score||a.npc.nid-b.npc.nid).map(candidate=>candidate.npc);
}
export function attackMonster(p:Player,t:Monster,circuit:Circuit){
    if(!meleeEligible(p)||!liveMonster(p,t,circuit)||!unclaimed(p,t.entity)||!npcAction(p,t.entity,2))return false;
    const route=p.waypoints.filter((_,i)=>i<=p.waypointIndex).reverse();
    const end=route.length?CoordGrid.unpackCoord(route[route.length-1]):p,n=t.entity;
    if(!reachedEntity(p.level,end.x,end.z,n.x,n.z,n.width,n.length,p.width)||!routePermitted(p,route,false,circuit.permitted)){cancelAction(p);return false;}
    return true;
}
export const ownDamage=(p:Player,n:Npc)=>n.heroPoints.find(h=>h.hash64===p.hash64)?.points??0;
