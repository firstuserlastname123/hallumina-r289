// Optional configuration for a NEW, built disposable acceptance world.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {runtimeInfo,assertStopped,lock} from './runtime-lib.mjs';
import {root} from './verify-upstreams.mjs';
const info=runtimeInfo(),release=lock(info.runtime);
try{
 await assertStopped(info.config);assert.deepEqual(JSON.parse(fs.readFileSync(path.join(info.runtime,'playerbot-disposable.json'))),{schemaVersion:1});
 assert(!fs.existsSync(path.join(info.runtime,'playerbots/registry.sqlite')),'configure_before_provisioning');
 const put=(file,value)=>fs.writeFileSync(path.join(info.engine,'data/config',file),JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});
 const population=JSON.parse(fs.readFileSync(path.join(root,'hallumina/config/playerbot-population.example.json')));
 Object.assign(population,{activationBatchSize:20,activationIntervalSeconds:5,maxConcurrentActivations:5,drainBatchSize:10,maxPendingDeactivations:15,localDensityLimit:35,routeBudgetPerTick:8});
 put('playerbot-population.json',population);put('playerbot-navigation.json',{enabled:true});
 put('playerbot-activities.json',{enabled:true,discoveryBudgetPerTick:4,...Object.fromEntries(['woodcutting','fishing','mining','combat'].map(a=>[a,{enabled:true,maxActive:25}]))});
 const planning=JSON.parse(fs.readFileSync(path.join(root,'hallumina/config/playerbot-planning.example.json')));planning.enabled=process.env.HALLUMINA_TEST_PLANNING!=='0';put('playerbot-planning.json',planning);
 fs.writeFileSync(path.join(info.runtime,'playerbot-acceptance-marker.json'),'{"purpose":"fresh-playerbot-acceptance"}\n',{mode:0o600,flag:'wx'});
 console.log('Configured fresh disposable regional acceptance world. Activity caps 25, routes 8, discoveries 4, native tick unchanged.');
}finally{release();}
