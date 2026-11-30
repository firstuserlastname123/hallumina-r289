// Fresh authenticated final-source mixed acceptance. Provision only a NEW runtime
// through the existing CLI; never attach to or modify earlier test populations.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { root, manifest } from './verify-upstreams.mjs';
import { externalPath, runtimeInfo } from './runtime-lib.mjs';

assert.equal(process.argv.length, 2, 'Usage: gathering-final-mixed-acceptance.mjs (NEW disposable runtime only)');
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert(!fs.existsSync(runtime),'A new disposable runtime is required');
const evidenceDir = runtime + '-final-mixed-evidence'; fs.mkdirSync(evidenceDir, { mode: 0o700 });
const evidence = { started: new Date().toISOString(), pins: manifest.upstreams, phases: [], result: 'RUNNING' };
const write = (name, value) => fs.writeFileSync(path.join(evidenceDir, name), JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
let info, server, db;
const started = performance.now();
function command(script, args = [], options = {}) {
    const file = path.join(evidenceDir, `${path.basename(script)}-${Date.now()}.log`), fd = fs.openSync(file, 'wx', 0o600);
    let result;
    try { result = spawnSync(process.execPath, [...(options.nodeArgs ?? []), path.join(root, script), ...args], { cwd: options.cwd ?? root, env: { ...process.env, ...options.env }, stdio: [options.input ? 'pipe' : 'ignore', fd, fd], input: options.input, timeout: options.timeout ?? 300_000 }); }
    finally { fs.closeSync(fd); }
    assert(!result.error && result.status === (options.expect ?? 0), `${script} failed (${result.error?.message ?? result.status}); see ${file}`);
    return fs.readFileSync(file, 'utf8');
}
const parse = value => JSON.parse(value.slice(value.indexOf('{')));
const persist = () => { evidence.durationMs = Math.round(performance.now() - started); write('result.json', evidence); };
async function phase(name, fn) {
    console.log(`Gathering acceptance: ${name}`); const at = performance.now();
    try { await fn(); evidence.phases.push({ name, result: 'PASS', durationMs: Math.round(performance.now() - at) }); }
    catch (error) { evidence.phases.push({ name, result: 'FAIL', error: error.message }); throw error; }
    finally { persist(); }
}
async function poll(label, fn, timeout = 40_000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        if (server) assert(server.child.exitCode === null && server.child.signalCode === null, `Server exited during ${label}; see ${server.file}`);
        const result = await fn(); if (result) return result;
        await delay(200);
    }
    throw new Error(`${label} timed out`);
}
async function control(command, id) {
    return new Promise((resolve, reject) => {
        const socket = net.createConnection(path.join(runtime, 'playerbot-control.sock')); let data = '';
        socket.setTimeout(5000, () => socket.destroy(new Error('Control timeout')));
        socket.on('error', reject); socket.on('connect', () => socket.write(JSON.stringify({ command, ...(typeof id === 'number' ? command === 'shutdown' ? { seconds: id } : { target: id } : id ? { id } : {}) }) + '\n'));
        socket.on('data', chunk => { data += chunk; }); socket.on('end', () => { try { resolve(JSON.parse(data)); } catch (error) { reject(error); } });
    });
}
async function start(pilot = true) {
    const file = path.join(evidenceDir, `server-${Date.now()}.log`), fd = fs.openSync(file, 'wx', 0o600);
    const child = spawn(process.execPath, [path.join(root, 'scripts/runtime.mjs'), 'start'], { cwd: root, env: { ...process.env, HALLUMINA_PLAYERBOT_PILOT: '0', HALLUMINA_PLAYERBOT_POPULATION: pilot ? '1' : '0' }, detached: true, stdio: ['ignore', fd, fd] }); fs.closeSync(fd);
    server = { child, file, closed: new Promise(resolve => child.once('close', resolve)) };
    await poll('world readiness', async () => {
        if (!fs.readFileSync(file, 'utf8').includes('World ready')) return false;
        try { return (await fetch(`http://127.0.0.1:${info.config.web.port}/rs2.cgi`)).ok; } catch { return false; }
    }, 90_000);
    if (pilot) await poll('login service ownership barrier', async () => fs.existsSync(path.join(runtime, 'playerbot-control.sock')) && (await control('status')).ready && (await control('status')).eligible > 0);
}
async function stop() {
    if (!server) return; const owned = server; owned.child.kill('SIGTERM'); let timer;
    try {
        await Promise.race([owned.closed, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Graceful shutdown timeout')), 90_000); })]);
        assert.equal(owned.child.exitCode, 0, `Unclean shutdown; see ${owned.file}`);
        const log = fs.readFileSync(owned.file, 'utf8'); assert(log.includes('Server shutdown complete'));
        assert(!/Invalid save file|Incorrect save checksum|Player script error|Uncaught exception|Unhandled Rejection/.test(log), `Runtime error; see ${owned.file}`);
    } catch (error) { try { process.kill(-owned.child.pid, 'SIGKILL'); } catch { /* exited */ } throw error; }
    finally { clearTimeout(timer); server = null; }
}
function inspect(username, name) { const value = parse(server ? command('hallumina/inspect-save.mjs',[username],{cwd:info.engine,nodeArgs:['--import','tsx']}) : command('scripts/persistence.mjs', ['inspect', username])); write(name, value); return value; }
function ownership(username) { return db.prepare('SELECT logged_in FROM account_login JOIN account ON account.id=account_login.account_id WHERE username=? AND profile=?').get(username, 'main')?.logged_in ?? 0; }


const kinds=['woodcutting','fishing','mining'],stat={woodcutting:8,fishing:10,mining:14};
const products={woodcutting:{logs:250,oak_logs:375,willow_logs:675},fishing:{raw_shrimp:100,raw_anchovies:400},mining:{clay:50,copper_ore:175,tin_ore:175,iron_ore:350,uncut_sapphire:0,uncut_emerald:0,uncut_ruby:0,uncut_diamond:0}};
let bots=[],before={},assigned=[],at,lastSample=-1;
evidence.samples=[];evidence.sourceRevision='9062545fd6ca5dd87b93ddd8589323a2b702b835';
const itemCount=(save,inv,name)=>save.inventories[inv].filter(i=>i?.name===name).reduce((n,i)=>n+i.count,0);
const getSkillers=s=>s.sessions.filter(s=>s.activity);
try{
 await phase('new disposable native population on exact source 9062545',async()=>{
  const revision=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'});assert.equal(revision.status,0);evidence.checkedOutCommit=revision.stdout.trim();
  // Documentation/evidence descendants are allowed only with identical runtime
  // implementation bytes. The recorded campaign itself checked out 9062545.
  assert.equal(spawnSync('git',['diff','--exit-code','9062545','--','hallumina','engine','content','rs2b0t','scripts/runtime.mjs','scripts/runtime-lib.mjs'],{cwd:root}).status,0);
  command('scripts/runtime.mjs',['prepare']);
  const file=path.join(runtime,'engine/data/config/world.json'),config=JSON.parse(fs.readFileSync(file));
  config.web.port=18888;config.web.managementPort=18898;config.node.port=53594;config.login.port=53500;
  fs.writeFileSync(file,JSON.stringify(config),{mode:0o600});
  command('scripts/runtime.mjs',['build']);command('scripts/accounts.mjs',['init','--offline-sql']);info=runtimeInfo();
  fs.writeFileSync(path.join(runtime,'playerbot-acceptance-marker.json'),JSON.stringify({purpose:'fresh-playerbot-acceptance'}),{flag:'wx',mode:0o600});
  command('scripts/playerbots.mjs',['create','--batch','pr8-final-9062545','--count','25','--seed','pr8-final-9062545-eligible']);
  const registry=new DatabaseSync(path.join(runtime,'playerbots/registry.sqlite'),{readOnly:true});bots=registry.prepare('SELECT id,username,save_ref,enabled FROM playerbot ORDER BY id').all();registry.close();assert.equal(bots.length,25);assert(bots.every(b=>b.enabled));
  const settings={activationBatchSize:10,activationIntervalSeconds:3,maxConcurrentActivations:2,localDensityLimit:15,drainBatchSize:5,drainIntervalSeconds:.5,maxPendingDeactivations:10,retryCooldownSeconds:1};
  fs.writeFileSync(path.join(info.engine,'data/config/playerbot-population.json'),JSON.stringify(settings),{mode:0o600});
  fs.writeFileSync(path.join(info.engine,'data/config/playerbot-activities.json'),JSON.stringify({enabled:true,woodcutting:{enabled:true,maxActive:3},fishing:{enabled:true,maxActive:3},mining:{enabled:true,maxActive:3},discoveryBudgetPerTick:2}),{mode:0o600});
  for(const bot of bots){before[bot.id]=inspect(bot.username,'before-'+bot.id+'.json');assert.equal(before[bot.id].location.level,0);}
  db=new DatabaseSync(path.join(info.engine,'db.sqlite'),{readOnly:true});assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n,0);
 });
 await phase('exact mixed 25, fresh XP for nine skillers and native banking/return',async()=>{
  await start();assert((await control('target',25)).ok);
  evidence.admitted=await poll('25 native admissions',async()=>{const s=await control('status');return s.active===25&&!s.pendingActivation?s:false;},180000);
  assigned=evidence.admitted.sessions.map(s=>({id:s.id,activity:s.activity?.activity??'wander'}));evidence.assigned=assigned;
  at=Date.now();evidence.fullPopulationStartTick=evidence.admitted.tick;
  evidence.final=await poll('120 seconds full population, nine fresh XP gains and all three bank/return circuits',async()=>{
   const s=await control('status');assert.equal(s.active,25);assert.equal(s.sessions.length,25);assert.equal(s.unresolvedSessions,0);assert.equal(s.sessions.filter(s=>!s.activity).length,16);
   for(const skill of kinds)assert.equal(getSkillers(s).filter(s=>s.activity.activity===skill).length,3);
   assert.equal(s.metrics.failedSaves,0);assert.equal(s.metrics.controllerErrors,0);
   for(const a of assigned){const session=s.sessions.find(s=>s.id===a.id);assert.equal(session.activity?.activity??'wander',a.activity);assert.equal(ownership(bots.find(b=>b.id===a.id).username),info.config.node.id);if(session.activity)assert.equal(session.activity.metrics.nativeScriptErrors,0);}
   if(s.tick-lastSample>=20){lastSample=s.tick;evidence.samples.push({tick:s.tick,elapsedMs:Date.now()-at,activities:getSkillers(s).map(s=>({id:s.id,location:s.location,...s.activity})),performance:s.performance});persist();}
   const fresh=getSkillers(s).every(s=>s.activity.metrics.xpTenthsEarned>0&&s.activity.xpTenths>before[s.id].xpTenths[stat[s.activity.activity]]);
   const loops=kinds.every(skill=>getSkillers(s).some(s=>s.activity.activity===skill&&s.activity.metrics.completedBankTrips>0&&(skill==='woodcutting'?s.activity.metrics.logsCollected:Object.values(s.activity.metrics.itemsCollected).reduce((a,b)=>a+b,0))>10));
   return Date.now()-at>=120000&&fresh&&loops?s:false;
  },750000);
  evidence.fullPopulationHoldMs=Date.now()-at;evidence.fullPopulationEndTick=evidence.final.tick;
  assert((await control('target',0)).ok);
  evidence.drain=await poll('25 acknowledged native save/logouts',async()=>{const s=await control('status');return !s.sessions.length&&!s.performance.nativeSaveQueue?s:false;},90000);
  assert.equal(evidence.drain.metrics.completedLogouts,25);assert.equal(evidence.drain.metrics.failedSaves,0);assert.equal(evidence.drain.unresolvedSessions,0);assert.equal(evidence.drain.metrics.controllerErrors,0);await stop();
  evidence.actors=[];
  for(const a of assigned){const bot=bots.find(b=>b.id===a.id),after=inspect(bot.username,'after-'+a.id+'.json'),initial=before[a.id];assert.deepEqual(after.inventories.worn,initial.inventories.worn);
   if(a.activity==='wander')continue;
   const skill=a.activity,live=evidence.final.sessions.find(s=>s.id===a.id).activity;
   const gains=Object.fromEntries(Object.keys(products[skill]).map(name=>[name,itemCount(after,'inv',name)+itemCount(after,'bank',name)-itemCount(initial,'inv',name)-itemCount(initial,'bank',name)]));
   const xpGain=after.xpTenths[stat[skill]]-initial.xpTenths[stat[skill]];assert(xpGain>0);assert.equal(xpGain,Object.entries(gains).reduce((sum,[name,count])=>sum+count*products[skill][name],0),'Native resource/XP conservation');
   const banked=Object.fromEntries(Object.keys(products[skill]).map(name=>[name,itemCount(after,'bank',name)-itemCount(initial,'bank',name)]));
   const signature=save=>Object.fromEntries(['inv','bank'].map(inv=>[inv,save.inventories[inv].filter(i=>i&&!Object.hasOwn(products[skill],i.name))]));assert.deepEqual(signature(after),signature(initial));
   evidence.actors.push({activity:skill,xpTenthsBefore:initial.xpTenths[stat[skill]],xpTenthsAfter:after.xpTenths[stat[skill]],resourcesGained:gains,resourcesBanked:banked,protectedInventoryAndBank:true,worn:true,...live});
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n,0);
  evidence.audit=parse(command('scripts/playerbots.mjs',['audit']));assert(evidence.audit.ok);
 });
 evidence.result='PASS';console.log('PASS: source 9062545, exact mixed 25, new native XP for all nine, native banking/return, >=120 seconds full population and 25 acknowledged saves');
}catch(error){evidence.result='FAIL';evidence.error=error.message;throw error;}
finally{await stop().catch(error=>{evidence.shutdownError=error.message;evidence.result='FAIL';process.exitCode=1;});db?.close();persist();}
