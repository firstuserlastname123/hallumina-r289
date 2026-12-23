// Bounded observation only. Private identities are anonymized by the exporter.
type Entry={seq:number;tick:number;at:number;type:'intervention'|'population';id?:string;held?:boolean;previouslyHeld?:boolean;reason?:string|null;kind?:string|null;active?:number};
export class EnduranceTimeline {
    private sequence=0;
    private entries:Entry[]=[];
    private held=new Map<string,string>();
    private active?:number;
    coverage={startedAt:null as number|null,startedTick:null as number|null,lastAt:0,lastTick:0,minimumActive:0,observedTicks:0,fullPopulationTicks:0,dips:0,target:0};
    constructor(private capacity=2048){}
    private append(e:Omit<Entry,'seq'>){this.entries.push({...e,seq:++this.sequence});if(this.entries.length>this.capacity)this.entries.shift();}
    intervention(id:string,reason:string|null,kind:string|null,tick:number,at:number){
        const key=reason===null?undefined:JSON.stringify([reason,kind]),prior=this.held.get(id);
        if(prior===key)return;
        if(key===undefined)this.held.delete(id);else this.held.set(id,key);
        this.append({type:'intervention',id,held:key!==undefined,previouslyHeld:prior!==undefined,reason,kind,tick,at});
    }
    population(active:number,target:number,tick:number,at:number){
        if(this.coverage.startedAt===null){if(!target||active!==target)return;Object.assign(this.coverage,{startedAt:at,startedTick:tick,minimumActive:active,target});}
        this.coverage.minimumActive=Math.min(this.coverage.minimumActive,active);
        this.coverage.observedTicks++;if(active===this.coverage.target)this.coverage.fullPopulationTicks++;
        if(active!==this.active){if(active<this.coverage.target&&(this.active===undefined||this.active===this.coverage.target))this.coverage.dips++;this.append({type:'population',active,tick,at});this.active=active;}
        this.coverage.lastAt=at;this.coverage.lastTick=tick;
    }
    read(after=0){return {sequence:this.sequence,firstSequence:this.entries[0]?.seq??this.sequence+1,gap:after<this.sequence&&after<(this.entries[0]?.seq??1)-1,entries:this.entries.filter(e=>e.seq>after),coverage:{...this.coverage}};}
}
