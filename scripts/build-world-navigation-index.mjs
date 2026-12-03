// Requires a fresh, built, stopped disposable native runtime. No accounts/saves
// are read or changed. The pinned Engine loads its own map/collision authority.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {root,verify} from './verify-upstreams.mjs';
import {runtimeInfo,assertStopped} from './runtime-lib.mjs';
verify();const {runtime,engine,config}=runtimeInfo();await assertStopped(config);assert.equal(config.node.members,true,'navigation_index_requires_member_world');
const output=path.join(runtime,'world-navigation-generated.json');
const result=spawnSync(process.execPath,['--import','tsx',path.join(root,'scripts/fixtures/world-navigation-index.mjs'),output],{cwd:engine,env:process.env,encoding:'utf8',maxBuffer:4*1024*1024});
if(result.status!==0){process.stderr.write(result.stderr);throw Error('navigation_index_generation_failed');}
const target=path.join(root,'hallumina/playerbots/autonomous/world-navigation-index.json'),bytes=fs.readFileSync(output);
if(process.argv.includes('--check'))assert(fs.readFileSync(target).equals(bytes),'navigation_index_not_reproducible');else fs.writeFileSync(target,bytes);
console.log(JSON.stringify(JSON.parse(bytes).report,null,2));
