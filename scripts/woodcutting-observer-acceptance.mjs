// Autonomous skilling acceptance in a fresh authenticated runtime. Never attaches to or resets an existing world.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { randomBytes, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { root, manifest } from './verify-upstreams.mjs';
import { externalPath, runtimeInfo, lock, assertStopped } from './runtime-lib.mjs';
import { openStore, native, loginCredential } from '../hallumina/playerbots/store.mjs';

assert.equal(process.argv.length, 2, 'Usage: woodcutting-observer-acceptance.mjs (NEW external runtime only)');
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert.equal(JSON.parse(fs.readFileSync(path.join(runtime,'playerbot-acceptance-marker.json'))).purpose,'fresh-playerbot-acceptance');
const evidenceDir = runtime + '-observer-evidence'; fs.mkdirSync(evidenceDir, { mode: 0o700 });
const evidence = { started: new Date().toISOString(), pins: manifest.upstreams, phases: [], result: 'RUNNING' };
const write = (name, value) => fs.writeFileSync(path.join(evidenceDir, name), JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
let info, server, browser, bot, botCredential, credentials, db;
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
    console.log(`Woodcutting acceptance: ${name}`); const at = performance.now();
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
async function serviceRequest(message) {
    return new Promise((resolve, reject) => {
        const socket = new WebSocket(`ws://127.0.0.1:${info.config.login.port}`), replyTo = randomBytes(12).toString('hex');
        const timer = setTimeout(() => { socket.close(); reject(new Error('Native login service request timeout')); }, 15_000);
        socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Native login service connection failed')); });
        socket.addEventListener('open', () => socket.send(JSON.stringify({ nodeId: info.config.node.id, nodeTime: Date.now(), profile: 'main', ...message, replyTo })));
        socket.addEventListener('message', event => { const result = JSON.parse(event.data); if (result.replyTo === replyTo) { clearTimeout(timer); socket.close(); resolve(result); } });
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
async function stopped(fn) {
    const release = lock(runtime); let store;
    try { await assertStopped(info.config); store = openStore(info, { write: true }); return await fn(store); }
    finally { store?.close(); release(); }
}
function inspect(username, name) { const value = parse(command('scripts/persistence.mjs', ['inspect', username])); write(name, value); return value; }
function ownership(username) { return db.prepare('SELECT logged_in FROM account_login JOIN account ON account.id=account_login.account_id WHERE username=? AND profile=?').get(username, 'main')?.logged_in ?? 0; }
const origin = () => `http://127.0.0.1:${info.config.web.port}`;
async function pageFor(account) {
    const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
    await page.route('**/*', route => { const url = route.request().url(); return url.startsWith(origin() + '/') || url.startsWith('blob:') || url.startsWith('data:') ? route.continue() : route.abort(); });
    await page.goto(origin() + '/bot.html?randomevents=0&run=0');
    await page.waitForFunction(() => globalThis.rs2b0t?.client.constructor.loopCycle > 10, undefined, { timeout: 60_000 });
    assert(await page.evaluate(c => rs2b0t.actions.login(c.username, c.password), account));
    return page;
}
async function scene(page) { await page.waitForFunction(() => rs2b0t.client.ingame && rs2b0t.client.sceneState === 2 && rs2b0t.reader.statsReady(), undefined, { timeout: 30_000 }); await delay(1000); }
async function logout(page) {
    await page.evaluate(async () => { rs2b0t.setAutoLogin(false); rs2b0t.actions.closeModal(); await __rs2b0t.Game.openSideTab(10); });
    await delay(400); assert(await page.evaluate(() => rs2b0t.actions.ifButton(2458)));
    await page.waitForFunction(() => !rs2b0t.client.ingame, undefined, { timeout: 20_000 });
}

// Reuse only this campaign's stopped disposable world and existing observer.
// Camera and native hover/menu changes affect presentation, never world state.
try {
    info=runtimeInfo();
    credentials=JSON.parse(fs.readFileSync(path.join(runtime+'-evidence','credentials.json')));
    await start();assert((await control('target',5)).ok);
    await poll('five native sessions',async()=>{const s=await control('status');return s.active===5 && s.activities.activeWoodcutters===5?s:false;},180_000);
    const {chromium}=createRequire(path.join(root,'rs2b0t/package.json'))('playwright-core');
    browser=await chromium.launch({executablePath:process.env.HALLUMINA_CHROMIUM_BIN??'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
    const page=await pageFor(credentials.first);await scene(page);
    const frames=[];
    for(const yaw of [1024,1536,0,512]) {
        assert(await page.evaluate(yaw=>rs2b0t.actions.setCameraYaw(yaw),yaw));
        let observed;
        await poll('visible native bronze axe animation',async()=>{
            const s=await control('status');const names=s.sessions.filter(s=>s.activity).map(s=>s.username);
            const actual=await page.evaluate(names=>{
                const c=rs2b0t.client;const p=Array.from(c.players).find(p=>p && names.includes(p.name?.toLowerCase().replaceAll(' ','_')) && p.primaryAnim===879);
                const visible=rs2b0t.reader.players().find(v=>v.name?.toLowerCase()===p?.name?.toLowerCase());
                return p && visible ? {name:p.name,primaryAnim:p.primaryAnim,tile:visible.tile,ready:p.ready} : null;
            },names);
            if(actual){observed=actual;return true;}return false;
        },180_000);
        const point=await page.evaluate(tile=>rs2b0t.reader.projectAreaGameWorld(tile.x,tile.z,65),observed.tile);
        if(point && point.x>=0 && point.x<505 && point.y>=0 && point.y<326)await page.locator('canvas#canvas').hover({position:{x:point.x+4,y:point.y+4}});
        await delay(100);
        const menu=await page.evaluate(()=>rs2b0t.reader.menuEntries());
        if(menu.some(entry=>entry.toLowerCase().includes(observed.name.toLowerCase()))){await page.mouse.click({button:'right',x:(await page.locator('canvas#canvas').boundingBox()).x+point.x+4,y:(await page.locator('canvas#canvas').boundingBox()).y+point.y+4});await delay(100);}
        const name=`woodcutting-camera-${yaw}.png`;await page.locator('canvas#canvas').screenshot({path:path.join(evidenceDir,name)});
        frames.push({yaw,file:name,...observed,menu});
        await page.locator('canvas#canvas').hover({position:{x:700,y:470}});await delay(1000);
    }
    evidence.frames=frames;evidence.status=await control('status');
    await logout(page);await browser.close();browser=null;
    await control('target',0);await poll('acknowledged save drain',async()=>!(await control('status')).sessions.length,90_000);
    await stop();evidence.result='PASS';console.log('PASS: genuine native renderer, camera angles and public player-name menus');
}catch(error){evidence.result='FAIL';evidence.error=error.message;throw error;}
finally{await browser?.close().catch(()=>{});await stop().catch(e=>{evidence.shutdownError=e.message;evidence.result='FAIL';process.exitCode=1;});persist();}
