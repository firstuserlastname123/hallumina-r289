import DbRowType from '#/cache/config/DbRowType.js';
import DbTableType from '#/cache/config/DbTableType.js';
import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import type Player from '#/engine/entity/Player.js';
import {heldAction} from './NativeActions.js';
import {playerVar} from './CombatTargets.js';

let foods:Map<number,number>|undefined;
export function foodMetadata(){
    if(foods)return foods;
    const table=DbTableType.getByName('consume_table');if(!table)throw new Error('missing_native_food_table');
    const consumable=table.columnNames.indexOf('consumable'),heals=table.columnNames.indexOf('stat_heal');
    if(consumable<0||heals<0)throw new Error('missing_native_food_columns');
    foods=new Map();
    for(const name of ['shrimp','bread']){
        const id=ObjType.getId(name),row=DbRowType.getInTable(table.id).find(r=>r.columnValues[consumable]?.includes(id));
        const heal=row?.columnValues[heals];
        if(!heal||heal.length!==3||Number(heal[0])!==3||Number(heal[1])<=0||Number(heal[2])!==0||ObjType.get(id).iop[0]?.toLowerCase()!=='eat')throw new Error('unsupported_native_food');
        foods.set(id,Number(heal[1]));
    }
    return foods;
}
// Only verified native prepared food, with its exact consume_table healing.
// Inventory defaults to carried supplies; a bank is never immediate healing.
export const foodHealing=(p:Player,inv=InvType.INV)=>[...foodMetadata()].reduce((n,[id,hp])=>n+p.invTotal(inv,id)*hp,0);
export const foodCount=(p:Player,inv=InvType.INV)=>[...foodMetadata().keys()].reduce((n,id)=>n+p.invTotal(inv,id),0);
export const health=(p:Player)=>({current:p.levels[3],maximum:p.baseLevels[3],percent:100*p.levels[3]/Math.max(1,p.baseLevels[3])});
export function eatFood(p:Player,tick:number,budget:()=>boolean):{result:'ate'|'cooldown'|'blocked'|'none'|'rejected';item?:number;healed?:number}{
    const hp=health(p);
    if(hp.current>=hp.maximum||playerVar(p,'eat_delay')>=tick)return {result:'cooldown'};
    if(p.delayed||p.protect||p.activeScript)return {result:'blocked'};
    const food=[...foodMetadata()].filter(([id])=>p.invTotal(InvType.INV,id)>0).sort((a,b)=>Math.max(0,a[1]-(hp.maximum-hp.current))-Math.max(0,b[1]-(hp.maximum-hp.current))||b[1]-a[1])[0];
    if(!food)return {result:'none'};
    if(!budget())return {result:'blocked'};
    const [id]=food,before=p.invTotal(InvType.INV,id),slot=p.getInventory(InvType.INV)!.items.findIndex(i=>i?.id===id);
    if(!heldAction(p,slot,id))return {result:'rejected'};
    const healed=p.levels[3]-hp.current;
    if(p.invTotal(InvType.INV,id)===before-1&&healed>0)return {result:'ate',item:id,healed};
    return {result:'rejected'};
}
