import {failedDiagnostics,slowTicks,acquisitionSummary} from './endurance-diagnostics.mjs';
// Export anonymous campaign measurements. Raw account/session evidence stays private.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const files=process.argv.slice(2);assert(files.length>0,'pass completed campaign.json files');
if(files[0]==='--failed'){
 assert.equal(files.length,2,'pass --failed and one campaign.json');
 console.log(JSON.stringify(failedDiagnostics(JSON.parse(fs.readFileSync(files[1]))),null,2));
}else{
const skills=['attack','defence','strength','hitpoints','ranged','prayer','magic','cooking','woodcutting','fletching','fishing','firemaking','crafting','smithing','mining','herblore','agility','thieving','stat18','stat19','runecraft'];
const campaigns=files.map(file=>JSON.parse(fs.readFileSync(file)));
const quantiles=values=>{
 const sorted=[...values].sort((a,b)=>a-b),n=sorted.length;assert(n>0,'missing tick measurements');
 return {count:n,mean:sorted.reduce((a,b)=>a+b,0)/n,p95:sorted[Math.ceil(n*.95)-1],p99:sorted[Math.ceil(n*.99)-1],max:sorted[n-1]};
};
const result=campaigns.map(e=>{
 assert.equal(e.result,'PASS');assert(e.final&&e.after&&e.before&&e.serverExit===0);
 assert.equal(e.before.length,e.count,'incomplete initial population save audit');assert.equal(e.after.length,e.count,'incomplete final population save audit');
 assert(e.observedHoldSeconds>=e.requestedHoldSeconds,'incomplete wall-clock observation');
 const tick=(e.observations?e.drain:e.final).performance.tick,measured=new Map();
 for(const s of [e.initial,...e.samples,e.final,...(e.observations?[e.drain]:[])]){
  const w=s.performance.tickWindow;assert(w&&w.first+w.values.length===w.count,'invalid tick window');
  w.values.forEach((v,i)=>{const index=w.first+i;assert(!measured.has(index)||measured.get(index)===v,'inconsistent repeated tick');measured.set(index,v);});
 }
 assert.equal(measured.size,tick.count,'incomplete campaign tick coverage');
 const wholeCampaignTicks=quantiles([...measured.values()]);
 assert(Math.abs(wholeCampaignTicks.mean-tick.mean)<1e-8,'tick mean mismatch');
 const fullPopulationTicks=quantiles([...measured].filter(([i])=>i>=e.initial.performance.tick.count&&i<e.final.performance.tick.count).map(([,v])=>v));
 const saveDigest=rows=>createHash('sha256').update(JSON.stringify(rows.map(s=>s.sha256))).digest('hex');
 const inactive=new Map();
 for(const s of e.final.sessions.filter(s=>!s.productivity?.progressWithinWindow)){
  const entry={phase:s.phase,activity:s.activity?.activity??s.assignedActivity,site:s.plan?.site??null,reason:s.deathRecovery?.reason??s.randomEvent?.reason??s.activity?.reason??s.plan?.reason??null};
  const key=JSON.stringify(entry),prior=inactive.get(key);inactive.set(key,{...entry,count:(prior?.count??0)+1});
 }
 const randomEvents={};for(const s of e.final.sessions)for(const [key,n] of Object.entries(s.randomEvent?.metrics??{}))randomEvents[key]=(randomEvents[key]??0)+n;
 const eventTypes={},workTicks={};
 for(const trace of e.observations?.recoveryDiagnostics?.characters??[]){
  for(const [work,ticks] of Object.entries(trace.workTicks))workTicks[work]=(workTicks[work]??0)+ticks;
  for(const [kind,count] of Object.entries(trace.eventTypes)){
   const total=eventTypes[kind]??={encounters:0,verifiedSettlements:0,outcomes:count.outcomes?{resolved:0,escaped:0,expired:0,penalized:0,other:0}:null,duration:null};
   total.encounters+=count.encounters;total.verifiedSettlements+=count.verifiedSettlements??count.verifiedCompletions;
   if(total.outcomes&&count.outcomes)for(const name of Object.keys(total.outcomes))total.outcomes[name]+=count.outcomes[name];
   else total.outcomes=null;
   if(count.duration){
    const d=total.duration??={minimum:count.duration.minimum,maximum:count.duration.maximum,total:0,histogram:count.duration.histogram.map(()=>0)};
    d.minimum=Math.min(d.minimum,count.duration.minimum);d.maximum=Math.max(d.maximum,count.duration.maximum);d.total+=count.duration.total;
    count.duration.histogram.forEach((n,i)=>d.histogram[i]+=n);
   }
  }
 }
 const failures={};for(const s of e.final.sessions){const reason=s.deathRecovery?.reason??s.randomEvent?.reason??s.activity?.reason??(s.plan?.stage==='blocked'?s.plan.reason:null);if(reason)failures[reason]=(failures[reason]??0)+1;}
 const holdStart=Date.parse(e.holdStarted),hourly=[];
 if(e.observations)for(let hour=0;hour<Math.ceil(e.requestedHoldSeconds/3600);hour++){
  const samples=e.samples.filter(s=>Date.parse(s.at)>=holdStart+hour*3600000&&(Date.parse(s.at)<holdStart+(hour+1)*3600000||hour===Math.ceil(e.requestedHoldSeconds/3600)-1));
  if(!samples.length)continue;
  const productive=samples.map(s=>s.productivity.progressWithinWindow);
  hourly.push({hour:hour+1,samples:samples.length,minimumSampledActive:Math.min(...samples.map(s=>s.active)),recentlyProductive:{minimum:Math.min(...productive),mean:productive.reduce((a,b)=>a+b,0)/samples.length,maximum:Math.max(...productive),last:productive.at(-1)},interventionAtLastSample:samples.at(-1).endurance.categories.intervention,lastReasons:samples.at(-1).reasons,recoveryOutcomes:samples.at(-1).recoveryOutcomes??null,geography:samples.at(-1).geography??null,unresolvedEvents:samples.at(-1).unresolvedEvents,activityProgress:samples.at(-1).activityProgress,productivityByActivity:samples.at(-1).productivityByActivity??null,productivityByRegion:samples.at(-1).productivityByRegion??null,nativeHoldings:samples.at(-1).nativeHoldings});
 }
 const finalHour=e.samples.filter(s=>Date.parse(s.at)>=Date.parse(e.final?e.holdStarted:e.started)+(e.observedHoldSeconds-3600)*1000);
 const bankTotals=rows=>{const m={};for(const s of rows)for(const i of s.inventories.bank)m[i.item]=(m[i.item]??0)+i.count;return m;},bankBefore=bankTotals(e.before),bankAfter=bankTotals(e.after);
 return {result:e.result,acquisitions:acquisitionSummary(e),sourceCommit:e.sourceCommit,sourceDirty:e.sourceDirty,sources:e.sources,gameplay:e.gameplay??null,started:e.started,finished:e.finished,characters:e.count,observedHoldSeconds:e.observedHoldSeconds,wallClockSeconds:e.wallClockSeconds??null,utcElapsedSeconds:e.utcElapsedSeconds??null,
  populationCoverage:e.observations?{...e.observations.nativeCoverage,observedWallClockSeconds:(e.observations.nativeCoverage.lastAt-e.observations.nativeCoverage.startedAt)/1000,minimumSampledActiveIncludingActivation:e.observations.minimumSampledActive,uninterruptedAtNativeTickResolution:e.observations.nativeCoverage.minimumActive===e.count}:null,
  observations:e.observations??null,hourly,targets:e.observations?{finalRecentlyProductive:e.final.productivity.progressWithinWindow,finalSustainedInactive:e.final.productivity.sustainedInactivity??null,finalIntervention:e.final.endurance.categories.intervention,finalHourSamplesAtLeast70:finalHour.filter(s=>s.productivity.progressWithinWindow>=70).length,finalHourSamples:finalHour.length}:null,
  bankItemChanges:Object.fromEntries([...new Set([...Object.keys(bankBefore),...Object.keys(bankAfter)])].map(k=>[k,(bankAfter[k]??0)-(bankBefore[k]??0)]).filter(([,n])=>n!==0)),
  nativeXpGained:e.xpTenthsGained/10,xpGainedBySkill:Object.fromEntries(skills.map((skill,i)=>[skill,e.after.reduce((sum,p,n)=>sum+p.xpTenths[i]-e.before[n].xpTenths[i],0)/10]).filter(([,xp])=>xp!==0)),
  nativeSaveDigestBefore:saveDigest(e.before),nativeSaveDigestAfter:saveDigest(e.after),exactNativeSaves:e.after.filter(s=>s.exactNativeRoundTrip).length,failedSaves:e.drain.metrics.failedSaves,unreleasedOwners:e.unreleasedOwners,controllerErrors:e.final.metrics.controllerErrors,completedLogouts:e.drain.metrics.completedLogouts,
  performance:{tick,slowTicks:slowTicks(e.drain?.performance),wholeCampaignTicks,...(e.observations?{observationTicksAfterFirstFullPopulation:fullPopulationTicks}:{fullPopulationTicks}),overruns:(e.observations?e.drain:e.final).performance.overruns,peakSampledRssMiB:Math.max(e.observations?.peakSampledRss??0,...e.samples.map(s=>s.performance.memory.rss),e.final.performance.memory.rss)/2**20,cpuQuota:e.cgroupStart?.cpuMax},
  productivity:e.final.productivity,endurance:e.final.endurance,randomEvents,eventTypes:e.observations?.recoveryDiagnostics?eventTypes:null,workTicks:e.observations?.recoveryDiagnostics?workTicks:null,nativeTotals:e.final.nativeTotals,simulation:e.final.simulation,cooking:e.final.cooking,finalFailureReasons:failures,
  withoutRecentProgress:[...inactive.values()],stateCounts:e.final.sessions.reduce((m,s)=>(m[s.phase]=(m[s.phase]??0)+1,m),{}),
  productiveSites:[...new Set(e.final.sessions.filter(s=>s.productivity?.progressWithinWindow).map(s=>s.plan?.site).filter(Boolean))].length,
  productiveRegions:[...new Set(e.final.sessions.filter(s=>s.productivity?.progressWithinWindow).map(s=>s.physicalRegion).filter(Boolean))].length,
  samples:e.samples.filter((s,i)=>!e.observations||i%10===0||i===e.samples.length-1).map(s=>({at:s.at,tick:s.tick,active:s.active,productivity:s.productivity,endurance:s.endurance,reasons:s.reasons,unresolvedEvents:s.unresolvedEvents,geography:s.geography,cooking:s.cooking,performance:{tick:s.performance.tick,overruns:s.performance.overruns,rssMiB:s.performance.memory.rss/2**20}}))};
});
const restarts=[];
for(let i=1;i<campaigns.length;i++){
 const before=campaigns[i-1].after,after=campaigns[i].before;
 // Compare only when caller supplied consecutive observations of the same world.
 const comparable=before.length===after.length;
 restarts.push({from:i,to:i+1,characters:Math.min(before.length,after.length),samePopulationSize:comparable,
  exactHashes:comparable&&before.every((s,n)=>s.sha256===after[n].sha256),
  exactNativeState:comparable&&before.every((s,n)=>JSON.stringify(s)===JSON.stringify(after[n]))});
}
console.log(JSON.stringify({schemaVersion:2,campaigns:result,restarts},null,2));
}
