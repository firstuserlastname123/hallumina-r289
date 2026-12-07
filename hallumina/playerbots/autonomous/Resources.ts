import DbRowType from '#/cache/config/DbRowType.js';
import DbTableType from '#/cache/config/DbTableType.js';
import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import type Player from '#/engine/entity/Player.js';
import type Loc from '#/engine/entity/Loc.js';
import World from '#/engine/World.js';

export type Tree = { level: number; product: number; xpTenths: number; axes: Set<number> };
let metadata: Map<number, Tree> | undefined;
export function treeMetadata() {
    if (metadata) return metadata;
    metadata = new Map();
    const table = DbTableType.getByName('woodcutting_trees');
    if (!table) throw new Error('missing_native_tree_table');
    const column = (name: string) => {
        const id = table.columnNames.indexOf(name);
        if (id < 0) throw new Error('missing_native_tree_column');
        return id;
    };
    const supported = new Set(['logs','oak_logs','willow_logs','yew_logs','magic_logs'].map(n=>ObjType.getId(n)));
    for (const row of DbRowType.getInTable(table.id)) {
        const product = Number(row.getValue(column('product'),0)[0]);
        if (!supported.has(product)) continue;
        const chances = row.columnValues[column('successchance')] ?? [];
        const axes = new Set(chances.filter((_,i)=>i%3===0).map(Number));
        if (!axes.size) continue;
        const data = { product, axes, level: Number(row.getValue(column('levelrequired'),0)[0]), xpTenths: Number(row.getValue(column('productexp'),0)[0]) };
        for (const id of row.columnValues[column('tree')]) metadata.set(Number(id),data);
    }
    return metadata;
}
export function resourceIds() { return [...new Set([...treeMetadata().values()].map(row=>row.product))]; }
export function axes() { return [...new Set([...treeMetadata().values()].flatMap(row=>[...row.axes]))]; }
export function usableAxe(player: Player): number | undefined {
    // The pin deliberately has no Woodcutting-level requirement for axes.
    // Native woodcutting_axe_checker checks inventory and the right-hand slot.
    const hand = player.invGetSlot(InvType.WORN,3)?.id;
    return axes().find(id => hand === id || player.invTotal(InvType.INV,id)>0);
}
export const resourceCount = (player: Player) => resourceIds().reduce((sum,id)=>sum+player.invTotal(InvType.INV,id),0);
export function protectedItems(player: Player,ids: number[]=resourceIds(),retain: ReadonlyMap<number,number>=new Map()) {
    const resources=new Set(ids);
    return JSON.stringify([InvType.INV,InvType.WORN].map(inv=>{
        const totals=new Map<number,number>();
        for (const item of player.getInventory(inv)?.items??[]) if(item) totals.set(item.id,(totals.get(item.id)??0)+item.count);
        return [inv,[...totals].flatMap(([id,total])=>{
        // Worn equipment is always protected, even if its ID is depositable.
            const count=inv===InvType.INV && resources.has(id) ? Math.min(total,retain.get(id)??0) : total;
            return count ? [[id,count]] : [];
        }).sort((a,b)=>a[0]-b[0])]; }));
}
export const treeKey = (loc: Loc) => `${loc.level}:${loc.x}:${loc.z}:${loc.type}`;
export function nearbyLocations(minX: number, maxX: number, minZ: number, maxZ: number): Loc[] {
    const result: Loc[] = [];
    for (let x=minX & ~7;x<=maxX;x+=8) for (let z=minZ & ~7;z<=maxZ;z+=8) {
        for (const loc of World.gameMap.getZone(x,z,0).getAllLocsSafe()) {
            if (loc.x>=minX && loc.x<=maxX && loc.z>=minZ && loc.z<=maxZ) result.push(loc);
        }
    }
    return result;
}
