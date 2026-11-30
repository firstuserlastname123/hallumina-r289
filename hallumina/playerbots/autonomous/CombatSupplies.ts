import DbRowType from '#/cache/config/DbRowType.js';
import DbTableType from '#/cache/config/DbTableType.js';
import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import type Player from '#/engine/entity/Player.js';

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
export const foodCount=(p:Player,inv=InvType.INV)=>[...foodMetadata().keys()].reduce((n,id)=>n+p.invTotal(inv,id),0);
export const health=(p:Player)=>({current:p.levels[3],maximum:p.baseLevels[3],percent:100*p.levels[3]/Math.max(1,p.baseLevels[3])});
