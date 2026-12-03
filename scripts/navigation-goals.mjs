// Private stopped-world durable intent; no native save or game state writes.
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {root} from './verify-upstreams.mjs';
import {runtimeInfo,lock,assertStopped} from './runtime-lib.mjs';
const [command,id,json,...extra]=process.argv.slice(2);
assert(!extra.length&&['show','set'].includes(command)&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id??'')&&(command==='set'?typeof json==='string'&&json.length<1024:json===undefined),'Usage: navigation-goals.mjs show UUID | set UUID JSON_RECORD');
const info=runtimeInfo(),release=lock(info.runtime);
try{
 if(command==='set')await assertStopped(info.config);const db=new DatabaseSync(path.join(info.runtime,'playerbots/registry.sqlite'),{readOnly:true});try{assert(db.prepare('SELECT id FROM playerbot WHERE id=?').get(id),'unknown_playerbot_identity');}finally{db.close();}
 const {tsImport}=await import(pathToFileURL(path.join(root,'engine/node_modules/tsx/dist/esm/api/index.mjs'))),{NavigationGoals,validateNavigationGoal}=await tsImport(pathToFileURL(path.join(info.engine,'src/hallumina/NavigationGoals.ts')).href,import.meta.url);
 const store=new NavigationGoals(path.join(info.runtime,'playerbots/navigation-goals')),previous=store.read(id);
 if(command==='show')console.log(JSON.stringify(previous??null,null,2));else {const value=validateNavigationGoal(JSON.parse(json));console.log(JSON.stringify(store.write(id,value,previous?.revision??null),null,2));}
}finally{release();}
