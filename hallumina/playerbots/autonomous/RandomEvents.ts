import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import NpcType from '#/cache/config/NpcType.js';
import type Player from '#/engine/entity/Player.js';
import type ServerGameMessage from '#/network/game/server/ServerGameMessage.js';
import MessageGame from '#/network/game/server/model/MessageGame.js';
import type {BehaviorController,BehaviorState} from './Behavior.js';
import {detectEvent,type Detection,eventOwner} from './RandomEventDetector.js';
import {EventInterfaceView,eventButton,eventContinue} from './RandomEventInteractions.js';
import {eventItems,itemChanges,boxReceipt,type ItemChange,type Items} from './RandomEventRecovery.js';
import {heldAction,npcAction} from './NativeActions.js';
import {playerVar} from './CombatTargets.js';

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
    private receipts:ItemChange[]=[];
    private frames:{items:Items;box:number}[]=[];
    private baseline:Items;
    private view=new EventInterfaceView();
    private gift=false;
    private interacted=false;
    private outcome:string|null=null;
    private previousPosition:{x:number;z:number;level:number};
    private xp:number[]=[];
    private hp=0;
    private history:unknown[]=[];
    private lastInteraction:string|null=null;
    metrics={encountered:0,solved:0,failed:0,escaped:0,interventions:0,deaths:0,teleports:0,itemChanges:0,resumptions:0,boxesSolved:0};
    constructor(p:Player,private activity:BehaviorController,private budget:()=>boolean,private discover:()=>boolean,private event:(name:string,extra?:Record<string,unknown>)=>void){this.baseline=eventItems(p);this.previousPosition={x:p.x,z:p.z,level:p.level};}
    capture(p:Player){this.baseline=eventItems(p);this.previousPosition={x:p.x,z:p.z,level:p.level};}
    snapshot(tick:number){return {kind:this.current?.kind??null,nativeId:this.current?.id??null,npc:this.current?.npc?{type:NpcType.get(this.current.npc.type).debugname,uid:this.current.npc.uid}:null,state:this.current?this.state:null,reason:this.reason,triggeringActivity:this.activity.activity??'wander',ageTicks:this.current?tick-this.detectedAt:0,attempts:this.attempts,lastInteraction:this.lastInteraction,outcome:this.outcome,items:this.receipts.map(c=>({inventory:c.inventory,item:ObjType.get(c.id).debugname,count:c.count})),metrics:this.metrics,history:this.history};}
    message(message:ServerGameMessage){this.view.message(message);if(message instanceof MessageGame&&message.msg.startsWith('You have been given a Mysterious box!'))this.gift=true;}
    beforeScript(p:Player){this.frames.push({items:eventItems(p),box:p.invTotal(InvType.INV,ObjType.getId('macro_cube'))});}
    nativeScript(p:Player,name:string,aborted:boolean){
        const before=this.frames.pop();
        if(aborted){if(this.current)this.wait('NATIVE_EVENT_SCRIPT_ERROR');return;}
        if(name.includes('macro_event_fail_teleport')){this.outcome='NATIVE_PENALTY_TELEPORT';this.metrics.failed++;}
        if(!before)return;
        const changes=itemChanges(before.items,eventItems(p));
        if(!changes.length)return;
        let accepted=false;
        if(/macro_cube/.test(name)&&boxReceipt(changes,before.box)){
            accepted=true;if(changes.some(c=>c.id===ObjType.getId('macro_cube')&&c.count===-1))this.metrics.boxesSolved++;
        }else if(this.gift){
            // Delivery can occur inside a suspended gathering script. Authorize
            // the single native box, retaining all other signature checks.
            const cube=changes.find(c=>c.inventory===InvType.INV&&c.id===ObjType.getId('macro_cube')&&c.count===1);
            if(cube)this.receipt([cube]);this.gift=false;
        }else if(this.current?.npc&&eventOwner(p,this.current.npc)&&this.interacted){
            const kind=this.current.kind;
            const expected:Record<string,number>=kind==='genie'?{macro_genilamp:1}:kind==='dwarf'?{kebab:1,beer:1}:kind==='plant'?{macro_triffidfruit:1}:{};
            if(Object.keys(expected).length&&Object.keys(expected).length===changes.length&&changes.every(c=>c.inventory===InvType.INV&&expected[ObjType.get(c.id).debugname??'']===c.count))accepted=true;
            if(kind==='old_man'&&changes.length===1){const c=changes[0],n=ObjType.get(c.id).debugname;accepted=c.inventory===InvType.INV&&((n==='coins'&&c.count===240)||(['kebab','spinach_roll','casket'].includes(n??'')&&c.count===1));}
        }
        if(accepted)this.receipt(changes);
    }
    private receipt(changes:ItemChange[]){
        for(const c of changes){const prior=this.receipts.find(v=>v.inventory===c.inventory&&v.id===c.id);if(prior)prior.count+=c.count;else if(this.receipts.length<64)this.receipts.push({...c});else this.wait('EVENT_RECEIPT_LIMIT');}
        this.metrics.itemChanges+=changes.length;
    }
    private wait(reason:string){if(this.reason!==reason){this.metrics.interventions++;this.event('random_event_waiting',{kind:this.current?.kind,reason});}this.reason=reason;this.state='MANUAL_INTERVENTION_REQUIRED';}
    private finish(p:Player,tick:number){
        if(p.activeScript||p.delayed||p.protect)return;
        if(this.activity.locationSupported&&!this.activity.locationSupported(p)){this.wait('UNSUPPORTED_EVENT_DESTINATION');return;}
        if(this.activity.reconcileEvent&&!this.activity.reconcileEvent(p,tick,this.receipts)){this.wait('UNEXPLAINED_EVENT_INVENTORY_CHANGE');return;}
        // Wander has no inventory-integrity exception. Verify every item itself.
        if(!this.activity.reconcileEvent&&itemChanges(this.baseline,eventItems(p)).some(c=>c.count!==this.receipts.find(r=>r.inventory===c.inventory&&r.id===c.id)?.count)){this.wait('UNEXPLAINED_EVENT_INVENTORY_CHANGE');return;}
        this.state='RESUMING_ACTIVITY';this.metrics.resumptions++;
        if(!this.outcome){this.outcome='NATIVE_RESOLUTION';this.metrics.solved++;}
        this.history.push({...this.snapshot(tick),history:undefined,xpTenthsGained:p.stats.map((n,i)=>n-(this.xp[i]??n)),damageTaken:Math.max(0,this.hp-p.levels[3]),destination:{x:p.x,z:p.z,level:p.level},activityResumed:true});if(this.history.length>16)this.history.shift();
        this.event('random_event_completed',{kind:this.current?.kind,outcome:this.outcome,activityResumed:true});
        this.current=null;this.receipts=[];this.reason=null;this.capture(p);
    }
    tick(p:Player,tick:number):boolean {
        const displaced=p.level!==this.previousPosition.level||Math.max(Math.abs(p.x-this.previousPosition.x),Math.abs(p.z-this.previousPosition.z))>2;
        if(displaced){this.metrics.teleports++;this.previousPosition={x:p.x,z:p.z,level:p.level};}
        if(!this.current){
            const found=detectEvent(p,()=>{if(tick<this.nextScan||!this.discover())return false;this.nextScan=tick+50;return true;});
            if(!found&&!displaced&&(!this.activity.locationSupported||this.activity.locationSupported(p)))return false;
            this.current=found??{kind:'unknown',id:0,reason:'UNSUPPORTED_EVENT_DESTINATION'};this.detectedAt=tick;this.metrics.encountered++;this.xp=[...p.stats];this.hp=p.levels[3];this.interacted=false;this.attempts=0;this.next=tick;this.outcome=null;this.state='EVENT_DETECTED';this.reason=null;
            this.event('random_event_detected',this.snapshot(tick));
        }
        if(playerVar(p,'death')===1||p.levels[3]<=0){if(this.reason!=='NATIVE_EVENT_DEATH'){this.metrics.deaths++;this.metrics.failed++;}this.wait('NATIVE_EVENT_DEATH');return true;}
        if(this.reason&&this.state==='MANUAL_INTERVENTION_REQUIRED')return true;
        const kind=this.current.kind;
        if(eventContinue(p)){this.next=tick+2;return true;}
        if(p.activeScript||p.delayed||p.protect){this.state='WAITING_FOR_NATIVE_ACTION';if(tick-this.detectedAt>600)this.wait('NATIVE_EVENT_SCRIPT_TIMEOUT');return true;}
        if(this.current.reason){this.wait(this.current.reason);return true;}
        if(tick-this.detectedAt>1200||this.attempts>=64){this.wait('NATIVE_EVENT_RETRY_LIMIT');return true;}
        if(tick<this.next)return true;
        this.next=tick+2;
        if(kind==='box'){
            const id=ObjType.getId('macro_cube'),count=p.invTotal(InvType.INV,id);
            if(count===0){this.finish(p,tick);return true;}
            const answer=this.view.boxAnswer(p);
            if(answer!==null){this.state='SOLVING_EVENT';this.attempts++;this.lastInteraction=`macro_cube:answer_button${answer+1}`;if(!eventButton(p,this.lastInteraction))this.wait('NATIVE_EVENT_BUTTON_REFUSED');return true;}
            this.view.reset();const slot=p.getInventory(InvType.INV)?.items.findIndex(i=>i?.id===id)??-1;
            this.attempts++;this.lastInteraction='Open macro_cube';if(!heldAction(p,slot,id))this.wait('NATIVE_EVENT_ITEM_REFUSED');return true;
        }
        if(['genie','dwarf','old_man','plant'].includes(kind)){
            if(this.interacted&&playerVar(p,'macro_event')===0){this.finish(p,tick);return true;}
            const n=this.current.npc;
            if(!n||!n.isActive||!eventOwner(p,n)){
                const found=detectEvent(p,()=>this.discover());
                if(found?.kind===kind&&found.npc){this.current=found;return true;}
                if(playerVar(p,'macro_event')===0&&this.outcome){this.finish(p,tick);return true;}
                this.state='WAITING_FOR_NATIVE_ACTION';if(tick-this.detectedAt>120)this.wait('OWNED_EVENT_NPC_UNAVAILABLE');return true;
            }
            if(p.target===n||p.hasWaypoints())return true;
            if(!this.budget())return true;
            this.interacted=true;this.attempts++;this.lastInteraction=`Talk/Pick ${kind}`;
            if(!npcAction(p,n,1)){this.next=tick+3;if(this.attempts>=4)this.wait('NATIVE_EVENT_NPC_REFUSED');}
            return true;
        }
        p.clearPendingAction();p.clearWaypoints();
        this.wait(`UNSUPPORTED_NATIVE_EVENT_${kind.toUpperCase()}`);return true;
    }
}
