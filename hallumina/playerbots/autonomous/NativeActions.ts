import type Player from '#/engine/entity/Player.js';
import type Loc from '#/engine/entity/Loc.js';
import type Npc from '#/engine/entity/Npc.js';
import type Obj from '#/engine/entity/Obj.js';
import World from '#/engine/World.js';
import * as rsbuf from '#/network/rsbuf/index.js';
import { findPathToEntity } from '#/engine/GameMap.js';
import OpNpcHandler from '#/network/game/client/handler/OpNpcHandler.js';
import OpNpc from '#/network/game/client/model/OpNpc.js';
import Component from '#/cache/config/Component.js';
import LocType from '#/cache/config/LocType.js';
import { findPathToLoc, reachedLoc } from '#/engine/GameMap.js';
import OpLocHandler from '#/network/game/client/handler/OpLocHandler.js';
import OpLocUHandler from '#/network/game/client/handler/OpLocUHandler.js';
import OpLocU from '#/network/game/client/model/OpLocU.js';
import OpLoc from '#/network/game/client/model/OpLoc.js';
import InvButtonHandler from '#/network/game/client/handler/InvButtonHandler.js';
import InvButton from '#/network/game/client/model/InvButton.js';
import ResumePauseButtonHandler from '#/network/game/client/handler/ResumePauseButtonHandler.js';
import ResumePauseButton from '#/network/game/client/model/ResumePauseButton.js';
import ScriptState from '#/engine/script/ScriptState.js';
import {findPath} from '#/engine/GameMap.js';
import OpObjHandler from '#/network/game/client/handler/OpObjHandler.js';
import OpObj from '#/network/game/client/model/OpObj.js';
import OpHeldHandler from '#/network/game/client/handler/OpHeldHandler.js';
import OpHeld from '#/network/game/client/model/OpHeld.js';
import {CoordGrid} from '#/engine/CoordGrid.js';
import {routePermitted,type TravelPolicy} from './Travel.js';
import OpHeldUHandler from '#/network/game/client/handler/OpHeldUHandler.js';
import OpHeldU from '#/network/game/client/model/OpHeldU.js';

