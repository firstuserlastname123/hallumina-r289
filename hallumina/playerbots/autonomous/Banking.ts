import InvType from '#/cache/config/InvType.js';
import LocType from '#/cache/config/LocType.js';
import type Player from '#/engine/entity/Player.js';
import type Loc from '#/engine/entity/Loc.js';
import { bankVisible, cancelAction, inventoryAction, locationAction } from './NativeActions.js';
import { axes, nearbyLocations, resourceIds } from './Resources.js';
import { distance, routePermitted, training } from './Travel.js';
import { safeTile } from './Safety.js';

export type BankResult = 'working'|'complete'|'BANK_UNREACHABLE'|'BANK_REJECTED'|'BANK_FULL_OR_REJECTED'|'INVENTORY_BLOCKED'|'INVENTORY_CHANGED';
export class Banking {
    private booth?: Loc;
    private deadline=0;
    private next=0;
    private opened=false;
    private protectedItems?: string;
    deposits=0;
    deposited=0;
    constructor(private budget: ()=>boolean,private discover: ()=>boolean,private event: (name:string,extra?:Record<string,unknown>)=>void) {}
    private protectedSnapshot(player: Player) {
        const resources=new Set(resourceIds());
        return JSON.stringify([InvType.INV,InvType.WORN].map(inv=>[inv,[...(player.getInventory(inv)?.items ?? [])].filter(item=>item && !resources.has(item.id)).map(item=>[item!.id,item!.count]).sort((a,b)=>a[0]-b[0])]));
    }
    tick(player: Player,tick: number,retrieveAxe: boolean): BankResult {
        if (tick<this.next || player.delayed || player.protect || player.activeScript) return 'working';
        if (!this.protectedItems) this.protectedItems=this.protectedSnapshot(player);
        if (this.protectedItems!==this.protectedSnapshot(player)) { cancelAction(player); return 'INVENTORY_CHANGED'; }
        if (!this.booth) {
            if (!this.discover()) return 'working';
            this.booth=nearbyLocations(training.minX,training.maxX,training.minZ,training.maxZ).filter(loc=>LocType.get(loc.type).debugname==='bankbooth' && safeTile(loc,player)).sort((a,b)=>distance(player,a)-distance(player,b) || Math.hypot(player.x-a.x,player.z-a.z)-Math.hypot(player.x-b.x,player.z-b.z))[0];
            if (!this.booth) return 'BANK_UNREACHABLE';
        }
        if (!bankVisible(player)) {
            if (this.opened) return 'BANK_REJECTED';
            if (this.deadline) return tick>=this.deadline || (!player.target && !player.hasWaypoints()) ? 'BANK_UNREACHABLE' : 'working';
            if (!player.canAccess() || !this.budget()) return 'working';
            if (!locationAction(player,this.booth,2)) return 'BANK_REJECTED';
            if (!routePermitted(player,player.waypoints.filter((_,i)=>i<=player.waypointIndex).reverse())) { cancelAction(player); return 'BANK_UNREACHABLE'; }
            this.deadline=tick+100;
            this.event('bank_interaction',{x:this.booth.x,z:this.booth.z,type:this.booth.type});
            return 'working';
        }
        this.opened=true;
        const inv=player.getInventory(InvType.INV)!;
        for (const id of resourceIds()) {
            const slot=inv.items.findIndex(item=>item?.id===id);
            if (slot<0) continue;
            const before=player.invTotal(InvType.INV,id), bank=player.invTotal(InvType.getId('bank'),id);
            if (!inventoryAction(player,'bank_side:inv',slot,id,4)) return 'BANK_REJECTED';
            const moved=before-player.invTotal(InvType.INV,id);
            if (moved<=0) return 'BANK_FULL_OR_REJECTED';
            if (player.invTotal(InvType.getId('bank'),id)-bank!==moved) return 'INVENTORY_CHANGED';
            this.deposits++; this.deposited+=moved;
            this.event('native_deposit',{item:id,count:moved,inventory:player.invTotal(InvType.INV,id),bank:player.invTotal(InvType.getId('bank'),id)});
            this.next=tick+2; return 'working';
        }
        if (retrieveAxe) {
            const bank=player.getInventory(InvType.getId('bank'))!;
            const slot=bank.items.findIndex(item=>item && axes().includes(item.id));
            if (slot<0 || player.invFreeSpace(InvType.INV)<1) return 'INVENTORY_BLOCKED';
            const id=bank.items[slot]!.id, before=player.invTotal(InvType.getId('bank'),id);
            if (!inventoryAction(player,'bank_main:inv',slot,id,1) || player.invTotal(InvType.INV,id)<1 || before-player.invTotal(InvType.getId('bank'),id)!==1) return 'BANK_REJECTED';
            this.protectedItems=this.protectedSnapshot(player);
            this.event('native_tool_withdrawn',{item:id});
        }
        cancelAction(player);
        return player.invFreeSpace(InvType.INV)>0 ? 'complete' : 'INVENTORY_BLOCKED';
    }
}
