import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import type Player from '#/engine/entity/Player.js';
import NpcType from '#/cache/config/NpcType.js';
import {Travel,distance,type Tile} from './Travel.js';
import {safeTile} from './Safety.js';
export type ItemChange={inventory:number;id:number;count:number};
export type Items=Map<string,number>;
export function eventItems(p:Player):Items {
    const result:Items=new Map();
    for(const inv of [InvType.INV,InvType.WORN])for(const item of p.getInventory(inv)?.items??[])if(item){const key=`${inv}:${item.id}`;result.set(key,(result.get(key)??0)+item.count);}
    return result;
}
export function itemChanges(before:Items,after:Items):ItemChange[]{return [...new Set([...before.keys(),...after.keys()])].flatMap(key=>{const count=(after.get(key)??0)-(before.get(key)??0);const [inventory,id]=key.split(':').map(Number);return count?[{inventory,id,count}]:[];});}
// Update only protected-signature differences covered by verified receipts.
// An unrelated added item, even alongside a real event reward, remains a failure.
export function reconcileSignature(before:string,after:string,changes:readonly ItemChange[]):boolean {
    const parse=(s:string)=>new Map<string,number>((JSON.parse(s) as [number,[number,number][]][]).flatMap(([inv,items])=>items.map(([id,n])=>[`${inv}:${id}`,n] as const)));
    const expected=parse(before),actual=parse(after),allowed=new Map<string,number>();
    for(const c of changes){const key=`${c.inventory}:${c.id}`;allowed.set(key,(allowed.get(key)??0)+c.count);}
    return [...new Set([...expected.keys(),...actual.keys(),...allowed.keys()])].every(key=>{const difference=(actual.get(key)??0)-(expected.get(key)??0);return difference===(allowed.get(key)??0);});
}
export function reconcileItemReceipts(before:Items,after:Items,changes:readonly ItemChange[]):boolean {
    const allowed=new Map<string,number>();
    for(const c of changes){const key=`${c.inventory}:${c.id}`;allowed.set(key,(allowed.get(key)??0)+c.count);}
    return [...new Set([...before.keys(),...after.keys(),...allowed.keys()])].every(key=>(after.get(key)??0)-(before.get(key)??0)===(allowed.get(key)??0));
}
// Native death may move kept worn items into inventory and drop other items.
// It cannot explain a new item or an increase in the total owned quantity.
export function deathReceipt(changes:readonly ItemChange[]):boolean {
    if(!changes.length||changes.some(c=>c.inventory!==InvType.INV&&c.inventory!==InvType.WORN))return false;
    const totals=new Map<number,number>();
    for(const c of changes)totals.set(c.id,(totals.get(c.id)??0)+c.count);
    return [...totals.values()].every(n=>n<=0);
}
const boxRewards=new Set(['coins','uncut_sapphire','uncut_emerald','uncut_ruby','uncut_diamond','keyhalf1','keyhalf2']);
export function boxReceipt(changes:readonly ItemChange[],boxBefore:number):boolean {
    const box=ObjType.getId('macro_cube');
    if(changes.some(c=>c.inventory!==InvType.INV))return false;
    const cube=changes.find(c=>c.id===box);
    if(!cube)return changes.length===0;
    const other=changes.filter(c=>c.id!==box);
    if(cube.count===1)return other.length===0; // native replication/negative test
    if(cube.count!==-1)return false;
    if(boxBefore>1)return other.length===0;
    if(other.length!==1)return false;
    const reward=other[0],name=ObjType.get(reward.id).debugname??'';
    return boxRewards.has(name)&&(name==='coins'?[80,160,240,320,640].includes(reward.count):reward.count===1);
}

// Conservative policy: use ordinary movement rather than fight a scaling event
// NPC. Only the activity's existing movement policy can authorize a destination.
export class EventEscape {
    private travel:Travel;
    private candidates:Tile[]=[];
    private destination?:Tile;
    private failures=0;
    constructor(p:Player,n:Tile&{type:number},private started:number,budget:()=>boolean,permitted:(tile:Tile)=>boolean,rangeOverride?:number){
        this.travel=new Travel(budget,permitted);
        const range=rangeOverride??NpcType.get(n.type).maxrange;
        for(const radius of [8,16,24,32])for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]){
            const tile={x:p.x+dx*radius,z:p.z+dz*radius,level:p.level};
            if(permitted(tile)&&safeTile(tile,p)&&distance(n,tile)>Math.min(32,range+3))this.candidates.push(tile);
        }
        this.candidates.sort((a,b)=>distance(p,a)-distance(p,b));
    }
    tick(p:Player,tick:number):'working'|'arrived'|'failed'{
        if(tick-this.started>180||this.failures>=4)return 'failed';
        if(p.activeScript||p.protect||p.delayed)return 'working';
        p.clearPendingAction();
        if(!this.destination){this.destination=this.candidates.shift();if(!this.destination)return 'failed';}
        const result=this.travel.tick(p,tick,this.destination,true);
        if(result==='failed'){this.destination=undefined;this.failures++;this.travel.cancel();return 'working';}
        return result==='arrived'?'arrived':'working';
    }
}
