import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {runtimeInfo,assertStopped,lock} from './runtime-lib.mjs';
import {root} from './verify-upstreams.mjs';
const cases=['box','multiple','wrong','box_with_genie','box_with_swarm','genie','dwarf','old_man','plant','swarm','mime','maze','penalty','dryad','troll','golem','zombie','shade','watchman','ent','lost_axe','lost_pickaxe','big_fish','whirlpool','mining_gas','chest_gas'];
for(const scenario of cases)test('existing native random-event regression: '+scenario,{timeout:90000},async()=>{
 const info=runtimeInfo(),release=lock(info.runtime);
 try{
  await assertStopped(info.config);
  const env={...process.env,HALLUMINA_PLAYERBOT_POPULATION:'1',HALLUMINA_EVENT_SCENARIO:scenario};delete env.NODE_TEST_CONTEXT;
  const run=spawnSync(process.execPath,['--import','tsx',path.join(root,'scripts/fixtures/regional-event-regression.mjs')],{cwd:info.engine,env,encoding:'utf8',timeout:80000,maxBuffer:8*1024*1024});
  assert.equal(run.status,0,run.stderr+run.stdout.slice(-6000));
  const line=run.stdout.split('\n').find(l=>l.startsWith('HALLUMINA_EVENT_FIXTURE='));assert(line,'missing native event receipt');
  const result=JSON.parse(line.slice('HALLUMINA_EVENT_FIXTURE='.length));assert(result.saveRoundTrip);assert(result.nativeOutcomes);
  console.log(JSON.stringify({scenario,result:result.result}));
 }finally{release();}
});
