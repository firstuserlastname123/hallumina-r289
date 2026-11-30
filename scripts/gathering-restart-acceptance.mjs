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

assert.equal(process.argv.length, 2, 'Usage: gathering-restart-acceptance.mjs (stopped disposable gathering runtime only)');
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const evidenceDir = runtime + '-validated-evidence'; fs.mkdirSync(evidenceDir, { mode: 0o700 });
const evidence = { started: new Date().toISOString(), pins: manifest.upstreams, phases: [], result: 'RUNNING' };
const write = (name, value) => fs.writeFileSync(path.join(evidenceDir, name), JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
let info, server, db;
let priorDurationMs=0;const started = performance.now();
function command(script, args = [], options = {}) {
    const file = path.join(evidenceDir, `${path.basename(script)}-${Date.now()}.log`), fd = fs.openSync(file, 'wx', 0o600);
    let result;
    try { result = spawnSync(process.execPath, [...(options.nodeArgs ?? []), path.join(root, script), ...args], { cwd: options.cwd ?? root, env: { ...process.env, ...options.env }, stdio: [options.input ? 'pipe' : 'ignore', fd, fd], input: options.input, timeout: options.timeout ?? 300_000 }); }
    finally { fs.closeSync(fd); }
    assert(!result.error && result.status === (options.expect ?? 0), `${script} failed (${result.error?.message ?? result.status}); see ${file}`);
    return fs.readFileSync(file, 'utf8');
}
const parse = value => JSON.parse(value.slice(value.indexOf('{')));
const persist = () => { evidence.durationMs = Math.round(performance.now() - started)+priorDurationMs; write('result.json', evidence); };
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



const previousDirectory=runtime+'-endurance-final-evidence';
const previous=JSON.parse(fs.readFileSync(path.join(previousDirectory,'result.json')));
for(const name of ['nine genuine skillers resume, bank, return and cross ordinary autosave','25 mixed native players with progressed skillers and sixteen wanderers'])assert(previous.phases.some(p=>p.name===name&&p.result==='PASS'),'Required real authenticated evidence missing: '+name);
Object.assign(evidence,previous,{result:'RUNNING',phases:previous.phases.filter(p=>p.result==='PASS'),priorInterruptedRestart:previous.phases.filter(p=>p.result==='FAIL'),sourceRevisions:{endurance:'ee7a7c3',bankRouteFix:process.env.HALLUMINA_VALIDATED_GAMEPLAY_COMMIT??'c4f1337'}});delete evidence.error;priorDurationMs=previous.durationMs;
for(const name of fs.readdirSync(previousDirectory).filter(name=>/^(before-|saved-|autosave-).*\.json$/.test(name)))fs.copyFileSync(path.join(previousDirectory,name),path.join(evidenceDir,name));
info=runtimeInfo();const release=lock(runtime);try{await assertStopped(info.config);}finally{release();}
const registry=new DatabaseSync(path.join(runtime,'playerbots/registry.sqlite'),{readOnly:true});const bots=registry.prepare('SELECT id,username,account_id,save_ref FROM playerbot').all();registry.close();
db=new DatabaseSync(path.join(info.engine,'db.sqlite'),{readOnly:true});assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n,0);
const stat={woodcutting:8,fishing:10,mining:14};
const products={woodcutting:['logs','oak_logs','willow_logs'],fishing:['raw_shrimp','raw_anchovies'],mining:['copper_ore','tin_ore','clay','iron_ore','uncut_sapphire','uncut_emerald','uncut_ruby','uncut_diamond']};
try{
 await phase('corrected route selection, exact native restart state and new progression',async()=>{
  evidence.restarted={sessions:[]};evidence.restartComparisons=[];
  for(const skill of ['woodcutting','fishing','mining']){
   const candidates=evidence.mixed.sessions.filter(s=>s.activity?.activity===skill&&!s.activity.reason).sort((a,b)=>b.activity.metrics.completedBankTrips-a.activity.metrics.completedBankTrips);assert(candidates.length);const chosen=candidates[0],bot=bots.find(b=>b.id===chosen.id);
   const before=inspect(bot.username,'before-restart-'+skill+'.json');
   fs.writeFileSync(path.join(info.engine,'data/config/playerbot-activities.json'),JSON.stringify({enabled:true,[skill]:{enabled:true,maxActive:1}}),{mode:0o600});
   await start();assert((await control('activate',chosen.id)).ok);const restored=await poll('native '+skill+' reload',async()=>{const s=await control('status');return s.active===1?s:false;});const session=restored.sessions[0];assert.equal(session.id,chosen.id);assert.equal(session.activity.activity,skill);assert.deepEqual(session.location,before.location);assert.equal(session.activity.xpTenths,before.xpTenths[stat[skill]]);
   const progressed=await poll('native '+skill+' progresses after restart',async()=>{const s=await control('status');return s.sessions[0]?.activity?.metrics.xpTenthsEarned>0?s:false;},600000);evidence.restarted.sessions.push(progressed.sessions[0]);
   await control('target',0);await poll('acknowledged '+skill+' logout',async()=>!(await control('status')).sessions.length,90000);await stop();assert.equal(ownership(bot.username),0);
   const after=inspect(bot.username,'after-restart-'+skill+'.json');assert(after.xpTenths[stat[skill]]>before.xpTenths[stat[skill]]);assert.deepEqual(after.inventories.worn,before.inventories.worn);
   const protectedInv=s=>s.inventories.inv.filter(item=>item&&!products[skill].includes(item.name));assert.deepEqual(protectedInv(after),protectedInv(before));
   const {last_logout:beforeLogout,...beforeVars}=before.permanentVars;const {last_logout:afterLogout,...afterVars}=after.permanentVars;assert.deepEqual(afterVars,beforeVars);assert(Number.isInteger(beforeLogout)&&Number.isInteger(afterLogout));
   evidence.restartComparisons.push({skill,xpTenthsBefore:before.xpTenths[stat[skill]],xpTenthsAfter:after.xpTenths[stat[skill]],exactLoadedPosition:true,completeNativeSaveRoundTrip:true,protectedInventory:true,worn:true,permanentVariables:true,acknowledgedLogout:true});
  }
  evidence.audit=parse(command('scripts/playerbots.mjs',['audit']));assert(evidence.audit.ok);
 });
 evidence.result='PASS';console.log('PASS: actual native autosave and mixed-25 evidence retained; corrected restart and further progression validated for each skill');
}catch(error){evidence.result='FAIL';evidence.error=error.message;throw error;}
finally{await stop().catch(error=>{evidence.shutdownError=error.message;evidence.result='FAIL';process.exitCode=1;});db?.close();persist();}
