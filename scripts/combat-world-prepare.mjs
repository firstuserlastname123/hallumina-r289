// Reproducible NEW disposable authenticated combat world. Never resets an existing world.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {root} from './verify-upstreams.mjs';
import {externalPath,runtimeInfo,lock,assertStopped} from './runtime-lib.mjs';
import {openStore,native} from '../hallumina/playerbots/store.mjs';
const count=Number(process.argv[2]??1),target=process.argv[3]??'chicken';
assert([1,3,25].includes(count)&&['chicken','cow'].includes(target),'Usage: combat-world-prepare.mjs 1|3|25 chicken|cow');
const runtime=externalPath(process.env.HALLUMINA_RUNTIME_DIR);assert(!fs.existsSync(runtime),'Existing runtimes, accounts and saves are protected');
const evidence=runtime+'-setup-evidence';fs.mkdirSync(evidence,{mode:0o700});
function command(script,args=[]){
 const file=path.join(evidence,path.basename(script)+'-'+Date.now()+'.log'),fd=fs.openSync(file,'wx',0o600);let r;
 try{r=spawnSync(process.execPath,[path.join(root,script),...args],{cwd:root,env:process.env,stdio:['ignore',fd,fd],timeout:300000});}finally{fs.closeSync(fd);}
 assert(!r.error&&r.status===0,script+' failed; private evidence '+file);
}
command('scripts/runtime.mjs',['prepare']);
const configFile=path.join(runtime,'engine/data/config/world.json'),config=JSON.parse(fs.readFileSync(configFile));
const base=Number(process.env.HALLUMINA_COMBAT_PORT_BASE??18000);assert(Number.isInteger(base)&&base>=12000&&base<=30000);
config.web.port=base;config.web.managementPort=base+1;config.node.port=base+2;config.login.port=base+3;
fs.writeFileSync(configFile,JSON.stringify(config),{mode:0o600});
console.log('Building pinned content and initializing a new authenticated world');
command('scripts/runtime.mjs',['build']);command('scripts/accounts.mjs',['init','--offline-sql']);
fs.writeFileSync(path.join(runtime,'playerbot-acceptance-marker.json'),JSON.stringify({purpose:'fresh-playerbot-acceptance'}),{flag:'wx',mode:0o600});
if(count===25){
 command('scripts/playerbots.mjs',['create','--batch','combat-acceptance-fighters','--count','3','--archetype','combat','--seed','pr9-combat-fighters']);
 command('scripts/playerbots.mjs',['create','--batch','combat-acceptance-skillers','--count','22','--archetype','skiller','--seed','pr9-combat-skillers']);
}else command('scripts/playerbots.mjs',['create','--batch','combat-acceptance','--count',String(count),'--archetype','combat','--seed','pr9-combat-'+count]);
const info=runtimeInfo(),release=lock(runtime);let store;
try{
 await assertStopped(info.config);store=openStore(info,{write:true});
 const require=createRequire(path.join(root,'engine/package.json'));
 for(const label of ['observer','competitor']){
  const account={username:'h'+randomBytes(4).toString('hex'),password:randomBytes(12).toString('hex')};
  const [data]=native(store,'generate',[{username:account.username}]);
  store.db.prepare('INSERT INTO account(username,password) VALUES (?,?)').run(account.username,require('bcrypt-ts').hashSync(account.password,10));
  fs.writeFileSync(path.join(info.engine,'data/players/main',account.username+'.sav'),Buffer.from(data.save,'base64'),{flag:'wx',mode:0o600});
  fs.writeFileSync(path.join(runtime,'combat-'+label+'.json'),JSON.stringify(account),{flag:'wx',mode:0o600});
 }
}finally{store?.close();release();}
const settings={activationBatchSize:10,activationIntervalSeconds:3,maxConcurrentActivations:2,localDensityLimit:15,drainBatchSize:5,drainIntervalSeconds:.5,maxPendingDeactivations:10,retryCooldownSeconds:1};
fs.writeFileSync(path.join(info.engine,'data/config/playerbot-population.json'),JSON.stringify(settings),{mode:0o600});
const activities={enabled:true,combat:{enabled:true,maxActive:count===25?3:count,archetypes:['combat'],targets:[target],minimumFoodToFight:1,restockFood:2,bankAfterKills:1},discoveryBudgetPerTick:2};
if(count===25)for(const skill of ['woodcutting','fishing','mining'])activities[skill]={enabled:true,maxActive:3,archetypes:['skiller']};
fs.writeFileSync(path.join(info.engine,'data/config/playerbot-activities.json'),JSON.stringify(activities),{mode:0o600});
command('engine/node_modules/typescript/bin/tsc',['--noEmit','-p',info.engine]);
command('scripts/deploy-rs2b0t.mjs');command('scripts/verify-deployment.mjs');
console.log('Prepared private disposable world; all characters use native tutorial provisioning and existing starter supplies.');
