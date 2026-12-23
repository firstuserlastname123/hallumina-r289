import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {runtimeInfo,assertStopped,lock} from './runtime-lib.mjs';
import {root} from './verify-upstreams.mjs';
const cases=['death','death-event','death-event-held','death-event-live','death-event-dwarf-live','death-event-unverified','death-event-limit-held','death-event-bank-after-handoff','death-event-mutation','death-restored-hold','death-pause','death-limit','death-unsafe','death-stale-proof','death-restart','death-timeout','death-no-receipt','death-bank-mutation','death-item-mutation','death-xp-mutation','death-location','event-genie','event-dwarf','event-genie-full','event-genie-restored-resolution','event-dwarf-full','event-plant-native-wait','event-genie-native-penalty','event-genie-in-navigation','event-dwarf-in-navigation','event-genie-unverified','event-dwarf-unverified','event-interrupted','bank','bank-stack-full','bank-protected-full','bank-missing-tool','bank-interrupted','bank-unreachable','bank-mutation','resource','resource-alternate'];
cases.push(...['shade','zombie','dryad','troll','golem','watchman'].flatMap(kind=>['death-hostile-'+kind,'death-hostile-'+kind+'-unverified']),'death-hostile-shade-wrong-source','death-hostile-shade-incomplete','death-hostile-shade-foreign-owner');
cases.push('death-two-native','resource-banked-route','clock-native-windows','event-genie-unverified-outcome','event-dwarf-unverified-outcome','event-genie-unverified-source','event-genie-unverified-empty','event-genie-overlap','event-genie-aborted-reward','event-hostile-unverified-escape','death-interrupted','death-event-repeat-waiting','death-hostile-shade-delayed','bank-stored-tool','resource-expired-cooldown','resource-regeneration');
cases.push('death-box-carried','bank-single-booth-interrupted','bank-concurrent','navigation-stalled-leg','resource-site-rescan');
for(const scenario of cases)test('native endurance recovery: '+scenario,{timeout:scenario==='clock-native-windows'?130000:90000},async()=>{
 const info=runtimeInfo(),release=lock(info.runtime);
 try{
  await assertStopped(info.config);
  const env={...process.env,HALLUMINA_PLAYERBOT_POPULATION:'1'};delete env.NODE_TEST_CONTEXT;
  const run=spawnSync(process.execPath,['--import','tsx',path.join(root,'scripts/fixtures/endurance-recovery.mjs'),scenario],{cwd:info.engine,env,encoding:'utf8',timeout:scenario==='clock-native-windows'?120000:80000,maxBuffer:8*1024*1024});
  assert.equal(run.status,0,run.stderr+run.stdout.slice(-8000));
  const line=run.stdout.split('\n').find(l=>l.startsWith('HALLUMINA_ENDURANCE='));assert(line,'native evidence missing');
  const result=JSON.parse(line.slice('HALLUMINA_ENDURANCE='.length));
  if(process.env.HALLUMINA_EVIDENCE_DIR){fs.mkdirSync(process.env.HALLUMINA_EVIDENCE_DIR,{recursive:true,mode:0o700});fs.writeFileSync(path.join(process.env.HALLUMINA_EVIDENCE_DIR,scenario+'.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});}
  console.log(JSON.stringify({scenario,result:result.result}));
 }finally{release();}
});
