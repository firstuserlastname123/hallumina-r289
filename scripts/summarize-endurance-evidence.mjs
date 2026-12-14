// Export anonymous campaign measurements. Raw account/session evidence stays private.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const files=process.argv.slice(2);assert(files.length>0,'pass completed campaign.json files');
const skills=['attack','defence','strength','hitpoints','ranged','prayer','magic','cooking','woodcutting','fletching','fishing','firemaking','crafting','smithing','mining','herblore','agility','thieving','stat18','stat19','runecraft'];
const campaigns=files.map(file=>JSON.parse(fs.readFileSync(file)));
const quantiles=values=>{
 const sorted=[...values].sort((a,b)=>a-b),n=sorted.length;assert(n>0,'missing tick measurements');
 return {count:n,mean:sorted.reduce((a,b)=>a+b,0)/n,p95:sorted[Math.ceil(n*.95)-1],p99:sorted[Math.ceil(n*.99)-1],max:sorted[n-1]};
};
const result=campaigns.map(e=>{
 assert.equal(e.result,'PASS');assert(e.final&&e.after&&e.before&&e.serverExit===0);
 const tick=e.final.performance.tick,measured=new Map();
 for(const s of [e.initial,...e.samples,e.final]){
  const w=s.performance.tickWindow;assert(w&&w.first+w.values.length===w.count,'invalid tick window');
  w.values.forEach((v,i)=>{const index=w.first+i;assert(!measured.has(index)||measured.get(index)===v,'inconsistent repeated tick');measured.set(index,v);});
 }
 assert.equal(measured.size,tick.count,'incomplete campaign tick coverage');
 const wholeCampaignTicks=quantiles([...measured.values()]);
 assert(Math.abs(wholeCampaignTicks.mean-tick.mean)<1e-8,'tick mean mismatch');
 const fullPopulationTicks=quantiles([...measured].filter(([i])=>i>=e.initial.performance.tick.count).map(([,v])=>v));
 const saveDigest=rows=>createHash('sha256').update(JSON.stringify(rows.map(s=>s.sha256))).digest('hex');
 const inactive=new Map();
 for(const s of e.final.sessions.filter(s=>!s.productivity?.progressWithinWindow)){
  const entry={phase:s.phase,activity:s.activity?.activity??s.assignedActivity,site:s.plan?.site??null,reason:s.deathRecovery?.reason??s.randomEvent?.reason??s.activity?.reason??s.plan?.reason??null};
  const key=JSON.stringify(entry),prior=inactive.get(key);inactive.set(key,{...entry,count:(prior?.count??0)+1});
 }
 const randomEvents={};for(const s of e.final.sessions)for(const [key,n] of Object.entries(s.randomEvent?.metrics??{}))randomEvents[key]=(randomEvents[key]??0)+n;
 const failures={};for(const s of e.final.sessions){const reason=s.deathRecovery?.reason??s.randomEvent?.reason??s.activity?.reason??(s.plan?.stage==='blocked'?s.plan.reason:null);if(reason)failures[reason]=(failures[reason]??0)+1;}
 return {result:e.result,sourceCommit:e.sourceCommit,sourceDirty:e.sourceDirty,sources:e.sources,started:e.started,finished:e.finished,characters:e.count,observedHoldSeconds:e.observedHoldSeconds,
  nativeXpGained:e.xpTenthsGained/10,xpGainedBySkill:Object.fromEntries(skills.map((skill,i)=>[skill,e.after.reduce((sum,p,n)=>sum+p.xpTenths[i]-e.before[n].xpTenths[i],0)/10]).filter(([,xp])=>xp!==0)),
  nativeSaveDigestBefore:saveDigest(e.before),nativeSaveDigestAfter:saveDigest(e.after),exactNativeSaves:e.after.filter(s=>s.exactNativeRoundTrip).length,failedSaves:e.drain.metrics.failedSaves,unreleasedOwners:e.unreleasedOwners,controllerErrors:e.final.metrics.controllerErrors,completedLogouts:e.drain.metrics.completedLogouts,
  performance:{tick,wholeCampaignTicks,fullPopulationTicks,overruns:e.final.performance.overruns,peakSampledRssMiB:Math.max(...e.samples.map(s=>s.performance.memory.rss),e.final.performance.memory.rss)/2**20,cpuQuota:e.cgroupStart?.cpuMax},
  productivity:e.final.productivity,endurance:e.final.endurance,randomEvents,nativeTotals:e.final.nativeTotals,simulation:e.final.simulation,cooking:e.final.cooking,finalFailureReasons:failures,
  withoutRecentProgress:[...inactive.values()],stateCounts:e.final.sessions.reduce((m,s)=>(m[s.phase]=(m[s.phase]??0)+1,m),{}),
  productiveSites:[...new Set(e.final.sessions.filter(s=>s.productivity?.progressWithinWindow).map(s=>s.plan?.site).filter(Boolean))].length,
  productiveRegions:[...new Set(e.final.sessions.filter(s=>s.productivity?.progressWithinWindow).map(s=>s.physicalRegion).filter(Boolean))].length,
  samples:e.samples.map(s=>({at:s.at,tick:s.tick,active:s.active,productivity:s.productivity,endurance:s.endurance,cooking:s.cooking,performance:{tick:s.performance.tick,overruns:s.performance.overruns,rssMiB:s.performance.memory.rss/2**20}}))};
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
console.log(JSON.stringify({schemaVersion:1,campaigns:result,restarts},null,2));
