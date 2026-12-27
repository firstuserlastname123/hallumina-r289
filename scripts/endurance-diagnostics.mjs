// Shared projection for the live observer and read-only failure diagnostics.
// Never spread a private session, error, inventory, save or trace record.
const numeric=v=>Number.isFinite(v)?v:null;
const fields=(o,names)=>Object.fromEntries(names.split(' ').map(k=>[k,numeric(o?.[k])]));
const label=v=>typeof v==='string'&&/^[A-Za-z0-9_:[\], .-]{1,120}$/.test(v)?v:null;
const labels=(o,names)=>Object.fromEntries(names.split(' ').map(k=>[k,label(o?.[k])]));
const counts=v=>Array.isArray(v)?v.slice(0,8).map(numeric):[];
const eventKinds=new Set('swarm genie dwarf old_man plant box mime maze dryad ent lost_axe troll big_fish whirlpool golem mining_gas lost_pickaxe zombie shade watchman chest_gas unknown'.split(' '));
const reason=v=>typeof v==='string'&&/^[A-Z][A-Z_0-9]{1,99}$/.test(v)?v:null;
function entry(v){
 if(!v)return null;
 const {goal,script,maze,tool}=v;
 return {...fields(v,'tick attempts attemptLimit elapsedTicks elapsedLimit xpTenths'),
  ...labels(v,'action kind activity phase region site temporaryReason lastAttempt lastSuccess outcome'),reason:reason(v.reason),
  goal:goal?{kind:label(goal.kind),target:numeric(goal.target)}:null,
  script:script?labels(script,'name source state'):null,
  maze:maze?{...labels(maze,'stage pending'),...fields(maze,'tile destination pendingSince lastProgressTick observations walks crossings rejections discoveryDenied actionDenied cooldowns resyncs routeLength')}:null,
  tool:tool?{...fields(tool,'lossTick scans discoveryDenied actionDenied ownedSeen lastSeenTick pendingUntil'),item:label(tool.item),bankSpare:tool.bankSpare===true}:null,
  items:Array.isArray(v.items)?v.items.slice(-8).map(i=>({...fields(i,'inventory count'),item:label(i?.item)})):[]
 };
}
export function anonymousTrace(trace,character){
 const eventTypes={};
 for(const [kind,v] of Object.entries(trace.eventTypes??{})){
  if(!eventKinds.has(kind)||!v)continue;
  const d=v.duration;
  // Version 1 called every settlement a completion. Outcomes cannot be
  // reconstructed for those historical traces.
  eventTypes[kind]={encounters:numeric(v.encounters),verifiedSettlements:numeric(v.verifiedSettlements??v.verifiedCompletions),
   outcomes:v.outcomes?fields(v.outcomes,'resolved escaped expired penalized other'):null,
   duration:d?{...fields(d,'minimum maximum total'),histogram:counts(d.histogram)}:null};
 }
 return {character,dropped:numeric(trace.dropped),firstHold:entry(trace.firstHold),
  entries:Array.isArray(trace.entries)?trace.entries.slice(-32).map(entry):[],eventTypes,
  workTicks:fields(trace.workTicks,'training banking traveling waiting recovering')};
}
export function slowTicks(performance){
 return (performance?.slowTicks??[]).slice(0,16).map(v=>fields(v,'index duration controllers maze trace logging scene world npc player zone login logout clientIn clientOut cleanup'));
}
function distribution(values){
 const n=values.length;
 if(!n)return null;
 values.sort((a,b)=>a-b);
 return {count:n,mean:values.reduce((a,b)=>a+b,0)/n,p99:values[Math.ceil(n*.99)-1],max:values[n-1]};
}
function measurements(e){
 const map=new Map(),conflicts=new Set();
 let invalidWindows=0;
 for(const status of [e.initial,...(e.samples??[]),e.final,e.drain]){
  const w=status?.performance?.tickWindow;
  if(!w)continue;
  if(!Array.isArray(w.values)||!Number.isSafeInteger(w.first)||w.first<0||w.first+w.values.length!==w.count||
    w.values.some(v=>!Number.isFinite(v)||v<0)){invalidWindows++;continue;}
  w.values.forEach((v,i)=>{
   const k=i+w.first;
   if(map.has(k)&&map.get(k)!==v)conflicts.add(k);
   map.set(k,v);
  });
 }
 const first=e.initial?.performance?.tick?.count,end=e.final?.performance?.tick?.count;
 const expected=numeric(e.drain?.performance?.tick?.count);
 const rows=[...map].filter(([k])=>!conflicts.has(k));
 const complete=expected!==null&&expected>0&&map.size===expected&&!conflicts.size&&!invalidWindows&&rows.every(([k])=>k<expected);
 return {complete,expected,invalidWindows,conflicts:conflicts.size,observed:distribution(rows.map(([,v])=>v)),
  observedFullPopulationInterval:first==null||end==null?null:distribution(rows.filter(([k])=>k>=first&&k<end).map(([,v])=>v)),
  longest:rows.sort((a,b)=>b[1]-a[1]).slice(0,16).map(([index,ms])=>({index,ms})),
  slowTicks:slowTicks(e.drain?.performance??e.final?.performance)};
}
export function failedDiagnostics(e){
 if(e.result!=='FAIL')throw Error('expected_failed_campaign');
 const traces=e.observations?.recoveryDiagnostics,final=e.final,drain=e.drain;
 const characters=(traces?.characters??[]).filter(t=>Number.isSafeInteger(t?.character)&&t.character>0&&t.character<=e.count)
  .map(t=>anonymousTrace(t,t.character));
 const samples=Array.isArray(e.samples)?e.samples:[];
 const start=Date.parse(e.holdStarted);
 const finalHour=Number.isFinite(start)&&Number.isFinite(e.observedHoldSeconds)&&e.observedHoldSeconds>=3600?
  samples.filter(s=>Date.parse(s.at)>=start+(e.observedHoldSeconds-3600)*1000&&Number.isFinite(s.productivity?.progressWithinWindow)):null;
 const rss=[e.observations?.peakSampledRss,...samples.map(s=>s.performance?.memory?.rss),final?.performance?.memory?.rss].filter(Number.isFinite);
 const exact=Array.isArray(e.after)?e.after.filter(row=>row?.exactNativeRoundTrip===true).length:null;
 return {schemaVersion:1,result:'FAIL',diagnosticOnly:true,accepted:false,
  failure:typeof e.error==='string'&&e.error.includes('native_tick_budget_overrun')?'native_tick_budget_overrun':'other_failure',
  sourceCommit:typeof e.sourceCommit==='string'&&/^[a-f0-9]{40}$/.test(e.sourceCommit)?e.sourceCommit:null,
  sourceDirty:typeof e.sourceDirty==='boolean'?e.sourceDirty:null,
  peakSampledRssMiB:rss.length?Math.max(...rss)/2**20:null,
  finalHour:finalHour?{samples:finalHour.length,atLeast70:finalHour.filter(s=>s.productivity.progressWithinWindow>=70).length}:null,
  ...fields(e,'count requestedHoldSeconds observedHoldSeconds serverExit xpTenthsGained unreleasedOwners'),
  nativeCoverage:fields(e.observations?.nativeCoverage,'target observedTicks fullPopulationTicks minimumActive dips'),
  final:{...fields(final?.productivity,'progressWithinWindow sustainedInactivity'),intervention:numeric(final?.endurance?.categories?.intervention),
   controllerErrors:numeric(final?.metrics?.controllerErrors),...fields(final?.productivity?.recoveryOutcomes,'sameActivityRecoveries confirmedCrossActivityRecoveries')},
  saveRows:Array.isArray(e.after)?e.after.length:null,exactNativeSaves:exact,...fields(drain?.metrics,'completedLogouts failedSaves'),
  overruns:numeric(drain?.performance?.overruns),measurements:measurements(e),
  recoveryDiagnostics:{charactersObserved:characters.length,completionTickBounds:counts(traces?.completionTickBounds),characters}};
}
