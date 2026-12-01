import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import test from 'node:test';
import {root} from './verify-upstreams.mjs';

test('multi-skill opt-in rejects invalid policy and preserves independent defaults',()=>{
 const source=`
 import assert from 'node:assert/strict';
 import fs from 'node:fs';
 import {validateActivities} from ${JSON.stringify(root+'/hallumina/playerbots/autonomous/ActivityConfig.ts')};
 const example=validateActivities(JSON.parse(fs.readFileSync(${JSON.stringify(root+'/hallumina/config/playerbot-activities.example.json')})));
 assert.equal(example.enabled,false);assert.equal(example.combat.enabled,false);assert.equal(example.combat.minimumFoodToFight,2);
 const off=validateActivities({});
 assert.equal(off.enabled,false);
 for(const skill of ['woodcutting','fishing','mining','combat'])assert.equal(off[skill].enabled,false);
 const mixed=validateActivities({enabled:true,fishing:{enabled:true,maxActive:3},mining:{enabled:true,maxActive:2}});
 assert.equal(mixed.woodcutting.enabled,false);assert.equal(mixed.fishing.maxActive,3);assert.equal(mixed.mining.maxActive,2);
 for(const value of [{fishing:{maxActive:-1}},{mining:{maxActive:101}},{fishing:{maxActive:1.5}},{mining:{preferHigherRocks:1}},{fishing:{buyTools:true}},{mining:{archetypes:['bad name']}},{discoveryBudgetPerTick:0},{enabled:'yes'},{fishing:[]}])assert.throws(()=>validateActivities(value));
 assert.equal(validateActivities({woodcutting:{enabled:true}}).fishing.enabled,false);
 assert.equal(validateActivities({enabled:true,combat:{enabled:true,maxActive:3,targets:['cow']}}).combat.targets[0],'cow');
 for(const combat of [{maxActive:101},{targets:['player']},{targets:[]},{targets:['cow','cow']},{publicLoot:1},{eatBelowPercent:30,retreatBelowPercent:30},{minimumFoodToFight:0},{minimumFoodToFight:5,restockFood:4},{bankAfterKills:1.5},{spawnFood:true}])assert.throws(()=>validateActivities({combat}));
 `;
 const result=spawnSync(process.execPath,['--import',root+'/engine/node_modules/tsx/dist/loader.mjs','--input-type=module','-e',source],{encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
});
