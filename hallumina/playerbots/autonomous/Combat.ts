import {ResourceAcquisition,type ResourceContext} from './ResourceAcquisition.js';
import {sharedBankSwitch} from './ResourceSources.js';
import {reconcileSignature,type ItemChange} from './RandomEventRecovery.js';
import NpcType from '#/cache/config/NpcType.js';
import type Player from '#/engine/entity/Player.js';
import World from '#/engine/World.js';
import type {BehaviorController,BehaviorState} from './Behavior.js';
import type {ActivityConfig} from './ActivityConfig.js';
import {acknowledgeWoodcuttingLevel,cancelAction} from './NativeActions.js';
import {chickenCircuit,cowCircuit,combatCircuit,combatBankPath,combatTrainingPath,nearCombatGate,openPenGate} from './CombatTravel.js';
import {attackMonster,liveMonster,meleeEligible,monsters,npcVar,ownDamage,ownedBy,playerVar,pvpThreat,type Monster} from './CombatTargets.js';
import {foodCount,foodMetadata,health,eatFood} from './CombatSupplies.js';
import {regionalCircuit} from './RegionalPolicy.js';
import type {TrainingSite} from './TrainingSites.js';
import {combatSuitability,type RiskPreference} from './CombatSuitability.js';
import {carriedHealing} from './CombatTargets.js';
import {within} from './GatheringTravel.js';
import {Travel,type Tile} from './Travel.js';
import {nativeAttacker,safeTile} from './Safety.js';
import {Looting,lootIds,type LootPolicy} from './Looting.js';
import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import {attackers,Retreat} from './CombatRecovery.js';
import {Banking} from './Banking.js';
import {protectedItems} from './Resources.js';

import {NavigationExecutor} from './NavigationExecutor.js';
import {navigationEnabled} from './NavigationGoals.js';
import {worldGraph,type BankDestination} from './WorldGraph.js';
import {navigationAccess} from './NavigationSafety.js';
import {reachableBank} from './NavigationSources.js';
import {EventEscape} from './RandomEventRecovery.js';

