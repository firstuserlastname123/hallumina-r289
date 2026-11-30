// Continue only the stopped, disposable marked gathering campaign. Preserve all
// legitimately earned state; no provisioning, reset, clock or coordinate changes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { root, manifest } from './verify-upstreams.mjs';
import { externalPath, runtimeInfo, lock, assertStopped } from './runtime-lib.mjs';

assert.equal(process.argv.length, 2, 'Usage: gathering-mixed-acceptance.mjs (stopped disposable gathering runtime only)');
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const evidenceDir = runtime + '-current-mixed-evidence'; fs.mkdirSync(evidenceDir, { mode: 0o700 });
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


const prior=JSON.parse(fs.readFileSync(path.join(runtime+'-evidence','result.json')));
const assigned=prior.assigned.filter(a=>a.activity!=='wander');assert.equal(assigned.length,9);
const kinds=['woodcutting','fishing','mining'],stat={woodcutting:8,fishing:10,mining:14};
const registry=new DatabaseSync(path.join(runtime,'playerbots/registry.sqlite'),{readOnly:true});
const bots=registry.prepare('SELECT id,username,enabled FROM playerbot').all();registry.close();
assert.equal(bots.filter(b=>b.enabled).length,25);
info=runtimeInfo();evidence.samples=[];evidence.assigned=assigned;evidence.sourceRevision='c4f1337';
let at,lastSample=-1;const before={};
try{
 await phase('stopped progressed characters and exact native source',async()=>{
  const release=lock(runtime);try{await assertStopped(info.config);}finally{release();}
  db=new DatabaseSync(path.join(info.engine,'db.sqlite'),{readOnly:true});assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n,0);
  for(const a of assigned){const bot=bots.find(b=>b.id===a.id);assert(bot?.enabled);before[a.id]=inspect(bot.username,'before-'+a.id+'.json');}
  fs.writeFileSync(path.join(info.engine,'data/config/playerbot-activities.json'),JSON.stringify({enabled:true,woodcutting:{enabled:true,maxActive:3},fishing:{enabled:true,maxActive:3},mining:{enabled:true,maxActive:3},discoveryBudgetPerTick:2}),{mode:0o600});
 });
 await phase('corrected-source mixed 25 with new XP for all nine skillers',async()=>{
  await start();
  for(const a of assigned){assert((await control('activate',a.id)).ok);await poll('same-identity '+a.activity+' admission',async()=>{const s=await control('status');const session=s.sessions.find(s=>s.id===a.id&&s.active);if(session)assert.equal(session.activity?.activity,a.activity);return session;},60000);}
  assert((await control('target',25)).ok);
  await poll('25 native admissions',async()=>{const s=await control('status');return s.active===25&&!s.pendingActivation?s:false;},180000);at=Date.now();
  evidence.final=await poll('exact 3/3/3/16 and nine new native XP gains',async()=>{
   const s=await control('status');assert.equal(s.active,25);assert.equal(s.unresolvedSessions,0);assert.equal(s.sessions.filter(s=>!s.activity).length,16);
   for(const skill of kinds)assert.equal(s.sessions.filter(s=>s.activity?.activity===skill).length,3);
   assert.equal(s.metrics.failedSaves,0);assert.equal(s.metrics.controllerErrors,0);
   for(const a of assigned){const session=s.sessions.find(s=>s.id===a.id);assert.equal(session.activity.activity,a.activity);assert.equal(session.activity.metrics.nativeScriptErrors,0);assert.equal(ownership(bots.find(b=>b.id===a.id).username),info.config.node.id);}
   if(s.tick-lastSample>=20){lastSample=s.tick;evidence.samples.push({tick:s.tick,elapsedMs:Date.now()-at,performance:s.performance});persist();}
   return Date.now()-at>=120000&&assigned.every(a=>s.sessions.find(s=>s.id===a.id).activity.metrics.xpTenthsEarned>0)?s:false;
  },600000);
  evidence.holdMs=Date.now()-at;assert((await control('target',0)).ok);
  evidence.drain=await poll('25 acknowledged native saves',async()=>{const s=await control('status');return !s.sessions.length&&!s.performance.nativeSaveQueue?s:false;},90000);
  assert.equal(evidence.drain.metrics.completedLogouts,25);assert.equal(evidence.drain.metrics.failedSaves,0);assert.equal(evidence.drain.unresolvedSessions,0);await stop();
  evidence.actors=assigned.map(a=>{const bot=bots.find(b=>b.id===a.id),after=inspect(bot.username,'after-'+a.id+'.json'),live=evidence.final.sessions.find(s=>s.id===a.id).activity;assert(after.xpTenths[stat[a.activity]]>before[a.id].xpTenths[stat[a.activity]]);assert.deepEqual(after.inventories.worn,before[a.id].inventories.worn);return {activity:a.activity,xpTenthsBefore:before[a.id].xpTenths[stat[a.activity]],xpTenthsAfter:after.xpTenths[stat[a.activity]],...live};});
  assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n,0);
 });
 evidence.result='PASS';console.log('PASS: corrected source, exact mixed 25, new native XP for every skiller and 25 acknowledged saves');
}catch(error){evidence.result='FAIL';evidence.error=error.message;throw error;}
finally{await stop().catch(error=>{evidence.shutdownError=error.message;evidence.result='FAIL';process.exitCode=1;});db?.close();persist();}
