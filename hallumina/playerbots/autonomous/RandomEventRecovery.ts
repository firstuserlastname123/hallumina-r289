import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import type Player from '#/engine/entity/Player.js';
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
