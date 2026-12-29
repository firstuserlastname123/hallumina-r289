// Synthetic reporter inputs only; this is not native campaign evidence.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import test from 'node:test';
test('anonymous export separates sampled dips, full native coverage and whole-run ticks',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'endurance-export-unit-'));
 try{
  const status=n=>({tick:n,active:1,metrics:{controllerErrors:0},sessions:[],productivity:{progressWithinWindow:0},endurance:{categories:{intervention:0}},performance:{tick:{count:n,mean:(n+1)/2},tickWindow:{first:0,count:n,values:Array.from({length:n},(_,i)=>i+1)},memory:{rss:1024},overruns:0}});
  const row={character:1,sha256:'synthetic',exactNativeRoundTrip:true,xpTenths:Array(21).fill(0),inventories:{bank:[]}};
  const e={result:'PASS',count:1,requestedHoldSeconds:4,observedHoldSeconds:4,serverExit:0,holdStarted:'2026-01-01T00:00:00.000Z',started:'2026-01-01T00:00:00.000Z',initial:status(1),final:status(3),drain:{...status(4),metrics:{failedSaves:0}},before:[row],after:[row],samples:[{...status(2),at:'2026-01-01T00:00:02.000Z'}],observations:{nativeCoverage:{target:1,minimumActive:0,startedAt:0,lastAt:4000},minimumSampledActive:0,peakSampledRss:2048}};
  e.samples[0].recoveryOutcomes={siteSelections:2,sameActivityRecoveries:1,confirmedCrossActivityRecoveries:0};e.samples[0].geography={'assigned-training-site':1};
  const file=path.join(dir,'synthetic.json');fs.writeFileSync(file,JSON.stringify(e));
  const run=()=>spawnSync(process.execPath,['scripts/summarize-endurance-evidence.mjs',file],{encoding:'utf8'});
  const r=run();assert.equal(r.status,0,r.stderr);const out=JSON.parse(r.stdout).campaigns[0];
  assert.equal(out.populationCoverage.uninterruptedAtNativeTickResolution,false);assert.equal(out.performance.wholeCampaignTicks.count,4);assert.equal(out.performance.observationTicksAfterFirstFullPopulation.count,2);assert.equal(out.hourly.length,1);assert.deepEqual(out.hourly[0].recoveryOutcomes,e.samples[0].recoveryOutcomes);assert.deepEqual(out.hourly[0].geography,e.samples[0].geography);
  e.after=[];fs.writeFileSync(file,JSON.stringify(e));assert.notEqual(run().status,0,'an incomplete save audit cannot be published as a campaign pass');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('failure mode preserves FAIL, rejects PASS and distinguishes conflicting, partial and complete tick coverage',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'failed-observation-'));
 try{
  const file=path.join(dir,'campaign.json');
  const status=(first,values)=>({performance:{tickWindow:{first,values,count:first+values.length},tick:{count:first+values.length}}});
  const e={result:'FAIL',error:'Error native_tick_budget_overrun\nprivate-secret',count:1,initial:status(0,[30]),
   samples:[status(1,[40,640])],final:status(2,[640]),drain:status(3,[53]),after:[{exactNativeRoundTrip:true,secret:'private-save'}],
   observations:{recoveryDiagnostics:{characters:[{character:1,username:'private-name',entries:[],firstHold:{
    tick:999,kind:'maze',reason:'NATIVE_EVENT_RETRY_LIMIT',account:'private-id',script:{source:'maze.rs2',locals:'private-args'},
    maze:{pending:'2911:4576:0:0',password:'private-key'}},eventTypes:{maze:{encounters:1,verifiedCompletions:1}}}]}}};
  function run(flags=['--failed']){
   const bytes=JSON.stringify(e);fs.writeFileSync(file,bytes);
   const r=spawnSync(process.execPath,['scripts/summarize-endurance-evidence.mjs',...flags,file],{encoding:'utf8'});
   assert.equal(fs.readFileSync(file,'utf8'),bytes);assert(!r.stdout.includes('private-'));
   return r;
  }
  assert.notEqual(run([]).status,0);
  const result=JSON.parse(run().stdout);assert.equal(result.result,'FAIL');assert.equal(result.accepted,false);
  assert.equal(result.measurements.complete,true);assert.equal(result.exactNativeSaves,1);
  assert.deepEqual(result.measurements.longest[0],{index:2,ms:640});
  assert.equal(result.measurements.observedFullPopulationInterval.count,2);
  const [actor]=result.recoveryDiagnostics.characters;
  assert.equal(actor.firstHold.maze.pending,'2911:4576:0:0');assert.equal(actor.eventTypes.maze.outcomes,null);
  e.final=status(2,[641]);const conflict=JSON.parse(run().stdout);
  assert.equal(conflict.measurements.complete,false);assert.equal(conflict.measurements.conflicts,1);
  delete e.final;delete e.drain;delete e.after;
  const partial=JSON.parse(run().stdout);assert.equal(partial.measurements.complete,false);
  assert.equal(partial.exactNativeSaves,null);assert.equal(partial.measurements.observed.count,3);
  e.result='PASS';assert.notEqual(run().status,0);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
