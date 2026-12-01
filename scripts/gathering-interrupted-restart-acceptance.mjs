// Complete only the deferred restart checks after a retained native-event failure.
// The original complete suite remains FAIL; this never changes its assertions or saves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { root, manifest } from './verify-upstreams.mjs';
import { externalPath, runtimeInfo, lock, assertStopped } from './runtime-lib.mjs';

assert.equal(process.argv.length, 2, 'Usage: gathering-interrupted-restart-acceptance.mjs (retained marked native-box-interrupted runtime only)');
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const evidenceDir = runtime + '-regression-continuation-'+Date.now(); fs.mkdirSync(evidenceDir, { mode: 0o700 });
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

const previousDir=runtime+'-evidence',previous=JSON.parse(fs.readFileSync(path.join(previousDir,'result.json')));
assert.equal(previous.result,'FAIL');assert.match(previous.error,/macro_cube/);assert.equal(previous.mixed.active,25);assert.equal(previous.atAutosave.active,9);assert(previous.atAutosave.tick>=1520);
evidence.originalSuite={result:previous.result,error:previous.error};evidence.scope='Separate deferred profession restart checks. Does not convert the original full-suite native-event failure to PASS.';
const kinds=['woodcutting','fishing','mining'],stat={woodcutting:8,fishing:10,mining:14};
const products={woodcutting:['logs','oak_logs','willow_logs'],fishing:['raw_shrimp','raw_anchovies'],mining:['copper_ore','tin_ore','clay','iron_ore','uncut_sapphire','uncut_emerald','uncut_ruby','uncut_diamond']};
info=runtimeInfo();const release=lock(runtime);try{await assertStopped(info.config);}finally{release();}
const registry=new DatabaseSync(path.join(runtime,'playerbots/registry.sqlite'),{readOnly:true});const bots=registry.prepare('SELECT id,username,save_ref FROM playerbot ORDER BY id').all();registry.close();
db=new DatabaseSync(path.join(info.engine,'db.sqlite'),{readOnly:true});assert.equal(db.prepare('SELECT count(*) n FROM account_login WHERE logged_in<>0').get().n,0);
const file=path.join(info.engine,'data/config/playerbot-activities.json'),policy=fs.readFileSync(file),saved=new Map();
try{
 await phase('separate world epochs each have their exact native acknowledgements',async()=>{
  const epochs=fs.readdirSync(previousDir).filter(f=>/^server-\d+\.log$/.test(f)).map(file=>{
   const events=fs.readFileSync(path.join(previousDir,file),'utf8').split('\n').flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}});
   const acknowledgements=events.filter(e=>e.event==='logout_acknowledged');assert.equal(new Set(acknowledgements.map(e=>e.id)).size,acknowledgements.length);
   return acknowledgements.length;
  }).sort((a,b)=>a-b);assert.deepEqual(epochs,[1,25]);evidence.worldEpochAcknowledgements=epochs;
  for(const kind of kinds){const s=previous.atAutosave.sessions.filter(v=>v.activity?.activity===kind);assert.equal(s.length,3);assert(s.every(v=>v.activity.metrics.xpTenthsEarned>0));assert(s.some(v=>v.activity.metrics.completedBankTrips>0&&(kind==='woodcutting'?v.activity.metrics.logsCollected:Object.values(v.activity.metrics.itemsCollected).reduce((a,b)=>a+b,0))>10));}
 });
 await phase('inspect nine retained native saves and preserve the original item-difference failure',async()=>{
  evidence.saved=[];
  for(const entry of previous.assigned.filter(v=>v.activity!=='wander')){
   const bot=bots.find(v=>v.id===entry.id),before=JSON.parse(fs.readFileSync(path.join(previousDir,'before-'+bot.id+'.json'))),after=inspect(bot.username,'retained-'+entry.activity+'-'+(evidence.saved.length+1)+'.json');
   assert(after.xpTenths[stat[entry.activity]]>before.xpTenths[stat[entry.activity]]);assert.deepEqual(after.inventories.worn,before.inventories.worn);
   const protectedInventory=s=>s.inventories.inv.filter(i=>i&&!products[entry.activity].includes(i.name));const exactProtectedInventory=JSON.stringify(protectedInventory(after))===JSON.stringify(protectedInventory(before));saved.set(bot.id,after);
   evidence.saved.push({character:bots.indexOf(bot)+1,activity:entry.activity,before,after,exactProtectedInventory,equipment:true,nativeChecksum:true});
  }
 });
 await phase('each profession reloads the same save and gains further native XP',async()=>{
  evidence.restarted=[];
  for(const kind of kinds){
   const candidates=previous.atAutosave.sessions.filter(s=>s.activity?.activity===kind&&!['UNSUPPORTED_LOCATION','MISSING_TOOL','NATIVE_THREAT','REFUGE_UNREACHABLE','INVENTORY_CHANGED','BANK_UNREACHABLE'].includes(s.activity.reason)&&evidence.saved.find(v=>v.character===bots.findIndex(b=>b.id===s.id)+1)?.exactProtectedInventory);assert(candidates.length,'No eligible unchanged '+kind+' character; interrupted saves are preserved');
   const chosen=candidates.sort((a,b)=>b.activity.metrics.completedBankTrips-a.activity.metrics.completedBankTrips)[0],bot=bots.find(v=>v.id===chosen.id),before=saved.get(bot.id);
   const unlock=lock(runtime);try{await assertStopped(info.config);fs.writeFileSync(file,JSON.stringify({enabled:true,[kind]:{enabled:true,maxActive:1}}),{mode:0o600});}finally{unlock();}
   await start();assert((await control('activate',bot.id)).ok);const loaded=await poll('retained '+kind+' admission',async()=>{const s=await control('status');assert.equal(s.metrics.failedActivations,0);return s.active===1?s:false;});assert.equal(loaded.sessions[0].activity.activity,kind);assert(loaded.sessions[0].activity.xpTenths>=before.xpTenths[stat[kind]]);
   const progressed=await poll('retained '+kind+' further native XP',async()=>{const s=await control('status');assert.equal(s.metrics.controllerErrors,0);assert.equal(s.metrics.failedSaves,0);assert.equal(s.sessions[0]?.activity?.metrics.nativeScriptErrors,0);return s.sessions[0]?.activity?.metrics.xpTenthsEarned>0?s:false;},600000);
   await control('target',0);const drain=await poll('retained '+kind+' acknowledged save',async()=>{const s=await control('status');return !s.sessions.length&&!s.performance.nativeSaveQueue?s:false;},90000);assert.equal(drain.metrics.completedLogouts,1);assert.equal(drain.unresolvedSessions,0);await stop();
   const after=inspect(bot.username,'restarted-'+kind+'.json');assert(after.xpTenths[stat[kind]]>before.xpTenths[stat[kind]]);assert.deepEqual(after.inventories.worn,before.inventories.worn);
   const unrelated=s=>s.inventories.inv.filter(i=>i&&!products[kind].includes(i.name));assert.deepEqual(unrelated(after),unrelated(before));
   evidence.restarted.push({activity:kind,before,after,xpTenthsEarned:progressed.sessions[0].activity.metrics.xpTenthsEarned,completeNativeSaveRoundTrip:true,acknowledgedLogouts:1});
  }
  evidence.audit=parse(command('scripts/playerbots.mjs',['audit']));assert(evidence.audit.ok);assert.equal(db.prepare('SELECT count(*) n FROM account_login WHERE logged_in<>0').get().n,0);
 });
 evidence.result='PASS';console.log('PASS: three eligible profession restarts and further native progression; original complete suite remains FAIL on native box addition');
}catch(error){evidence.result='FAIL';evidence.error=error.message;throw error;}
finally{await stop().catch(error=>{evidence.shutdownError=error.message;evidence.result='FAIL';process.exitCode=1;});const unlock=lock(runtime);try{await assertStopped(info.config);fs.writeFileSync(file,policy,{mode:0o600});}finally{unlock();}db.close();persist();}
