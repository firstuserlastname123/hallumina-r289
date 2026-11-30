import type Player from '#/engine/entity/Player.js';
import type Loc from '#/engine/entity/Loc.js';
import Component from '#/cache/config/Component.js';
import LocType from '#/cache/config/LocType.js';
import { findPathToLoc } from '#/engine/GameMap.js';
import OpLocHandler from '#/network/game/client/handler/OpLocHandler.js';
import OpLoc from '#/network/game/client/model/OpLoc.js';
import InvButtonHandler from '#/network/game/client/handler/InvButtonHandler.js';
import InvButton from '#/network/game/client/model/InvButton.js';
import ResumePauseButtonHandler from '#/network/game/client/handler/ResumePauseButtonHandler.js';
import ResumePauseButton from '#/network/game/client/model/ResumePauseButton.js';
import ScriptState from '#/engine/script/ScriptState.js';

// Invoke decoded gameplay requests, never encode/inject packets or call labels.
// Callers hold the shared route budget. With clientRoutefinder enabled, normal
// clients supply their own op-click route. Use the native server loc routefinder
// for that route, then let Player.processInteraction validate range and dispatch.
const locations = new OpLocHandler();
const inventory = new InvButtonHandler();
export function locationAction(player: Player, loc: Loc, op: number): boolean {
    if (!player.isActive || player.loggingOut || !player.canAccess() || player.activeScript || op < 1 || op > 5) return false;
    // NetworkPlayer updates this scene origin in updateMap(); a headless Player
    // has no scene output. Give the shared visibility guard the same local view.
    player.originX = player.x; player.originZ = player.z;
    if (!locations.handle(new OpLoc(op, loc.x, loc.z, loc.type), player)) return false;
    player.run = 0;
    const type = LocType.get(loc.type);
    player.queueWaypoints(findPathToLoc(player.level,player.x,player.z,loc.x,loc.z,player.width,loc.width,loc.length,loc.angle,loc.shape,type.forceapproach));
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
