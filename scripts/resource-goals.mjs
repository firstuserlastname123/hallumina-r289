// Private, stopped-world orchestration metadata; never edits native saves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {root} from './verify-upstreams.mjs';
import {runtimeInfo,lock,assertStopped} from './runtime-lib.mjs';
const [command,id,json,...extra]=process.argv.slice(2);
assert(!extra.length&&['show','set'].includes(command)&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id??'')&&(command==='set'?typeof json==='string'&&json.length<30000:json===undefined),'Usage: resource-goals.mjs show UUID | set UUID JSON_RECORD');
const info=runtimeInfo(),release=lock(info.runtime);
try{
 if(command==='set')await assertStopped(info.config);
 const db=new DatabaseSync(path.join(info.runtime,'playerbots/registry.sqlite'),{readOnly:true});let bot;try{bot=db.prepare('SELECT id,archetype FROM playerbot WHERE id=?').get(id);}finally{db.close();}assert(bot,'unknown_playerbot_identity');
 const {tsImport}=await import(pathToFileURL(path.join(root,'engine/node_modules/tsx/dist/esm/api/index.mjs')));
 const {ResourceGoals,validateGoalRecord}=await tsImport(pathToFileURL(path.join(info.engine,'src/hallumina/ResourceGoals.ts')).href,import.meta.url);
 const store=new ResourceGoals(path.join(info.runtime,'playerbots/resource-goals'));
 if(command==='show')console.log(JSON.stringify(store.read(id)??null,null,2));
 else{
  const value=validateGoalRecord(JSON.parse(json)),previous=store.read(id);
  const assignment=path.join(info.runtime,'playerbots/activity-assignments',id+'.json');
  if(fs.existsSync(assignment))assert.equal(JSON.parse(fs.readFileSync(assignment)).activity,'combat','resource_goals_require_existing_combat_assignment');else assert.equal(bot.archetype,'combat','resource_goals_require_combat_identity');
  assert.equal(value.revision,(previous?.revision??-1)+1,'resource_goal_revision_conflict');
  console.log(JSON.stringify(store.write(id,value,previous?.revision??null),null,2));
 }
}finally{release();}
