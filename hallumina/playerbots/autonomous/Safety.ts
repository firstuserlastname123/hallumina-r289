import HuntType from '#/cache/config/HuntType.js';
import NpcType from '#/cache/config/NpcType.js';
import VarPlayerType from '#/cache/config/VarPlayerType.js';
import { EntityLifeCycle } from '#/engine/entity/EntityLifeCycle.js';
import { HuntCheckNotTooStrong } from '#/engine/entity/hunt/HuntCheckNotTooStrong.js';
import { HuntModeType } from '#/engine/entity/hunt/HuntModeType.js';
import type Player from '#/engine/entity/Player.js';
import World from '#/engine/World.js';

type Position={x:number;z:number;level:number};
type Hazard=Position & {radius:number;ignoreAbove:number};
let hazards: Hazard[]|undefined;
function staticHazards() {
    if(hazards)return hazards;
    hazards=[];
    // One map-load metadata pass, never a per-player or per-tick world scan.
    for(const npc of World.npcs) {
        const type=NpcType.get(npc.type),hunt=HuntType.get(type.huntmode);
        if(npc.lifecycle!==EntityLifeCycle.RESPAWN || !hunt || hunt.type!==HuntModeType.PLAYER || !type.op?.some(op=>op?.toLowerCase()==='attack'))continue;
        const radius=type.wanderrange+type.huntrange;
        // Conservative spawn envelopes protect the open Draynor activity area.
        // Lumbridge's walls/river make these envelopes overestimate reachable
        // threats; its fixed approach is validated with actual native NPC AI.
        if(npc.startX+radius<2960 || npc.startX>3155 || npc.startZ+radius<3210 || npc.startZ-radius>3296)continue;
        hazards.push({x:npc.startX,z:npc.startZ,level:npc.startLevel,radius,ignoreAbove:hunt.checkNotTooStrong===HuntCheckNotTooStrong.OUTSIDE_WILDERNESS ? type.vislevel*2 : Infinity});
    }
    return hazards;
}
export function safeTile(tile: Position,player: Player) {
    const combat=player.getCombatLevel();
    return !staticHazards().some(h=>h.level===tile.level && combat<=h.ignoreAbove && Math.max(Math.abs(tile.x-h.x),Math.abs(tile.z-h.z))<=h.radius);
}
export function safeEscapeTile(start: Position,tile: Position,player: Player) {
    const combat=player.getCombatLevel();
    return !staticHazards().some(h=>{
        if(h.level!==tile.level || combat>h.ignoreAbove)return false;
        const from=Math.max(Math.abs(start.x-h.x),Math.abs(start.z-h.z));
        const to=Math.max(Math.abs(tile.x-h.x),Math.abs(tile.z-h.z));
        return to<=h.radius && (from>h.radius || to<from);
    });
}
export function nativeAttacker(player: Player) {
    const combat=VarPlayerType.getId('lastcombat'),aggressor=VarPlayerType.getId('aggressive_npc');
    if(combat<0 || aggressor<0)throw new Error('missing_native_combat_metadata');
    if(player.vars[combat]+8<World.currentTick)return null;
    const uid=player.vars[aggressor];
    if(uid<0)return null;
    const npc=World.getNpc(uid & 0xffff);
    return npc?.isActive && npc.uid===uid ? npc : null;
}
