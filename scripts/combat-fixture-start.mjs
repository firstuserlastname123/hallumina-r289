// Test-only entry selection, retaining normal stopped-world and source guards.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {root,verify} from './verify-upstreams.mjs';
import {runtimeInfo,lock,assertStopped,requireBuild} from './runtime-lib.mjs';
import {verifyPlayerbotOverlay} from '../hallumina/playerbot-overlay.mjs';
const entries={navigation:'playerbot-navigation-entry.mjs',resourceCompetition:'playerbot-resource-competition-entry.mjs',resources:'playerbot-resource-entry.mjs',events:'playerbot-random-events-entry.mjs',native:'playerbot-native-combat-entry.mjs',supplies:'playerbot-combat-supplies-entry.mjs',death:'playerbot-combat-death-entry.mjs',competition:'playerbot-combat-competition-entry.mjs',injury:'playerbot-combat-injury-entry.mjs'};
const entry=entries[process.argv[2]];assert(entry,'Usage: combat-fixture-start.mjs native|supplies|death|competition');
verify();const info=runtimeInfo(),release=lock(info.runtime);
try{
 assert.equal(JSON.parse(fs.readFileSync(path.join(info.runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
 await assertStopped(info.config);requireBuild(info.engine);verifyPlayerbotOverlay(info.runtime);
 const child=spawn(process.execPath,['--import',path.join(root,'hallumina/loopback.mjs'),'--import','tsx',path.join(root,'scripts/fixtures',entry)],{cwd:info.engine,env:{...process.env,HALLUMINA_PLAYERBOT_PILOT:'0',HALLUMINA_PLAYERBOT_POPULATION:'1'},stdio:'inherit'});
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
 child.on('error',error=>{throw error;});
 await new Promise(resolve=>child.once('close',(code)=>{process.exitCode=code??1;resolve();}));
}finally{release();}
