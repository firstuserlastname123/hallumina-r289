// Verify the selected bank -> original accepted source using durable native journeys.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {root} from './verify-upstreams.mjs';
import {runtimeInfo,assertStopped,externalPath} from './runtime-lib.mjs';
const {runtime,config}=runtimeInfo();await assertStopped(config);
const acquisition=JSON.parse(fs.readFileSync(externalPath(process.argv[2])));assert.equal(acquisition.result,'PASS');
const accepted=acquisition.samples.flatMap(s=>s.sessions).find(v=>v.activity.target&&v.activity.resourceAcquisition?.source);assert(accepted);
const [,,component]=accepted.activity.resourceAcquisition.source.match(/^world-(.+)-(\d+)-bank-/)??[];assert(component);
const {tsImport}=await import(pathToFileURL(path.join(root,'engine/node_modules/tsx/dist/esm/api/index.mjs')));
const {WorldGraph}=await tsImport(pathToFileURL(path.join(root,'hallumina/playerbots/autonomous/WorldGraph.ts')).href,import.meta.url);
const graph=new WorldGraph(JSON.parse(fs.readFileSync(path.join(root,'hallumina/playerbots/autonomous/world-navigation-index.json'))));
const source=graph.index.spawns.find(s=>s.loaded&&s.name===accepted.activity.target.type&&graph.at(s)?.id===Number(component));assert(source);
const bank=graph.index.banks.find(b=>b.id===acquisition.completed.sessions[0].activity.selectedBank);assert(bank);
const ids=JSON.parse(fs.readFileSync(path.join(runtime,'resource-test-identities.json'))),id=ids[accepted.character-1];assert(id);fs.writeFileSync(path.join(runtime,'navigation-test-identity.json'),JSON.stringify(id),{mode:0o600});
const lock=path.join(runtime,'bank-return.lock');fs.writeFileSync(lock,JSON.stringify({pid:process.pid}),{flag:'wx',mode:0o600});
const output=runtime+'-bank-return-'+Date.now()+'.json',result={result:'RUNNING',source,sourceId:accepted.activity.resourceAcquisition.source,bank,steps:[]};let child;
const persist=()=>fs.writeFileSync(output,JSON.stringify(result)+'\n',{mode:0o600});persist();console.log(output);
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>child?.kill(signal));
try{
 for(const [name,destination]of [['bank',bank.anchor],['original-source',{x:source.x,z:source.z,level:source.level}]]){
  await assertStopped(config);const file=path.join(runtime,'playerbots/navigation-goals',id+'.json'),old=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):null;
  const goal={schemaVersion:1,revision:(old?.revision??-1)+1,destination,state:'active'};
  const write=spawnSync(process.execPath,[path.join(root,'scripts/navigation-goals.mjs'),'set',id,JSON.stringify(goal)],{cwd:root,env:process.env,encoding:'utf8'});assert.equal(write.status,0,write.stderr);
  const step={name,destination,log:output+'-'+name+'.log'};result.steps.push(step);const fd=fs.openSync(step.log,'wx',0o600);
  child=spawn(process.execPath,[path.join(root,'scripts/world-navigation-acceptance.mjs'),'journey'],{cwd:root,env:process.env,stdio:['ignore',fd,fd]});fs.closeSync(fd);step.supervisorPid=child.pid;persist();
  const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve);});assert.equal(code,0,'native_journey_failed:'+step.log);
  const lines=fs.readFileSync(step.log,'utf8').trim().split('\n'),last=JSON.parse(lines.at(-1));assert.equal(last.result,'PASS');step.resultFile=last.resultFile;step.evidence=JSON.parse(fs.readFileSync(last.resultFile));assert.deepEqual(step.evidence.completed.sessions[0].location,destination);persist();
 }
 result.result='PASS';
}catch(error){result.result='FAIL';result.error=error.stack;}
finally{persist();if(!child||child.exitCode!==null||child.signalCode!==null)fs.unlinkSync(lock);console.log(JSON.stringify({result:result.result,output}));}
if(result.result!=='PASS')process.exitCode=1;
