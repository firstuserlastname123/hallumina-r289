import assert from 'node:assert/strict';
import test from 'node:test';
import {Productivity} from '../hallumina/playerbots/autonomous/Productivity.ts';

test('native progress windows, failure grace and hysteresis exclude activity updates',()=>{
    const p=new Productivity(10);
    assert.equal(p.snapshot(11).progressWithinWindow,false);
    p.failure('RESOURCE_INTERRUPTED');
    assert.equal(p.exhausted(610),false,'one interruption is insufficient');
    p.failure('RESOURCE_INTERRUPTED');p.failure('RESOURCE_UNREACHABLE');
    assert.equal(p.exhausted(609),false);
    assert.equal(p.exhausted(610),true);
    p.progress(611,1000);
    assert.equal(p.exhausted(1211),false,'native progress resets the failed-request history');
    assert.equal(p.snapshot(911).progressWithinWindow,true);
    assert.equal(p.snapshot(912).progressWithinWindow,false);
    assert.equal(p.exhausted(1811),true,'prolonged inactivity has a separate threshold');
    p.beginActivity(1811);
    assert.equal(p.exhausted(1812),false);
    assert.equal(p.snapshot(1812).progressWithinWindow,false,'starting another activity is not progress');
});

test('bounded recovery history survives serialization and confirmation requires native activity progress',()=>{
    const p=new Productivity(0);
    assert(p.attempt(1000));assert(p.attempt(1001));assert(!p.attempt(1002));
    p.switchActivity('mining');
    const restored=new Productivity(0,JSON.parse(JSON.stringify(p.recovery)));
    assert(!restored.attempt(1003));
    assert.equal(restored.progress(1,1100),false);
    assert.equal(restored.recovery.confirmed,0);
    assert.equal(restored.progress(2,1200,'fishing'),false);
    assert.equal(restored.progress(3,1300,'mining'),true);
    assert.equal(restored.recovery.confirmed,1);
    assert.equal(restored.recovery.pendingActivity,undefined);
    assert(restored.attempt(601001));
});

test('24000 simulated ticks retain bounded recovery windows and distinguish persistent inactivity',()=>{
 const p=new Productivity(0),epoch=1800000000000;let successful=0;
 for(let tick=1;tick<=24000;tick++){
  const now=epoch+tick*600;
  if(tick%2000===1){assert(p.attempt(now));assert(p.attempt(now));assert(!p.attempt(now));p.beginActivity(tick);}
  if(tick<16000&&tick%2000===20){p.progress(tick,now);successful++;}
  if(tick===16000)p.beginActivity(tick);
 }
 assert.equal(successful,8);assert(p.snapshot(24000).sustainedInactivity);assert(!p.snapshot(24000).progressWithinWindow);assert(p.attempt(epoch+24001*600),'a fresh window must eventually become eligible');
});
