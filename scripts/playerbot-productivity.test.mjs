import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {root} from './verify-upstreams.mjs';
import {runtimeInfo,assertStopped,lock} from './runtime-lib.mjs';
for(const mode of ['contention','recover','blocked','safety']){
    test(`native productivity and contention regression ${mode}`,{timeout:90_000},async()=>{
        const info=runtimeInfo(),release=lock(info.runtime);
        try{
            await assertStopped(info.config);
            const env={...process.env,HALLUMINA_PLAYERBOT_POPULATION:'1',HALLUMINA_ASSERT_CONTENTION:'1'};delete env.NODE_TEST_CONTEXT;
            const fixture=mode==='contention'?'playerbot-woodcutting-contention.mjs':'playerbot-productivity.mjs';
            const result=spawnSync(process.execPath,['--import','tsx',path.join(root,'scripts/fixtures',fixture),...(mode==='contention'?[]:[mode])],{cwd:info.engine,env,encoding:'utf8',timeout:80_000,maxBuffer:8*1024*1024});
            assert.equal(result.status,0,result.stderr+result.stdout.slice(-12000));
            const marker=mode==='contention'?'HALLUMINA_CONTENTION_RESULT=':'HALLUMINA_PRODUCTIVITY_RESULT=';
            const summary=JSON.parse(result.stdout.slice(result.stdout.lastIndexOf(marker)+marker.length).split('\n')[0]);
            console.log(JSON.stringify(mode==='contention'?{mode,ticks:summary.ticks,actors:summary.rows.length,actorsGainingXp:summary.rows.filter(r=>r.xpTenths>0).length,depletions:summary.changed,respawns:summary.reverted,failedInteractions:summary.rows.reduce((n,r)=>n+r.metrics.failedInteractions,0)}:summary));
        }finally{release();}
    });
}
