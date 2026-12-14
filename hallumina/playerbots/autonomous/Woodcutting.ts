import {atSite,type TrainingSite} from './TrainingSites.js';
import {reconcileSignature,type ItemChange} from './RandomEventRecovery.js';
import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import NpcType from '#/cache/config/NpcType.js';
import type Player from '#/engine/entity/Player.js';
import type Loc from '#/engine/entity/Loc.js';
import World from '#/engine/World.js';
import { Banking } from './Banking.js';
import type { ActivityConfig } from './ActivityConfig.js';
import type { BehaviorController, BehaviorState } from './Behavior.js';
import { acknowledgeWoodcuttingLevel, cancelAction, locationAction } from './NativeActions.js';
import { axes, nearbyLocations, protectedItems, resourceCount, resourceIds, treeKey, treeMetadata, usableAxe } from './Resources.js';
import { nativeAttacker, safeTile } from './Safety.js';
import { approach, distance, inTraining, permittedTravel, refuge, routePermitted, training, trainingAnchor, Travel, type Tile } from './Travel.js';
import {navigationEnabled} from './NavigationGoals.js';
import {NavigationExecutor} from './NavigationExecutor.js';
import {reachableBank} from './NavigationSources.js';
import {worldGraph} from './WorldGraph.js';
import {navigationAccess} from './NavigationSafety.js';

