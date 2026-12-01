import type Player from '#/engine/entity/Player.js';
import type {BehaviorController,BehaviorState} from './Behavior.js';
import {detectEvent,type Detection} from './RandomEventDetector.js';

// One controller per authenticated character. The activity object/assignment
// remains alive while native event scripts run and while intervention is needed.
export class RandomEvents {
    state:BehaviorState='EVENT_DETECTED';
    reason:string|null=null;
    private current:Detection|null=null;
    private detectedAt=0;
    private nextScan=0;
    metrics={encountered:0,solved:0,failed:0,escaped:0,interventions:0,deaths:0,teleports:0,itemChanges:0,resumptions:0};
    constructor(private activity:BehaviorController,private discover:()=>boolean,private event:(name:string,extra?:Record<string,unknown>)=>void){}
    snapshot(tick:number){return {kind:this.current?.kind??null,nativeId:this.current?.id??null,state:this.current?this.state:null,reason:this.reason,triggeringActivity:this.activity.activity??'wander',ageTicks:this.current?tick-this.detectedAt:0,metrics:this.metrics};}
    tick(p:Player,tick:number):boolean {
        if(this.current)return true;
        const found=detectEvent(p,()=>{if(tick<this.nextScan||!this.discover())return false;this.nextScan=tick+5;return true;});
        if(!found)return false;
        this.current=found;this.detectedAt=tick;this.metrics.encountered++;
        this.state='MANUAL_INTERVENTION_REQUIRED';this.reason=found.reason??`UNSUPPORTED_NATIVE_EVENT_${found.kind.toUpperCase()}`;this.metrics.interventions++;
        // Do not stop(), clearPendingAction(), or close an event script here.
        // Native delays, dialogue and queued outcomes must remain authoritative.
        this.event('random_event_detected',this.snapshot(tick));return true;
    }
}
