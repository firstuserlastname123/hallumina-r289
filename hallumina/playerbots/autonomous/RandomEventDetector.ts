import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import NpcType from '#/cache/config/NpcType.js';
import LocType from '#/cache/config/LocType.js';
import type Player from '#/engine/entity/Player.js';
import type Loc from '#/engine/entity/Loc.js';
import type Npc from '#/engine/entity/Npc.js';
import World from '#/engine/World.js';
import {npcVar,playerVar} from './CombatTargets.js';
import {generalEvents,npcEvent,type EventKind} from './RandomEventRegistry.js';
export type Detection={kind:EventKind;id:number;npc?:Npc;reason?:string};
export const eventOwner=(p:Player,n:Npc)=>(npcVar(n,'npc_macro_event_target')>>>0)===(p.uid>>>0);
export function detectEvent(p:Player,discover:()=>boolean):Detection|null {
    const id=playerVar(p,'macro_event');
    if(p.level===0&&(p.x>>6)===31&&(p.z>>6)===74)return {kind:'mime',id};
    if(p.level===0&&(p.x>>6)===45&&(p.z>>6)===71)return {kind:'maze',id};
    // Check current private NPC before an inventory puzzle: native threats and
    // warning deadlines still run while a box is being carried.
    for(const uid of [playerVar(p,'macro_event_uid'),playerVar(p,'aggressive_npc')]){
        const n=World.getNpc(uid&0xffff);
        if(n?.isActive&&n.uid===uid&&eventOwner(p,n)){
            const kind=npcEvent(NpcType.get(n.type).debugname??'');
            if(kind)return {kind:id>0?(generalEvents[id]??kind):kind,id,npc:n};
        }
    }
    if(id>0)return {kind:generalEvents[id]??'unknown',id};
    if(p.target&&'nid' in p.target){const n=p.target as Npc;const kind=npcEvent(NpcType.get(n.type).debugname??'');if(kind&&(['ent','big_fish','whirlpool'].includes(kind)||eventOwner(p,n)))return {kind,id,npc:n};}
    if(p.target&&'shape' in p.target&&/macro_gas/.test(LocType.get((p.target as Loc).type).debugname??''))return {kind:'mining_gas',id};
    if(discover())for(let x=(p.x-15)&~7;x<=p.x+15;x+=8)for(let z=(p.z-15)&~7;z<=p.z+15;z+=8){
        for(const n of World.gameMap.getZone(x,z,p.level).getAllNpcsSafe()){
            if(!n.isActive||n.level!==p.level||Math.max(Math.abs(n.x-p.x),Math.abs(n.z-p.z))>15||!eventOwner(p,n))continue;
            const kind=npcEvent(NpcType.get(n.type).debugname??'');if(kind)return {kind,id,npc:n};
        }
    }
    if(p.invTotal(InvType.INV,ObjType.getId('macro_cube'))>0)return {kind:'box',id};
    for(const [name,kind] of [['macro_hatchethandle','lost_axe'],['macro_pickaxehandle','lost_pickaxe']] as const)if(p.invTotal(InvType.INV,ObjType.getId(name))+p.invTotal(InvType.WORN,ObjType.getId(name))>0)return {kind,id};
    for(const item of [...p.getInventory(InvType.INV)?.items??[],...p.getInventory(InvType.WORN)?.items??[]])if(item&&(ObjType.get(item.id).debugname??'').startsWith('macro_broken_'))return {kind:(ObjType.get(item.id).debugname??'').includes('pickaxe')?'lost_pickaxe':'lost_axe',id,reason:'DAMAGED_TOOL_REQUIRES_NATIVE_REPAIR'};
    return null;
}
