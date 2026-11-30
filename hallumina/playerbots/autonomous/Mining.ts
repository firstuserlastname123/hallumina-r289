import LocType from '#/cache/config/LocType.js';
import type Player from '#/engine/entity/Player.js';
import type Loc from '#/engine/entity/Loc.js';
import World from '#/engine/World.js';
import { Gathering, type GatheringMethod } from './Gathering.js';
import { miningCircuit } from './GatheringTravel.js';
import { locationAction } from './NativeActions.js';
import { nearbyLocations, treeKey } from './Resources.js';
import { rockMetadata, miningProducts, miningGems, pickaxes, usablePickaxe } from './MiningResources.js';
import { distance } from './Travel.js';

export function miningMethod(preferHigherRocks=true):GatheringMethod{return {
    activity:'mining',stat:14,circuit:miningCircuit,products:miningProducts(),gems:miningGems(),tools:pickaxes,tool:usablePickaxe,
    candidates:player=>{
        const area=miningCircuit.area,metadata=rockMetadata();
        const rivals=(loc:Loc)=>[...World.playerLoop.all()].filter(other=>other!==player&&other.target===loc).length;
        return nearbyLocations(area.minX,area.maxX,area.minZ,area.maxZ).filter(loc=>loc.isValid() && (metadata.get(loc.type)?.level??Infinity)<=player.levels[14] && LocType.get(loc.type).op?.[0]?.toLowerCase()==='mine').map(loc=>({loc,score:distance(player,loc)+rivals(loc)*3-(preferHigherRocks?metadata.get(loc.type)!.level:0)})).sort((a,b)=>a.score-b.score).map(({loc})=>({entity:loc,key:treeKey(loc),type:loc.type,x:loc.x,z:loc.z,level:loc.level,requiredLevel:metadata.get(loc.type)!.level}));
    },
    valid:target=>{const loc=target.entity as Loc;return loc.isValid()&&loc.type===target.type&&rockMetadata().has(loc.type);},
    interact:(player,target)=>locationAction(player,target.entity as Loc,1)
};}
export class Mining extends Gathering {
    constructor(player:Player,config:{bankWhenFull:boolean;preferHigherRocks:boolean},budget:()=>boolean,discover:()=>boolean,event:(name:string,extra?:Record<string,unknown>)=>void,random:()=>number,tick:number){super(player,miningMethod(config.preferHigherRocks),config,budget,discover,event,random,tick);}
}
