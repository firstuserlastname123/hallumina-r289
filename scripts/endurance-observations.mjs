import {interventionReason} from '../hallumina/playerbots/autonomous/EnduranceState.ts';
import assert from 'node:assert/strict';

// Poll measurements are labelled sampled. Native tick-level coverage and hold
// transitions come from the runtime cursor; neither is inferred from a timer.
export class CampaignObservations {
 constructor(ids){this.ids=new Map(ids.map((id,i)=>[id,i+1]));this.after=0;this.transitions=[];this.polls=0;this.minimumSampledActive=null;this.peakSampledRss=0;this.lastXp=new Map();this.activityProgress={};}
 timeline(value){
  assert(!value.gap,'native_observation_cursor_gap');
  for(const entry of value.entries){
   assert.equal(entry.seq,this.after+1,'nonconsecutive_native_observation');
   this.after=entry.seq;
   const {id,...rest}=entry;
   if(id!==undefined){assert(this.ids.has(id),'observation_for_unselected_character');this.transitions.push({...rest,character:this.ids.get(id)});}
   else this.transitions.push(rest);
  }
  assert.equal(this.after,value.sequence,'incomplete_native_observation');
  this.coverage=value.coverage;
 }
 sample(status,at){
  this.polls++;this.minimumSampledActive=Math.min(this.minimumSampledActive??status.active,status.active);
  this.peakSampledRss=Math.max(this.peakSampledRss,status.performance?.memory?.rss??0);
  for(const s of status.sessions){
   if(!s.active||!s.nativeXpTenths)continue;
   const prior=this.lastXp.get(s.id),activity=s.activity?.activity??s.assignedActivity??'unknown';
   if(prior){const delta=s.nativeXpTenths.reduce((n,x,i)=>n+Math.max(0,x-prior[i]),0);if(delta){const p=this.activityProgress[activity]??={xpTenths:0,observationsWithXp:0};p.xpTenths+=delta;p.observationsWithXp++;}}
   this.lastXp.set(s.id,[...s.nativeXpTenths]);
  }
  const held=status.sessions.filter(s=>s.active&&interventionReason(s)!==null);
  const reasons={},events={},geography={};
  for(const s of held){const reason=interventionReason(s);reasons[reason]=(reasons[reason]??0)+1;}
  if(status.endurance?.categories)assert.equal(held.length,status.endurance.categories.intervention,'inconsistent_intervention_observation');
  for(const s of status.sessions.filter(s=>s.active)){
   if(s.randomEvent?.kind)events[s.randomEvent.kind]=(events[s.randomEvent.kind]??0)+1;
   const key=s.geography?.context??(s.geography?.nativeEvent?'native-event':s.geography?.journey?'journey':s.geography?.mapped?'mapped':'unclassified');geography[key]=(geography[key]??0)+1;
  }
  return {at:new Date(at).toISOString(),tick:status.tick,active:status.active,productive:status.productivity.progressWithinWindow,intervention:held.length,reasons,unresolvedEvents:events,geography,activityProgress:structuredClone(this.activityProgress),nativeHoldings:status.nativeHoldings,recoveryOutcomes:status.productivity?.recoveryOutcomes??null};
 }
 result(){return {schemaVersion:1,polls:this.polls,minimumSampledActive:this.minimumSampledActive,peakSampledRss:this.peakSampledRss,nativeCoverage:this.coverage,transitions:this.transitions,activityProgress:this.activityProgress};}
}
