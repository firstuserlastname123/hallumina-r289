import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import Obj from '#/engine/entity/Obj.js';
import type Player from '#/engine/entity/Player.js';
import World from '#/engine/World.js';
import {groundAction,heldAction,cancelAction} from './NativeActions.js';
import {distance,type Tile,type TravelPolicy} from './Travel.js';

export const lootIds=()=>['bones','feather','raw_chicken','cow_hide','raw_beef'].map(n=>ObjType.getId(n));
export type LootPolicy={priorityIds:number[];allowedIds:number[]};
export function validateLootPolicy(policy:LootPolicy){if(!Array.isArray(policy.allowedIds)||!Array.isArray(policy.priorityIds)||policy.allowedIds.length>64||policy.priorityIds.length>64||policy.allowedIds.some(id=>!Number.isSafeInteger(id)||id<0||!ObjType.get(id).debugname)||policy.priorityIds.some(id=>!policy.allowedIds.includes(id)))throw new Error('invalid_loot_policy');return {priorityIds:[...new Set(policy.priorityIds)],allowedIds:[...new Set(policy.allowedIds)]};}
export const boneId=()=>ObjType.getId('bones');
export type LootMetrics={dropsObserved:number;pickupAttempts:number;successfulPickups:number;itemsCollected:Record<string,number>;lootDisappeared:number;bonesBuried:number;failedInteractions:number};
export function visibleDrop(p:Player,o:Obj,allowPublic:boolean){return o.isValid(p.hash64)&&World.getObj(o.x,o.z,o.level,o.type,p.hash64)===o&&(o.receiver64===p.hash64||allowPublic&&o.receiver64===Obj.NO_RECEIVER);}
export class Looting {
    state:'FIND_LOOT'|'PICKUP_LOOT'|'BURY_BONES'='FIND_LOOT';
    private target?:{obj:Obj;before:number;deadline:number;count:number;privateDrop:boolean;picked?:boolean};
    private seen=new Set<Obj>();
    private rejected=new Set<Obj>();
    private next=0;
    private bury?:{before:number;xp:number;deadline:number};
    private failures=0;
    constructor(private kill:Tile,private tickAtKill:number,private allowPublic:boolean,private buryBones:boolean,private permitted:TravelPolicy,private budget:()=>boolean,private discover:()=>boolean,private metrics:LootMetrics,private event:(name:string,extra?:Record<string,unknown>)=>void,private policy:LootPolicy={priorityIds:[],allowedIds:lootIds()}){this.policy=validateLootPolicy(policy);}
    observePickup(name:string,source:string|undefined,completed:boolean){
        if(this.target&&completed&&name==='[opobj3,_]'&&source==='pickup.rs2')this.target.picked=true;
    }
    ownedCoinReceipt(p:Player) {
        const t=this.target;
        if(t?.privateDrop&&t.picked&&t.obj.type===ObjType.getId('coins')&&t.count>0&&
            p.invTotal(InvType.INV,t.obj.type)-t.before===t.count&&!visibleDrop(p,t.obj,false))
            return {inventory:InvType.INV,id:t.obj.type,count:t.count};
    }
    tick(p:Player,tick:number):'working'|'complete'|'INVENTORY_FULL'|'BURY_REJECTED'{
        if(this.target){
            const {obj,before,deadline}=this.target,delta=p.invTotal(InvType.INV,obj.type)-before;
            if(delta>0){const name=ObjType.get(obj.type).debugname??String(obj.type);this.metrics.successfulPickups++;this.metrics.itemsCollected[name]=(this.metrics.itemsCollected[name]??0)+delta;this.event('native_pickup',{item:name,count:delta,ownedCoinReceipt:!!this.ownedCoinReceipt(p)});this.target=undefined;this.rejected.add(obj);this.next=tick+1;}
            else if(!visibleDrop(p,obj,this.allowPublic)||tick>=deadline){this.metrics.lootDisappeared++;cancelAction(p);this.rejected.add(obj);this.target=undefined;this.next=tick+2;}
            else{this.state='PICKUP_LOOT';return 'working';}
        }
        if(this.bury){
            if(p.invTotal(InvType.INV,boneId())===this.bury.before-1&&p.stats[5]>this.bury.xp){this.metrics.bonesBuried++;this.event('native_bury',{prayerXpTenths:p.stats[5]-this.bury.xp});this.bury=undefined;this.next=tick+2;this.failures=0;}
            else if(tick>=this.bury.deadline){this.metrics.failedInteractions++;this.bury=undefined;if(++this.failures>=3)return 'BURY_REJECTED';this.next=tick+5;}
            else{this.state='BURY_BONES';return 'working';}
        }
        if(tick<this.next||p.delayed||p.protect||p.activeScript)return 'working';
        // Free a slot before searching another drop, but only bury ordinary
        // allowlisted bones with an observed native item+Prayer acknowledgement.
        if(this.buryBones&&p.invTotal(InvType.INV,boneId())>0){
            if(!this.budget())return 'working';
            const before=p.invTotal(InvType.INV,boneId()),xp=p.stats[5],slot=p.getInventory(InvType.INV)!.items.findIndex(i=>i?.id===boneId());
            if(heldAction(p,slot,boneId())){this.bury={before,xp,deadline:tick+8};this.state='BURY_BONES';return 'working';}
            this.metrics.failedInteractions++;this.next=tick+5;if(++this.failures>=3)return 'BURY_REJECTED';return 'working';
        }
        if(tick>this.tickAtKill+80)return 'complete';
        if(!this.discover())return 'working';
        const candidates:Obj[]=[];
        for(let x=(this.kill.x-2)&~7;x<=this.kill.x+2;x+=8)for(let z=(this.kill.z-2)&~7;z<=this.kill.z+2;z+=8)for(const o of World.gameMap.getZone(x,z,this.kill.level).getAllObjsSafe()){
            if(distance(this.kill,o)>2||!this.policy.allowedIds.includes(o.type)||Math.max(o.lastChange,o.lastLifecycleTick)<this.tickAtKill-2||this.rejected.has(o)||!visibleDrop(p,o,this.allowPublic))continue;
            if(!this.seen.has(o)){this.seen.add(o);this.metrics.dropsObserved++;}
            candidates.push(o);
        }
        this.state='FIND_LOOT';
        if(!candidates.length)return tick>=this.tickAtKill+6?'complete':'working';
        const obj=candidates.sort((a,b)=>Number(this.policy.priorityIds.includes(b.type))-Number(this.policy.priorityIds.includes(a.type))||distance(p,a)-distance(p,b)||a.type-b.type)[0];
        if(p.invFreeSpace(InvType.INV)===0&&(!ObjType.get(obj.type).stackable||p.invTotal(InvType.INV,obj.type)===0))return 'INVENTORY_FULL';
        if(!this.budget())return 'working';
        const before=p.invTotal(InvType.INV,obj.type);this.metrics.pickupAttempts++;
        if(groundAction(p,obj,this.permitted)){this.target={obj,before,deadline:tick+30,count:obj.count,privateDrop:obj.receiver64===p.hash64};this.state='PICKUP_LOOT';}
        else{this.rejected.add(obj);this.metrics.failedInteractions++;this.next=tick+2;}
        return 'working';
    }
}
