import InvType from '#/cache/config/InvType.js';
import LocType from '#/cache/config/LocType.js';
import ObjType from '#/cache/config/ObjType.js';
import type Player from '#/engine/entity/Player.js';
import type Loc from '#/engine/entity/Loc.js';
import { bankVisible, cancelAction, inventoryAction, locationAction } from './NativeActions.js';
import { axes, nearbyLocations, protectedItems, resourceIds } from './Resources.js';
import { distance, routePermitted, training, permittedTravel, type TravelPolicy } from './Travel.js';
import { safeTile } from './Safety.js';

export type BankResult = 'working'|'complete'|'BANK_UNREACHABLE'|'BANK_REJECTED'|'BANK_FULL_OR_REJECTED'|'INVENTORY_BLOCKED'|'INVENTORY_CHANGED'|'MISSING_TOOL'|'NO_FOOD'|'NO_SUPPLIES';
export type BankPolicy = { resources: number[]; tools: (player: Player)=>number[]; retain?: ReadonlyMap<number,number>; area: typeof training; permitted: TravelPolicy; allowFullStock?:boolean; stock?:{items:number[];minimum:number;target:number;kind?:'bait'|'raw'|'acquisition'} };
export class Banking {
    private booth?: Loc;
    private deadline=0;
    private next=0;
    private opened=false;
    private retries=0;
    private failedBooths=new Set<Loc>();
    private protectedItems?: string;
    deposits=0;
    deposited=0;
    withdrawn=0;
    depositedByItem:Record<number,number>={};
    withdrawnByItem:Record<number,number>={};
    constructor(private budget: ()=>boolean,private discover: ()=>boolean,private event: (name:string,extra?:Record<string,unknown>)=>void,private policy: BankPolicy={resources:resourceIds(),tools:axes,area:training,permitted:permittedTravel}) {if(policy.stock?.items.some(id=>policy.resources.includes(id)))throw new Error('bank_stock_must_be_protected');}
    private protectedSnapshot(player: Player) {
        return protectedItems(player,this.policy.resources,this.policy.retain);
    }
    private retry(player:Player,tick:number,reason:'BANK_UNREACHABLE'|'BANK_REJECTED',alternate=false):BankResult {
        cancelAction(player);
        if(++this.retries>=3)return reason;
        if(alternate&&this.booth)this.failedBooths.add(this.booth);
        this.booth=undefined;this.deadline=0;this.opened=false;this.next=tick+this.retries*4;
        this.event('bank_retry',{reason,attempt:this.retries,retryTick:this.next});return 'working';
    }
    tick(player: Player,tick: number,retrieveAxe: boolean): BankResult {
        if (tick<this.next || player.delayed || player.protect || player.activeScript) return 'working';
        if (!this.protectedItems) this.protectedItems=this.protectedSnapshot(player);
        if (this.protectedItems!==this.protectedSnapshot(player)) { cancelAction(player); return 'INVENTORY_CHANGED'; }
        if (!this.booth) {
            if (!this.discover()) return 'working';
            const area=this.policy.area;
            const booths=nearbyLocations(area.minX,area.maxX,area.minZ,area.maxZ).filter(loc=>LocType.get(loc.type).debugname==='bankbooth' && loc.isValid() && safeTile(loc,player));
            booths.sort((a,b)=>distance(player,a)-distance(player,b) || Math.hypot(player.x-a.x,player.z-a.z)-Math.hypot(player.x-b.x,player.z-b.z));
            // Prefer an alternate booth. If every booth has been tried, the
            // existing bounded retry can reobserve the nearest temporary failure.
            this.booth=booths.find(loc=>!this.failedBooths.has(loc))??booths[0];
            if (!this.booth) return 'BANK_UNREACHABLE';
        }
        if (!bankVisible(player)) {
            if (this.opened) return this.retry(player,tick,'BANK_REJECTED');
            if (this.deadline) return tick>=this.deadline || (!player.target && !player.hasWaypoints()) ? this.retry(player,tick,'BANK_UNREACHABLE',true) : 'working';
            if (!player.canAccess() || !this.budget()) return 'working';
            if (!locationAction(player,this.booth,2)) return this.retry(player,tick,'BANK_REJECTED',true);
            if (!routePermitted(player,player.waypoints.filter((_,i)=>i<=player.waypointIndex).reverse(),false,this.policy.permitted)) return this.retry(player,tick,'BANK_UNREACHABLE',true);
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
            if(!this.budget())return 'working';
            // A baseline gem in the same item stack remains protected. Native
            // Deposit-1 handles the earned excess without an unrestricted move.
            if (!inventoryAction(player,'bank_side:inv',slot,id,retained>0?1:4)) return 'BANK_REJECTED';
            const moved=before-player.invTotal(InvType.INV,id);
            if (moved<=0) return 'BANK_FULL_OR_REJECTED';
            if (player.invTotal(InvType.getId('bank'),id)-bank!==moved || before-moved<retained) return 'INVENTORY_CHANGED';
            this.deposits++; this.deposited+=moved;
            this.depositedByItem[id]=(this.depositedByItem[id]??0)+moved;
            this.event('native_deposit',{item:id,count:moved,inventory:player.invTotal(InvType.INV,id),bank:player.invTotal(InvType.getId('bank'),id)});
            this.next=tick+2; return 'working';
        }
        if (retrieveAxe) {
            const bank=player.getInventory(InvType.getId('bank'))!;
            const slot=bank.items.findIndex(item=>item && this.policy.tools(player).includes(item.id));
            if (slot<0) return 'MISSING_TOOL';
            if (player.invFreeSpace(InvType.INV)<1) return 'INVENTORY_BLOCKED';
            const id=bank.items[slot]!.id, before=player.invTotal(InvType.getId('bank'),id);
            if(!this.budget())return 'working';
            const carried=player.invTotal(InvType.INV,id);
            if (!inventoryAction(player,'bank_main:inv',slot,id,1)) return 'BANK_REJECTED';
            if(player.invTotal(InvType.INV,id)-carried!==1||before-player.invTotal(InvType.getId('bank'),id)!==1)return 'INVENTORY_CHANGED';
            this.protectedItems=this.protectedSnapshot(player);
            this.event('native_tool_withdrawn',{item:id});
        }
        if(this.policy.stock){
            const stock=this.policy.stock,bankId=InvType.getId('bank'),carried=stock.items.reduce((sum,id)=>sum+player.invTotal(InvType.INV,id),0);
            if(carried<stock.target){
                const bank=player.getInventory(bankId)!,slot=bank.items.findIndex(item=>item&&stock.items.includes(item.id));
                if(slot>=0){
                    const id=bank.items[slot]!.id;
                    if(player.invFreeSpace(InvType.INV)<1&&!(ObjType.get(id).stackable&&player.invTotal(InvType.INV,id)>0))return 'INVENTORY_BLOCKED';
                    if(!this.budget())return 'working';
                    const before=player.invTotal(InvType.INV,id),stored=player.invTotal(bankId,id);
                    // openbank selects item withdrawal natively. Withdraw-1 is
                    // the public interface action, with both containers checked.
                    if(!inventoryAction(player,'bank_main:inv',slot,id,1))return 'BANK_REJECTED';
                    if(player.invTotal(InvType.INV,id)-before!==1||stored-player.invTotal(bankId,id)!==1)return 'INVENTORY_CHANGED';
                    this.withdrawn++;this.withdrawnByItem[id]=(this.withdrawnByItem[id]??0)+1;
                    this.protectedItems=this.protectedSnapshot(player);
                    this.event(stock.kind==='acquisition'?'native_acquisition_withdrawal':stock.kind==='raw'?'native_raw_food_withdrawn':stock.kind==='bait'?'native_supply_withdrawn':'native_food_withdrawn',{item:id,count:1});this.next=tick+2;return 'working';
                }
                if(carried<stock.minimum)return stock.kind?'NO_SUPPLIES':'NO_FOOD';
            }
        }
        cancelAction(player);
        return player.invFreeSpace(InvType.INV)>0 || (this.policy.allowFullStock&&this.policy.stock&&this.policy.stock.items.reduce((n,id)=>n+player.invTotal(InvType.INV,id),0)>=this.policy.stock.minimum) ? 'complete' : 'INVENTORY_BLOCKED';
    }
}
