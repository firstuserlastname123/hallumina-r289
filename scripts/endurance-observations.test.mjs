import assert from 'node:assert/strict';
import test from 'node:test';
import {CampaignObservations} from './endurance-observations.mjs';
import {EnduranceTimeline} from '../hallumina/playerbots/autonomous/EnduranceTimeline.ts';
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