export class Woodcutting implements BehaviorController {
    readonly activity='woodcutting';
    state: BehaviorState='FIND_RESOURCE';
    reason: string|null=null;
    paused=false;
    private next=0;
    private target?: {loc:Loc;type:number;key:string;initialXp:number};
    private deadline=0;
    private lastGain=0;
    private cooldown=new Map<string,number>();
    private failures=0;
    private travel: Travel;
    private route?: Tile[];
    private bank?: Banking;
    private navigator?: NavigationExecutor;
    private worldNavigation=navigationEnabled();
    private navigationPurpose: 'bank'|'training'='bank';
    private get area(){return this.site?.area??training;}
    private get anchor(){return this.site?.anchor??trainingAnchor;}
    private permitted=(p:Tile)=>this.site?navigationAccess(worldGraph(),this.owner).tile(p):permittedTravel(p);
    private inArea=(p:Tile)=>this.site?atSite(this.site,p):inTraining(p);
    private owner:Player;
    private previousXp: number;
    private previousLevel: number;
    private previousLogs: number;
    private protectedItems: string;
    private escaping=false;
    private escapeTarget: Tile=refuge;
    private deposited=0;
    private scriptNames=new Set<string>();
    metrics={treesSelected:0,successfulInteractions:0,failedInteractions:0,logsCollected:0,xpTenthsEarned:0,levelsGained:0,bankTrips:0,completedBankTrips:0,successfulDeposits:0,logsDeposited:0,interruptions:0,depletions:0,completedActions:0,resourceInterruptions:0,routeRejections:0,nativeThreats:0,nativeScriptErrors:0,controllerMs:0,maxControllerMs:0,stateTicks:{} as Record<string,number>};
    constructor(player: Player,private config: ActivityConfig['woodcutting'],private budget: ()=>boolean,private discover: ()=>boolean,private event: (name:string,extra?:Record<string,unknown>)=>void,random: ()=>number,tick: number,private site?:TrainingSite) {
        this.owner=player;
        this.next=tick+1+Math.floor(random()*12); this.travel=new Travel(budget,this.permitted);
        this.previousXp=player.stats[8]; this.previousLevel=player.baseLevels[8]; this.previousLogs=resourceCount(player); this.lastGain=tick;
        this.protectedItems=protectedItems(player);
    }
    locationSupported(p:Tile){return this.permitted(p)||!!this.navigator&&!!worldGraph().at(p);}
    reconcileEvent(p:Player,tick:number,changes:readonly ItemChange[]){const signature=protectedItems(p);if(!this.permitted(p)||!reconcileSignature(this.protectedItems,signature,changes))return false;this.stop(p);this.target=undefined;this.bank=undefined;this.navigator=undefined;this.route=undefined;const paused=this.paused;this.resume(tick);this.paused=paused;this.protectedItems=signature;return true;}
    planningSafe(player:Player){return this.protectedItems===protectedItems(player)&&this.locationSupported(player);}
    canReassign(player: Player) {
        return !this.bank && !this.navigator && !this.route && !this.target && !this.escaping &&
            !player.target && !player.activeScript && !player.hasWaypoints() && !player.protect && !player.delayed;
    }
    snapshot(player: Player) {
        return {activity:this.activity,site:this.site?.id??'draynor-trees',target:this.target?{type:this.target.type,x:this.target.loc.x,z:this.target.loc.z,product:ObjType.get(treeMetadata().get(this.target.type)!.product).debugname}:null,state:this.state,reason:this.reason,paused:this.paused,navigation:this.navigator?.snapshot()??null,xpTenths:player.stats[8],level:player.baseLevels[8],hitpoints:player.levels[3],freeSlots:player.invFreeSpace(InvType.INV),logs:resourceCount(player),tool:usableAxe(player)??null,bankResources:Object.fromEntries([...new Set([...treeMetadata().values()].map(t=>t.product))].map(id=>[ObjType.get(id).debugname,player.invTotal(InvType.getId('bank'),id)])),metrics:this.metrics};
    }
    nativeScript(name: string,aborted: boolean,source?:string) {
        this.navigator?.nativeScript(name,aborted,source);
        if (aborted) { this.metrics.nativeScriptErrors++; this.reason='NATIVE_SCRIPT_ERROR'; }
        // Record the first execution of each native entry point, not every chop tick.
        if ((name.includes('_tree]') || name.includes('bank') || aborted) && !this.scriptNames.has(name)) { this.scriptNames.add(name); this.event('native_script_executed',{script:name,aborted}); }
    }
    suspendNavigation(player:Player){if(this.navigator&&this.navigator.state!=='SUSPENDED_BY_EVENT')this.navigator.suspend(player);}
    approvedNavigationTransition(from:Tile,to:Tile,tick:number){return this.navigator?.approvedNavigationTransition(from,to,tick)??false;}
    stop(player: Player) { this.navigator?.suspend(player);cancelAction(player); this.travel.cancel(); }
    tick(player: Player,tick: number) {
        const started=performance.now();
        try { this.update(player,tick); }
        finally { const ms=performance.now()-started; this.metrics.controllerMs+=ms; this.metrics.maxControllerMs=Math.max(this.metrics.maxControllerMs,ms); this.metrics.stateTicks[this.state]=(this.metrics.stateTicks[this.state]??0)+1; }
    }
    private update(player: Player,tick: number) {
        const xp=player.stats[8],logs=resourceCount(player),level=player.baseLevels[8];
        if (xp>this.previousXp) { this.metrics.xpTenthsEarned+=xp-this.previousXp; this.metrics.logsCollected+=Math.max(0,logs-this.previousLogs); this.lastGain=tick; this.failures=0; this.event('native_resource_gain',{xpTenths:xp,level,logs,xpTenthsDelta:xp-this.previousXp}); }
        this.metrics.levelsGained+=Math.max(0,level-this.previousLevel);
        this.previousXp=xp; this.previousLogs=logs; this.previousLevel=level;
        if (this.paused) { if (this.state!=='ACTIVITY_WAITING' || this.reason!=='PAUSED') this.wait(player,tick,'PAUSED',true); return; }
        if (this.reason==='NATIVE_SCRIPT_ERROR') { if(this.state!=='ACTIVITY_WAITING')this.wait(player,tick,this.reason,true); return; }
        if (!this.permitted(player)&&!(this.navigator&&navigationAccess(worldGraph(),player).tile(player))) { if (this.reason!=='UNSUPPORTED_LOCATION') this.wait(player,tick,'UNSUPPORTED_LOCATION',true); return; }
        if (!this.bank && this.protectedItems!==protectedItems(player)) { if(this.reason!=='INVENTORY_CHANGED')this.wait(player,tick,'INVENTORY_CHANGED',true);return; }
        const attacker=nativeAttacker(player);
        if (!this.escaping && this.reason!=='NATIVE_THREAT' && this.reason!=='REFUGE_UNREACHABLE' && (attacker || !safeTile(player,player))) {
            this.stop(player);this.target=undefined;this.route=undefined;this.bank=undefined;this.deposited=0;
            this.escaping=true;this.metrics.nativeThreats++;this.reason='NATIVE_THREAT';this.next=tick;
            const candidates=[...(this.site?[this.anchor]:approach),{x:3090,z:3272,level:0},{x:3080,z:3280,level:0}];
            const destination=candidates.filter(tile=>safeTile(tile,player) && distance(player,tile)<=48 && (!attacker || distance(attacker,tile)>NpcType.get(attacker.type).maxrange+2)).sort((a,b)=>distance(player,a)-distance(player,b))[0];
            this.event('native_threat_recovery',{x:player.x,z:player.z,hitpoints:player.levels[3],npcType:attacker?.type??null});
            if(!destination) { this.escaping=false;this.wait(player,tick,'REFUGE_UNREACHABLE',true);return; }
            this.escapeTarget=destination;
        }
        if (this.escaping) {
            this.state='EVADING_NATIVE_THREAT';
            if (!player.delayed && !player.activeScript) player.clearPendingAction();
            const result=this.travel.tick(player,tick,this.escapeTarget,true);
            if(result!=='waiting') { this.escaping=false;this.wait(player,tick,result==='arrived'?'NATIVE_THREAT':'REFUGE_UNREACHABLE',true); }
            return;
        }
        if (tick<this.next || player.delayed) return;
        if (acknowledgeWoodcuttingLevel(player)) { this.next=tick+2; return; }
        if (player.protect || player.activeScript) return;
        if (this.state==='ACTIVITY_WAITING') { this.state='FIND_RESOURCE'; this.reason=null; }
        const axe=usableAxe(player);
        if(this.navigator){
            const result=this.navigator.tick(player,tick);this.state=this.navigationPurpose==='bank'?'TRAVEL_TO_BANK':'RETURN_TO_TRAINING';
            if(result==='ARRIVED')this.navigator=undefined;
            else if(result==='ROUTE_BLOCKED'||result==='MANUAL_INTERVENTION_REQUIRED')this.wait(player,tick,this.navigator.reason??'BANK_UNREACHABLE',true);
            return;
        }
        if (this.bank) {
            const before=this.bank.deposited;
            const result=this.bank.tick(player,tick,axe===undefined);
            this.metrics.logsDeposited+=this.bank.deposited-before;
            this.metrics.successfulDeposits+=this.bank.deposits-this.deposited; this.deposited=this.bank.deposits;
            this.state=player.containsModalInterface()?'DEPOSIT_ITEMS':'TRAVEL_TO_BANK';
            if (result==='complete') { this.bank=undefined; this.deposited=0; this.protectedItems=protectedItems(player); this.metrics.completedBankTrips++; this.state='RETURN_TO_TRAINING'; if(this.site){this.navigationPurpose='training';this.navigator=new NavigationExecutor(this.anchor,worldGraph(),this.budget,this.discover,this.event);}else this.route=[trainingAnchor]; this.event('bank_cycle_completed'); }
            else if (result!=='working') this.wait(player,tick,result,true);
            return;
        }
        if (axe===undefined) {
            const stored=axes().some(id=>player.invTotal(InvType.getId('bank'),id)>0);
            if (!stored) { this.wait(player,tick,'MISSING_TOOL'); return; }
        }
        if (this.route) {
            const result=this.travel.tick(player,tick,this.route[0]);
            if (result==='failed') { this.wait(player,tick,'ROUTE_UNREACHABLE',++this.failures>=3); return; }
            if (result==='arrived') { this.route.shift(); if (!this.route.length) { this.route=undefined; this.state='FIND_RESOURCE'; } }
            return;
        }
        if (!this.inArea(player) && !(this.site && axe===undefined)) {
            if(this.site){this.navigationPurpose='training';this.navigator=new NavigationExecutor(this.anchor,worldGraph(),this.budget,this.discover,this.event);this.state='TRAVEL_TO_RESOURCE';return;}
            // Join the nearest forward waypoint, then follow the measured corridor.
            const nearest=approach.reduce((best,p,i)=>distance(player,p)<distance(player,approach[best])?i:best,0);
            this.route=approach.slice(nearest); this.state='TRAVEL_TO_RESOURCE'; return;
        }
        if (player.invFreeSpace(InvType.INV)===0 || axe===undefined) {
            if (!this.config.bankWhenFull || (logs===0 && player.invFreeSpace(InvType.INV)===0)) { this.wait(player,tick,'INVENTORY_BLOCKED',true); return; }
            cancelAction(player); this.target=undefined;
            if(this.worldNavigation){
                if(!this.discover())return;
                const selected=reachableBank(player,player,this.anchor,this.site?undefined:training);
                if(!selected){this.wait(player,tick,'BANK_UNREACHABLE',true);return;}
                this.bank=new Banking(this.budget,this.discover,this.event,{resources:resourceIds(),tools:axes,area:selected.bank.area,permitted:navigationAccess(worldGraph(),player).tile});
                this.navigationPurpose='bank';this.navigator=new NavigationExecutor(selected.bank.anchor,worldGraph(),this.budget,this.discover,this.event);
            }else this.bank=new Banking(this.budget,this.discover,this.event);
            this.metrics.bankTrips++; this.state='TRAVEL_TO_BANK'; return;
        }
        if (this.target) {
            const {loc,type,key}=this.target;
            if (!loc.isValid() || loc.type!==type) { if (xp>this.target.initialXp) this.metrics.completedActions++; this.cooldown.set(key,tick+40); this.target=undefined; this.metrics.depletions++; this.state='FIND_RESOURCE'; this.next=tick+2; return; }
            if (player.target===loc || player.activeScript) {
                this.state=player.hasWaypoints()?'TRAVEL_TO_RESOURCE':'WAIT_FOR_NATIVE_ACTION';
                if (player.hasWaypoints() && tick>=this.deadline || tick-this.lastGain>220) this.reject(player,tick,'NATIVE_ACTION_TIMEOUT');
                return;
            }
            if (xp > this.target.initialXp) {
                this.metrics.completedActions++;
                this.target = undefined; this.state = 'FIND_RESOURCE'; this.next = tick + 2;
                return;
            }
            this.metrics.resourceInterruptions++;
            this.reject(player,tick,'RESOURCE_INTERRUPTED'); return;
        }
        if (!player.canAccess() || player.hasWaypoints() || !this.discover()) return;
        for (const [key,until] of this.cooldown) if (until<=tick) this.cooldown.delete(key);
        const metadata=treeMetadata();
        const candidates=nearbyLocations(this.area.minX,this.area.maxX,this.area.minZ,this.area.maxZ).filter(loc=>{
            const data=metadata.get(loc.type);
            return data && (!this.site||this.site.products.includes(ObjType.get(data.product).debugname??'')) && distance(player,loc)<=48 && data.level<=player.levels[8] && data.axes.has(axe!) && (!ObjType.get(data.product).members || player.members) && safeTile(loc,player) && !this.cooldown.has(treeKey(loc));
        });
        const occupants=Array.from(World.playerLoop.all());
        const score=(loc: Loc)=>{
            const row=metadata.get(loc.type)!;
            return distance(player,loc)+distance(loc,this.anchor)*0.15+occupants.filter(p=>p!==player && p.target===loc).length*1000-(this.config.preferHigherTrees ? row.level*2 : 0);
        };
        candidates.sort((a,b)=>score(a)-score(b));
        if (!candidates.length) { this.wait(player,tick,'NO_SUITABLE_RESOURCE'); return; }
        // Each preflight consumes the existing global native-route budget. A
        // bounded scan can move past an inaccessible nearest/higher-level tree.
        for (const loc of candidates.slice(0, 4)) {
            if (!this.budget()) { this.next=tick+1; return; }
            const type=loc.type,key=treeKey(loc);
            this.metrics.treesSelected++;
            if (!locationAction(player,loc,1,true) || !routePermitted(player,player.waypoints.filter((_,i)=>i<=player.waypointIndex).reverse(),false,this.permitted)) {
                cancelAction(player);
                this.cooldown.set(key,tick+400);
                this.metrics.routeRejections++;
                this.event('resource_rejected',{reason:'RESOURCE_UNREACHABLE'});
                continue;
            }
            this.target={loc,type,key,initialXp:xp}; this.deadline=tick+300; this.lastGain=tick; this.state='TRAVEL_TO_RESOURCE'; this.metrics.successfulInteractions++;
            this.event('tree_interaction',{type,x:loc.x,z:loc.z,requiredLevel:metadata.get(type)!.level});
            return;
        }
        this.wait(player,tick,'NO_REACHABLE_TREE');
    }

    private reject(player: Player,tick: number,reason: string) {
        if (this.target) this.cooldown.set(this.target.key,tick+400);
        this.metrics.failedInteractions++; this.failures++; this.wait(player,tick,reason);
    }
    private wait(player: Player,tick: number,reason: string,permanent=false) {
        this.stop(player); this.target=undefined; this.bank=undefined; this.navigator=undefined;this.route=undefined; this.deposited=0;
        this.state='ACTIVITY_WAITING'; this.reason=reason; this.metrics.interruptions++;
        this.next=permanent ? Number.POSITIVE_INFINITY : tick+Math.min(200,30+this.failures*20);
        this.event('activity_waiting',{reason,retryTick:Number.isFinite(this.next)?this.next:null});
    }
    resume(tick: number,player?: Player) { this.paused=false; this.escaping=false; this.reason=null; this.next=tick+1; this.state='FIND_RESOURCE'; if(player){this.navigator?.resume(player);this.protectedItems=protectedItems(player);} }
}
