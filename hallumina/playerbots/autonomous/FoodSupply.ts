import InvType from '#/cache/config/InvType.js';
import type Player from '#/engine/entity/Player.js';
import {PlayerStat} from '#/engine/entity/PlayerStat.js';
import {Banking} from './Banking.js';
import type {BehaviorController,BehaviorState} from './Behavior.js';
import {foodCount,foodMetadata} from './CombatSupplies.js';
import {Cooking,shrimpRecipe} from './Cooking.js';
import {Fishing,usableNet} from './Fishing.js';
import {fishingCircuit} from './GatheringTravel.js';
import {cancelAction} from './NativeActions.js';
import {NavigationExecutor} from './NavigationExecutor.js';
import {navigationAccess,navigationCondition} from './NavigationSafety.js';
import {planNavigation} from './NavigationPlanner.js';
import {EventEscape} from './RandomEventRecovery.js';
import {safeTile,nativeAttacker} from './Safety.js';
import {trainingSite} from './TrainingSites.js';
import {worldGraph,type WorldTile} from './WorldGraph.js';

const cookTile={x:3099,z:3256,level:0};
const bankTile={x:3092,z:3245,level:0};
const fishSite=trainingSite('draynor-small-net')!;
const bankId=()=>InvType.getId('bank');
const raw=(p:Player,inv=InvType.INV)=>p.invTotal(inv,shrimpRecipe.raw);

export function foodSource(p:Player,minimum:number,canFish:boolean) {
    if (foodCount(p)+foodCount(p,bankId())>=minimum) return 'prepared';
    if (p.levels[PlayerStat.COOKING]<shrimpRecipe.level) return;
    if (raw(p)+raw(p,bankId())>0) return 'raw';
    if (canFish && usableNet(p)!==undefined && p.levels[PlayerStat.FISHING]>=fishSite.minimumLevel &&
        p.invFreeSpace(InvType.INV)>0) return 'fish';
}

type Stage='source'|'withdraw-raw'|'fish'|'cook'|'deposit'|'resupply';
type Event=(name:string,extra?:Record<string,unknown>)=>void;

export class FoodSupply implements BehaviorController {
    readonly activity='food-supply';
    state:BehaviorState='IDLE';
    paused=false;
    done=false;
    reason?:string;
    private stage:Stage='source';
    private journey?:NavigationExecutor;
    private bank?:Banking;
    private escape?:EventEscape;
    private fishing?:Fishing;
    private cooking?:Cooking;
    private trips=0;
    private fishingFailures=0;
    private suspended=false;
    private deadline?:number;
    private permitted=(tile:WorldTile)=>safeTile(tile,this.player)&&navigationAccess(worldGraph(),this.player).tile(tile);

    constructor(private player:Player,private minimum:number,private target:number,private canFish:boolean,
        private budget:()=>boolean,private discover:()=>boolean,private event:Event,private random:()=>number) {}

    snapshot() {return {activity:this.activity,state:this.state,stage:this.stage,reason:this.reason??null,done:this.done};}
    locationSupported(p:WorldTile) {return !!worldGraph().at(p);}
    nativeScript(name:string,aborted:boolean,source?:string) {
        this.journey?.nativeScript(name,aborted,source);
        this.fishing?.nativeScript(name,aborted,source);
    }
    approvedNavigationTransition(from:WorldTile,to:WorldTile,tick:number) {
        return this.journey?.approvedNavigationTransition(from,to,tick)??false;
    }
    suspendNavigation(p:Player) {
        if (this.suspended) return;
        this.stop(p);
        this.suspended=true;
    }
    resume(_tick:number,p?:Player) {this.paused=false;if(p)this.suspendNavigation(p);}
    stop(p:Player) {
        this.journey?.suspend(p);
        this.fishing?.stop(p);
        this.cooking?.stop(p);
        cancelAction(p);
        this.journey=this.bank=this.fishing=this.cooking=undefined;
        this.escape=undefined;
    }
    private fail(p:Player,reason:string) {
        this.stop(p);
        this.reason=reason;
        this.state='ACTIVITY_WAITING';
        this.event('food_supply_blocked',{reason,stage:this.stage});
    }
    private journeyTo(p:Player,tick:number,destination:WorldTile) {
        this.journey??=new NavigationExecutor(destination,worldGraph(),this.budget,this.discover,this.event);
        this.state=this.journey.tick(p,tick);
        if (this.state==='ROUTE_BLOCKED'||this.state==='MANUAL_INTERVENTION_REQUIRED') this.fail(p,this.journey.reason??'FOOD_ROUTE_UNREACHABLE');
        if (this.state!=='ARRIVED') return false;
        this.journey=undefined;
        return true;
    }