// Invoke decoded gameplay requests, never encode/inject packets or call labels.
// Callers hold the shared route budget. With clientRoutefinder enabled, normal
// clients supply their own op-click route. Use the native server loc routefinder
// for that route, then let Player.processInteraction validate range and dispatch.
const locations = new OpLocHandler();
const inventory = new InvButtonHandler();
const npcs = new OpNpcHandler();
export function npcAction(player: Player, npc: Npc, op: number): boolean {
    if (!player.isActive || World.getPlayer(player.slot)!==player || player.loggingOut || !player.canAccess() || player.activeScript || !Number.isInteger(op) || op < 1 || op > 5 || World.getNpc(npc.nid) !== npc || !npc.isActive || npc.level !== player.level || Math.max(Math.abs(player.x-npc.x),Math.abs(player.z-npc.z))>15) return false;
    // Populate the ordinary observer list with the same native scene calculation
    // used by NetworkPlayer.updateNpcs. No packet is sent or injected. World has
    // computed current rsbuf positions at the end of the preceding world turn.
    rsbuf.npcInfo(0, player.slot, 0, 0, false);
    if (!npcs.handle(new OpNpc(op, npc.nid), player)) return false;
    player.run = 0;
    player.queueWaypoints(findPathToEntity(player.level, player.x, player.z, npc.x, npc.z, player.width, npc.width, npc.length));
    return true;
}
export function locationAction(player: Player, loc: Loc, op: number, requireReachable = false): boolean {
    if (!player.isActive || player.loggingOut || !player.canAccess() || player.activeScript || op < 1 || op > 5) return false;
    // NetworkPlayer updates this scene origin in updateMap(); a headless Player
    // has no scene output. Give the shared visibility guard the same local view.
    player.originX = player.x; player.originZ = player.z;
    if (!World.getLoc(loc.x, loc.z, player.level, loc.type)) return false;
    const type = LocType.get(loc.type);
    if (!type) return false;
    const route = findPathToLoc(player.level,player.x,player.z,loc.x,loc.z,player.width,loc.width,loc.length,loc.angle,loc.shape,type.forceapproach);
    const end = route.length ? CoordGrid.unpackCoord(route[route.length - 1]) : player;
    if (requireReachable && !reachedLoc(player.level,end.x,end.z,loc.x,loc.z,loc.width,loc.length,player.width,loc.angle,loc.shape,type.forceapproach)) return false;
    if (!locations.handle(new OpLoc(op, loc.x, loc.z, loc.type), player)) return false;
    player.run = 0;
    player.queueWaypoints(route);
    return true;
}
export function inventoryAction(player: Player, component: string, slot: number, obj: number, op: number): boolean {
    if (!player.isActive || player.loggingOut || player.delayed || player.protect || player.activeScript || op < 1 || op > 4) return false;
    const id = Component.getId(component);
    if (id < 0) return false;
    return inventory.handle(new InvButton(op, obj, slot, id), player);
}
export function bankVisible(player: Player): boolean {
    const main = Component.getByName('bank_main:inv');
    const side = Component.getByName('bank_side:inv');
    return Boolean(main && side && player.isComponentVisible(main) && player.isComponentVisible(side));
}
const objects=new OpObjHandler(),held=new OpHeldHandler();
export function groundAction(player:Player,obj:Obj,permitted:TravelPolicy):boolean {
    if(!player.isActive||World.getPlayer(player.slot)!==player||player.loggingOut||!player.canAccess()||player.activeScript||player.protect||obj.level!==player.level||!obj.isValid(player.hash64)||World.getObj(obj.x,obj.z,obj.level,obj.type,player.hash64)!==obj||Math.max(Math.abs(player.x-obj.x),Math.abs(player.z-obj.z))>15)return false;
    const route=findPath(player.level,player.x,player.z,obj.x,obj.z);
    const end=route.length?CoordGrid.unpackCoord(route[route.length-1]):player;
    // This initial policy takes floor drops only. Refuse nearest-tile fallback,
    // even if a different native table-pickup action could reach an adjacent tile.
    if(end.x!==obj.x||end.z!==obj.z||!routePermitted(player,route,false,permitted))return false;
    player.originX=player.x;player.originZ=player.z;
    if(!objects.handle(new OpObj(3,obj.x,obj.z,obj.type),player))return false;
    player.run=0;player.queueWaypoints(route);return true;
}
export function heldAction(player:Player,slot:number,obj:number,op=1):boolean {
    if(!player.isActive||World.getPlayer(player.slot)!==player||player.loggingOut||player.delayed||player.protect||player.activeScript||!Number.isInteger(op)||op<1||op>5||!Number.isInteger(slot))return false;
    const component=Component.getId('inventory:inv');
    return component>=0&&held.handle(new OpHeld(op,obj,slot,component),player);
}
export function cancelAction(player: Player) {
    // Normal movement cancellation closes interfaces and clears interaction.
    // Suspended protected scripts resume/finish in the native World loop.
    player.clearPendingAction(); player.clearWaypoints();
}
export function acknowledgeWoodcuttingLevel(player: Player): boolean {
    const script = player.activeScript;
    if (!script || script.execution!==ScriptState.PAUSEBUTTON || !(script.script.fileName.includes('levelup') || script.frames.slice(0,script.fp).some(frame=>frame.script.fileName.includes('levelup')))) return false;
    return new ResumePauseButtonHandler().handle(new ResumePauseButton(),player);
}

// Native inventory Use-on-item, including its visibility/listener/slot guards.
export function heldUse(p:Player,slot:number,obj:number,useSlot:number,useObj:number){
    if(!p.isActive||World.getPlayer(p.slot)!==p||p.loggingOut||p.delayed||p.protect||p.activeScript)return false;
    const com=Component.getId('inventory:inv');
    return com>=0&&new OpHeldUHandler().handle(new OpHeldU(obj,slot,com,useObj,useSlot,com),p);
}

const locationUse = new OpLocUHandler();
export function useItemOnLocation(player: Player, loc: Loc, slot: number, item: number, permitted: TravelPolicy): boolean {
    if (!player.isActive || World.getPlayer(player.slot)!==player || player.loggingOut || !player.canAccess() ||
        player.protect || player.activeScript || player.level!==loc.level || !loc.isValid() ||
        World.getLoc(loc.x,loc.z,loc.level,loc.type)!==loc || Math.max(Math.abs(player.x-loc.x),Math.abs(player.z-loc.z))>15) return false;
    const component=Component.getId('inventory:inv'), type=LocType.get(loc.type);
    if (component<0 || !type) return false;
    const route=findPathToLoc(player.level,player.x,player.z,loc.x,loc.z,player.width,loc.width,loc.length,loc.angle,loc.shape,type.forceapproach);
    const end=route.length ? CoordGrid.unpackCoord(route[route.length-1]) : player;
    if (!permitted(player) || !permitted(end) || !routePermitted(player,route,false,permitted) ||
        !reachedLoc(player.level,end.x,end.z,loc.x,loc.z,loc.width,loc.length,player.width,loc.angle,loc.shape,type.forceapproach)) return false;
    player.originX=player.x;
    player.originZ=player.z;
    if (!locationUse.handle(new OpLocU(loc.x,loc.z,loc.type,item,slot,component),player)) return false;
    player.run=0;
    player.queueWaypoints(route);
    return true;
}
