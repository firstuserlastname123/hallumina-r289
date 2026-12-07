import DbRowType from '#/cache/config/DbRowType.js';
import DbTableType from '#/cache/config/DbTableType.js';
import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import ParamType from '#/cache/config/ParamType.js';
import { ParamHelper } from '#/cache/config/ParamHelper.js';
import type Player from '#/engine/entity/Player.js';

export type Rock = {level:number;product:number;xpTenths:number};
let metadata: Map<number,Rock>|undefined;
export function rockMetadata() {
    if(metadata)return metadata;
    const table=DbTableType.getByName('mining_table');
    if(!table)throw new Error('missing_native_mining_table');
    const column=(name:string)=>{const index=table.columnNames.indexOf(name);if(index<0)throw new Error('missing_native_mining_column');return index;};
    const supported=new Set(['copper_ore','tin_ore','clay','iron_ore','silver_ore','coal','gold_ore','mithril_ore','adamantite_ore'].map(name=>ObjType.getId(name)));
    const result=new Map<number,Rock>();
    for(const row of DbRowType.getInTable(table.id)){
        const product=Number(row.getValue(column('rock_output'),0)[0]);
        if(!supported.has(product))continue;
        const data={product,level:Number(row.getValue(column('rock_level'),0)[0]),xpTenths:Number(row.getValue(column('rock_exp'),0)[0])};
        for(const id of row.columnValues[column('rock')])result.set(Number(id),data);
    }
    if(!result.size)throw new Error('missing_supported_rocks');
    metadata=result;return metadata;
}
export const miningGems=()=>['uncut_sapphire','uncut_emerald','uncut_ruby','uncut_diamond'].map(name=>ObjType.getId(name));
export const miningProducts=()=>[...new Set([...rockMetadata().values()].map(rock=>rock.product)),...miningGems()];
export function pickaxes(player:Player) {
    const requirement=ParamType.getByName('levelrequire');
    if(!requirement)throw new Error('missing_native_pickaxe_requirement');
    // Same precedence as pinned pickaxe_checker; current level, not base level.
    return ['rune_pickaxe','adamant_pickaxe','mithril_pickaxe','steel_pickaxe','iron_pickaxe','bronze_pickaxe'].map(name=>ObjType.getId(name)).filter(id=>player.levels[14]>=ParamHelper.getIntParam(requirement.id,ObjType.get(id),requirement.defaultInt));
}
export function usablePickaxe(player:Player) {
    const hand=player.invGetSlot(InvType.WORN,3)?.id;
    return pickaxes(player).find(id=>id===hand || player.invTotal(InvType.INV,id)>0);
}
