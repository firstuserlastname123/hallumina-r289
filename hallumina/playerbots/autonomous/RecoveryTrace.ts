type Duration = {minimum:number;maximum:number;total:number;histogram:number[]};
type EventCount = {encounters:number;verifiedCompletions:number;duration:Duration|null};
type TraceEntry = {
    tick:number;action:string;kind:string|null;activity:string;phase:string;region:string;
    site:string|null;goal:{kind:string;target:number}|null;reason:string|null;attempts:number|null;attemptLimit:number|null;temporaryReason:string|null;
    lastAttempt:string|null;lastSuccess:string|null;script:{name:string;source:string;state:string}|null;
    items:{inventory:number;item:string|null;count:number}[];xpTenths:number|null;
};
type Work = 'training'|'banking'|'traveling'|'waiting'|'recovering';
const capacity=32;
export const completionTickBounds=[10,30,60,120,300,600,1200];

// Observation only. Fixed-size timelines and histograms keep capture bounded
// regardless of campaign length. Native receipts drive completion counters.
export class RecoveryTrace {
    private entries:TraceEntry[]=[];
    private sequence=0;
    private types:Record<string,EventCount>={};
    private workTicks:Record<Work,number>={training:0,banking:0,traveling:0,waiting:0,recovering:0};
    private lastTick=-1;
    private trackProgress=false;
    lastSuccess:string|null=null;

    advance(tick:number,phase:string,recovering:boolean){
        if(tick<=this.lastTick)return;
        this.lastTick=tick;
        const traveling=/TRAVEL|ROUTE_REQUESTED|EVALUATING_ROUTES|ROUTE_SELECTED|REPLANNING|APPROACHING|VERIFYING_TRANSITION|RETURN_TO_TRAINING|WANDERING/.test(phase);
        const training=/WAIT_FOR_NATIVE_ACTION|FIGHTING|INITIATE_COMBAT|FIND_LOOT|PICKUP_LOOT|BURY_BONES|EAT_FOOD/.test(phase);
        const work:Work=recovering?'recovering':/DEPOSIT|WITHDRAW/.test(phase)?'banking':traveling?'traveling':training?'training':'waiting';
        this.workTicks[work]++;
    }

    encounter(kind:string){this.eventType(kind).encounters++;this.lastSuccess=null;}

    completed(kind:string,ticks:number){
        const stats=this.eventType(kind);stats.verifiedCompletions++;
        const d=stats.duration??={minimum:ticks,maximum:ticks,total:0,histogram:Array<number>(completionTickBounds.length+1).fill(0)};
        d.minimum=Math.min(d.minimum,ticks);d.maximum=Math.max(d.maximum,ticks);d.total+=ticks;
        const bucket=completionTickBounds.findIndex(limit=>ticks<=limit);
        d.histogram[bucket<0?completionTickBounds.length:bucket]++;
        this.trackProgress=true;
    }

    recovered(){this.trackProgress=true;}
    takeProgress(){const pending=this.trackProgress;this.trackProgress=false;return pending;}

    record(entry:TraceEntry){this.entries[this.sequence++%capacity]=entry;}

    snapshot(){
        const first=Math.max(0,this.sequence-capacity);
        return {schemaVersion:1,dropped:first,entries:Array.from({length:Math.min(this.sequence,capacity)},(_,i)=>this.entries[(i+first)%capacity]),
            eventTypes:this.types,completionTickBounds,workTicks:this.workTicks};
    }

    private eventType(kind:string){return this.types[kind]??={encounters:0,verifiedCompletions:0,duration:null};}
}
