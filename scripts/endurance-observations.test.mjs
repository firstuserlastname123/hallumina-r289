import assert from 'node:assert/strict';
import test from 'node:test';
import {CampaignObservations} from './endurance-observations.mjs';
import {EnduranceTimeline} from '../hallumina/playerbots/autonomous/EnduranceTimeline.ts';
import {RecoveryTrace} from '../hallumina/playerbots/autonomous/RecoveryTrace.ts';
test('native coverage records a population dip even when status polls miss it',()=>{
 const t=new EnduranceTimeline();t.population(99,100,0,0);t.population(100,100,1,600);t.population(99,100,2,1200);t.population(100,100,3,1800);
 const e=t.read();assert.equal(e.coverage.minimumActive,99);assert.equal(e.coverage.fullPopulationTicks,2);assert.equal(e.coverage.observedTicks,3);assert.equal(e.coverage.dips,1);
 assert.deepEqual(e.entries.map(e=>e.active),[100,99,100]);
 const c=new CampaignObservations([]);c.timeline(e);assert.equal(c.result().nativeCoverage.minimumActive,99);
});
test('native holds preserve enter, changed reason and leave times; exports anonymize identities',()=>{
 const t=new EnduranceTimeline();t.intervention('private-id','UNAVAILABLE','genie',10,6000);t.intervention('private-id','UNAVAILABLE','genie',11,6600);t.intervention('private-id','LIMIT','genie',12,7200);t.intervention('private-id',null,null,14,8400);
 const c=new CampaignObservations(['private-id']);c.timeline(t.read());assert.deepEqual(c.transitions.map(e=>[e.held,e.tick,e.at]),[[true,10,6000],[true,12,7200],[false,14,8400]]);assert(!JSON.stringify(c.result()).includes('private-id'));
 assert.throws(()=>c.timeline(t.read(0)),/nonconsecutive/);
});
test('bounded cursor overflow is explicit and never silently loses interventions',()=>{
 const t=new EnduranceTimeline(2);for(let i=0;i<4;i++)t.intervention('x',i%2?'HOLD':null,null,i,i*600);
 assert(t.read(0).gap);assert.throws(()=>new CampaignObservations(['x']).timeline(t.read(0)),/cursor_gap/);
});
test('selections and walking cannot create native XP observations',()=>{
 const c=new CampaignObservations(['x']);
 const s={active:1,tick:1,productivity:{progressWithinWindow:0},sessions:[{id:'x',active:true,nativeXpTenths:[100,200],assignedActivity:'woodcutting'}]};
 c.sample(s,0);s.sessions[0].assignedActivity='mining';c.sample(s,600);assert.deepEqual(c.activityProgress,{});
 s.sessions[0].nativeXpTenths[1]+=75;c.sample(s,1200);assert.deepEqual(c.activityProgress,{mining:{xpTenths:75,observationsWithXp:1}});
});

test('native event state and protected activity reasons agree across sampled reporting',()=>{
 const c=new CampaignObservations(['x']);
 const s={tick:1,active:1,productivity:{progressWithinWindow:1,sustainedInactivity:0},endurance:{categories:{intervention:1}},sessions:[{id:'x',active:true,phase:'WAITING_FOR_NATIVE_ACTION',randomEvent:{state:'MANUAL_INTERVENTION_REQUIRED',reason:'OWNED_EVENT_NPC_UNAVAILABLE',kind:'genie'},activity:{reason:'PAUSED'},productivity:{progressWithinWindow:true}}]};
 let row=c.sample(s,0);assert.equal(row.intervention,1);assert.deepEqual(row.reasons,{OWNED_EVENT_NPC_UNAVAILABLE:1});assert.equal(row.productive,1,'recent progress can precede a current intervention');
 s.sessions[0].randomEvent={state:'WAITING_FOR_NATIVE_ACTION',reason:'TEMPORARY',kind:'genie'};s.sessions[0].activity.reason='INVENTORY_CHANGED';row=c.sample(s,600);assert.deepEqual(row.reasons,{INVENTORY_CHANGED:1},'a soft event reason cannot mask protected inventory failure');
 s.sessions[0].activity.reason=null;s.endurance.categories.intervention=0;assert.equal(c.sample(s,1200).intervention,0);
 s.endurance.categories.intervention=1;assert.throws(()=>c.sample(s,1800),/inconsistent_intervention/);
});

// Synthetic observations verify export shape, not gameplay or population results.
test('geographic contexts and recovery outcomes survive anonymous sampling',()=>{
 const c=new CampaignObservations(['a','b']);
 const recoveryOutcomes={unproductiveAttempts:3,siteSelections:2,confirmedNativeRecoveries:1,sameActivityRecoveries:1,crossActivitySelections:0,confirmedCrossActivityRecoveries:0,pendingNativeProgress:1};
 const row=c.sample({tick:1,active:2,productivity:{progressWithinWindow:1,recoveryOutcomes},endurance:{categories:{intervention:0}},sessions:[{id:'a',active:true,geography:{context:'assigned-training-site'}},{id:'b',active:true,geography:{context:'native-event-area'},randomEvent:{kind:'maze',state:'SOLVING_EVENT'}}]},0);
 assert.deepEqual(row.geography,{'assigned-training-site':1,'native-event-area':1});assert.deepEqual(row.recoveryOutcomes,recoveryOutcomes);assert.deepEqual(row.unresolvedEvents,{maze:1});assert.equal(row.intervention,0);
});

test('bounded recovery traces preserve counts, native time and receipts without private fields',()=>{
 const trace=new RecoveryTrace();trace.encounter('maze');trace.completed('maze',62);trace.encounter('maze');trace.completed('maze',15);
 for(let tick=1;tick<=40;tick++){
  trace.advance(tick,tick<6?'TRAVEL_TO_BANK':'DEPOSIT_ITEMS',tick>35);
  trace.record({tick,action:'recovery_state',kind:'maze',activity:'woodcutting',phase:'SOLVING_EVENT',region:'other-level',site:null,
   goal:{kind:'skill',target:20,account:'private-user'},reason:null,attempts:4,lastAttempt:'Maze door',lastSuccess:null,
   script:{name:'script',source:'source',state:'yielded',secret:'private-token'},items:[{inventory:93,item:'net',count:-1,slot:'private-slot'}],xpTenths:null,id:'private-id'});
 }
 assert(trace.takeProgress());assert(!trace.takeProgress());
 const c=new CampaignObservations(['private-id']);c.timeline({...new EnduranceTimeline().read(),traces:[{id:'private-id',...trace.snapshot()}]});
 const {recoveryDiagnostics}=c.result(),[row]=recoveryDiagnostics.characters;
 assert.equal(row.character,1);assert.equal(row.dropped,8);assert.equal(row.entries[0].tick,9);
 assert.deepEqual(row.eventTypes.maze,{encounters:2,verifiedCompletions:2,duration:{minimum:15,maximum:62,total:77,histogram:[0,1,0,1,0,0,0,0]}});
 assert.deepEqual(row.workTicks,{training:0,banking:30,traveling:5,waiting:0,recovering:5});
 assert.deepEqual(row.entries[0].items,[{inventory:93,item:'net',count:-1}]);assert(!JSON.stringify(recoveryDiagnostics).includes('private-'));
});
