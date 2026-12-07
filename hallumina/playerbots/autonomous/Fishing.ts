import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import NpcType from '#/cache/config/NpcType.js';
import type Player from '#/engine/entity/Player.js';
import type Npc from '#/engine/entity/Npc.js';
import World from '#/engine/World.js';
import { Gathering, type GatheringMethod } from './Gathering.js';
import { fishingCircuit, within } from './GatheringTravel.js';
import { npcAction } from './NativeActions.js';
import { distance } from './Travel.js';
import type {TrainingSite} from './TrainingSites.js';
import {regionalCircuit} from './RegionalPolicy.js';
import {fishingMethods,fishingEquipment,fishingCatch,fishingSupplies,compatibleFishingSpot} from './FishingResources.js';

export const fishingTools=()=>[ObjType.getId('net')];
export const usableNet=(player:Player)=>fishingTools().find(id=>player.invTotal(InvType.INV,id)>0);
export const fishingProducts=()=>['raw_shrimp','raw_anchovies'].map(name=>ObjType.getId(name));
export function fishingMethod(site?:TrainingSite,owner?:Player):GatheringMethod{
 const id=site?.fishingMethod??'small-net',method=fishingMethods[id],circuit=site&&owner?regionalCircuit(site,owner):fishingCircuit;
 const bait=method.bait?ObjType.getId(method.bait):undefined;
 return {
    activity:'fishing',stat:10,circuit,site,products:site?fishingCatch():fishingProducts(),gems:[],tools:()=>fishingEquipment(id),tool:p=>fishingSupplies(p,id).carried?ObjType.getId(method.tool):undefined,
    stock:bait===undefined?undefined:{items:[bait],minimum:1,target:28},
    candidates:player=>{
        if(!fishingSupplies(player,id).carried)return [];
        const spots:Npc[]=[],area=circuit.area;
        for(let x=area.minX&~7;x<=area.maxX;x+=8)for(let z=area.minZ&~7;z<=area.maxZ;z+=8)for(const npc of World.gameMap.getZone(x,z,0).getAllNpcsSafe())if(compatibleFishingSpot(npc,id)&&within(area,npc))spots.push(npc);
        const rivals=(n:Npc)=>[...World.playerLoop.all()].filter(p=>p!==player&&p.target===n).length;
        return spots.sort((a,b)=>distance(player,a)+rivals(a)*3-distance(player,b)-rivals(b)*3||a.nid-b.nid).map(npc=>({entity:npc,key:`npc:${npc.uid}:${npc.x}:${npc.z}`,uid:npc.uid,type:npc.type,x:npc.x,z:npc.z,level:npc.level,requiredLevel:method.level}));
    },
    valid:(target,player)=>{const npc=target.entity as Npc;return World.getNpc(npc.nid)===npc&&npc.uid===target.uid&&npc.x===target.x&&npc.z===target.z&&npc.level===player.level&&npc.type===target.type&&compatibleFishingSpot(npc,id);},
    interact:(player,target)=>fishingSupplies(player,id).carried&&npcAction(player,target.entity as Npc,method.op)
 };}
export class Fishing extends Gathering {
    constructor(player:Player,config:{bankWhenFull:boolean},budget:()=>boolean,discover:()=>boolean,event:(name:string,extra?:Record<string,unknown>)=>void,random:()=>number,tick:number,site?:TrainingSite){super(player,fishingMethod(site,player),config,budget,discover,event,random,tick);}
}
