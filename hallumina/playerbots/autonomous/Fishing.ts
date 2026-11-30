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

export const fishingTools=()=>[ObjType.getId('net')];
export const usableNet=(player:Player)=>fishingTools().find(id=>player.invTotal(InvType.INV,id)>0);
export const fishingProducts=()=>['raw_shrimp','raw_anchovies'].map(name=>ObjType.getId(name));
const compatible=(npc:Npc)=>npc.isActive && NpcType.get(npc.type).debugname==='0_48_50_saltfish' && NpcType.get(npc.type).op?.[0]?.toLowerCase()==='net';
export function fishingMethod():GatheringMethod{return {
    activity:'fishing',stat:10,circuit:fishingCircuit,products:fishingProducts(),gems:[],tools:fishingTools,tool:usableNet,
    candidates:player=>{
        const spots:Npc[]=[];
        // Only the live zones containing Draynor's permitted movement coordinates.
        for(let x=3080;x<=3088;x+=8)for(let z=3224;z<=3232;z+=8)for(const npc of World.gameMap.getZone(x,z,0).getAllNpcsSafe())if(compatible(npc)&&within(fishingCircuit.area,npc))spots.push(npc);
        return spots.sort((a,b)=>distance(player,a)-distance(player,b)||a.nid-b.nid).map(npc=>({entity:npc,key:`npc:${npc.uid}:${npc.x}:${npc.z}`,uid:npc.uid,type:npc.type,x:npc.x,z:npc.z,level:npc.level,requiredLevel:1}));
    },
    valid:(target,player)=>{const npc=target.entity as Npc;return World.getNpc(npc.nid)===npc&&npc.uid===target.uid&&npc.x===target.x&&npc.z===target.z&&npc.level===player.level&&npc.type===target.type&&compatible(npc);},
    interact:(player,target)=>npcAction(player,target.entity as Npc,1)
};}
export class Fishing extends Gathering {
    constructor(player:Player,config:{bankWhenFull:boolean},budget:()=>boolean,discover:()=>boolean,event:(name:string,extra?:Record<string,unknown>)=>void,random:()=>number,tick:number){super(player,fishingMethod(),config,budget,discover,event,random,tick);}
}
