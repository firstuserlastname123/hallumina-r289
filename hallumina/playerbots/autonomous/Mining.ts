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
import type {TrainingSite} from './TrainingSites.js';
import {regionalCircuit} from './RegionalPolicy.js';
import ObjType from '#/cache/config/ObjType.js';

export function miningMethod(preferHigherRocks=true,site?:TrainingSite,owner?:Player,stockpile=false):GatheringMethod{
 const circuit=site&&owner?regionalCircuit(site,owner):miningCircuit;
 const products=site?.products??['copper_ore','tin_ore','clay','iron_ore'];
 return {
    activity:'mining',stat:14,circuit,site,products:miningProducts(),gems:miningGems(),tools:pickaxes,tool:usablePickaxe,
    candidates:player=>{
        const area=circuit.area,metadata=rockMetadata();
        const rivals=(loc:Loc)=>[...World.playerLoop.all()].filter(other=>other!==player&&other.target===loc).length;
        return nearbyLocations(area.minX,area.maxX,area.minZ,area.maxZ).filter(loc=>loc.isValid() && (metadata.get(loc.type)?.level??Infinity)<=player.levels[14] && products.includes(ObjType.get(metadata.get(loc.type)!.product).debugname??'') && LocType.get(loc.type).op?.[0]?.toLowerCase()==='mine').map(loc=>{
          const rock=metadata.get(loc.type)!,name=ObjType.get(rock.product).debugname;
          // Bounded progression and stock preferences; sparse high ores do not
          // automatically beat accessible iron/coal. Live depletion is native.
          const quality=site?Math.min(16,Math.sqrt(rock.xpTenths)*.6)+(stockpile&&(name==='coal'||name==='iron_ore')?12:0):rock.level;
          return {loc,score:distance(player,loc)+rivals(loc)*1000-(preferHigherRocks?quality:0)};
        }).sort((a,b)=>a.score-b.score).map(({loc})=>({entity:loc,key:treeKey(loc),type:loc.type,x:loc.x,z:loc.z,level:loc.level,requiredLevel:metadata.get(loc.type)!.level}));
    },
    valid:target=>{const loc=target.entity as Loc;return loc.isValid()&&loc.type===target.type&&rockMetadata().has(loc.type);},
    interact:(player,target)=>locationAction(player,target.entity as Loc,1,true)
};}
export class Mining extends Gathering {
    constructor(player:Player,config:{bankWhenFull:boolean;preferHigherRocks:boolean},budget:()=>boolean,discover:()=>boolean,event:(name:string,extra?:Record<string,unknown>)=>void,random:()=>number,tick:number,site?:TrainingSite,stockpile=false){super(player,miningMethod(config.preferHigherRocks,site,player,stockpile),config,budget,discover,event,random,tick);}
}