export type CombatPolicy=ActivityConfig['combat'];
const skills={attack:0,defence:1,strength:2,hitpoints:3,prayer:5};
export class Combat implements BehaviorController {
    readonly activity='combat';
    state:BehaviorState='SELECT_MONSTER';
    reason:string|null=null;
    paused=false;
    private resources?:ResourceAcquisition;
    private worldNavigation=navigationEnabled();
    private navigator?:NavigationExecutor;
    private navigationPending=false;
    private selectedBank?:BankDestination;
    private worldEscape?:EventEscape;
    private actor:Player;
    private target?:Monster&{lootPolicy?:LootPolicy};
    private next:number;
    private failures=0;
    private attempts=0;
    private cooldown=new Map<number,number>();
    private route?:Tile[];
    private travel:Travel;
    private circuit=chickenCircuit;
    private xp:number[];
    private levels:number[];
    private scripts=new Set<string>();
    private dead=false;
    private loot?:Looting;
    private retreat?:Retreat;
    private retreatReason='LOW_HEALTH';
    private healthNext=0;
    private foodFailures=0;
    private threatCheck=0;
    private bank?:Banking;
    private routePurpose:'training'|'bank'='training';
    private routeFailures=0;
    private killsSinceBank=0;
    private returnPending=false;
    private protectedSignature:string;
    metrics={attacksInitiated:0,nativeHitsObserved:0,damageDealt:0,damageReceived:0,kills:0,killsByType:{} as Record<string,number>,xpTenthsEarned:{} as Record<string,number>,levelsGained:{} as Record<string,number>,interruptions:0,failedInteractions:0,retreats:0,deaths:0,nativeScriptErrors:0,controllerMs:0,maxControllerMs:0,dropsObserved:0,pickupAttempts:0,successfulPickups:0,itemsCollected:{} as Record<string,number>,lootDisappeared:0,bonesBuried:0,foodConsumed:0,hitpointsHealed:0,bankTrips:0,completedBankTrips:0,itemsDeposited:0,itemsBanked:{} as Record<string,number>,foodWithdrawn:0,foodWithdrawnByItem:{} as Record<string,number>,completedCombatLoops:0,foodEvents:[] as Record<string,number|string>[]};
    constructor(p:Player,private policy:CombatPolicy,private budget:()=>boolean,private discover:()=>boolean,private event:(name:string,extra?:Record<string,unknown>)=>void,random:()=>number,tick:number,resourceContext?:ResourceContext,private site?:TrainingSite,private risk:RiskPreference='balanced',private recheckCarriedRisk=false,private funding=false){
        this.actor=p;this.circuit=site?regionalCircuit(site,p):combatCircuit(policy.targets);
        if(resourceContext&&!site){this.resources=new ResourceAcquisition({...resourceContext,navigationDiscover:discover});if(!this.circuit.permitted(p)&&cowCircuit.permitted(p))this.circuit=cowCircuit;this.resources.refresh(p,tick,this.circuit,policy.minimumFoodToFight);const source=this.resources.plan?.source;if(source&&source.circuit.permitted(p)&&!within(this.circuit.area,p))this.circuit=source.circuit;}
        this.xp=[...p.stats];this.levels=[...p.baseLevels];this.next=tick+1+Math.floor(random()*12);this.travel=new Travel(budget,this.circuit.permitted);this.protectedSignature=this.signature(p);
    }
    locationSupported(p:Tile){return this.worldNavigation?navigationAccess(worldGraph(),this.actor).tile(p):this.circuit.permitted(p);}
    reconcileEvent(p:Player,tick:number,changes:readonly ItemChange[]){const signature=this.signature(p);if(!this.locationSupported(p)||!reconcileSignature(this.protectedSignature,signature,this.protectedEventChanges(p,changes)))return false;const paused=this.paused;this.resume(tick,p);this.paused=paused;return true;}
    planningSafe(p:Player){return this.protectedSignature===this.signature(p)&&this.locationSupported(p);}
    canReassign(p:Player){return !this.target&&!this.loot&&!this.bank&&!this.navigator&&!this.navigationPending&&!this.retreat&&!this.worldEscape&&!this.route&&!p.target&&!p.activeScript&&!p.hasWaypoints()&&!p.protect&&!p.delayed;}
    snapshot(p:Player){return {activity:this.activity,state:this.state,reason:this.reason,paused:this.paused,trainingRegion:this.circuit.id,navigation:this.navigator?.snapshot()??null,selectedBank:this.selectedBank?.id??null,resourceAcquisition:this.resources?.snapshot(p)??null,site:this.site?.id??this.circuit.id,risk:this.target?combatSuitability(p,this.target.entity,this.risk,carriedHealing(p)):null,equipment:p.getInventory(InvType.WORN)?.items.filter(Boolean).map(i=>ObjType.get(i!.id).debugname),failedTargets:[...this.cooldown].slice(-8),target:this.target?{uid:this.target.uid,type:NpcType.get(this.target.type).debugname,hp:this.target.entity.levels[3]}:null,hitpoints:health(p),food:foodCount(p),freeSlots:p.invFreeSpace(InvType.INV),loot:Object.fromEntries(lootIds().map(id=>[ObjType.get(id).debugname,p.invTotal(InvType.INV,id)])),combatLevel:p.getCombatLevel(),xpTenths:Object.fromEntries(Object.entries(skills).map(([n,i])=>[n,p.stats[i]])),levels:Object.fromEntries(Object.entries(skills).map(([n,i])=>[n,p.baseLevels[i]])),metrics:this.metrics};}
    suspendNavigation(p:Player){if(this.navigator&&this.navigator.state!=='SUSPENDED_BY_EVENT')this.navigator.suspend(p);}
    approvedNavigationTransition(from:Tile,to:Tile,tick:number){return this.navigator?.approvedNavigationTransition(from,to,tick)??false;}
    nativeScript(name:string,aborted:boolean,source?:string,completed=false){this.loot?.observePickup(name,source,completed&&!aborted);this.navigator?.nativeScript(name,aborted,source);if(this.dead&&name.includes('player_death'))this.resources?.refresh(this.actor,World.currentTick,this.circuit,this.policy.minimumFoodToFight,'NATIVE_DEATH');if(aborted){this.metrics.nativeScriptErrors++;this.reason='NATIVE_SCRIPT_ERROR';}if((name.includes('npc2')||name.includes('combat')||name.includes('retaliate')||name.includes('opobj')||name.includes('opheld')||name.includes('bury')||aborted)&&this.scripts.size<64&&!this.scripts.has(name)){this.scripts.add(name);this.event('native_script_executed',{script:name,aborted});}}
    nativeDamage(p:Player,damage:number){this.metrics.damageReceived+=damage;if(p.levels[3]===0&&!this.dead){this.dead=true;this.metrics.deaths++;}}
    stop(p:Player){cancelAction(p);this.travel.cancel();this.navigator?.suspend(p);}
    resume(tick:number,p?:Player){this.resources?.invalidate();this.paused=false;this.reason=null;this.next=tick+1;this.state='SELECT_MONSTER';this.route=undefined;this.navigator=undefined;this.navigationPending=false;this.worldEscape=undefined;this.target=undefined;this.loot=undefined;this.retreat=undefined;this.bank=undefined;this.foodFailures=0;this.failures=0;this.routeFailures=0;if(p){this.stop(p);this.protectedSignature=this.signature(p);this.dead=p.levels[3]===0||playerVar(p,'death')===1;}}
    tick(p:Player,tick:number){const at=performance.now();try{this.update(p,tick);}finally{const cost=performance.now()-at;this.metrics.controllerMs+=cost;this.metrics.maxControllerMs=Math.max(this.metrics.maxControllerMs,cost);}}
    private wait(p:Player,reason:string){if(this.reason!==reason||this.state!=='ACTIVITY_WAITING'){this.stop(p);this.event('combat_waiting',{reason});}this.reason=reason;this.state='ACTIVITY_WAITING';}
    private retry(p:Player,tick:number,reason:string){
        if(['TARGET_INTERRUPTED','ATTACK_INTERRUPTED','COMBAT_STALLED'].includes(reason))this.metrics.interruptions++;
        const ongoing=this.target&&nativeAttacker(p)===this.target.entity;
        if(this.target){this.cooldown.set(this.target.uid,tick+30);this.event('combat_target_retry',{reason,uid:this.target.uid,x:this.target.entity.x,z:this.target.entity.z,hp:this.target.entity.levels[3],ownRetaliation:!!ongoing});}
        this.stop(p);this.target=undefined;this.attempts=0;this.metrics.failedInteractions++;this.failures++;
        this.next=tick+Math.min(60,5*this.failures);this.state='SELECT_MONSTER';this.reason=reason;
        // Invalidate a moved/despawned encounter immediately, but let ordinary
        // movement release its still-running native retaliation before retrying.
        if(ongoing)this.flee(p,tick,'TARGET_INTERRUPTED');
        else if(this.failures>=8)this.wait(p,reason);
    }
    private protectedEventChanges(p:Player,changes:readonly ItemChange[]){
        const exempt=new Set([...this.bankableIds(),...foodMetadata().keys()]),retained=this.resources?.retained();
        return changes.flatMap(c=>{
            if(c.inventory!==InvType.INV||!exempt.has(c.id))return [c];
            const limit=retained?.get(c.id)??0;if(!limit)return [];
            const after=p.invTotal(InvType.INV,c.id),before=after-c.count;
            // Project only verified native receipts onto the reservation portion
            // of the protected signature; ordinary resource stacks stay counted
            // from native containers rather than becoming protected equipment.
            return [{...c,count:before<0?NaN:Math.min(after,limit)-Math.min(before,limit)}];
        });
    }
    private bankableIds(){return this.funding?[]:this.resources?.bankItems()??lootIds();}
    private signature(p:Player){return protectedItems(p,[...this.bankableIds(),...foodMetadata().keys()],this.resources?.retained());}
    private flee(p:Player,tick:number,reason:string){if(this.retreat||this.worldEscape)return;const attacker=nativeAttacker(p)??this.target?.entity??null;this.stop(p);this.target=undefined;this.loot=undefined;this.route=undefined;this.bank=undefined;this.retreatReason=reason;this.reason=reason;this.metrics.retreats++;if(this.worldNavigation&&attacker)this.worldEscape=new EventEscape(p,attacker,tick,this.budget,navigationAccess(worldGraph(),p).tile);else this.retreat=new Retreat(p,this.circuit,attacker,tick,this.budget,this.discover);this.event('native_retreat',{reason,hitpoints:health(p)});}
    private beginBank(p:Player){this.stop(p);this.target=undefined;this.loot=undefined;this.bank=undefined;this.retreat=undefined;this.navigator=undefined;this.navigationPending=this.worldNavigation;this.route=this.worldNavigation?undefined:combatBankPath(p,this.circuit);this.routePurpose='bank';this.routeFailures=0;this.reason=null;this.state='TRAVEL_TO_BANK';this.metrics.bankTrips++;}
    private openBank(){this.bank=new Banking(this.budget,this.discover,this.event,{resources:this.bankableIds().filter(id=>!!this.resources||!this.policy.buryBones||id!==ObjType.getId('bones')),retain:this.resources?.retained(),tools:()=>[],area:this.worldNavigation&&this.selectedBank?this.selectedBank.area:this.circuit.bankArea,permitted:this.worldNavigation?navigationAccess(worldGraph(),this.actor).tile:this.circuit.permitted,stock:this.resources&&!this.resources.plan?undefined:{items:[...foodMetadata().keys()],minimum:this.policy.minimumFoodToFight,target:this.policy.restockFood}});this.state='DEPOSIT_ITEMS';}
    private bankTick(p:Player,tick:number){
        const bank=this.bank!,deposits={...bank.depositedByItem},stock={...bank.withdrawnByItem},before=bank.deposited,withdrawn=bank.withdrawn;
        const result=bank.tick(p,tick,false);
        this.metrics.itemsDeposited+=bank.deposited-before;this.metrics.foodWithdrawn+=bank.withdrawn-withdrawn;
        for(const [id,count] of Object.entries(bank.depositedByItem)){const name=ObjType.get(Number(id)).debugname??id;this.metrics.itemsBanked[name]=(this.metrics.itemsBanked[name]??0)+count-(deposits[Number(id)]??0);}
        for(const [id,count] of Object.entries(bank.withdrawnByItem)){const name=ObjType.get(Number(id)).debugname??id;this.metrics.foodWithdrawnByItem[name]=(this.metrics.foodWithdrawnByItem[name]??0)+count-(stock[Number(id)]??0);}
        this.state=bank.withdrawn>0?'WITHDRAW_FOOD':'DEPOSIT_ITEMS';
        if(result==='complete'){
            this.metrics.completedBankTrips++;this.returnPending ||= bank.deposited>0&&this.killsSinceBank>0;this.killsSinceBank=0;
            this.event('native_combat_bank_complete',{deposited:bank.deposited,withdrawn:bank.withdrawn});this.bank=undefined;
            if(this.resources){
                this.resources.invalidate();this.resources.refresh(p,tick,this.circuit,this.policy.minimumFoodToFight);
                const plan=this.resources.plan;
                if(!plan){this.wait(p,this.resources.waitingReason??'NO_ELIGIBLE_GOAL');return;}
                if(plan.source.circuit!==this.circuit){
                    if(nativeAttacker(p)||!this.worldNavigation&&!sharedBankSwitch(p,this.circuit,plan.source.circuit)){this.wait(p,'MISSING_VALIDATED_SOURCE_CONNECTION');return;}
                    const previous=this.circuit.id;this.circuit=plan.source.circuit;this.travel=new Travel(this.budget,this.circuit.permitted);this.event('resource_source_switched',{from:previous,to:this.circuit.id,via:this.worldNavigation?'independently_validated_native_bank':'native_draynor_bank'});
                }
            }
            if(this.worldNavigation)this.beginWorldTraining(p);else this.route=combatTrainingPath(p,this.circuit);this.routePurpose='training';this.state='RETURN_TO_TRAINING';this.next=tick+2;
        }else if(result!=='working')this.wait(p,result);
    }
    private beginWorldTraining(p:Player){
        const destination=this.resources?.plan?.source.navigation?.destination??this.circuit.path.at(-1);
        if(!destination){this.wait(p,'UNSUPPORTED_DESTINATION');return;}
        this.navigator=new NavigationExecutor(destination,worldGraph(),this.budget,this.discover,this.event);this.navigationPending=false;this.route=undefined;this.routePurpose='training';this.state='TRAVEL_TO_MONSTER';
    }
    private tickWorldJourney(p:Player,tick:number){
        if(this.navigationPending){
            if(!this.discover())return;
            const target=this.resources?.plan?.source.navigation?.destination??this.circuit.path.at(-1)??p;
            const selected=reachableBank(p,p,target,this.site?.bankArea);if(!selected){this.navigationPending=false;this.wait(p,'BANK_UNREACHABLE');return;}
            this.selectedBank=selected.bank;this.navigator=new NavigationExecutor(selected.bank.anchor,worldGraph(),this.budget,this.discover,this.event);this.navigationPending=false;
        }
        const result=this.navigator!.tick(p,tick);this.state=this.routePurpose==='bank'?'TRAVEL_TO_BANK':'TRAVEL_TO_MONSTER';
        if(result==='ARRIVED'){this.navigator=undefined;if(this.routePurpose==='bank')this.openBank();else this.state='SELECT_MONSTER';}
        else if(result==='ROUTE_BLOCKED'||result==='MANUAL_INTERVENTION_REQUIRED'){const reason=this.navigator!.reason??'NO_SUPPORTED_PATH';this.navigator=undefined;this.wait(p,reason);}
    }
    private update(p:Player,tick:number){
        for(const [name,index] of Object.entries(skills)){
            const earned=Math.max(0,p.stats[index]-this.xp[index]);this.metrics.xpTenthsEarned[name]=(this.metrics.xpTenthsEarned[name]??0)+earned;if(earned)this.event('native_skill_xp',{skill:name,xpTenthsDelta:earned});
            this.metrics.levelsGained[name]=(this.metrics.levelsGained[name]??0)+Math.max(0,p.baseLevels[index]-this.levels[index]);
        }
        this.xp=[...p.stats];this.levels=[...p.baseLevels];
        if(this.dead||p.levels[3]===0||playerVar(p,'death')===1){this.resources?.refresh(p,tick,this.circuit,this.policy.minimumFoodToFight,'NATIVE_DEATH');this.wait(p,'NATIVE_DEATH');return;}
        if(this.paused){
            // An accepted Attack can still have native retaliation queued before
            // aggressive_npc is visible. Leave the encounter before acknowledging
            // pause, including that interval between input and the first hit.
            if(!this.retreat&&(nativeAttacker(p)||this.target))this.flee(p,tick,'PAUSED');
            if(this.worldEscape){this.state='RETREAT';const result=this.worldEscape.tick(p,tick);if(result!=='working'){this.worldEscape=undefined;this.navigator=undefined;this.navigationPending=false;if(result==='arrived'&&['NO_FOOD','LOW_HEALTH'].includes(this.retreatReason))this.beginBank(p);else this.wait(p,result==='arrived'?this.retreatReason:'REFUGE_UNREACHABLE');}return;}
            if(this.retreat){this.state='RETREAT';const result=this.retreat.tick(tick);if(result!=='working'){this.retreat=undefined;this.wait(p,result==='complete'?'PAUSED':result);}}
            else this.wait(p,'PAUSED');return;
        }
        if(this.reason==='NATIVE_SCRIPT_ERROR'){this.wait(p,this.reason);return;}
        if(!this.locationSupported(p)){this.wait(p,'UNSUPPORTED_LOCATION');return;}
        if(!meleeEligible(p)){this.wait(p,'UNSUPPORTED_COMBAT_STYLE');return;}
        const pickup=this.funding&&this.loot?.ownedCoinReceipt(p);
        if(pickup){
            const after=this.signature(p);
            if(reconcileSignature(this.protectedSignature,after,[pickup]))this.protectedSignature=after;
        }
        if(this.signature(p)!==this.protectedSignature){this.wait(p,'INVENTORY_CHANGED');return;}
        this.resources?.refresh(p,tick,this.circuit,this.policy.minimumFoodToFight);
        if(this.state==='ACTIVITY_WAITING'){
            if(this.resources&&['RESOURCE_GOALS_COMPLETE','NO_ELIGIBLE_SOURCE','NO_INDEXED_NPC_SOURCE','NO_ELIGIBLE_GOAL','GOALS_PAUSED','UNKNOWN_NATIVE_ITEM'].includes(this.reason??'')&&(this.resources.plan||this.resources.needsSecuring(p))){this.state='SELECT_MONSTER';this.reason=null;}else return;
        }
        const attacker=nativeAttacker(p);
        if(!this.retreat&&((attacker&&attacker!==this.target?.entity)||!safeTile(p,p)||playerVar(p,'poison')>0||pvpThreat(p,tick)))this.flee(p,tick,'NATIVE_THREAT');
        if(!this.retreat&&tick>=this.threatCheck&&this.discover()){this.threatCheck=tick+5;if(attackers(p).length>1)this.flee(p,tick,'MULTIPLE_NATIVE_ATTACKERS');}
        const bankJourney=Boolean(this.bank||(this.route||this.navigator||this.navigationPending)&&this.routePurpose==='bank');
        if(!bankJourney&&health(p).percent<this.policy.retreatBelowPercent)this.flee(p,tick,'LOW_HEALTH');
        if(!this.bank&&health(p).percent<this.policy.eatBelowPercent&&tick>=this.healthNext){
            const meal=eatFood(p,tick,this.budget);
            if(meal.result==='ate'){this.metrics.foodConsumed++;this.metrics.hitpointsHealed+=meal.healed!;this.foodFailures=0;this.healthNext=tick+3;this.state='EAT_FOOD';const after=p.levels[3],item=ObjType.get(meal.item!).debugname??String(meal.item);this.metrics.foodEvents.push({tick,item,before:after-meal.healed!,after,eatDelay:playerVar(p,'eat_delay'),actionDelay:playerVar(p,'action_delay')});if(this.metrics.foodEvents.length>8)this.metrics.foodEvents.shift();this.event('native_food',{item,healed:meal.healed,hitpoints:health(p)});return;}
            if(meal.result==='none'&&!bankJourney)this.flee(p,tick,'NO_FOOD');
            if(meal.result==='rejected'){this.healthNext=tick+3;this.metrics.failedInteractions++;if(++this.foodFailures>=3)this.flee(p,tick,'FOOD_REJECTED');}
            if(!this.retreat&&!bankJourney){this.state='EAT_FOOD';return;}
        }
        if(this.target&&this.target.entity.levels[3]>0&&foodCount(p)===0)this.flee(p,tick,'NO_FOOD');
        if(this.worldEscape){this.state='RETREAT';const result=this.worldEscape.tick(p,tick);if(result!=='working'){this.worldEscape=undefined;this.navigator=undefined;this.navigationPending=false;if(result==='arrived'&&['NO_FOOD','LOW_HEALTH'].includes(this.retreatReason))this.beginBank(p);else this.wait(p,result==='arrived'?this.retreatReason:'REFUGE_UNREACHABLE');}return;}
        if(this.retreat){this.state='RETREAT';const result=this.retreat.tick(tick);if(result!=='working'){this.retreat=undefined;if(result==='complete'&&['NO_FOOD','LOW_HEALTH'].includes(this.retreatReason))this.beginBank(p);else if(result==='complete'&&this.retreatReason==='TARGET_INTERRUPTED'&&this.failures<8){this.reason=null;this.state='SELECT_MONSTER';this.next=tick+5;}else this.wait(p,result==='complete'?this.retreatReason:result);}return;}
        if(this.target){
            const n=this.target.entity,damage=ownDamage(p,n),delta=damage-this.target.heroPoints;
            if(delta>0){this.metrics.nativeHitsObserved++;this.metrics.damageDealt+=delta;this.target.lastProgress=tick;this.failures=0;this.event('native_combat_damage',{uid:this.target.uid,damage:delta,hp:n.levels[3]});}
            this.target.heroPoints=damage;
            if(n.levels[3]===0){
                if(!n.isActive){
                    if(World.getNpc(n.nid)===n&&n.uid===this.target.uid&&damage>0&&n.heroPoints.findHero()===p.hash64){
                        this.metrics.kills++;const name=NpcType.get(n.type).debugname??String(n.type);this.metrics.killsByType[name]=(this.metrics.killsByType[name]??0)+1;this.killsSinceBank++;if(this.returnPending){this.metrics.completedCombatLoops++;this.returnPending=false;}this.event('native_kill',{uid:this.target.uid,type:NpcType.get(n.type).debugname,x:n.x,z:n.z});
                        // Food/health can invalidate the next fight's plan while
                        // this committed encounter is finishing. Its legitimate
                        // resource drops still use the policy chosen at selection.
                        if(this.policy.lootEnabled)this.loot=new Looting({x:n.x,z:n.z,level:n.level},tick,this.policy.publicLoot,this.policy.buryBones&&!(this.resources?.resourceIds().includes(ObjType.getId('bones'))??false),this.circuit.permitted,this.budget,this.discover,this.metrics,this.event,this.target.lootPolicy);
                    }
                    this.stop(p);this.target=undefined;this.state=this.loot?'FIND_LOOT':'SELECT_MONSTER';this.next=tick+2;return;
                }
                this.state='FIGHTING';return;
            }
            if(!liveMonster(p,this.target,this.circuit)||npcVar(n,'npc_lastcombat')+8>tick&&!ownedBy(p,n)){this.retry(p,tick,'TARGET_INTERRUPTED');return;}
            if(tick-this.target.lastProgress>180){this.retry(p,tick,'COMBAT_STALLED');return;}
        }
        if(tick<this.next||p.delayed)return;
        if(acknowledgeWoodcuttingLevel(p)){this.next=tick+2;return;}
        if(p.protect||p.activeScript)return;
        if(this.bank){this.bankTick(p,tick);return;}
        if(this.loot){const result=this.loot.tick(p,tick);this.state=this.loot.state;if(result==='complete'){this.loot=undefined;this.state='SELECT_MONSTER';this.next=tick+2;}else if(result==='INVENTORY_FULL'&&this.policy.bankWhenFull)this.beginBank(p);else if(result!=='working')this.wait(p,result);return;}
        if(this.resources&&!this.target&&!bankJourney&&!nativeAttacker(p)){
            const plan=this.resources.plan;
            if(this.worldNavigation&&plan&&plan.source.circuit!==this.circuit&&!this.resources.needsSecuring(p)&&!this.resources.hasBankable(p)){this.circuit=plan.source.circuit;this.travel=new Travel(this.budget,this.circuit.permitted);this.beginWorldTraining(p);return;}
            if(this.resources.needsSecuring(p)||!plan&&this.resources.hasBankable(p)||plan&&plan.source.circuit!==this.circuit){this.beginBank(p);return;}
            if(!plan){this.wait(p,this.resources.waitingReason??'NO_ELIGIBLE_GOAL');return;}
        }
        if(!this.target&&!bankJourney&&(foodCount(p)<this.policy.minimumFoodToFight||this.policy.bankWhenFull&&p.invFreeSpace(InvType.INV)===0||this.policy.bankAfterKills>0&&this.killsSinceBank>=this.policy.bankAfterKills)){
            if(nativeAttacker(p))this.flee(p,tick,'NO_FOOD');else this.beginBank(p);return;
        }
        if(this.navigationPending||this.navigator){this.tickWorldJourney(p,tick);return;}
        if(this.route){
            if(!this.site&&nearCombatGate(p,this.circuit)&&this.discover()&&this.budget()&&openPenGate(p,this.circuit)){this.travel.cancel();this.next=tick+3;return;}
            const result=this.travel.tick(p,tick,this.route[0]);
            if(result==='failed'){
                // Another player can open the gate while this route is queued;
                // its rotated native wall can invalidate the old approach.
                // Recompute the same measured leg, with bounded retries.
                this.stop(p);this.metrics.interruptions++;this.metrics.failedInteractions++;
                if(++this.routeFailures>=3)this.wait(p,'ROUTE_UNREACHABLE');
                else{this.next=tick+5;this.event('combat_route_retry',{attempt:this.routeFailures});}
                return;
            }
            if(result==='arrived'){this.routeFailures=0;this.route.shift();if(!this.route.length){this.route=undefined;if(this.routePurpose==='bank')this.openBank();else this.state='SELECT_MONSTER';}}
            return;
        }
        if(!within(this.circuit.area,p)){if(this.worldNavigation)this.beginWorldTraining(p);else this.route=combatTrainingPath(p,this.circuit);this.routePurpose='training';this.state='TRAVEL_TO_MONSTER';return;}
        if(this.target){
            if(p.target===this.target.entity||p.hasWaypoints()){this.state='FIGHTING';return;}
            if(this.attempts>=3){this.retry(p,tick,'ATTACK_INTERRUPTED');return;}
            if(!this.budget())return;
            this.attempts++;this.next=tick+8;this.state='INITIATE_COMBAT';
            if((!(this.site||this.recheckCarriedRisk)||combatSuitability(p,this.target.entity,this.risk,carriedHealing(p)).eligible)&&attackMonster(p,this.target,this.circuit)){this.metrics.attacksInitiated++;this.state='FIGHTING';}else this.retry(p,tick,'ATTACK_UNREACHABLE_OR_REJECTED');
            return;
        }
        if(!this.discover())return;
        for(const [uid,until] of this.cooldown)if(until<=tick)this.cooldown.delete(uid);
        const npc=monsters(p,this.circuit,this.resources?.plan?[this.resources.plan.source.npc]:this.site?.products??this.policy.targets,this.resources?.plan?.source.maximumNpcLevel??2,this.site?this.risk:undefined).find(n=>(this.cooldown.get(n.uid)??0)<=tick&&
            (!this.recheckCarriedRisk||this.site||combatSuitability(p,n,this.risk,carriedHealing(p)).eligible));
        if(!npc){this.next=tick+5;this.reason='NO_LEGAL_TARGET';return;}
        this.target={entity:npc,uid:npc.uid,type:npc.type,selectedAt:tick,heroPoints:ownDamage(p,npc),lastProgress:tick,lootPolicy:this.funding?{priorityIds:[ObjType.getId('coins')],allowedIds:[ObjType.getId('coins')]}:this.resources?.lootPolicy()};this.attempts=0;this.state='INITIATE_COMBAT';this.reason=null;
    }
}
