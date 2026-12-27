import type {EventHold} from './EnduranceRecovery.js';
import {navigationAccess} from './NavigationSafety.js';
import {worldGraph} from './WorldGraph.js';
import {safeTile} from './Safety.js';
import {MazeRecovery,inMaze} from './MazeRecovery.js';
import type {ScriptContext,InventoryObservation} from './NativeObservation.js';
import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import NpcType from '#/cache/config/NpcType.js';
import SeqType from '#/cache/config/SeqType.js';
import CategoryType from '#/cache/config/CategoryType.js';
import LocType from '#/cache/config/LocType.js';
import Component from '#/cache/config/Component.js';
import ParamType from '#/cache/config/ParamType.js';
import {ParamHelper} from '#/cache/config/ParamHelper.js';
import type Obj from '#/engine/entity/Obj.js';
import World from '#/engine/World.js';
import type Player from '#/engine/entity/Player.js';
import type Npc from '#/engine/entity/Npc.js';
import type ServerGameMessage from '#/network/game/server/ServerGameMessage.js';
import MessageGame from '#/network/game/server/model/MessageGame.js';
import type {BehaviorController,BehaviorState} from './Behavior.js';
import {detectEvent,type Detection,eventOwner} from './RandomEventDetector.js';
import {EventInterfaceView,eventButton,eventContinue} from './RandomEventInteractions.js';
import {eventItems,itemChanges,reconcileItemReceipts,boxReceipt,deathReceipt,EventEscape,type ItemChange,type Items} from './RandomEventRecovery.js';
import {heldAction,npcAction,groundAction,heldUse,inventoryAction,acknowledgeWoodcuttingLevel} from './NativeActions.js';
import {playerVar} from './CombatTargets.js';
import {eatFood,foodCount,health} from './CombatSupplies.js';
import {findPathToEntity} from '#/engine/GameMap.js';
import {routePermitted,Travel,distance,type Tile} from './Travel.js';
import {visibleDrop} from './Looting.js';

function itemParam(id:number,name:string){const param=ParamType.getByName(name);return param?ParamHelper.getIntParam(param.id,ObjType.get(id),param.defaultInt):-1;}

