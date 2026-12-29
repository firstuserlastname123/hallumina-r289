import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {runtimeInfo,assertStopped,lock} from './runtime-lib.mjs';
import {root,manifest} from './verify-upstreams.mjs';
const cases=[...Array.from({length:4},(_,i)=>['maze',i]),...['maze-backtrack-route','maze-unrelated-dialogue','maze-aged-dialogue','maze-desync','maze-backtrack','maze-shrine-cancel','maze-shrine-never','maze-concurrent','maze-with-genie','maze-overlap','maze-repeat','maze-cancel-door','maze-wrong-way','maze-missing-root','maze-missing-exit','maze-missing-reward','maze-restored-legacy','maze-retry-limit','maze-restart','fish','fish-unsafe-drop','fish-banked','fish-cancel-pickup','fish-expired','fish-unobserved','fish-wrong-source','fish-missing-termination','fish-restart','recovery-cross'].map(s=>[s,0])];
cases.push(['maze-pressure',0],['maze-concurrent-pressure',0],['maze-discovery-cutoff',0],['fish-pressure',0],['fish-delayed-scan',0],['fish-starved-pressure',0],['axe',0],['axe-worn',0],['axe-foreign',0],['axe-duplicate',0],['axe-foreign-reattach',0],['maze-backtrack-cooldown',0],['fish-shared-spot',0],['fish-ended-after-progress',0]);
for(const [scenario,start] of cases)test('native Maze/Fishing follow-up: '+scenario+'/'+start,{timeout:190000},async()=>{
 const info=runtimeInfo(),release=lock(info.runtime);
 try{
  await assertStopped(info.config);const env={...process.env,HALLUMINA_PLAYERBOT_POPULATION:'1'};delete env.NODE_TEST_CONTEXT;
  const run=spawnSync(process.execPath,['--import','tsx',path.join(root,'scripts/fixtures/maze-fishing.mjs'),scenario,String(start)],{cwd:info.engine,env,encoding:'utf8',timeout:180000,maxBuffer:4*1024*1024});
  assert.equal(run.status,0,run.stderr+run.stdout.slice(-6000));const line=run.stdout.split('\n').find(s=>s.startsWith('HALLUMINA_MAZE_FISH='));assert(line,'native evidence missing');
  const result=JSON.parse(line.slice('HALLUMINA_MAZE_FISH='.length));assert.equal(result.result,'PASS');assert(result.details.saveRoundTrip);
  result.sourceHashes=Object.fromEntries(['RecoveryTrace.ts','MazeRecovery.ts','MazeRouting.ts','RandomEvents.ts','NativeObservation.ts','PlayerbotRuntime.ts','EnduranceRecovery.ts','TrainingSites.ts'].map(n=>[n,createHash('sha256').update(fs.readFileSync(path.join(info.engine,'src/hallumina',n))).digest('hex')]));
  result.fixtureSha256=createHash('sha256').update(fs.readFileSync(path.join(root,'scripts/fixtures/maze-fishing.mjs'))).digest('hex');result.upstreamPins=manifest.upstreams;
  if(process.env.HALLUMINA_EVIDENCE_DIR){fs.mkdirSync(process.env.HALLUMINA_EVIDENCE_DIR,{recursive:true,mode:0o700});fs.writeFileSync(path.join(process.env.HALLUMINA_EVIDENCE_DIR,scenario+'-'+start+'.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});}
  console.log(JSON.stringify({scenario,start,result:result.result}));
 }finally{release();}
});
