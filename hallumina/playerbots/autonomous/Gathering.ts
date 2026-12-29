import {reconcileSignature,type ItemChange} from './RandomEventRecovery.js';
import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import NpcType from '#/cache/config/NpcType.js';
import type Player from '#/engine/entity/Player.js';
import type Loc from '#/engine/entity/Loc.js';
import type Npc from '#/engine/entity/Npc.js';
import ScriptState from '#/engine/script/ScriptState.js';
import { Banking } from './Banking.js';
import type { BehaviorController, BehaviorState } from './Behavior.js';
import { acknowledgeWoodcuttingLevel, cancelAction } from './NativeActions.js';
import { protectedItems } from './Resources.js';
import { nativeAttacker, safeTile } from './Safety.js';
import { distance, routePermitted, Travel, type Tile } from './Travel.js';
import { bankPath, joinPath, within, type Circuit } from './GatheringTravel.js';
import type {TrainingSite} from './TrainingSites.js';
import {NavigationExecutor} from './NavigationExecutor.js';
import {worldGraph} from './WorldGraph.js';
import {reachableBank} from './NavigationSources.js';
import {EventEscape} from './RandomEventRecovery.js';
import {CoordGrid} from '#/engine/CoordGrid.js';
import {reachedEntity} from '#/engine/GameMap.js';

