import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {runtimeInfo,assertStopped,lock} from './runtime-lib.mjs';
import {root} from './verify-upstreams.mjs';
const cases=[
 ['sites','regional-activities',{},300000],
 ['dependencies','regional-dependencies',{},120000],
 ...[
  ['varrock-west-mine','silver_ore',80],['al-kharid-mine','coal',80],
  ['al-kharid-mine','mithril_ore',80],['al-kharid-mine','adamantite_ore',80],
  ['lumbridge-fly',undefined,20],['draynor-bait',undefined,5],
  ['lumbridge-goblins',undefined,10],['varrock-melee-guards',undefined,35]
 ].map(([site,product,level])=>[site+'-'+(product??level),'regional-activities',{HALLUMINA_FIXTURE_SITE:site,HALLUMINA_FIXTURE_LEVEL:String(level),...(product?{HALLUMINA_FIXTURE_PRODUCT:product}:{})},120000])
];
for(const [name,fixture,extra,timeout] of cases)test('native regional activity '+name,{timeout:timeout+10000},async()=>{
 const info=runtimeInfo(),release=lock(info.runtime);
 try{
  await assertStopped(info.config);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(info.runtime,'playerbot-disposable.json'))),{schemaVersion:1});
  const saves=path.join(info.engine,'data/players');
  const hashes=()=>{const rows=[];function visit(dir){if(!fs.existsSync(dir))return;for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,entry.name);if(entry.isDirectory())visit(f);else rows.push([path.relative(saves,f),createHash('sha256').update(fs.readFileSync(f)).digest('hex')]);}}visit(saves);return rows.sort();};
  const before=hashes(),env={...process.env,...extra,HALLUMINA_PLAYERBOT_POPULATION:'1'};delete env.NODE_TEST_CONTEXT;
  const run=spawnSync(process.execPath,['--import','tsx',path.join(root,'scripts/fixtures',fixture+'.mjs')],{cwd:info.engine,env,encoding:'utf8',timeout,maxBuffer:8*1024*1024});
  const failedSites=run.stdout.split('\n').filter(l=>l.startsWith('SITE=')).map(l=>JSON.parse(l.slice(5))).filter(r=>!r.observation||!r.productive||!r.outward||!r.returned||r.bankResult!=='complete').map(r=>({site:r.site,observation:r.observation,productive:r.productive,outward:r.outward,returned:r.returned,bankResult:r.bankResult,snapshot:r.snapshot,events:r.events.slice(-10)}));
  assert.equal(run.status,0,run.stderr+JSON.stringify({failedSites,error:run.error?.message,signal:run.signal})+(failedSites.length?'':run.stdout.slice(-3000)));assert.deepEqual(hashes(),before,'registered_native_saves_changed');
  const marker=fixture==='regional-dependencies'?'HALLUMINA_REGIONAL_DEPENDENCIES=':'HALLUMINA_REGIONAL_ACTIVITIES=',line=run.stdout.split('\n').find(l=>l.startsWith(marker));assert(line,'native_result_missing');
  const result=JSON.parse(line.slice(marker.length));
  if(process.env.HALLUMINA_EVIDENCE_DIR){const dir=process.env.HALLUMINA_EVIDENCE_DIR;assert(path.isAbsolute(dir));fs.mkdirSync(dir,{recursive:true,mode:0o700});fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify({result:'PASS',syntheticInitialPrerequisites:true,registeredSavesUnchanged:true,evidence:result},null,2)+'\n',{flag:'wx',mode:0o600});}
  console.log(JSON.stringify({fixture:name,result:'PASS',registeredSavesUnchanged:true}));
 }finally{release();}
});
