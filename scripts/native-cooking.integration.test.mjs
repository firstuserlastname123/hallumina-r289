import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {runtimeInfo,assertStopped,lock} from './runtime-lib.mjs';
import {root} from './verify-upstreams.mjs';

for (const [name,option,marker] of [
    ['native conversion, burn, withdrawal, round-trip, consumption and restored intent',null,'HALLUMINA_NATIVE_COOKING='],
    ['blocked supply retries, intervention budgets and native restart','--review','HALLUMINA_NATIVE_FOOD_REVIEW='],
    ['native small-net fishing, cooking, banking and resupply','--fish-chain','HALLUMINA_NATIVE_FOOD_CHAIN=']
]) {
    test(name,{timeout:90000},async()=>{
        const info=runtimeInfo();
        const release=lock(info.runtime);
        try {
            await assertStopped(info.config);
            assert.deepEqual(JSON.parse(fs.readFileSync(path.join(info.runtime,'playerbot-disposable.json'))),{schemaVersion:1});
            assert(!fs.existsSync(path.join(info.runtime,'playerbots/registry.sqlite')),'requires unprovisioned fixture world');
            const fixture=path.join(root,'scripts/fixtures/native-cooking.mjs');
            const env={...process.env};
            delete env.NODE_TEST_CONTEXT;
            const run=spawnSync(process.execPath,['--import','tsx',fixture,...(option?[option]:[])],{
                cwd:info.engine,env,encoding:'utf8',timeout:80000
            });
            assert.equal(run.status,0,run.stderr+run.stdout.slice(-5000));
            assert(run.stdout.split('\n').some(line=>line.startsWith(marker)),'native receipt missing');
        } finally {
            release();
        }
    });
}
