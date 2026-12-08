import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {runtimeInfo,assertStopped,lock} from './runtime-lib.mjs';
import {root} from './verify-upstreams.mjs';
for(const [fixture,marker] of [['regional-blocked-restart','HALLUMINA_BLOCKED_RESTART='],['regional-bank-dependency','HALLUMINA_REGIONAL_DEPENDENCY='],['regional-sites','HALLUMINA_REGIONAL_SITES='],['regional-planning-native','HALLUMINA_REGIONAL_NATIVE='],['regional-combat-food','HALLUMINA_COMBAT_FOOD=']])test(fixture+' uses pinned native objects without modifying registered saves',{timeout:90000},async()=>{
 const info=runtimeInfo(),release=lock(info.runtime);
 try{await assertStopped(info.config);const env={...process.env,HALLUMINA_PLAYERBOT_POPULATION:'1'};delete env.NODE_TEST_CONTEXT;
 const result=spawnSync(process.execPath,['--import','tsx',path.join(root,'scripts/fixtures/'+fixture+'.mjs')],{cwd:info.engine,env,encoding:'utf8',timeout:85000,maxBuffer:4*1024*1024});assert.equal(result.status,0,result.stderr+result.stdout);const index=result.stdout.lastIndexOf(marker);assert(index>=0);console.log(result.stdout.slice(index));
 }finally{release();}
});
