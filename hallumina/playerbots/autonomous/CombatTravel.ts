import type Player from '#/engine/entity/Player.js';
import LocType from '#/cache/config/LocType.js';
import {within,joinPath,type Circuit} from './GatheringTravel.js';
import {nearbyLocations} from './Resources.js';
import {locationAction,cancelAction} from './NativeActions.js';
import {approach,distance,permittedTravel,routePermitted,type Tile} from './Travel.js';

const tile=(x:number,z:number):Tile=>({x,z,level:0});
const penGate=tile(3188,3279);
const bank=tile(3095,3250);
export const chickenCircuit:Circuit={
    id:'fred-chickens-draynor',area:{minX:3184,maxX:3192,minZ:3273,maxZ:3279},bankArea:{minX:3090,maxX:3096,minZ:3240,maxZ:3246},
    entry:[...approach.slice(0,3),tile(3188,3280),tile(3188,3277)],
    path:[bank,tile(3100,3264),tile(3118,3264),tile(3142,3264),tile(3163,3264),tile(3184,3264),tile(3188,3280),tile(3188,3277)],
    permitted:p=>permittedTravel(p)||within({minX:3176,maxX:3200,minZ:3250,maxZ:3284},p)
};
const cowEntry=[tile(3223,3237),tile(3240,3225),tile(3253,3225),tile(3253,3243),tile(3252,3266),tile(3255,3266)];
export const cowCircuit:Circuit={id:'lumbridge-cows-draynor',area:{minX:3253,maxX:3265,minZ:3255,maxZ:3266},bankArea:chickenCircuit.bankArea,entry:cowEntry,
    path:[bank,...approach.slice(0,-1).reverse(),...cowEntry.slice(1)],
    permitted:p=>permittedTravel(p)||within({minX:3240,maxX:3270,minZ:3220,maxZ:3272},p)
};
export const combatCircuit=(targets:string[])=>targets[0]==='cow'?cowCircuit:chickenCircuit;
export const gateFor=(circuit:Circuit)=>circuit===cowCircuit?tile(3253,3266):penGate;
export const nearCombatGate=(p:Tile,circuit:Circuit)=>distance(p,gateFor(circuit))<=12;
export const combatBankPath=(p:Tile,circuit:Circuit)=>joinPath(p,[...circuit.path].reverse());
export function combatTrainingPath(p:Tile,circuit:Circuit){
    const entry=joinPath(p,circuit.entry),path=joinPath(p,circuit.path);
    return distance(p,entry[0])<distance(p,path[0])?entry:path;
}
// Called only under the shared discovery/input budget, on this measured gate.
// The gate's own content changes collision; the controller never changes it.
export function openPenGate(player:Player,circuit:Circuit=chickenCircuit,escaping=false):boolean {
    const point=gateFor(circuit);
    if(!nearCombatGate(player,circuit))return false;
    const gate=nearbyLocations(point.x,point.x,point.z,point.z).find(l=>l.isValid()&&LocType.get(l.type).op?.[0]?.toLowerCase()==='open');
    if(!gate||!locationAction(player,gate,1))return false;
    const route=player.waypoints.filter((_,i)=>i<=player.waypointIndex).reverse();
    if(!routePermitted(player,route,escaping,circuit.permitted)){cancelAction(player);return false;}
    return true;
}