    tick(p:Player,tick:number) {
        if (this.done||this.reason) return;
        const attacker=nativeAttacker(p);
        if (attacker&&!this.escape) {
            this.stop(p);
            this.escape=new EventEscape(p,attacker,tick,this.budget,this.permitted);
        }
        if (this.escape) {
            this.state='EVADING_THREAT';
            if (this.escape.tick(p,tick)!=='working') this.fail(p,'UNSAFE_FOOD_SUPPLY');
            return;
        }
        if (navigationCondition(p)) {this.fail(p,'UNSAFE_FOOD_SUPPLY');return;}
        if (this.paused) {this.suspendNavigation(p);this.state='ACTIVITY_WAITING';return;}
        if (this.suspended) {this.suspended=false;this.stage='source';}
        this.deadline??=tick+1000;
        if (tick>=this.deadline) {this.fail(p,'FOOD_SUPPLY_TIMEOUT');return;}
        if (p.delayed||p.protect) return;

        if (this.stage==='source') {
            if (foodCount(p)>=this.minimum) {this.complete();return;}
            const source=foodSource(p,this.minimum,this.canFish);
            if (!source||this.trips>=3) {this.fail(p,'NO_VERIFIED_FOOD_SOURCE');return;}
            if (!this.discover()) return;
            // Verify both directions before spending an ingredient or acquiring a catch.
            const via=source==='prepared'?bankTile:raw(p)?cookTile:source==='fish'?fishSite.anchor:bankTile;
            const graph=worldGraph(),access=navigationAccess(graph,p),legs=source==='prepared'?[[p,bankTile]]:
                [[p,via],[via, cookTile],[cookTile,bankTile],[bankTile,cookTile]];
            if (legs.some(([from,to])=>!planNavigation(graph,from,to,access,new Set(),2048).plan)) {this.fail(p,'FOOD_ROUTE_UNREACHABLE');return;}
            this.trips++;
            this.stage=source==='prepared'?'resupply':raw(p)?'cook':source==='fish'?'fish':'withdraw-raw';
            return;
        }
        if (this.stage==='fish') {
            if (!this.fishing) {
                if (!this.journeyTo(p,tick,fishSite.anchor)) return;
                this.fishing=new Fishing(p,{bankWhenFull:false},this.budget,this.discover,this.event,this.random,tick,fishSite);
            }
            const previous=this.fishing.state;
            this.fishing.tick(p,tick);
            this.state=this.fishing.state;
            if (raw(p)>=Math.min(10,this.target*2)||p.invFreeSpace(InvType.INV)===0&&raw(p)>0) {
                this.fishing.stop(p);this.fishing=undefined;this.stage='cook';return;
            }
            if (this.fishing.state==='ACTIVITY_WAITING') {
                if (raw(p)>0) {
                    this.fishing.stop(p);this.fishing=undefined;this.stage='cook';
                } else if (previous!=='ACTIVITY_WAITING' && ++this.fishingFailures>=3) {
                    this.fail(p,'FISHING_DEPENDENCY_BLOCKED');
                }
            }
            return;
        }
        if (this.stage==='cook') {
            if (!this.cooking) {
                if (!this.journeyTo(p,tick,cookTile)) return;
                this.cooking=new Cooking(this.budget,this.permitted);
            }
            this.state='WAIT_FOR_NATIVE_ACTION';
            const oldXp=this.cooking.metrics.xpTenths, attempts=this.cooking.metrics.attempts;
            const result=this.cooking.tick(p,tick);
            if (this.cooking.metrics.attempts!==attempts) this.event('native_cooking_attempt');
            if (result==='cooked'||result==='burnt') {
                this.event('native_cooking_result',{result,xpTenths:this.cooking.metrics.xpTenths-oldXp,rawConsumed:1,prepared:result==='cooked'?1:0});
            } else if (result==='NO_RAW_FOOD') {
                this.cooking=undefined;this.stage='deposit';
            } else if (result!=='working') this.fail(p,result);
            return;
        }
        if (!this.bank) {
            if (!this.journeyTo(p,tick,bankTile)) return;
            if (this.stage==='withdraw-raw'&&!p.invFreeSpace(InvType.INV)) {this.fail(p,'INVENTORY_BLOCKED');return;}
            const products=this.stage==='deposit'?[shrimpRecipe.cooked,shrimpRecipe.burnt]:[];
            const stock=this.stage==='withdraw-raw'?{items:[shrimpRecipe.raw],minimum:1,target:Math.min(14,p.invFreeSpace(InvType.INV)),kind:'raw' as const}:
                this.stage==='resupply'?{items:[...foodMetadata().keys()],minimum:this.minimum,target:Math.min(this.target,foodCount(p)+p.invFreeSpace(InvType.INV))}:undefined;
            this.bank=new Banking(this.budget,this.discover,(name,extra)=>{
                this.event(name,extra);
                if (name==='native_deposit'&&extra?.item===shrimpRecipe.cooked) this.event('native_cooked_food_deposited',extra);
            },{resources:products,tools:()=>[],area:fishingCircuit.bankArea,permitted:this.permitted,stock,allowFullStock:true});
        }
        this.state='DEPOSIT_ITEMS';
        const result=this.bank.tick(p,tick,false);
        if (result==='working') return;
        if (result!=='complete') {this.fail(p,result);return;}
        this.bank=undefined;
        if (this.stage==='resupply'&&foodCount(p)>=this.minimum) this.complete();
        else this.stage=this.stage==='withdraw-raw'?'cook':'source';
    }

    private complete() {
        this.done=true;
        this.state='ARRIVED';
        this.event('native_food_supply_completed');
    }
}