export type ResourceTarget={entity:Loc|Npc;key:string;type:number;x:number;z:number;level:number;uid?:number;requiredLevel:number};
export type GatheringMethod={
    activity:'fishing'|'mining'; stat:number; circuit:Circuit; site?:TrainingSite; products:number[]; gems:number[];
    stock?:{items:number[];minimum:number;target:number};
    tools:(player:Player)=>number[]; tool:(player:Player)=>number|undefined;
    candidates:(player:Player)=>ResourceTarget[];
    valid:(target:ResourceTarget,player:Player)=>boolean;
    interact:(player:Player,target:ResourceTarget)=>boolean;
};
type Policy={bankWhenFull:boolean};
export class Gathering implements BehaviorController {
    readonly activity:'fishing'|'mining';
    state:BehaviorState='FIND_RESOURCE';
    reason:string|null=null;
    paused=false;
    private next:number;
    private target?:ResourceTarget;
    private targetXp=0;
    private route?:Tile[];
    private routePurpose:'resource'|'bank'='resource';
    private bank?:Banking;
    private travel:Travel;
    private lastGain:number;
    private failures=0;
    private cooldown=new Map<string,number>();
    private previousXp:number;
    private previousLevel:number;
    private previousItems:Map<number,number>;
    private retained=new Map<number,number>();
    private protectedSignature:string;
    private scripts=new Set<string>();
    private escaping?:Tile;
    private navigator?:NavigationExecutor;
    private navigationPurpose:'bank'|'resource'='resource';
    private bankArea?:Circuit['bankArea'];
    private previousStock=0;
    private worldEscape?:EventEscape;
    metrics={targetsSelected:0,successfulInteractions:0,failedInteractions:0,itemsCollected:{} as Record<string,number>,itemsDeposited:0,suppliesConsumed:0,suppliesWithdrawn:0,xpTenthsEarned:0,levelsGained:0,bankTrips:0,completedBankTrips:0,successfulDeposits:0,interruptions:0,relocations:0,depletions:0,nativeThreats:0,nativeScriptErrors:0,controllerMs:0,maxControllerMs:0,stateTicks:{} as Record<string,number>};
    constructor(player:Player,private method:GatheringMethod,private config:Policy,private budget:()=>boolean,private discover:()=>boolean,private event:(name:string,extra?:Record<string,unknown>)=>void,random:()=>number,tick:number){
        this.activity=method.activity;this.next=tick+1+Math.floor(random()*12);this.lastGain=tick;
        this.travel=new Travel(budget,method.circuit.permitted);
        this.previousXp=player.stats[method.stat];this.previousLevel=player.baseLevels[method.stat];
        this.previousItems=this.counts(player);
        for(const id of method.gems)this.retained.set(id,player.invTotal(InvType.INV,id));
        this.protectedSignature=this.signature(player);
        this.previousStock=this.stockCount(player);
    }
    private counts(player:Player){return new Map(this.method.products.map(id=>[id,player.invTotal(InvType.INV,id)]));}
    private signature(player:Player){return protectedItems(player,[...this.method.products,...(this.method.stock?.items??[])],this.retained);}
    private stockCount(p:Player){return this.method.stock?.items.reduce((n,id)=>n+p.invTotal(InvType.INV,id),0)??0;}
    suspendNavigation(p:Player){if(this.navigator&&this.navigator.state!=='SUSPENDED_BY_EVENT')this.navigator.suspend(p);}
    approvedNavigationTransition(from:Tile,to:Tile,tick:number){return this.navigator?.approvedNavigationTransition(from,to,tick)??false;}
    private bankable(player:Player){return this.method.products.reduce((n,id)=>n+Math.max(0,player.invTotal(InvType.INV,id)-(this.retained.get(id)??0)),0);}
    locationSupported(p:Tile){return this.method.circuit.permitted(p);}
    reconcileEvent(p:Player,tick:number,changes:readonly ItemChange[]){const retained=new Map(this.retained);for(const c of changes)if(c.inventory===InvType.INV&&this.method.gems.includes(c.id)&&c.count>0)this.retained.set(c.id,(this.retained.get(c.id)??0)+c.count);const signature=this.signature(p);if(!this.method.circuit.permitted(p)||!reconcileSignature(this.protectedSignature,signature,changes)){this.retained=retained;return false;}const paused=this.paused;this.resume(tick,p);this.paused=paused;return true;}
    snapshot(player:Player){return {activity:this.activity,state:this.state,reason:this.reason,paused:this.paused,trainingRegion:this.method.circuit.id,site:this.method.site?.id??this.method.circuit.id,navigation:this.navigator?.snapshot()??null,supplies:{items:this.method.stock?.items.map(id=>({item:ObjType.get(id).debugname,inventory:player.invTotal(InvType.INV,id),bank:player.invTotal(InvType.getId('bank'),id)}))??[]},failedTargets:[...this.cooldown].slice(-8),target:this.target?{key:this.target.key,type:this.target.type,x:this.target.x,z:this.target.z}:null,xpTenths:player.stats[this.method.stat],level:player.baseLevels[this.method.stat],hitpoints:player.levels[3],freeSlots:player.invFreeSpace(InvType.INV),tool:this.method.tool(player)??null,resources:Object.fromEntries([...this.counts(player)].map(([id,n])=>[ObjType.get(id).debugname,n])),bankResources:Object.fromEntries(this.method.products.map(id=>[ObjType.get(id).debugname,player.invTotal(InvType.getId('bank'),id)])),metrics:this.metrics};}
    nativeScript(name:string,aborted:boolean,source?:string){
        this.navigator?.nativeScript(name,aborted,source);
        if(aborted){this.metrics.nativeScriptErrors++;this.reason='NATIVE_SCRIPT_ERROR';}
        if((name.includes('fish')||name.includes('mining')||name.includes('bank')||aborted)&&!this.scripts.has(name)&&this.scripts.size<64){this.scripts.add(name);this.event('native_script_executed',{script:name,aborted});}
    }
    planningSafe(player:Player){return this.protectedSignature===this.signature(player)&&this.locationSupported(player);}
    canReassign(player:Player){return !this.bank&&!this.worldEscape&&!this.navigator&&!this.route&&!this.target&&!this.escaping&&!player.target&&!player.activeScript&&!player.hasWaypoints()&&!player.protect&&!player.delayed;}
    stop(player:Player){cancelAction(player);this.travel.cancel();this.navigator?.suspend(player);}
    resume(tick:number,player?:Player){this.paused=false;this.worldEscape=undefined;this.escaping=undefined;this.reason=null;this.next=tick+1;this.state='FIND_RESOURCE';if(player){this.stop(player);this.target=undefined;this.route=undefined;this.bank=undefined;this.navigator=undefined;this.previousStock=this.stockCount(player);this.protectedSignature=this.signature(player);this.previousItems=this.counts(player);}}
    tick(player:Player,tick:number){const at=performance.now();try{this.update(player,tick);}finally{const ms=performance.now()-at;this.metrics.controllerMs+=ms;this.metrics.maxControllerMs=Math.max(this.metrics.maxControllerMs,ms);this.metrics.stateTicks[this.state]=(this.metrics.stateTicks[this.state]??0)+1;}}
    private update(player:Player,tick:number){
        const xp=player.stats[this.method.stat],level=player.baseLevels[this.method.stat],counts=this.counts(player);
        let gained=false,unexpected=false,itemsGained=0;const products:Record<string,number>={};
        for(const [id,count] of counts){const delta=count-(this.previousItems.get(id)??0);if(delta>0){itemsGained+=delta;if(!this.target&&!this.bank)unexpected=true;const name=ObjType.get(id).debugname??String(id);this.metrics.itemsCollected[name]=(this.metrics.itemsCollected[name]??0)+delta;products[name]=delta;gained=true;}else if(delta<0&&!this.bank)unexpected=true;}
        const stock=this.stockCount(player),consumed=this.previousStock-stock;
        // A native successful fishing roll removes exactly one bait per fish.
        // Any other supply mutation remains an inventory intervention.
        if(this.method.stock&&!this.bank&&consumed!==0&&(consumed<0||consumed!==itemsGained||!this.target||xp<=this.previousXp))unexpected=true;
        else if(consumed>0)this.metrics.suppliesConsumed+=consumed;
        this.previousStock=stock;
        if(xp>this.previousXp){this.metrics.xpTenthsEarned+=xp-this.previousXp;gained=true;}
        this.metrics.levelsGained+=Math.max(0,level-this.previousLevel);
        if(gained){this.lastGain=tick;this.failures=0;this.event('native_resource_gain',{activity:this.activity,products,xpTenths:xp,xpTenthsDelta:xp-this.previousXp,items:Object.fromEntries(counts)});}
        this.previousItems=counts;this.previousXp=xp;this.previousLevel=level;
        if(this.paused){if(this.reason!=='PAUSED')this.wait(player,tick,'PAUSED',true);return;}
        if(this.reason==='NATIVE_SCRIPT_ERROR'){if(this.state!=='ACTIVITY_WAITING')this.wait(player,tick,this.reason,true);return;}
        if(!this.method.circuit.permitted(player)){if(this.reason!=='UNSUPPORTED_LOCATION')this.wait(player,tick,'UNSUPPORTED_LOCATION',true);return;}
        if(player.levels[3]<=0){if(this.reason!=='NATIVE_DEATH')this.wait(player,tick,'NATIVE_DEATH',true);return;}
        if(!this.bank&&(unexpected||this.signature(player)!==this.protectedSignature)){if(this.reason!=='INVENTORY_CHANGED')this.wait(player,tick,'INVENTORY_CHANGED',true);return;}
        const attacker=nativeAttacker(player);
        if(!this.escaping&&!this.worldEscape&&this.reason!=='NATIVE_THREAT'&&this.reason!=='REFUGE_UNREACHABLE'&&(attacker||!safeTile(player,player))){
            this.stop(player);this.target=undefined;this.route=undefined;this.bank=undefined;this.metrics.nativeThreats++;
            if(this.method.site&&attacker){this.worldEscape=new EventEscape(player,attacker,tick,this.budget,this.method.circuit.permitted);this.reason='NATIVE_THREAT';}
            else{
            const candidates=[...this.method.circuit.path,...this.method.circuit.entry];
            this.escaping=candidates.filter(p=>safeTile(p,player)&&distance(player,p)<=48&&(!attacker||distance(attacker,p)>NpcType.get(attacker.type).maxrange+2)).sort((a,b)=>distance(player,a)-distance(player,b))[0];
            if(!this.escaping){this.wait(player,tick,'REFUGE_UNREACHABLE',true);return;}
            this.reason='NATIVE_THREAT';
            }
        }
        if(this.worldEscape){this.state='EVADING_NATIVE_THREAT';const result=this.worldEscape.tick(player,tick);if(result!=='working'){this.worldEscape=undefined;this.wait(player,tick,result==='arrived'?'NATIVE_THREAT':'REFUGE_UNREACHABLE',true);}return;}
        if(this.escaping){this.state='EVADING_NATIVE_THREAT';const result=this.travel.tick(player,tick,this.escaping,true);if(result!=='waiting'){this.escaping=undefined;this.wait(player,tick,result==='arrived'?'NATIVE_THREAT':'REFUGE_UNREACHABLE',true);}return;}
        // Validate live identity/coordinates before the next native player turn,
        // including during suspended actions. Cancelling never resumes a label.
        if(this.target&&!this.method.valid(this.target,player)){
            // A protected native mining roll yields before granting its ore/XP.
            // A rival can deplete the rock during that yield. Cancel further
            // input now, but retain the action context until its native script
            // finishes, so the next observed reward is still attributable.
            if(player.activeScript?.execution===ScriptState.SUSPENDED){this.stop(player);return;}
            if(this.activity==='fishing')this.metrics.relocations++;else this.metrics.depletions++;
            // Depleted rock types already disappear from candidate discovery.
            // Allow the next native regeneration without a second cooldown.
            if(this.activity==='fishing')this.cooldown.set(this.target.key,tick+20);
            this.stop(player);this.target=undefined;this.state='FIND_RESOURCE';this.metrics.interruptions++;this.next=Math.max(this.next,tick+2);
        }
        if(tick<this.next||player.delayed)return;
        if(acknowledgeWoodcuttingLevel(player)){this.next=tick+2;return;}
        if(player.protect||player.activeScript)return;
        if(this.state==='ACTIVITY_WAITING'){this.state='FIND_RESOURCE';this.reason=null;}
        if(this.navigator){
            const result=this.navigator.tick(player,tick);this.state=this.navigationPurpose==='bank'?'TRAVEL_TO_BANK':'RETURN_TO_TRAINING';
            if(result==='ARRIVED'){this.navigator=undefined;if(this.navigationPurpose==='bank')this.openBank();}
            else if(result==='ROUTE_BLOCKED'||result==='MANUAL_INTERVENTION_REQUIRED')this.wait(player,tick,this.navigator.reason??'ROUTE_UNREACHABLE',true);
            return;
        }
        if(this.route){
            const result=this.travel.tick(player,tick,this.route[0]);
            if(result==='failed'){this.wait(player,tick,'ROUTE_UNREACHABLE',++this.failures>=3);return;}
            if(result==='arrived'){this.route.shift();if(!this.route.length){this.route=undefined;if(this.routePurpose==='bank')this.openBank();else this.state='FIND_RESOURCE';}}
            return;
        }
        if(this.bank){
            const before=this.bank.deposited,deposits=this.bank.deposits,withdrawn=this.bank.withdrawn;
            const result=this.bank.tick(player,tick,!this.method.tools(player).some(id=>player.invTotal(InvType.INV,id)>0||player.invGetSlot(InvType.WORN,3)?.id===id));
            this.metrics.itemsDeposited+=this.bank.deposited-before;this.metrics.successfulDeposits+=this.bank.deposits-deposits;
            this.metrics.suppliesWithdrawn+=this.bank.withdrawn-withdrawn;
            // Transfers are synchronous native interface actions; do not mistake
            // their observed deltas for outside inventory changes next turn.
            this.previousItems=this.counts(player);
            this.previousStock=this.stockCount(player);
            this.state=player.containsModalInterface()?'DEPOSIT_ITEMS':'TRAVEL_TO_BANK';
            if(result==='complete'){this.bank=undefined;this.protectedSignature=this.signature(player);this.metrics.completedBankTrips++;if(this.method.site)this.journey(this.method.site.anchor,'resource');else this.route=[...this.method.circuit.path];this.routePurpose='resource';this.state='RETURN_TO_TRAINING';this.event('bank_cycle_completed',{activity:this.activity});}
            else if(result!=='working')this.wait(player,tick,result,true);
            return;
        }
        const tool=this.method.tool(player),free=player.invFreeSpace(InvType.INV);
        if(tool===undefined&&!this.method.tools(player).some(id=>player.invTotal(InvType.INV,id)+player.invTotal(InvType.getId('bank'),id)>0)){this.wait(player,tick,'MISSING_TOOL');return;}
        if(this.method.stock&&stock===0&&!this.method.stock.items.some(id=>player.invTotal(InvType.getId('bank'),id)>0)){this.wait(player,tick,'MISSING_BAIT');return;}
        if(free===0||tool===undefined){
            if(!this.config.bankWhenFull||(free===0&&this.bankable(player)===0)){this.wait(player,tick,'INVENTORY_BLOCKED',true);return;}
            this.stop(player);this.target=undefined;this.metrics.bankTrips++;
            if(this.method.site){
                if(!this.discover())return;
                const selected=reachableBank(player,player,this.method.site.anchor,this.method.site.bankArea);
                if(!selected){this.wait(player,tick,'BANK_UNREACHABLE',true);return;}
                this.bankArea=selected.bank.area;this.journey(selected.bank.anchor,'bank');return;
            }
            this.route=bankPath(player,this.method.circuit);this.routePurpose='bank';this.state='TRAVEL_TO_BANK';return;
        }
        if(!within(this.method.circuit.area,player)){
            if(this.method.site){this.journey(this.method.site.anchor,'resource');return;}
            const path=[...this.method.circuit.entry,...this.method.circuit.path.slice(1)];
            this.route=joinPath(player,path);this.routePurpose='resource';this.state='TRAVEL_TO_RESOURCE';return;
        }
        if(this.target){
            if(player.target===this.target.entity){this.state=player.hasWaypoints()?'TRAVEL_TO_RESOURCE':'WAIT_FOR_NATIVE_ACTION';if(tick-this.lastGain>240)this.reject(player,tick,'NATIVE_ACTION_TIMEOUT');return;}
            if(xp>this.targetXp&&tick-this.lastGain<=20){
                this.event('native_gathering_action_ended',{activity:this.activity,xpTenths:xp-this.targetXp});
                this.target=undefined;this.state='FIND_RESOURCE';this.next=tick+2;return;
            }
            this.reject(player,tick,'RESOURCE_INTERRUPTED');return;
        }
        if(!player.canAccess()||player.hasWaypoints()||!this.discover())return;
        for(const [key,until] of this.cooldown)if(until<=tick)this.cooldown.delete(key);
        const eligible=this.method.candidates(player).filter(target=>safeTile(target,player));
        const candidates=eligible.filter(target=>!this.cooldown.has(target.key));
        if(eligible.length&&!candidates.length){
            const retry=Math.min(...eligible.map(target=>this.cooldown.get(target.key)!));
            this.wait(player,tick,'NO_REACHABLE_RESOURCE',false,retry);return;
        }
        for(const target of candidates.slice(0,4)){
            if(!this.budget())return;
            this.metrics.targetsSelected++;
            const accepted=this.method.interact(player,target),route=player.waypoints.filter((_,i)=>i<=player.waypointIndex).reverse();
            const end=route.length?CoordGrid.unpackCoord(route[route.length-1]):player;
            const reachable=this.activity!=='fishing'||reachedEntity(player.level,end.x,end.z,target.x,target.z,(target.entity as Npc).width,(target.entity as Npc).length,player.width);
            if(!accepted||!reachable||!routePermitted(player,route,false,this.method.circuit.permitted)){cancelAction(player);this.cooldown.set(target.key,tick+400);this.metrics.failedInteractions++;continue;}
            this.target=target;this.targetXp=xp;this.lastGain=tick;this.state='TRAVEL_TO_RESOURCE';this.metrics.successfulInteractions++;
            this.event('resource_interaction',{activity:this.activity,target:target.key,requiredLevel:target.requiredLevel});return;
        }
        this.wait(player,tick,'NO_REACHABLE_RESOURCE');
    }
    private journey(destination:Tile,purpose:'bank'|'resource'){this.navigationPurpose=purpose;this.navigator=new NavigationExecutor(destination,worldGraph(),this.budget,this.discover,this.event);this.state=purpose==='bank'?'TRAVEL_TO_BANK':'RETURN_TO_TRAINING';}
    private openBank(){this.bank=new Banking(this.budget,this.discover,this.event,{resources:this.method.products,tools:this.method.tools,retain:this.retained,area:this.bankArea??this.method.circuit.bankArea,permitted:this.method.circuit.permitted,stock:this.method.stock?{...this.method.stock,kind:'bait'}:undefined});}
    private reject(player:Player,tick:number,reason:string){if(this.target)this.cooldown.set(this.target.key,tick+60);this.metrics.failedInteractions++;this.failures++;this.wait(player,tick,reason);}
    private wait(player:Player,tick:number,reason:string,permanent=false,retryTick?:number){this.stop(player);this.target=undefined;this.route=undefined;this.bank=undefined;this.navigator=undefined;this.state='ACTIVITY_WAITING';this.reason=reason;this.metrics.interruptions++;this.next=permanent?Infinity:retryTick??tick+Math.min(200,20+this.failures*20);this.event('activity_waiting',{activity:this.activity,reason,retryTick:Number.isFinite(this.next)?this.next:null});}
}
