// Autonomous skilling acceptance in a fresh authenticated runtime. Never attaches to or resets an existing world.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { root, manifest } from './verify-upstreams.mjs';
import { externalPath, runtimeInfo, lock, assertStopped } from './runtime-lib.mjs';

assert.equal(process.argv.length, 2, 'Usage: fishing-mining-acceptance.mjs (NEW external runtime only)');
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert(!fs.existsSync(runtime), 'Acceptance requires a NEW runtime; existing worlds are protected.');
const evidenceDir = runtime + '-evidence'; fs.mkdirSync(evidenceDir, { mode: 0o700 });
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

let bots=[];
const kinds=['woodcutting','fishing','mining'];
const skillIndex={woodcutting:8,fishing:10,mining:14};
const products={woodcutting:['logs','oak_logs','willow_logs'],fishing:['raw_shrimp','raw_anchovies'],mining:['copper_ore','tin_ore','clay','iron_ore','uncut_sapphire','uncut_emerald','uncut_ruby','uncut_diamond']};
const activityFile=()=>path.join(info.engine,'data/config/playerbot-activities.json');
const getSkillers=s=>s.sessions.filter(s=>s.activity);
const initialMtime=new Map();
const savedBefore=new Map();
try {
 await phase('fresh disposable runtime, unchanged pins, native starter tools',async()=>{
  command('scripts/runtime.mjs',['prepare']);
  // Separate disposable ports permit independent baseline regression campaigns.
  const file=path.join(runtime,'engine/data/config/world.json'),config=JSON.parse(fs.readFileSync(file));
  config.web.port=18888;config.web.managementPort=18898;config.node.port=53594;config.login.port=53500;
  fs.writeFileSync(file,JSON.stringify(config),{mode:0o600});
  command('scripts/runtime.mjs',['build']);command('scripts/accounts.mjs',['init','--offline-sql']);info=runtimeInfo();
  fs.writeFileSync(path.join(runtime,'playerbot-acceptance-marker.json'),JSON.stringify({purpose:'fresh-playerbot-acceptance'}),{flag:'wx',mode:0o600});
  command('scripts/playerbots.mjs',['create','--batch','gathering-acceptance','--count','25','--seed','pr8-gathering']);
  const registry=new DatabaseSync(path.join(runtime,'playerbots/registry.sqlite'),{readOnly:true});bots=registry.prepare('SELECT id,username,account_id,save_ref FROM playerbot ORDER BY id').all();registry.close();
  const settings={activationBatchSize:10,activationIntervalSeconds:3,maxConcurrentActivations:2,localDensityLimit:15,drainBatchSize:5,drainIntervalSeconds:.5,maxPendingDeactivations:10,retryCooldownSeconds:1};
  fs.writeFileSync(path.join(info.engine,'data/config/playerbot-population.json'),JSON.stringify(settings),{mode:0o600});
  command('engine/node_modules/typescript/bin/tsc',['--noEmit','-p',info.engine]);
  db=new DatabaseSync(path.join(info.engine,'db.sqlite'),{readOnly:true});db.exec('PRAGMA busy_timeout=5000');
 });
 await phase('all activities disabled by default',async()=>{
  await start();await control('activate',bots[0].id);
  const status=await poll('disabled skill admission',async()=>{const s=await control('status');return s.active===1?s:false;});assert(!status.sessions[0].activity);
  await control('target',0);const disabledDrain=await poll('disabled run saved',async()=>{const s=await control('status');return !s.sessions.length?s:false;});assert.equal(disabledDrain.metrics.completedLogouts,1);evidence.disabledAcknowledgedLogouts=disabledDrain.metrics.completedLogouts;await stop();
 });
 await phase('25 authenticated characters, three per skill, sixteen wanderers',async()=>{
  fs.writeFileSync(activityFile(),JSON.stringify({enabled:true,woodcutting:{enabled:true,maxActive:3},fishing:{enabled:true,maxActive:3},mining:{enabled:true,maxActive:3},discoveryBudgetPerTick:2}),{mode:0o600});
  for(const bot of bots){initialMtime.set(bot.id,fs.statSync(path.join(info.engine,bot.save_ref)).mtimeMs);savedBefore.set(bot.id,inspect(bot.username,`before-${bot.id}.json`));}
  await start();assert((await control('target',25)).ok);
  const admitted=await poll('mixed population admission',async()=>{const s=await control('status');return s.active===25&&!s.pendingActivation?s:false;},180000);
  for(const skill of kinds)assert.equal(getSkillers(admitted).filter(s=>s.activity.activity===skill).length,3,skill+' assignment');
  assert.equal(admitted.sessions.filter(s=>!s.activity).length,16);
  evidence.assigned=admitted.sessions.map(s=>({id:s.id,activity:s.activity?.activity??'wander'}));
  const assigned=new Map(admitted.sessions.map(s=>[s.id,s.activity?.activity??'wander']));
  const at=Date.now();let lastSample=-1;
  evidence.samples=[];
  const status=await poll('native collection, full inventories, banking and return',async()=>{
   const s=await control('status');assert.equal(s.active,25);assert.equal(s.metrics.controllerErrors,0);assert.equal(s.metrics.failedSaves,0);
   for(const session of s.sessions)assert.equal(session.activity?.activity??'wander',assigned.get(session.id),'activity switched during session');
   for(const session of getSkillers(s))assert.equal(session.activity.metrics.nativeScriptErrors,0);
   if(s.tick-lastSample>=20){lastSample=s.tick;evidence.samples.push({tick:s.tick,elapsedMs:Date.now()-at,activities:getSkillers(s).map(s=>({id:s.id,location:s.location,...s.activity})),performance:s.performance});persist();}
   const allProgress=getSkillers(s).every(s=>s.activity.metrics.xpTenthsEarned>0);
   const loops=kinds.every(skill=>getSkillers(s).filter(s=>s.activity.activity===skill).some(s=>s.activity.metrics.completedBankTrips>=1 ));
   return allProgress&&loops?s:false;
  },900000);
  evidence.mixed=status;
  // Keep the measured 25-player phase distinct from the skilling soak. Retire
  // all sixteen wanderers through the ordinary acknowledged lifecycle.
  for(const session of status.sessions.filter(s=>!s.activity))assert((await control('deactivate',session.id)).ok);
  await poll('sixteen wanderers saved before skilling endurance',async()=>{const s=await control('status');return s.active===9&&s.sessions.length===9&&!s.unresolvedSessions?s:false;},90000);
  await poll('all three resource circuits return and collect again',async()=>{const s=await control('status');return kinds.every(skill=>getSkillers(s).filter(s=>s.activity.activity===skill).some(s=>s.activity.metrics.completedBankTrips>0&&(skill==='woodcutting'?s.activity.metrics.logsCollected:Object.values(s.activity.metrics.itemsCollected).reduce((a,b)=>a+b,0))>10))?s:false;},600000);
  // Observe the ordinary native autosave interval without changing the world clock.
  await poll('unaccelerated 15-minute native autosave',async()=>{
   const s=await control('status');assert.equal(s.metrics.failedSaves,0);assert.equal(s.active,9);assert.equal(s.unresolvedSessions,0);
   if(s.tick-lastSample>=20){lastSample=s.tick;evidence.samples.push({tick:s.tick,elapsedMs:Date.now()-at,activities:getSkillers(s).map(s=>({id:s.id,location:s.location,...s.activity})),performance:s.performance});persist();}
   if(s.tick<1520)return false;
   for(const session of getSkillers(s)){
    const bot=bots.find(b=>b.id===session.id);if(fs.statSync(path.join(info.engine,bot.save_ref)).mtimeMs<=initialMtime.get(bot.id))return false;
    assert.equal(ownership(bot.username),info.config.node.id);
   }
   evidence.atAutosave=s;
   evidence.autosaved=Object.fromEntries(getSkillers(s).map(s=>{const bot=bots.find(b=>b.id===s.id);return [s.id,inspect(bot.username,`autosave-${s.id}.json`)];}));return true;
  },1000000);
  assert((await control('target',0)).ok);
  const drained=await poll('all 25 acknowledged logout saves',async()=>{const s=await control('status');return !s.sessions.length&&!s.performance.nativeSaveQueue?s:false;},90000);
  // Runtime counters belong to this world process. The earlier default-off
  // character was separately acknowledged before that process shut down.
  assert.equal(evidence.disabledAcknowledgedLogouts,1);assert.equal(drained.metrics.completedLogouts,25);assert.equal(drained.unresolvedSessions,0);evidence.drain=drained;
  await stop();
  evidence.saved=Object.fromEntries(evidence.assigned.filter(a=>a.activity!=='wander').map(a=>{const bot=bots.find(b=>b.id===a.id);const save=inspect(bot.username,`saved-${a.id}.json`);assert(save.xpTenths[skillIndex[a.activity]]>savedBefore.get(a.id).xpTenths[skillIndex[a.activity]]);assert.deepEqual(save.inventories.worn,savedBefore.get(a.id).inventories.worn);const unrelated=s=>s.inventories.inv.filter(item=>item&&!products[a.activity].includes(item.name));assert.deepEqual(unrelated(save),unrelated(savedBefore.get(a.id)));return [a.id,save];}));
  assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n,0);
 });
 await phase('restart reloads saved XP, inventory, bank, equipment, position and variables',async()=>{
  evidence.restarted={sessions:[]};
  for(const skill of kinds){
   const candidates=evidence.atAutosave.sessions.filter(s=>s.activity?.activity===skill && !['UNSUPPORTED_LOCATION','MISSING_TOOL','NATIVE_THREAT','REFUGE_UNREACHABLE'].includes(s.activity.reason));
   assert(candidates.length,'No legitimately recoverable '+skill+' character');
   const chosen=candidates.sort((a,b)=>b.activity.metrics.completedBankTrips-a.activity.metrics.completedBankTrips)[0];
   fs.writeFileSync(activityFile(),JSON.stringify({enabled:true,[skill]:{enabled:true,maxActive:1}}),{mode:0o600});
   await start();assert((await control('activate',chosen.id)).ok);
   const s=await poll('restart '+skill+' admission',async()=>{const s=await control('status');return s.active===1?s:false;});
   const session=s.sessions[0],saved=evidence.saved[chosen.id];assert.equal(session.id,chosen.id);assert.equal(session.activity.activity,skill);assert(session.activity.xpTenths>=saved.xpTenths[skillIndex[skill]]);
   // Native loading itself asserts byte-for-byte serialization equality for the
   // complete save payload before assigning a controller or moving the Player.
   const progressed=await poll('restarted '+skill+' resumes native progression',async()=>{const s=await control('status');return s.sessions[0]?.activity?.metrics.xpTenthsEarned>0?s:false;},600000);
   evidence.restarted.sessions.push(progressed.sessions[0]);await control('target',0);await poll('restart saves acknowledged',async()=>!(await control('status')).sessions.length,90000);await stop();
  }
  evidence.audit=parse(command('scripts/playerbots.mjs',['audit']));assert(evidence.audit.ok);
 });
 evidence.result='PASS';console.log('PASS: mixed native gathering, banking, autosave, restart and acknowledged logout');
} catch(error){evidence.result='FAIL';evidence.error=error.message;throw error;}
finally{await stop().catch(error=>{evidence.shutdownError=error.message;evidence.result='FAIL';process.exitCode=1;});db?.close();persist();}
