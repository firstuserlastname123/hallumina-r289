import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {runtimeInfo,assertStopped,lock} from './runtime-lib.mjs';
import {root} from './verify-upstreams.mjs';
for(const fixture of ['playerbot-session-safety','playerbot-population-sessions'])test('native ownership/save fault boundaries: '+fixture,{timeout:90000},async()=>{
 const info=runtimeInfo(),release=lock(info.runtime);
 try{
  await assertStopped(info.config);const env={...process.env,HALLUMINA_PLAYERBOT_POPULATION:fixture==='playerbot-session-safety'?'0':'1',HALLUMINA_PLAYERBOT_PILOT:'1'};delete env.NODE_TEST_CONTEXT;
  const run=spawnSync(process.execPath,['--import','tsx',path.join(root,'scripts/fixtures',fixture+'.mjs')],{cwd:info.engine,env,encoding:'utf8',timeout:80000,maxBuffer:8*1024*1024});
  assert.equal(run.status,0,run.stderr+run.stdout.slice(-6000));console.log(run.stdout.split('\n').filter(l=>l.startsWith('PASS:')||l.startsWith('HALLUMINA_')).join('\n'));
 }finally{release();}
});
