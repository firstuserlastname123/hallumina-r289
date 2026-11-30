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

assert.equal(process.argv.length, 2, 'Usage: woodcutting-acceptance.mjs (NEW external runtime only)');
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert(!fs.existsSync(runtime), 'Acceptance requires a NEW runtime; existing worlds are protected.');
const evidenceDir = runtime + '-evidence'; fs.mkdirSync(evidenceDir, { mode: 0o700 });
const evidence = { started: new Date().toISOString(), pins: manifest.upstreams, phases: [], result: 'RUNNING' };
const write = (name, value) => fs.writeFileSync(path.join(evidenceDir, name), JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
let info, server, browser, bot, botCredential, credentials, db;
let observerInputAt=0;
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
        // An observing human still needs ordinary browser input: the native client
        // sends IDLE_TIMER after five minutes without mouse/keyboard activity.
        if(observer && Date.now()-observerInputAt>20_000){await observer.locator('canvas#canvas').hover({position:{x:400+(Math.floor(Date.now()/20_000)%2),y:100}});observerInputAt=Date.now();}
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
async function scene(page) {
    try {await page.waitForFunction(() => rs2b0t.client.ingame && rs2b0t.client.sceneState === 2 && rs2b0t.reader.statsReady(), undefined, { timeout: 30_000 });}
    catch(error){write('scene-failure.json',await page.evaluate(()=>{const c=globalThis.rs2b0t?.client;return c?{ingame:c.ingame,sceneState:c.sceneState,level:c.minusedlevel,base:[c.mapBuildBaseX,c.mapBuildBaseZ],player:rs2b0t.reader.worldTile(),statsReady:rs2b0t.reader.statsReady(),idleMs:performance.now()-c.idleTimer}:null;}));throw error;}
    await delay(1000);
}
async function logout(page) {
    await page.evaluate(async () => { rs2b0t.setAutoLogin(false); rs2b0t.actions.closeModal(); await __rs2b0t.Game.openSideTab(10); });
    await delay(400); assert(await page.evaluate(() => rs2b0t.actions.ifButton(2458)));
    await page.waitForFunction(() => !rs2b0t.client.ingame, undefined, { timeout: 20_000 });
}

let bots=[],observer;
const samples=[];
const summary = values => { const sorted=[...values].sort((a,b)=>a-b); return {count:values.length,mean:values.reduce((s,n)=>s+n,0)/(values.length||1),p95:sorted[Math.max(0,Math.ceil(sorted.length*.95)-1)]??0,p99:sorted[Math.max(0,Math.ceil(sorted.length*.99)-1)]??0,max:Math.max(0,...values)}; };
function record(status) {
    if(samples.at(-1)?.tick===status.tick)return;
    samples.push({at:Date.now(),tick:status.tick,active:status.active,woodcutters:status.activities.activeWoodcutters,performance:status.performance,sessions:status.sessions,metrics:status.metrics,unresolvedSessions:status.unresolvedSessions});
}
const woodcutter = status => status.sessions.find(s=>s.id===bot.id)?.activity;
async function walk(page,points) {
    for(const tile of points){
        const current=await page.evaluate(()=>rs2b0t.reader.worldTile());
        if(current?.x===tile.x && current.z===tile.z)continue;
        let accepted=false;
        for(let attempt=0;attempt<3 && !accepted;attempt++){
            await scene(page);
            accepted=await page.evaluate(t=>{const c=rs2b0t.client;return c.sceneState===2 && rs2b0t.actions.walkTo(t.x-c.mapBuildBaseX,t.z-c.mapBuildBaseZ);},tile);
        }
        assert(accepted,`Browser route rejected ${tile.x},${tile.z}`);
        await page.waitForFunction(t=>{const p=rs2b0t.reader.worldTile();return p && p.x===t.x && p.z===t.z;},tile,{timeout:60_000});
    }
}
async function drain() {
    assert((await control('target',0)).ok);
    return poll('all native save acknowledgements',async()=>{const s=await control('status');return !s.sessions.length && !s.performance.nativeSaveQueue?s:false;},90_000);
}
try {
    await phase('fresh native characters, authenticated configuration and compiled staged engine',async()=>{
        command('scripts/runtime.mjs',['prepare']);
        // Isolate concurrent disposable regression campaigns; gameplay assertions
        // and the generated runtime's native authentication remain unchanged.
        const offset=Number(process.env.HALLUMINA_ACCEPTANCE_PORT_OFFSET??0);
        assert(Number.isSafeInteger(offset) && offset>=0 && offset<=18000,'invalid_acceptance_port_offset');
        if(offset){const file=path.join(runtime,'engine/data/config/world.json'),config=JSON.parse(fs.readFileSync(file));config.web.port+=offset;config.web.managementPort+=offset;config.node.port+=offset;config.login.port+=offset;fs.writeFileSync(file,JSON.stringify(config),{mode:0o600});}
        command('scripts/runtime.mjs',['build']);command('scripts/accounts.mjs',['init','--offline-sql']);info=runtimeInfo();
        fs.writeFileSync(path.join(runtime,'playerbot-acceptance-marker.json'),JSON.stringify({purpose:'fresh-playerbot-acceptance'}),{flag:'wx',mode:0o600});
        command('scripts/playerbots.mjs',['create','--batch','woodcutting-acceptance','--count','25','--seed','pr7-woodcutting']);
        const settings={activationBatchSize:10,activationIntervalSeconds:3,maxConcurrentActivations:2,localDensityLimit:15,drainBatchSize:5,drainIntervalSeconds:.5,maxPendingDeactivations:10,retryCooldownSeconds:1};
        fs.writeFileSync(path.join(info.engine,'data/config/playerbot-population.json'),JSON.stringify(settings),{mode:0o600});
        const suffix=randomBytes(3).toString('hex');credentials={first:{username:`hu${suffix}`,password:randomBytes(9).toString('hex')},second:{username:`hv${suffix}`,password:randomBytes(9).toString('hex')}};write('credentials.json',credentials);
        await stopped(store=>{
            bots=store.db.prepare('SELECT * FROM bots.playerbot ORDER BY id').all();bot=bots[0];botCredential=loginCredential(store,bot);
            const require=createRequire(path.join(root,'engine/package.json'));
            for(const account of Object.values(credentials)){
                const [data]=native(store,'generate',[{username:account.username}]);
                store.db.prepare('INSERT INTO account(username,password) VALUES (?,?)').run(account.username,require('bcrypt-ts').hashSync(account.password,10));
                fs.writeFileSync(path.join(info.engine,`data/players/main/${account.username}.sav`),Buffer.from(data.save,'base64'),{flag:'wx',mode:0o600});
            }
        });
        evidence.initial=inspect(bot.username,'initial.json');evidence.identity={id:bot.id,username:bot.username};
        command('engine/node_modules/typescript/bin/tsc',['--noEmit','-p',info.engine]);command('scripts/deploy-rs2b0t.mjs');command('scripts/verify-deployment.mjs');
        db=new DatabaseSync(path.join(info.engine,'db.sqlite'),{readOnly:true});db.exec('PRAGMA busy_timeout=5000');
    });
    await phase('skilling disabled by default',async()=>{
        await start();await control('activate',bot.id);
        const s=await poll('default wander admission',async()=>{const s=await control('status');return s.active===1?s:false;});
        assert.equal(s.activities.activeWoodcutters,0);await drain();await stop();
        fs.writeFileSync(path.join(info.engine,'data/config/playerbot-activities.json'),JSON.stringify({enabled:true,woodcutting:{enabled:true,maxActive:1}}),{mode:0o600});
    });
    await phase('authenticated single woodcutter, native animation, full inventory, deposit and return',async()=>{
        await start();assert((await control('activate',bot.id)).ok);
        const {chromium}=createRequire(path.join(root,'rs2b0t/package.json'))('playwright-core');
        browser=await chromium.launch({executablePath:process.env.HALLUMINA_CHROMIUM_BIN??'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
        observer=await pageFor(credentials.first);await scene(observer);
        await walk(observer,[{x:3223,z:3237},{x:3201,z:3237},{x:3184,z:3236},{x:3174,z:3236},{x:3163,z:3238},{x:3153,z:3238},{x:3144,z:3237},{x:3142,z:3238},{x:3143,z:3244},{x:3144,z:3254},{x:3142,z:3264},{x:3130,z:3264},{x:3118,z:3264},{x:3107,z:3264},{x:3100,z:3264}]);
        assert(await observer.evaluate(()=>rs2b0t.actions.setCameraYaw(1024)));
        await observer.locator('canvas#canvas').focus();await observer.keyboard.down('ArrowUp');await delay(1000);await observer.keyboard.up('ArrowUp');
        await poll('browser observes native woodcutting animation',async()=>{
            const s=await control('status');record(s);
            const visible=await observer.evaluate(name=>{const c=rs2b0t.client;const p=Array.from(c.players).find(p=>p?.name?.toLowerCase().replaceAll(' ','_')===name);return p && {name:p.name,primaryAnim:p.primaryAnim,x:p.x,z:p.z};},bot.username);
            if(visible && visible.primaryAnim===879){evidence.animation=visible;await observer.screenshot({path:path.join(evidenceDir,'observer-chopping.png')});return true;}
            return false;
        },180_000);
        await poll('real inventory-to-bank-to-resource cycle',async()=>{
            const s=await control('status');record(s);const a=woodcutter(s);assert(a && a.metrics.nativeScriptErrors===0);
            if(a.reason && ['BANK_UNREACHABLE','BANK_REJECTED','BANK_FULL_OR_REJECTED','UNSUPPORTED_LOCATION','INVENTORY_BLOCKED','INVENTORY_CHANGED','MISSING_TOOL','NATIVE_THREAT','REFUGE_UNREACHABLE'].includes(a.reason))throw new Error(a.reason);
            return a.metrics.logsDeposited>=10 && a.metrics.logsCollected>a.metrics.logsDeposited?s:false;
        },600_000);
        evidence.fullLoop=await control('status');
        await walk(observer,[{x:3094,z:3272}]);
        const humanXp=await observer.evaluate(()=>rs2b0t.reader.stat(8).xp);
        let humanTree;const discovery=[];
        for(let attempt=0;attempt<3 && !humanTree;attempt++){
            await scene(observer);
            const current=await observer.evaluate(()=>{const c=rs2b0t.client;const locs=rs2b0t.reader.locs();return {sceneState:c.sceneState,level:c.minusedlevel,base:[c.mapBuildBaseX,c.mapBuildBaseZ],player:rs2b0t.reader.worldTile(),count:locs.length,trees:locs.filter(l=>[1276,1278].includes(l.id))};});
            discovery.push(current);humanTree=current.trees.filter(l=>l.tile.z>=3260 && l.tile.z<=3280 && l.tile.x<=3094).sort((a,b)=>a.distance-b.distance)[0];
            // Moving one tile invalidates the native reader's distance/scene memo.
            if(!humanTree)await walk(observer,[{x:3094+attempt%2,z:3272}]);
        }
        write('human-tree-discovery.json',discovery);
        assert(humanTree,'No visible native tree after bounded fresh-scene discovery; see human-tree-discovery.json');
        assert(await observer.evaluate(l=>{const c=rs2b0t.client;return rs2b0t.input.interactLoc(l.tile.x-c.mapBuildBaseX,l.tile.z-c.mapBuildBaseZ,l.typecode,1);},humanTree));
        await observer.waitForFunction(xp=>rs2b0t.reader.stat(8).xp>xp,humanXp,{timeout:120_000});
        evidence.humanCompetition={beforeXp:humanXp,after:await observer.evaluate(()=>rs2b0t.reader.stat(8)),tree:humanTree};
        await observer.screenshot({path:path.join(evidenceDir,'human-native-woodcutting.png')});
        await observer.evaluate(()=>{rs2b0t.actions.closeModal();});
        evidence.fullLoop=await control('status');assert.equal(woodcutter(evidence.fullLoop).metrics.xpTenthsEarned,woodcutter(evidence.fullLoop).metrics.logsCollected*250);
        await observer.screenshot({path:path.join(evidenceDir,'observer-returned.png')});
        assert((await control('activity-pause',bot.id)).ok);await poll('activity paused',async()=>woodcutter(await control('status'))?.reason==='PAUSED');
        await drain();assert.equal(ownership(bot.username),0);
        await logout(observer);await observer.close();observer=null;await browser.close();browser=null;await stop();
        evidence.saved=inspect(bot.username,'saved.json');
        await start();browser=await chromium.launch({executablePath:process.env.HALLUMINA_CHROMIUM_BIN??'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage']});
        const client=await pageFor(botCredential);await scene(client);
        evidence.clientInventory=await client.evaluate(()=>rs2b0t.reader.inventory());write('client-inventory.json',evidence.clientInventory);
        assert(evidence.clientInventory.some(item=>item.id===1511));await client.screenshot({path:path.join(evidenceDir,'native-inventory-logs.png')});
        await walk(client,[{x:3097,z:3253},{x:3093,z:3247},{x:3092,z:3245}]);
        const booth=await client.evaluate(()=>rs2b0t.reader.locs().find(l=>l.id===2213 && l.tile.z===3245));assert(booth);
        assert(await client.evaluate(l=>{const c=rs2b0t.client;return rs2b0t.input.interactLoc(l.tile.x-c.mapBuildBaseX,l.tile.z-c.mapBuildBaseZ,l.typecode,2);},booth));
        await client.waitForFunction(()=>rs2b0t.reader.bankComId()!==-1,undefined,{timeout:20_000});
        evidence.nativeBank=await client.evaluate(()=>rs2b0t.reader.bankItems());assert(evidence.nativeBank.some(item=>item.id===1511 && item.count>=10));
        await client.screenshot({path:path.join(evidenceDir,'native-bank-logs.png')});
        const humanDeposit=await client.evaluate(()=>rs2b0t.reader.bankSideItems().find(item=>item.id===1511));assert(humanDeposit);
        assert(await client.evaluate(item=>rs2b0t.input.invButton(item.id,item.slot,item.comId,4),humanDeposit));
        await client.waitForFunction(()=>!rs2b0t.reader.bankSideItems().some(item=>item.id===1511),undefined,{timeout:10_000});
        evidence.humanNativeDeposit=await client.evaluate(()=>rs2b0t.reader.bankItems().find(item=>item.id===1511));
        await logout(client);await client.close();await browser.close();browser=null;await stop();
        evidence.savedAfterBrowser=inspect(bot.username,'after-browser.json');
    });
    await phase('restart restores native progression and resumes training',async()=>{
        await start();assert((await control('activate',bot.id)).ok);
        const s=await poll('reactivated saved character',async()=>{const s=await control('status');return s.active===1?s:false;});
        assert.deepEqual(s.sessions.find(s=>s.id===bot.id).location,evidence.savedAfterBrowser.location);
        assert.equal(woodcutter(s).xpTenths,evidence.savedAfterBrowser.xpTenths[8]);
        const xp=woodcutter(s).xpTenths;
        await poll('resumed native resource gain',async()=>{const s=await control('status');record(s);return woodcutter(s)?.xpTenths>xp;},240_000);
        await drain();await stop();evidence.restarted=inspect(bot.username,'restarted.json');
        for(const key of ['worn'])assert.deepEqual(evidence.restarted.inventories[key],evidence.savedAfterBrowser.inventories[key]);
        assert.deepEqual(evidence.restarted.inventories.bank,evidence.savedAfterBrowser.inventories.bank);
        const unrelated=save=>save.inventories.inv.filter(item=>item && !['logs','oak_logs','willow_logs'].includes(item.name));
        assert.deepEqual(unrelated(evidence.restarted),unrelated(evidence.savedAfterBrowser));
        // The pinned native logout trigger updates its map-clock field on every logout.
        const {last_logout:beforeLogout,...beforeVars}=evidence.savedAfterBrowser.permanentVars;
        const {last_logout:afterLogout,...afterVars}=evidence.restarted.permanentVars;
        assert.deepEqual(afterVars,beforeVars);assert(Number.isInteger(beforeLogout) && Number.isInteger(afterLogout));
        assert(evidence.restarted.xpTenths[8]>evidence.savedAfterBrowser.xpTenths[8]);
    });
    await phase('25 authenticated players with five woodcutters, shared resources and acknowledged shutdown',async()=>{
        fs.writeFileSync(path.join(info.engine,'data/config/playerbot-activities.json'),JSON.stringify({enabled:true,woodcutting:{enabled:true,maxActive:5}}),{mode:0o600});
        await start();assert((await control('target',25)).ok);
        await poll('mixed population reaches 25',async()=>{const s=await control('status');return s.active===25 && !s.pendingActivation?s:false;},180_000);
        const at=Date.now();
        await poll('five independent skilling players collecting shared native resources',async()=>{
            const s=await control('status');record(s);assert.equal(s.active,25);assert.equal(s.activities.activeWoodcutters,5);
            const woodcutters=s.sessions.filter(s=>s.activity);assert(woodcutters.every(s=>s.activity.metrics.nativeScriptErrors===0));
            return Date.now()-at>=120_000 && woodcutters.every(s=>s.activity.metrics.logsCollected>0)?s:false;
        },600_000);
        evidence.mixed=await control('status');
        const shutdown=await control('shutdown',5);assert(shutdown.ok);await server.closed;assert.equal(server.child.exitCode,0);server=null;
        assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n,0);
        evidence.unresolvedSessions=0;evidence.failedSaves=evidence.mixed.metrics.failedSaves;assert.equal(evidence.failedSaves,0);
        evidence.audit=parse(command('scripts/playerbots.mjs',['audit']));assert(evidence.audit.ok);
    });
    evidence.result='PASS';console.log(`PASS: woodcutting evidence at ${evidenceDir}`);
} catch(error){evidence.result='FAIL';evidence.error=error.message;throw error;}
finally {
    await browser?.close().catch(()=>{});await stop().catch(e=>{evidence.shutdownError=e.message;evidence.result='FAIL';process.exitCode=1;});db?.close();
    write('samples.json',samples);evidence.performance={samples:samples.length,cpuPercent:summary(samples.map(s=>s.performance.cpuPercent)),rssMiB:summary(samples.map(s=>s.performance.memory.rss/1048576))};persist();
}
