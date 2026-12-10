import InvType from '#/cache/config/InvType.js';
import LocType from '#/cache/config/LocType.js';
import ObjType from '#/cache/config/ObjType.js';
import type Player from '#/engine/entity/Player.js';
import {PlayerStat} from '#/engine/entity/PlayerStat.js';
import World from '#/engine/World.js';
import {acknowledgeWoodcuttingLevel, cancelAction, useItemOnLocation} from './NativeActions.js';
import {safeTile, nativeAttacker} from './Safety.js';
import {distance, type TravelPolicy} from './Travel.js';

export const draynorFireplace = {x:3100,z:3256,level:0};
export const shrimpRecipe = {raw:317,cooked:315,burnt:323,level:1};
const idleTicks = 32;

function ingredients(p: Player) {
    return {
        raw:p.invTotal(InvType.INV,shrimpRecipe.raw),
        cooked:p.invTotal(InvType.INV,shrimpRecipe.cooked),
        burnt:p.invTotal(InvType.INV,shrimpRecipe.burnt),
        xp:p.stats[PlayerStat.COOKING]
    };
}

export type CookingResult = 'working' | 'cooked' | 'burnt' | 'NO_RAW_FOOD' | 'COOKING_LEVEL_REQUIRED' |
    'COOKING_SITE_UNREACHABLE' | 'COOKING_REJECTED' | 'COOKING_INTERRUPTED' | 'INVENTORY_CHANGED';

export class Cooking {
    private pending?: {before:ReturnType<typeof ingredients>; deadline:number};
    readonly metrics = {attempts:0,successes:0,burns:0,xpTenths:0,rawConsumed:0,prepared:0};

    constructor(private budget:()=>boolean,private permitted:TravelPolicy) {}

    tick(p:Player,tick:number):CookingResult {
        if (!p.isActive || p.loggingOut || !p.levels[PlayerStat.HITPOINTS] || nativeAttacker(p)) {
            this.stop(p);
            return 'COOKING_INTERRUPTED';
        }
        const current=ingredients(p);
        if (this.pending) {
            const {before,deadline}=this.pending;
            if (before.raw!==current.raw || before.cooked!==current.cooked || before.burnt!==current.burnt || before.xp!==current.xp) {
                const success=current.cooked===before.cooked+1 && current.burnt===before.burnt && current.xp>before.xp;
                const burn=current.cooked===before.cooked && current.burnt===before.burnt+1 && current.xp===before.xp;
                this.pending=undefined;
                if (current.raw!==before.raw-1 || (!success && !burn)) return 'INVENTORY_CHANGED';
                this.metrics.rawConsumed++;
                this.metrics.xpTenths+=current.xp-before.xp;
                if (burn) {this.metrics.burns++;return 'burnt';}
                this.metrics.successes++;
                this.metrics.prepared++;
                return 'cooked';
            }
            if (tick<deadline && (p.target || p.hasWaypoints() || p.activeScript || p.delayed)) return 'working';
            this.stop(p);
            return 'COOKING_REJECTED';
        }
        if (p.activeScript) {acknowledgeWoodcuttingLevel(p);return 'working';}
        if (p.delayed || p.protect || !p.canAccess()) return 'working';
        if (p.levels[PlayerStat.COOKING]<shrimpRecipe.level) return 'COOKING_LEVEL_REQUIRED';
        if (!current.raw) return 'NO_RAW_FOOD';
        if (p.level!==draynorFireplace.level || distance(p,draynorFireplace)>15 || !safeTile(p,p) || !this.permitted(p)) return 'COOKING_SITE_UNREACHABLE';
        if (!this.budget()) return 'working';
        const {x,z,level}=draynorFireplace;
        const loc=World.getLoc(x,z,level,LocType.getId('fireplace'));
        if (!loc || !safeTile(loc,p) || ObjType.getId('raw_shrimp')!==shrimpRecipe.raw ||
            ObjType.getId('shrimp')!==shrimpRecipe.cooked || ObjType.getId('burntfish1')!==shrimpRecipe.burnt) return 'COOKING_SITE_UNREACHABLE';
        const slot=p.getInventory(InvType.INV)!.items.findIndex(i=>i?.id===shrimpRecipe.raw);
        this.metrics.attempts++;
        if (!useItemOnLocation(p,loc,slot,shrimpRecipe.raw,this.permitted)) return 'COOKING_REJECTED';
        this.pending={before:current,deadline:tick+idleTicks};
        return 'working';
    }

    stop(p:Player) {
        if (this.pending) cancelAction(p);
        this.pending=undefined;
    }
}