// The activity object and assignment survive every interruption. This class
// observes native state and sends ordinary inputs; it never writes game vars.
export class RandomEvents {
    state:BehaviorState='EVENT_DETECTED';
    reason:string|null=null;
    private current:Detection|null=null;
    private detectedAt=0;
    private nextScan=0;
    private next=0;
    private attempts=0;
    private retryPending=false;
    private receipts:ItemChange[]=[];
    private frames:{context?:ScriptContext;split?:{handle:number;tool:number;inventory:number};nativeReceipts:ItemChange[];items:Items;ground:Map<number,number>;box:number;owned?:{npc:Npc;uid:number;kind:string;macro:number}}[]=[];
    private baseline:Items;
    private view=new EventInterfaceView();
    private gift=false;
    private interacted=false;
    private interactionAt=0;
    private suspended=false;
    private rewardConfirmed=false;
    private terminalConfirmed=false;
    private penaltyPending=false;
    private restoredHold=false;
    private deathBank?:Items;
    private nativeReturn=false;
    private outcome:string|null=null;
    private suspendedBox=false;
    private lastTeleport:{x:number;z:number;level:number}|null=null;
    private previousPosition:{x:number;z:number;level:number};
    private xp:number[]=[];
    private player:Player;
    private damageReceived=0;
    private penaltyAt=-10000;
    private deathAt=-10000;
    private history:unknown[]=[];
    private lastInteraction:string|null=null;
    private escape?:EventEscape;
    private maze?:MazeRecovery;
    private mime?:{button:number;at:number};
    private threat:unknown=null;
    private completedNpcs=new Map<number,NonNullable<Detection['npc']>>();
    private originalTool?:number;
    private reattached=false;
    private toolState={lossTick:0,scans:0,discoveryDenied:0,actionDenied:0,ownedSeen:0,lastSeenTick:0,bankSpare:false};
    get timeCritical(){
        return !this.reason&&['maze','big_fish','lost_axe','lost_pickaxe'].includes(this.kind??'');
    }
    dueForBudget(tick:number){return this.timeCritical&&tick>=this.next;}
    private toolScan(){
        if(!this.discover()){this.toolState.discoveryDenied++;return false;}
        this.toolState.scans++;return true;
    }
    private toolInput(){
        if(this.budget())return true;
        this.toolState.actionDenied++;return false;
    }
    private fishScriptComplete=false;
    private fishOrigin?:Tile;
    private fishReturn?:Travel;
    private head?:{obj:Obj;deadline:number};
    get kind(){return this.current?.kind??null;}
    metrics={encountered:0,solved:0,failed:0,escaped:0,interventions:0,deaths:0,teleports:0,itemChanges:0,resumptions:0,boxesSolved:0};
    setActivity(activity: BehaviorController) { this.activity = activity; }
    constructor(p:Player,private activity:BehaviorController,private budget:()=>boolean,private discover:()=>boolean,private event:(name:string,extra?:Record<string,unknown>)=>void){this.player=p;this.baseline=eventItems(p);this.previousPosition={x:p.x,z:p.z,level:p.level};}
    damage(p:Player,damage:number){if(this.current)this.damageReceived+=damage;if(p.levels[3]===0)this.deathAt=World.currentTick;}
    retry(tick:number){if(!this.current)return;this.retryPending=true;this.reason=null;this.state='EVENT_DETECTED';this.attempts=0;this.next=tick;this.detectedAt=tick;this.event('random_event_retry',{kind:this.current.kind});}
    restoreHold(hold:EventHold){
        this.restoredHold=true;
        this.current={kind:hold.kind,id:hold.id};this.reason=hold.reason;this.state='MANUAL_INTERVENTION_REQUIRED';this.detectedAt=World.currentTick;
        if(hold.kind==='maze'){
            this.attempts=hold.maze?.inputs??0;this.detectedAt=World.currentTick-(hold.maze?.ticks??0);
        }
        if(hold.kind==='maze'&&['UNSUPPORTED_NATIVE_EVENT_MAZE','NATIVE_EVENT_INTERRUPTED_ON_LOGOUT'].includes(hold.reason)&&inMaze(this.player)){
            if(this.attempts>=64||(hold.maze?.ticks??0)>1200){this.reason='NATIVE_EVENT_RETRY_LIMIT';return;}
            this.reason=null;this.state='EVENT_DETECTED';
        }
    }
    hold(tick:number,reason=this.reason??'NATIVE_EVENT_INTERRUPTED_ON_LOGOUT'):EventHold|undefined {
        if(!this.current)return;
        return {kind:this.current.kind,id:this.current.id,reason,...(this.current.kind==='maze'?{maze:{ticks:Math.min(1201,Math.max(0,tick-this.detectedAt)),inputs:Math.min(64,this.attempts)}}:{})};
    }
    deathEvidenceSafe(p:Player){
        return !this.restoredHold&&(!this.deathBank||reconcileItemReceipts(this.deathBank,this.bankItems(p),[]))&&(!this.current||!['maze','mime','unknown'].includes(this.current.kind)&&
            !['NATIVE_EVENT_SCRIPT_ERROR','UNEXPLAINED_EVENT_INVENTORY_CHANGE','EVENT_RECEIPT_LIMIT'].includes(this.reason??'')&&
            reconcileItemReceipts(this.baseline,eventItems(p),this.receipts));
    }
    private bankItems(p:Player):Items{return new Map((p.getInventory(InvType.getId('bank'))?.items??[]).flatMap((i,slot)=>i?[[`${slot}:${i.id}`,i.count] as const]:[]));}
    canHandoffDeath(p:Player){
        const c=this.current,n=c?.npc;
        if(c?.kind==='box')return !this.restoredHold&&(!this.reason||this.reason==='NATIVE_EVENT_DEATH')&&playerVar(p,'macro_event')===0&&p.invTotal(InvType.INV,ObjType.getId('macro_cube'))>0;
        return !this.restoredHold&&Boolean(c&&['genie','dwarf'].includes(c.kind)&&n&&n.isActive&&c.uid===n.uid&&World.getNpc(n.nid)===n&&eventOwner(p,n)&&playerVar(p,'macro_event')===c.id);
    }
    handoffDeath(p:Player,tick:number,activity:BehaviorController,changes:readonly ItemChange[]){
        if(!this.canHandoffDeath(p)||!reconcileItemReceipts(this.baseline,eventItems(p),[...this.receipts,...changes]))return false;
        this.receipt([...changes]);this.deathBank??=this.bankItems(p);this.metrics.deaths++;
        if(this.current?.kind==='box')this.view.reset();
        this.activity=activity;this.previousPosition={x:p.x,z:p.z,level:p.level};this.suspended=false;this.next=tick+1;
        if(this.reason==='NATIVE_EVENT_DEATH'){this.reason=null;this.state='EVENT_DETECTED';}
        return true;
    }
    canRecoverDeath(p:Player){
        if(this.restoredHold||this.current&&(!this.terminalConfirmed&&!this.rewardConfirmed||['maze','mime','unknown'].includes(this.current.kind))||playerVar(p,'macro_event')>0)return false;
        const detected=detectEvent(p,()=>false);
        return !detected||detected.kind==='box'||Boolean(this.current?.npc===detected.npc&&(this.terminalConfirmed||this.rewardConfirmed));
    }
    // Death completion and event termination are independent proofs. In
    // particular a far-away live hostile NPC does not certify termination.
    beforeNpcScript(n:Npc,name:string,source:string){
        const c=this.current,uid=c?.uid;
        if(!c||c.npc!==n||uid!==n.uid||!eventOwner(this.player,n))return ()=>{};
        const type=NpcType.get(n.type).debugname??'';
        const file:Record<string,string>={genie:'macro_event_genie.rs2',dwarf:'macro_event_drunken_dwarf.rs2',old_man:'macro_event_mysterious_old_man.rs2',swarm:'macro_event_swarm.rs2',shade:'macro_event_shade.rs2',zombie:'macro_event_zombie.rs2',dryad:'macro_event_dryad.rs2',troll:'macro_event_river_troll.rs2',golem:'macro_event_rock_golem.rs2',watchman:'macro_event_watchman.rs2'};
        const hostileTimer:Record<string,string>={swarm:'macro_swarm',shade:'_macro_event_shade',zombie:'_macro_event_zombie',dryad:'_macro_event_dryad',troll:'_macro_event_river_troll',golem:'_macro_event_rock_golem',watchman:'_macro_event_watchman'};
        const penalty=['genie','old_man'].includes(c.kind)&&name===`[ai_timer,${type}]`;
        const allowed=source===file[c.kind]&&(name===`[ai_queue5,${type}]`||name===`[ai_queue6,${type}]`||hostileTimer[c.kind]!==undefined&&name===`[ai_timer,${hostileTimer[c.kind]}]`||penalty);
        return (completed:boolean)=>{
            if(allowed&&completed&&this.current===c&&(!n.isActive||World.getNpc(n.nid)!==n)){
                if(penalty)this.penaltyPending=true;
                else {this.terminalConfirmed=true;if(!this.rewardConfirmed)this.outcome??='NATIVE_EVENT_LIFETIME_ENDED';}
                this.event('random_event_native_termination',{kind:c.kind,script:name});
            }
        };
    }
    recoveredDeath(p:Player,tick:number,activity:BehaviorController){
        if(this.current){
            this.metrics.deaths++;this.metrics.failed++;
            this.history.push({...this.snapshot(tick),history:undefined,outcome:'NATIVE_DEATH_RECOVERED',activityResumed:false});
            if(this.history.length>16)this.history.shift();
        }
        this.current=null;this.receipts=[];this.reason=null;this.retryPending=false;this.deathBank=undefined;this.restoredHold=false;this.escape=undefined;this.maze=undefined;this.originalTool=undefined;this.reattached=false;this.fishScriptComplete=false;this.fishOrigin=undefined;this.fishReturn=undefined;this.head=undefined;this.mime=undefined;this.threat=null;
        this.activity=activity;this.capture(p);this.state='RESUMING_ACTIVITY';
    }
    capture(p:Player){this.player=p;this.baseline=eventItems(p);this.previousPosition={x:p.x,z:p.z,level:p.level};}
    snapshot(tick:number){return {kind:this.current?.kind??null,nativeId:this.current?.id??null,maze:this.maze?.snapshot()??null,
        tool:this.kind&&['big_fish','lost_axe','lost_pickaxe'].includes(this.kind)?{...this.toolState,
            pendingUntil:this.head?.obj.isActive?this.head.deadline:null,item:this.originalTool===undefined?null:ObjType.get(this.originalTool).debugname??null}:null,
        fishScriptComplete:this.fishScriptComplete,npc:this.current?.npc?{type:NpcType.get(this.current.npc.type).debugname,uid:this.current.npc.uid}:null,state:this.current?this.state:null,reason:this.reason,triggeringActivity:this.activity.activity??'wander',ageTicks:this.current?tick-this.detectedAt:0,attempts:this.attempts,lastInteraction:this.lastInteraction,outcome:this.outcome,health:health(this.player),xpTenthsGained:this.current?Array.from(this.player.stats,(n,i)=>n-(this.xp[i]??n)):[],damageReceived:this.damageReceived,teleportDestination:this.lastTeleport,threat:this.threat,items:this.receipts.map(c=>({inventory:c.inventory,item:ObjType.get(c.id).debugname,count:c.count})),metrics:{...this.metrics},history:this.history};}
    message(message:ServerGameMessage){
        this.maze?.message(message);
        this.view.message(message);
        if(message instanceof MessageGame&&message.msg.startsWith('You have been given a Mysterious box!'))this.gift=true;
        // The public native rejection describes a growing plant, not a failed
        // route. Retain the four-input limit while allowing its 45-tick timer.
        if(this.current?.kind==='plant'&&message instanceof MessageGame&&message.msg==="The fruit isn't ready to be picked yet...")this.next=Math.max(this.next,World.currentTick+30);
    }
    private groundRewards(p:Player){
        const totals=new Map<number,number>();
        if(this.current&&['genie','dwarf','old_man','plant'].includes(this.current.kind))for(const o of World.gameMap.getZone(p.x,p.z,p.level).getAllObjsSafe()){
            if(o.x===p.x&&o.z===p.z&&visibleDrop(p,o,false))totals.set(o.type,(totals.get(o.type)??0)+o.count);
        }
        return totals;
    }
    beforeScript(p:Player,context?:ScriptContext){
        this.maze?.beforeScript(p,context);
        const c=this.current,n=c?.npc;
        this.frames.push({context,nativeReceipts:[],items:eventItems(p),ground:this.groundRewards(p),box:p.invTotal(InvType.INV,ObjType.getId('macro_cube')),owned:n&&c.uid===n.uid&&World.getNpc(n.nid)===n&&eventOwner(p,n)?{npc:n,uid:n.uid,kind:c.kind,macro:playerVar(p,'macro_event')}:undefined});
    }
    nativeScript(p:Player,name:string,aborted:boolean,source?:string,completed=false,context?:ScriptContext){
        const before=this.frames.pop();
        if(aborted){if(this.current)this.wait('NATIVE_EVENT_SCRIPT_ERROR');return;}
        if(name.includes('macro_event_fail_teleport')){if(World.currentTick-this.penaltyAt>10)this.metrics.failed++;this.penaltyAt=World.currentTick;this.outcome='NATIVE_PENALTY_TELEPORT';}
        if(this.penaltyPending&&completed&&source==='macro_events.rs2'&&name==='[queue,macro_event_fail_teleport]'&&playerVar(p,'macro_event')===0){this.terminalConfirmed=true;this.penaltyPending=false;this.event('random_event_native_penalty_completed',{kind:this.current?.kind});}
        if(!before)return;
        const changes=itemChanges(before.items,eventItems(p));
        // A skilling label can enter the spawn proc, delete the tool,
        // replace its slot and yield, all under a non-event entry source.
        // Match one split to that exact execution segment, once. INV_SETSLOT
        // on worn gear has no INV_ADD callback, so verify the actual slot.
        if(before.split){
            const {tool,handle,inventory}=before.split;
            const expected=[{id:tool,inventory,count:-1},{id:handle,inventory,count:1}];
            const worn=inventory===InvType.WORN;
            if(!this.current&&this.originalTool===undefined&&
                before.nativeReceipts.length===(worn?1:2)&&
                (!worn||p.getInventory(InvType.WORN)?.items[3]?.id===handle)&&
                reconcileItemReceipts(before.items,eventItems(p),expected)&&
                reconcileItemReceipts(before.items,eventItems(p),worn?[...before.nativeReceipts,expected[1]]:before.nativeReceipts)){
                this.originalTool=tool;this.reattached=false;this.startToolLoss();
                this.receipt(expected);
            }else if(this.current)this.wait('UNEXPLAINED_EVENT_INVENTORY_CHANGE');
            return;
        }
        if(!this.current&&context?.calls.some(c=>c.name==='[proc,macro_event_bigfish_spawn]'&&c.source==='macro_event_big_fish.rs2'))this.beginFish(p,eventItems(p));
        if(this.current?.kind==='big_fish'&&this.originalTool!==undefined&&completed&&before.context?.calls.some(c=>c.name==='[proc,macro_event_bigfish_spawn]'&&c.source==='macro_event_big_fish.rs2'))this.fishScriptComplete=true;
        if(this.current?.kind==='maze'&&this.maze){
            if(!reconcileItemReceipts(before.items,eventItems(p),before.nativeReceipts)){this.wait('UNEXPLAINED_EVENT_INVENTORY_CHANGE');return;}
            this.receipt(before.nativeReceipts);this.maze.script(p,name,source,completed,before.context??context);return;
        }
        if(this.current?.kind==='big_fish'&&before.nativeReceipts.length){
            if(!reconcileItemReceipts(before.items,eventItems(p),before.nativeReceipts)){this.wait('UNEXPLAINED_EVENT_INVENTORY_CHANGE');return;}
            this.receipt(before.nativeReceipts);return;
        }
        if(this.current?.kind==='mime'&&/mime/.test(name)&&((p.x>>6)!==31||(p.z>>6)!==74))this.nativeReturn=true;
        // Ownership must be captured before execution: a native dialogue can
        // yield while its goodbye queue deletes the NPC. Full inventories can
        // also make inv_add deliver a ground reward, with no carried delta.
        const owned=before.owned;
        if(owned&&this.current?.npc===owned.npc&&this.current.uid===owned.uid&&this.interacted&&
            /^\[opnpc1,macro_(geni|dwarf|mage|triffidseed)\]$/.test(name)&&
            source===({genie:'macro_event_genie.rs2',dwarf:'macro_event_drunken_dwarf.rs2',old_man:'macro_event_mysterious_old_man.rs2',plant:'macro_event_triffid.rs2'} as Record<string,string>)[owned.kind]){
            const expected:Record<string,number>=owned.kind==='genie'?{macro_genilamp:1}:owned.kind==='dwarf'?{kebab:1,beer:1}:owned.kind==='plant'?{macro_triffidfruit:1}:{coins:240,kebab:1,spinach_roll:1,casket:1};
            const ground=this.groundRewards(p),delivered=new Map<number,number>();
            for(const c of changes)if(c.inventory===InvType.INV)delivered.set(c.id,(delivered.get(c.id)??0)+c.count);
            for(const [id,count] of ground){const delta=count-(before.ground.get(id)??0);if(delta>0)delivered.set(id,(delivered.get(id)??0)+delta);}
            const valid=changes.every(c=>c.inventory===InvType.INV&&expected[ObjType.get(c.id).debugname??'']===c.count)&&
                [...delivered].every(([id,count])=>expected[ObjType.get(id).debugname??'']===count)&&
                delivered.size===(owned.kind==='old_man'?1:Object.keys(expected).length);
            if(valid&&owned.macro>0&&playerVar(p,'macro_event')===0){this.receipt(changes);this.rewardConfirmed=true;this.event('random_event_native_completion',{kind:owned.kind,carriedRewardChanges:changes.length});return;}
        }
        if(!changes.length)return;
        let accepted=false;
        if(this.current&&World.currentTick-this.deathAt<=10&&/^\[(queue|proc),player_death\]$/.test(name)&&source==='death.rs2'&&deathReceipt(changes)){
            // DeathRecovery alone validates the complete script, bank and XP.
            // Its verified handoff supplies these receipts exactly once.
            return;
        }else if(this.head&&completed&&source==='pickup.rs2'&&name==='[opobj3,_]'&&
            changes.length===1&&changes[0].inventory===InvType.INV&&changes[0].id===this.head.obj.type&&changes[0].count===1){
            accepted=true;
        }else if(this.kind==='lost_axe'||this.kind==='lost_pickaxe'){
            const axe=this.kind==='lost_axe';
            const handle=ObjType.getId(axe?'macro_hatchethandle':'macro_pickaxehandle');
            const tool=this.originalTool;
            if(tool!==undefined&&source===(axe?'macro_event_lost_axe.rs2':'macro_event_lost_pickaxe.rs2')&&
                completed&&!this.reattached&&this.lastInteraction==='Use native head with handle'){
                const part=itemParam(tool,axe?'axe_head':'pickaxe_head');
                if(part>=0&&itemParam(part,'fixed')===tool&&changes.length===3&&
                    changes.every(c=>c.inventory===InvType.INV&&(
                        (c.id===handle||c.id===part)&&c.count===-1||c.id===tool&&c.count===1))){
                    this.reattached=true;accepted=true;
                }
            }
        }else if(/macro_cube/.test(name)&&boxReceipt(changes,before.box)){
            accepted=true;if(changes.some(c=>c.id===ObjType.getId('macro_cube')&&c.count===-1))this.metrics.boxesSolved++;
        }else if(this.gift){
            // Delivery can occur inside a suspended gathering script. Authorize
            // the single native box, retaining all other signature checks.
            const cube=changes.find(c=>c.inventory===InvType.INV&&c.id===ObjType.getId('macro_cube')&&c.count===1);
            if(cube)this.receipt([cube]);this.gift=false;
        }else if(this.current?.kind==='mime'&&/mime/.test(name)){
            const outfit=['macro_mime_mask','macro_mime_top','macro_mime_legs','macro_mime_gloves','macro_mime_boots'];
            accepted=changes.length<=2&&changes.every(c=>c.inventory===InvType.INV&&(outfit.includes(ObjType.get(c.id).debugname??'')&&c.count===1||ObjType.get(c.id).debugname==='coins'&&c.count===500));
        }
        if(accepted)this.receipt(changes);
    }
    nativeInventory(p:Player,o:InventoryObservation){
        const frame=this.frames.at(-1);if(!frame)return;
        if(this.current?.kind==='maze'&&this.maze){const changes=this.maze.inventory(o);if(changes)frame.nativeReceipts.push(...changes);return;}
        const leaf=o.context.calls.at(-1);
        const axe=leaf?.name==='[proc,macro_event_lost_axe_spawn]'&&leaf.source==='macro_event_lost_axe.rs2';
        if(axe||leaf?.name==='[proc,macro_event_lost_pickaxe_spawn]'&&leaf.source==='macro_event_lost_pickaxe.rs2'){
            if(o.operation==='del'&&o.requested===1&&o.delta===-1&&(o.inventory===InvType.INV||o.inventory===InvType.WORN)){
                const part=itemParam(o.item,axe?'axe_head':'pickaxe_head');
                if(part>=0&&itemParam(part,'fixed')===o.item){
                    frame.split={tool:o.item,inventory:o.inventory,handle:ObjType.getId(axe?'macro_hatchethandle':'macro_pickaxehandle')};
                }
            }
            frame.nativeReceipts.push({inventory:o.inventory,id:o.item,count:o.delta});
            return;
        }
        if(o.operation!=='del'||o.inventory!==InvType.INV||o.requested!==1||o.delta!==-1||
            !o.context.calls.some(c=>c.name==='[proc,macro_event_bigfish_spawn]'&&c.source==='macro_event_big_fish.rs2')||
            !['net','fishing_rod','fly_fishing_rod','big_net','harpoon','lobster_pot'].includes(ObjType.get(o.item).debugname??''))return;
        if(this.current&&this.current.kind!=='big_fish'){this.wait('OVERLAPPING_NATIVE_EVENT');return;}
        if(!this.current)this.beginFish(p,new Map(frame.items));
        if(this.originalTool!==undefined&&this.originalTool!==o.item){this.wait('UNEXPLAINED_EVENT_INVENTORY_CHANGE');return;}
        this.originalTool=o.item;this.startToolLoss();
        this.toolState.bankSpare=p.invTotal(InvType.getId('bank'),o.item)>0;
        this.fishScriptComplete=false;this.fishOrigin={x:p.x,z:p.z,level:p.level};frame.nativeReceipts.push({inventory:o.inventory,id:o.item,count:o.delta});
        this.event('native_big_fish_tool_loss',{item:ObjType.get(o.item).debugname});
    }
    private startToolLoss(){
        this.toolState={lossTick:World.currentTick,scans:0,discoveryDenied:0,actionDenied:0,ownedSeen:0,lastSeenTick:0,bankSpare:false};
    }
    private beginFish(p:Player,baseline:Items){
        // The first suspended native macro segment may follow a genuine catch
        // in the same outer script. Capture that boundary, retaining prior
        // verified reward deltas for the activity's protected signature.
        for(const c of this.receipts){const k=`${c.inventory}:${c.id}`;baseline.set(k,(baseline.get(k)??0)-c.count);}
        this.lastInteraction=null;
        this.toolState={lossTick:0,scans:0,discoveryDenied:0,actionDenied:0,ownedSeen:0,lastSeenTick:0,bankSpare:false};
        this.baseline=baseline;this.current={kind:'big_fish',id:0};this.detectedAt=World.currentTick;this.metrics.encountered++;this.xp=[...p.stats];
        this.previousPosition={x:p.x,z:p.z,level:p.level};this.reason=null;this.state='EVENT_DETECTED';this.suspended=false;this.attempts=0;this.outcome=null;this.interacted=false;this.rewardConfirmed=false;this.terminalConfirmed=false;this.fishScriptComplete=false;
        this.event('random_event_detected',this.snapshot(World.currentTick));
    }
    private fishTile(tile:Tile){
        return Boolean(this.fishOrigin&&tile.level===this.fishOrigin.level&&distance(tile,this.fishOrigin)<=15&&navigationAccess(worldGraph(),this.player).tile(tile)&&safeTile(tile,this.player));
    }
    private receipt(changes:ItemChange[]){
        for(const c of changes){const prior=this.receipts.find(v=>v.inventory===c.inventory&&v.id===c.id);if(prior)prior.count+=c.count;else if(this.receipts.length<64)this.receipts.push({...c});else this.wait('EVENT_RECEIPT_LIMIT');}
        this.metrics.itemChanges+=changes.length;
    }
    private wait(reason:string){const changed=this.reason!==reason;this.reason=reason;this.state='MANUAL_INTERVENTION_REQUIRED';if(changed){this.metrics.interventions++;this.event('random_event_waiting',{kind:this.current?.kind,reason});}}
    private finish(p:Player,tick:number){
        if(p.activeScript||p.delayed||p.protect)return;
        const kind=this.current?.kind;
        if((kind==='lost_axe'||kind==='lost_pickaxe')&&!this.reattached){this.wait('UNEXPLAINED_EVENT_INVENTORY_CHANGE');return;}
        if(kind==='big_fish'&&(!this.fishScriptComplete||playerVar(p,'macro_event')!==0)){this.wait('NATIVE_FISHING_EVENT_COMPLETION_UNVERIFIED');return;}
        if(kind&&['genie','dwarf','old_man','plant'].includes(kind)&&(!(this.rewardConfirmed||this.terminalConfirmed)||playerVar(p,'macro_event')!==0)){this.wait('NATIVE_EVENT_COMPLETION_UNVERIFIED');return;}
        const other=detectEvent(p,()=>false,new Set(this.completedNpcs.keys()));
        if(other&&other.kind!=='box'&&!(other.npc&&other.npc===this.current?.npc&&other.uid===this.current.uid)){this.wait('OVERLAPPING_NATIVE_EVENT');return;}
        if(this.deathBank&&!reconcileItemReceipts(this.deathBank,this.bankItems(p),[])){this.wait('UNEXPLAINED_EVENT_BANK_CHANGE');return;}
        if(this.activity.locationSupported&&!this.activity.locationSupported(p)){this.wait('UNSUPPORTED_EVENT_DESTINATION');return;}
        if(this.activity.reconcileEvent&&!this.activity.reconcileEvent(p,tick,this.receipts)){this.wait('UNEXPLAINED_EVENT_INVENTORY_CHANGE');return;}
        // Wander has no inventory-integrity exception. Verify every item itself.
        if(!this.activity.reconcileEvent&&!reconcileItemReceipts(this.baseline,eventItems(p),this.receipts)){this.wait('UNEXPLAINED_EVENT_INVENTORY_CHANGE');return;}
        const resumed=!this.activity.paused&&!(this.current?.kind!=='box'&&p.invTotal(InvType.INV,ObjType.getId('macro_cube'))>0);
        this.state=resumed?'RESUMING_ACTIVITY':'EVENT_COMPLETED';if(resumed)this.metrics.resumptions++;
        if(!this.outcome){this.outcome=this.current?.kind==='unknown'?'NATIVE_RECOVERY':'NATIVE_RESOLUTION';if(this.outcome==='NATIVE_RESOLUTION')this.metrics.solved++;}
        this.history.push({...this.snapshot(tick),history:undefined,xpTenthsGained:p.stats.map((n,i)=>n-(this.xp[i]??n)),damageTaken:this.damageReceived,destination:{x:p.x,z:p.z,level:p.level},activityResumed:resumed});if(this.history.length>16)this.history.shift();
        this.event('random_event_completed',{kind:this.current?.kind,outcome:this.outcome,activityResumed:resumed,ageTicks:tick-this.detectedAt});
        if(this.current?.npc&&this.current.uid!==undefined)this.completedNpcs.set(this.current.uid,this.current.npc);
        this.escape=undefined;this.maze=undefined;this.mime=undefined;this.threat=null;this.originalTool=undefined;this.reattached=false;this.fishScriptComplete=false;this.fishOrigin=undefined;this.fishReturn=undefined;this.head=undefined;
        this.current=null;this.receipts=[];this.reason=null;this.retryPending=false;this.restoredHold=false;this.deathBank=undefined;this.capture(p);
    }
    tick(p:Player,tick:number):boolean {
        for(const [uid,previous] of this.completedNpcs){const n=World.getNpc(uid&0xffff);if(!n?.isActive||n.uid!==uid||n!==previous)this.completedNpcs.delete(uid);}
        const moved=p.level!==this.previousPosition.level||Math.max(Math.abs(p.x-this.previousPosition.x),Math.abs(p.z-this.previousPosition.z))>2;
        const approved=moved&&!this.current&&tick-this.penaltyAt>10&&tick-this.deathAt>30&&playerVar(p,'macro_event')<=0&&this.activity.approvedNavigationTransition?.(this.previousPosition,p,tick);
        const displaced=moved&&!approved;
        if(displaced){this.metrics.teleports++;this.lastTeleport={x:p.x,z:p.z,level:p.level};}
        this.previousPosition={x:p.x,z:p.z,level:p.level};
        if(!this.current){
            const found=detectEvent(p,()=>{if(tick<this.nextScan||!this.discover())return false;this.nextScan=tick+50;return true;},new Set(this.completedNpcs.keys()));
            if(!found&&!displaced&&(!this.activity.locationSupported||this.activity.locationSupported(p)))return false;
            const resumedExisting=found?.kind==='box'&&this.suspendedBox;
            this.current=found??{kind:'unknown',id:0,reason:tick-this.deathAt<30?'NATIVE_DEATH_RESPAWN':'UNSUPPORTED_EVENT_DESTINATION'};this.detectedAt=tick;if(resumedExisting)this.suspendedBox=false;else this.metrics.encountered++;this.lastInteraction=null;this.xp=[...p.stats];this.damageReceived=0;this.interacted=false;this.suspended=false;this.rewardConfirmed=false;this.terminalConfirmed=false;this.fishScriptComplete=false;this.penaltyPending=false;this.nativeReturn=false;this.attempts=0;this.next=tick;this.outcome=tick-this.penaltyAt<=10?'NATIVE_PENALTY_TELEPORT':null;this.state='EVENT_DETECTED';this.reason=null;
            this.event('random_event_detected',{...this.snapshot(tick),resumedExisting});
        }
        if(this.current.kind==='box'){const urgent=detectEvent(p,()=>false,new Set(this.completedNpcs.keys()));if(urgent&&urgent.kind!=='box'&&urgent.kind!=='unknown'){this.suspendedBox=true;this.current=urgent;this.detectedAt=tick;this.metrics.encountered++;this.attempts=0;this.next=tick;this.interacted=false;this.suspended=false;this.rewardConfirmed=false;this.terminalConfirmed=false;this.penaltyPending=false;this.outcome=null;this.event('random_event_preempted_box',{kind:urgent.kind});}}
        if(playerVar(p,'death')===1||p.levels[3]<=0){if(this.reason!=='NATIVE_EVENT_DEATH'){this.metrics.deaths++;this.metrics.failed++;}this.wait('NATIVE_EVENT_DEATH');return true;}
        if(this.reason&&this.state==='MANUAL_INTERVENTION_REQUIRED'){
            const n=this.current.npc;
            if(this.deathBank&&this.reason==='OWNED_EVENT_NPC_UNAVAILABLE'&&this.attempts<4&&tick-this.detectedAt<=1200&&n?.isActive&&this.current.uid===n.uid&&World.getNpc(n.nid)===n&&eventOwner(p,n)&&n.level===p.level&&Math.max(Math.abs(n.x-p.x),Math.abs(n.z-p.z))<=15){
                this.reason=null;this.state='EVENT_DETECTED';this.event('random_event_native_reappeared_after_respawn',{kind:this.current.kind});return true;
            }
            // A late authoritative receipt may retire a transient interaction
            // hold. Restored holds and integrity/unsupported holds stay closed.
            if(!this.restoredHold&&(this.rewardConfirmed||this.terminalConfirmed)&&playerVar(p,'macro_event')===0&&
                ['OWNED_EVENT_NPC_UNAVAILABLE','NATIVE_EVENT_INTERACTION_LIMIT','NATIVE_EVENT_NPC_REFUSED','OWNED_EVENT_THREAT_UNAVAILABLE'].includes(this.reason))this.finish(p,tick);
            return true;
        }
        const kind=this.current.kind;
        if(kind==='mime'){
            // Observe the public animation while it is actually in the scene.
            // The NPC's private npc_int answer never enters this path.
            const emotes=['emote_cry','emote_think','emote_laugh','emote_dance','emote_climbing_rope','emote_mime_lean','emote_glass_wall','emote_glass_box'];
            for(const n of World.gameMap.getZone(2011,4762,0).getAllNpcsSafe())if(n.isActive&&n.type===NpcType.getId('macro_mime')&&n.level===p.level&&Math.max(Math.abs(n.x-p.x),Math.abs(n.z-p.z))<=15){
                const button=emotes.findIndex(name=>SeqType.getId(name)===n.animId);if(button>=0)this.mime={button,at:tick};
            }
        }
        if(kind!=='maze'&&(eventContinue(p,['lost_axe','lost_pickaxe','big_fish'].includes(kind))||acknowledgeWoodcuttingLevel(p))){this.next=tick+2;return true;}
        if(kind!=='maze'&&(p.activeScript||p.delayed||p.protect)){this.state='WAITING_FOR_NATIVE_ACTION';if(tick-this.detectedAt>600)this.wait('NATIVE_EVENT_SCRIPT_TIMEOUT');return true;}
        if(this.retryPending){
            // Reobserve only after native actions finish. A denied discovery
            // budget is not evidence that an owned event has disappeared.
            let scanned=false;
            const found=detectEvent(p,()=>{if(!this.discover())return false;scanned=true;return true;},new Set(this.completedNpcs.keys()));
            if(!found&&!scanned){this.state='WAITING_FOR_NATIVE_ACTION';if(tick-this.detectedAt>600)this.wait('NATIVE_EVENT_RETRY_OBSERVATION_TIMEOUT');return true;}
            this.retryPending=false;
            // Preserve known-event completion evidence and all item baselines
            // and receipts. Their handlers must still verify native completion.
            if(found&&(found.kind===kind||kind==='unknown')){this.current=found;return true;}
            delete this.current.reason;
            if(!found&&kind==='unknown'){this.finish(p,tick);return true;}
        }
        if(!this.suspended){if(kind!=='mime'&&kind!=='maze'){p.clearPendingAction();p.clearWaypoints();}this.suspended=true;}
        if(this.current.reason){this.wait(this.current.reason);return true;}
        if(tick-this.detectedAt>1200||this.attempts>=64){this.wait('NATIVE_EVENT_RETRY_LIMIT');return true;}
        if(tick<this.next)return true;
        this.next=tick+2;
        if(kind==='chest_gas'){
            const loc=this.current.loc;
            if(!loc||loc.type!==LocType.getId('chest_macro_gas')||World.getLoc(loc.x,loc.z,loc.level,loc.type)!==loc){this.outcome='NATIVE_ESCAPE';this.metrics.escaped++;this.finish(p,tick);return true;}
            this.escape??=new EventEscape(p,loc,tick,this.budget,tile=>Boolean(this.activity.locationSupported?.(tile)),1);
            this.state='EVADING_EVENT_THREAT';
            if(this.escape.tick(p,tick)==='failed')this.wait('CHEST_GAS_REFUGE_UNREACHABLE');return true;
        }
        if(kind==='big_fish'){
            if(!this.head){p.clearPendingAction();p.clearWaypoints();}
            if(this.originalTool===undefined){this.wait('NATIVE_FISHING_TOOL_LOSS_UNOBSERVED');return true;}
            if(p.invTotal(InvType.INV,this.originalTool)>0){
                if(this.fishOrigin&&distance(p,this.fishOrigin)>0){
                    this.fishReturn??=new Travel(this.budget,t=>this.fishTile(t));
                    const result=this.fishReturn.tick(p,tick,this.fishOrigin);if(result==='failed')this.wait('FISHING_TOOL_RETURN_UNREACHABLE');return true;
                }
                this.finish(p,tick);return true;
            }
            if(this.head&&visibleDrop(p,this.head.obj,false)&&tick<this.head.deadline)return true;
            this.head=undefined;if(!this.toolScan())return true;
            const drops:Obj[]=[];
            for(let x=(p.x-15)&~7;x<=p.x+15;x+=8)for(let z=(p.z-15)&~7;z<=p.z+15;z+=8)for(const o of World.gameMap.getZone(x,z,p.level).getAllObjsSafe())if(o.type===this.originalTool&&o.lastLifecycleTick===this.toolState.lossTick&&visibleDrop(p,o,false))drops.push(o);
            const drop=drops[0];if(!drop){
                // Native OBJ_ADD precedes INV_DEL and lasts lootdrop_duration / 2.
                // A missed scan is not proof of expiry. Wait through its 100
                // ticks before handing off to an owned bank spare or holding.
                if(tick-this.toolState.lossTick>=100){
                    if(this.fishScriptComplete&&this.toolState.bankSpare&&p.invTotal(InvType.getId('bank'),this.originalTool)>0){
                        this.event('native_big_fish_banked_replacement_pending',{item:ObjType.get(this.originalTool).debugname});
                        this.outcome='NATIVE_BANK_REPLACEMENT_PENDING';this.finish(p,tick);
                    }
                    else this.wait('OWNED_FISHING_TOOL_UNAVAILABLE');
                }return true;
            }
            this.toolState.ownedSeen++;this.toolState.lastSeenTick=tick;
            if(!this.toolInput())return true;
            this.attempts++;this.lastInteraction='Take owned fishing tool';this.head={obj:drop,deadline:tick+60};
            if(!groundAction(p,drop,tile=>this.fishTile(tile))){this.head=undefined;if(this.attempts>=4)this.wait('FISHING_TOOL_OUTSIDE_APPROVED_ROUTE');}
            return true;
        }
        if(kind==='ent'||kind==='whirlpool'||kind==='mining_gas'){
            p.clearPendingAction();p.clearWaypoints();this.state='WAITING_FOR_NATIVE_ACTION';
            const n=this.current.npc,loc=this.current.loc;
            const present=kind==='mining_gas'?loc&&LocType.get(loc.type).category===CategoryType.getId('mining_rock_macro_gas')&&World.getLoc(loc.x,loc.z,loc.level,loc.type)===loc:n?.isActive&&(kind==='ent'?(NpcType.get(n.type).debugname??'').startsWith('macro_ent_'):(NpcType.get(n.type).debugname??'').startsWith('macro_whirlpool_'));
            if(!present){this.outcome='NATIVE_EVENT_LIFETIME_ENDED';this.finish(p,tick);}return true;
        }
        if(kind==='lost_axe'||kind==='lost_pickaxe'){
            if(!this.head){p.clearPendingAction();p.clearWaypoints();}
            if(this.originalTool===undefined){this.wait('UNEXPLAINED_EVENT_INVENTORY_CHANGE');return true;}
            const handle=ObjType.getId(kind==='lost_axe'?'macro_hatchethandle':'macro_pickaxehandle');
            const items=p.getInventory(InvType.INV)?.items??[];
            const handleSlot=items.findIndex(i=>i?.id===handle);
            if(p.invTotal(InvType.WORN,handle)>0){
                if(p.invFreeSpace(InvType.INV)===0){this.wait('TOOL_HANDLE_INVENTORY_FULL');return true;}
                if(!this.toolInput())return true;
                const before=eventItems(p);this.attempts++;this.lastInteraction='Remove native tool handle';
                if(!inventoryAction(p,'wornitems:wear',3,handle,1)){this.wait('TOOL_HANDLE_REMOVE_REFUSED');return true;}
                const changes=itemChanges(before,eventItems(p));
                if(changes.length===2&&changes.some(c=>c.inventory===InvType.WORN&&c.id===handle&&c.count===-1)&&changes.some(c=>c.inventory===InvType.INV&&c.id===handle&&c.count===1))this.receipt(changes);else this.wait('UNEXPLAINED_TOOL_HANDLE_TRANSFER');return true;
            }
            if(handleSlot<0){this.finish(p,tick);return true;}
            const partSlot=items.findIndex(i=>i&&(ObjType.get(i.id).debugname??'').startsWith('macro_')&&(ObjType.get(i.id).debugname??'').endsWith(kind==='lost_axe'?'hatchethead':'pickaxehead')&&(!this.originalTool||itemParam(i.id,'fixed')===this.originalTool));
            if(partSlot>=0){if(!this.toolInput())return true;this.attempts++;this.lastInteraction='Use native head with handle';if(!heldUse(p,handleSlot,handle,partSlot,items[partSlot]!.id))this.wait('NATIVE_TOOL_REATTACH_REFUSED');return true;}
            if(this.head&&visibleDrop(p,this.head.obj,false)&&tick<this.head.deadline)return true;
            this.head=undefined;
            if(!this.toolScan())return true;
            const drops:Obj[]=[];
            for(let x=(p.x-15)&~7;x<=p.x+15;x+=8)for(let z=(p.z-15)&~7;z<=p.z+15;z+=8)for(const o of World.gameMap.getZone(x,z,p.level).getAllObjsSafe()){
                const name=ObjType.get(o.type).debugname??'';
                if(name.startsWith('macro_')&&name.endsWith(kind==='lost_axe'?'hatchethead':'pickaxehead')&&visibleDrop(p,o,false)&&(!this.originalTool||itemParam(o.type,'fixed')===this.originalTool))drops.push(o);
            }
            const drop=drops.sort((a,b)=>Math.max(Math.abs(p.x-a.x),Math.abs(p.z-a.z))-Math.max(Math.abs(p.x-b.x),Math.abs(p.z-b.z)))[0];
            if(!drop){if(tick-this.detectedAt>30)this.wait('OWNED_TOOL_HEAD_UNAVAILABLE');return true;}
            this.toolState.ownedSeen++;this.toolState.lastSeenTick=tick;
            if(!this.toolInput())return true;
            this.attempts++;this.lastInteraction='Take owned native tool head';this.head={obj:drop,deadline:tick+60};
            if(!groundAction(p,drop,tile=>Boolean(this.activity.locationSupported?.(tile)))){this.head=undefined;if(this.attempts>=4)this.wait('TOOL_HEAD_OUTSIDE_APPROVED_ROUTE');}
            return true;
        }
        if(kind==='maze'){
            if(![0,8].includes(playerVar(p,'macro_event'))){this.wait('OVERLAPPING_NATIVE_EVENT');return true;}
            if(!this.maze){if(!inMaze(p)){this.state='WAITING_FOR_NATIVE_ACTION';if(tick-this.detectedAt>120)this.wait('NATIVE_MAZE_ENTRY_UNVERIFIED');return true;}this.maze=new MazeRecovery(p,this.detectedAt,this.budget,this.discover,()=>{this.attempts++;});}
            this.state='SOLVING_EVENT';const result=this.maze.tick(p,tick);
            if(result==='failed')this.wait(this.maze.reason??'NATIVE_MAZE_RECOVERY_FAILED');else if(result==='complete')this.finish(p,tick);return true;
        }
        if(kind==='mime'){
            if((p.x>>6)!==31||(p.z>>6)!==74){if(playerVar(p,'macro_event')===0&&this.nativeReturn)this.finish(p,tick);return true;}
            const button=Component.getByName('macro_mime_emotes:com_2');
            if(button&&p.isComponentVisible(button)&&this.mime&&tick-this.mime.at<=16){
                this.state='SOLVING_EVENT';this.attempts++;this.lastInteraction=`macro_mime_emotes:com_${this.mime.button+2}`;this.mime=undefined;
                if(!eventButton(p,this.lastInteraction))this.wait('NATIVE_MIME_BUTTON_REFUSED');
            }
            return true;
        }
        if(['swarm','dryad','troll','golem','zombie','shade','watchman'].includes(kind)||kind==='plant'&&this.current.npc&&NpcType.get(this.current.npc.type).debugname==='macro_triffidseed_angry'){
            const n=this.current.npc;
            if(!n||!n.isActive||!eventOwner(p,n)){if(this.escape&&this.terminalConfirmed&&playerVar(p,'macro_event')===0){this.outcome='NATIVE_ESCAPE';this.metrics.escaped++;this.finish(p,tick);}else this.wait('OWNED_EVENT_THREAT_UNAVAILABLE');return true;}
            if(!this.escape){this.threat={policy:'escape',hitpoints:health(p),food:foodCount(p),combatLevel:p.getCombatLevel(),npcLevel:NpcType.get(n.type).vislevel,equipment:p.getInventory(InvType.WORN)?.items.flatMap(i=>i?[ObjType.get(i.id).debugname]:[])};this.escape=new EventEscape(p,n,tick,this.budget,tile=>Boolean(this.activity.locationSupported?.(tile)));}
            this.state='EVADING_EVENT_THREAT';
            if(health(p).percent<=60&&foodCount(p)>0){
                const before=eventItems(p),ate=eatFood(p,tick,this.budget);
                if(ate.result==='ate'){const changes=itemChanges(before,eventItems(p));if(changes.length===1&&changes[0].inventory===InvType.INV&&changes[0].id===ate.item&&changes[0].count===-1)this.receipt(changes);else this.wait('UNEXPLAINED_EVENT_FOOD_CHANGE');return true;}
            }
            const result=this.escape.tick(p,tick);if(result==='failed')this.wait('EVENT_REFUGE_UNREACHABLE');return true;
        }
        if(kind==='box'){
            const id=ObjType.getId('macro_cube'),count=p.invTotal(InvType.INV,id);
            if(count===0){this.finish(p,tick);return true;}
            const answer=this.view.boxAnswer(p);
            if(answer!==null){this.state='SOLVING_EVENT';this.attempts++;this.lastInteraction=`macro_cube:answer_button${answer+1}`;if(!eventButton(p,this.lastInteraction))this.wait('NATIVE_EVENT_BUTTON_REFUSED');return true;}
            this.view.reset();const slot=p.getInventory(InvType.INV)?.items.findIndex(i=>i?.id===id)??-1;
            this.attempts++;this.lastInteraction='Open macro_cube';if(!heldAction(p,slot,id))this.wait('NATIVE_EVENT_ITEM_REFUSED');return true;
        }
        if(['genie','dwarf','old_man','plant'].includes(kind)){
            if((this.rewardConfirmed||this.terminalConfirmed)&&playerVar(p,'macro_event')===0){this.finish(p,tick);return true;}
            const n=this.current.npc;
            if(!n||!n.isActive||!eventOwner(p,n)){
                const found=detectEvent(p,()=>this.discover());
                if(found?.kind===kind&&found.npc&&(!this.current.uid||found.uid===this.current.uid)){this.current=found;return true;}
                this.state='WAITING_FOR_NATIVE_ACTION';if(tick-this.detectedAt>120)this.wait('OWNED_EVENT_NPC_UNAVAILABLE');return true;
            }
            if(n.level!==p.level||Math.max(Math.abs(n.x-p.x),Math.abs(n.z-p.z))>15){this.state='WAITING_FOR_NATIVE_ACTION';if(tick-this.detectedAt>120)this.wait('OWNED_EVENT_NPC_UNAVAILABLE');return true;}
            if(p.target===n||p.hasWaypoints()){
                if(tick-this.interactionAt<=30)return true;
                p.clearPendingAction();p.clearWaypoints();this.event('random_event_interaction_interrupted',{kind,reason:'EVENT_NPC_ACTION_TIMEOUT'});
            }
            if(this.attempts>=4){this.wait('NATIVE_EVENT_INTERACTION_LIMIT');return true;}
            if(!this.budget())return true;
            const route=findPathToEntity(p.level,p.x,p.z,n.x,n.z,p.width,n.width,n.length);
            if(!routePermitted(p,route,false,tile=>Boolean(this.activity.locationSupported?.(tile)))){this.wait('EVENT_NPC_OUTSIDE_APPROVED_ROUTE');return true;}
            this.interacted=true;this.interactionAt=tick;this.attempts++;this.lastInteraction=`Talk/Pick ${kind}`;
            this.next=tick+3;
            if(!npcAction(p,n,1)){this.next=tick+3;if(this.attempts>=4)this.wait('NATIVE_EVENT_NPC_REFUSED');}
            return true;
        }
        p.clearPendingAction();p.clearWaypoints();
        this.wait(`UNSUPPORTED_NATIVE_EVENT_${kind.toUpperCase()}`);return true;
    }
}
