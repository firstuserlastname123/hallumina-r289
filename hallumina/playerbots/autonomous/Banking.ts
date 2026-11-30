import InvType from '#/cache/config/InvType.js';
import LocType from '#/cache/config/LocType.js';
import type Player from '#/engine/entity/Player.js';
import type Loc from '#/engine/entity/Loc.js';
import { bankVisible, cancelAction, inventoryAction, locationAction } from './NativeActions.js';
import { axes, nearbyLocations, protectedItems, resourceIds } from './Resources.js';
import { distance, routePermitted, training, permittedTravel, type TravelPolicy } from './Travel.js';
import { safeTile } from './Safety.js';

export type BankResult = 'working'|'complete'|'BANK_UNREACHABLE'|'BANK_REJECTED'|'BANK_FULL_OR_REJECTED'|'INVENTORY_BLOCKED'|'INVENTORY_CHANGED';
export type BankPolicy = { resources: number[]; tools: (player: Player)=>number[]; retain?: ReadonlyMap<number,number>; area: typeof training; permitted: TravelPolicy };
export class Banking {
    private booth?: Loc;
    private deadline=0;
    private next=0;
    private opened=false;
    private protectedItems?: string;
    deposits=0;
    deposited=0;
    constructor(private budget: ()=>boolean,private discover: ()=>boolean,private event: (name:string,extra?:Record<string,unknown>)=>void,private policy: BankPolicy={resources:resourceIds(),tools:axes,area:training,permitted:permittedTravel}) {}
    private protectedSnapshot(player: Player) {
        return protectedItems(player,this.policy.resources,this.policy.retain);
    }
    tick(player: Player,tick: number,retrieveAxe: boolean): BankResult {
        if (tick<this.next || player.delayed || player.protect || player.activeScript) return 'working';
        if (!this.protectedItems) this.protectedItems=this.protectedSnapshot(player);
        if (this.protectedItems!==this.protectedSnapshot(player)) { cancelAction(player); return 'INVENTORY_CHANGED'; }
        if (!this.booth) {
            if (!this.discover()) return 'working';
            const area=this.policy.area;
            this.booth=nearbyLocations(area.minX,area.maxX,area.minZ,area.maxZ).filter(loc=>LocType.get(loc.type).debugname==='bankbooth' && loc.isValid() && safeTile(loc,player)).sort((a,b)=>distance(player,a)-distance(player,b) || Math.hypot(player.x-a.x,player.z-a.z)-Math.hypot(player.x-b.x,player.z-b.z))[0];
            if (!this.booth) return 'BANK_UNREACHABLE';
        }
        if (!bankVisible(player)) {
            if (this.opened) return 'BANK_REJECTED';
            if (this.deadline) return tick>=this.deadline || (!player.target && !player.hasWaypoints()) ? 'BANK_UNREACHABLE' : 'working';
            if (!player.canAccess() || !this.budget()) return 'working';
            if (!locationAction(player,this.booth,2)) return 'BANK_REJECTED';
            if (!routePermitted(player,player.waypoints.filter((_,i)=>i<=player.waypointIndex).reverse(),false,this.policy.permitted)) { cancelAction(player); return 'BANK_UNREACHABLE'; }
            this.deadline=tick+100;
            this.event('bank_interaction',{x:this.booth.x,z:this.booth.z,type:this.booth.type});
            return 'working';
        }
        this.opened=true;
        const inv=player.getInventory(InvType.INV)!;
        for (const id of this.policy.resources) {
            const slot=inv.items.findIndex(item=>item?.id===id);
            if (slot<0) continue;
            const before=player.invTotal(InvType.INV,id), bank=player.invTotal(InvType.getId('bank'),id);
            const retained=this.policy.retain?.get(id)??0;
            if (before<=retained) continue;
            // A baseline gem in the same item stack remains protected. Native
            // Deposit-1 handles the earned excess without an unrestricted move.
            if (!inventoryAction(player,'bank_side:inv',slot,id,retained>0?1:4)) return 'BANK_REJECTED';
            const moved=before-player.invTotal(InvType.INV,id);
            if (moved<=0) return 'BANK_FULL_OR_REJECTED';
            if (player.invTotal(InvType.getId('bank'),id)-bank!==moved || before-moved<retained) return 'INVENTORY_CHANGED';
            this.deposits++; this.deposited+=moved;
            this.event('native_deposit',{item:id,count:moved,inventory:player.invTotal(InvType.INV,id),bank:player.invTotal(InvType.getId('bank'),id)});
            this.next=tick+2; return 'working';
        }
        if (retrieveAxe) {
            const bank=player.getInventory(InvType.getId('bank'))!;
            const slot=bank.items.findIndex(item=>item && this.policy.tools(player).includes(item.id));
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
