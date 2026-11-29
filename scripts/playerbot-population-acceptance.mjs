// Complete disposable-world scenario. Never attaches to or resets an existing world.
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

assert.equal(process.argv.length, 2, 'Usage: playerbot-population-acceptance.mjs (NEW external runtime only)');
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert(!fs.existsSync(runtime), 'Acceptance requires a NEW runtime; existing worlds are protected.');
const evidenceDir = runtime + '-evidence'; fs.mkdirSync(evidenceDir, { mode: 0o700 });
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
    console.log(`Population acceptance: ${name}`); const at = performance.now();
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
    await page.goto(origin() + '/bot.html');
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
const measurements = [];
function distribution(values) {
    const sorted = [...values].sort((a,b) => a-b);
    return { count: values.length, mean: values.reduce((sum,n) => sum+n,0)/(values.length||1), p95: sorted[Math.max(0, Math.ceil(values.length*0.95)-1)] ?? 0, p99: sorted[Math.max(0, Math.ceil(values.length*0.99)-1)] ?? 0, max: Math.max(0,...values) };
}
let bots = [];
const waitPopulation = target => poll(`population ${target}`, async () => {
    const status = await control('status');
    assert(status.eligible - status.failures.filter(failure => failure.blocked).length >= target, `Insufficient eligible identities for ${target}; inspect failures`);
    return status.active === target && status.pendingActivation === 0 && status.pendingDeactivation === 0 ? status : false;
}, 180_000);
async function drain() {
    assert((await control('target', 0)).ok);
    return poll('all native save acknowledgements', async () => {
        const status = await control('status');
        return status.sessions.length === 0 && status.performance.nativeSaveQueue === 0 ? status : false;
    }, 90_000);
}
try {
    await phase('fresh authenticated runtime, 100 existing generated identities, native build and browser assets', async () => {
        command('scripts/runtime.mjs', ['prepare']); command('scripts/runtime.mjs', ['build']); command('scripts/accounts.mjs', ['init', '--offline-sql']); info = runtimeInfo();
        fs.writeFileSync(path.join(runtime, 'playerbot-acceptance-marker.json'), JSON.stringify({ purpose: 'fresh-playerbot-acceptance' }), { flag: 'wx', mode: 0o600 });
        command('scripts/playerbots.mjs', ['create', '--batch', 'population-acceptance', '--count', '100', '--seed', 'pr6-population']);
        const settings = { initialTarget: 0, activationBatchSize: 10, activationIntervalSeconds: 3, maxConcurrentActivations: 2, staggerWithinBatch: true, humanSlotReserve: 50, drainBatchSize: 5, drainIntervalSeconds: 0.5, maxPendingDeactivations: 10, routeBudgetPerTick: 8, retryCooldownSeconds: 1, maxRetries: 2, rotationMinutes: 0, localDensityLimit: 15 };
        write('configuration.json', settings); fs.writeFileSync(path.join(info.engine, 'data/config/playerbot-population.json'), JSON.stringify(settings), { mode: 0o600 });
        const suffix = randomBytes(3).toString('hex');
        credentials = { first: { username: `hu${suffix}`, password: randomBytes(9).toString('hex') }, second: { username: `hv${suffix}`, password: randomBytes(9).toString('hex') } }; write('credentials.json', credentials);
        await stopped(store => {
            bots = store.db.prepare('SELECT id,username,save_ref FROM bots.playerbot ORDER BY id').all();
            const require = createRequire(path.join(root, 'engine/package.json'));
            for (const account of Object.values(credentials)) {
                const [data] = native(store, 'generate', [{ username: account.username }]);
                store.db.prepare('INSERT INTO account(username,password) VALUES (?,?)').run(account.username, require('bcrypt-ts').hashSync(account.password, 10));
                fs.writeFileSync(path.join(info.engine, `data/players/main/${account.username}.sav`), Buffer.from(data.save, 'base64'), { flag: 'wx', mode: 0o600 });
            }
        });
        command('engine/node_modules/typescript/bin/tsc', ['--noEmit', '-p', info.engine]);
        for (const [fixture, population] of [['playerbot-session-safety', false], ['playerbot-population-sessions', false], ['playerbot-population', true], ['playerbot-regions', true]]) {
            command(`scripts/fixtures/${fixture}.mjs`, [], { cwd: info.engine, nodeArgs: ['--import', 'tsx'], env: { HALLUMINA_PLAYERBOT_PILOT: population ? '0' : '1', HALLUMINA_PLAYERBOT_POPULATION: population ? '1' : '0' } });
        }
        command('scripts/deploy-rs2b0t.mjs'); command('scripts/verify-deployment.mjs');
        db = new DatabaseSync(path.join(info.engine, 'db.sqlite'), { readOnly: true }); db.exec('PRAGMA busy_timeout=5000');
    });
    await phase('normal startup default-off and opt-in startup has zero admissions', async () => {
        await start(false); assert(!fs.existsSync(path.join(runtime, 'playerbot-control.sock'))); await stop();
        await start(); const status = await control('status'); assert.equal(status.active, 0); assert.equal(status.desiredPopulation, 0); assert.equal(status.stored, 100);
    });
    for (const [target, durationSeconds] of [[1, 35], [5, 40], [10, 45], [25, 60], [50, 60], [100, 90]]) {
        await phase(`actual native population ${target} for ${durationSeconds}s, then acknowledged drain`, async () => {
            const before = await control('status'), at = performance.now(), samples = [];
            assert((await control('target', target)).ok); const admitted = await waitPopulation(target);
            const reachMs = performance.now() - at, reached = performance.now();
            const positions = new Map();
            while (performance.now() - reached < durationSeconds * 1000) {
                const status = await control('status'); samples.push(status);
                assert.equal(status.active, target); assert.equal(new Set(status.sessions.map(s => s.username)).size, target);
                assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n, target);
                for (const session of status.sessions) {
                    if (!positions.has(session.id)) positions.set(session.id, new Set());
                    positions.get(session.id).add(`${session.location.x},${session.location.z}`);
                }
                await delay(600);
            }
            const last = await control('status');
            assert(last.metrics.completedMoves > before.metrics.completedMoves, 'No completed movement cycles');
            assert([...positions.values()].filter(tiles => tiles.size > 1).length >= Math.ceil(target * 0.8), 'Insufficient independent visible movement');
            const heldSeconds = (performance.now() - reached) / 1000;
            const drained = await drain();
            assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n, 0);
            const value = { eligible: admitted.eligible, target, peak: Math.max(admitted.active, ...samples.map(s => s.active)), averageActive: samples.reduce((sum, s) => sum + s.active, 0) / samples.length, reachMs: Math.round(reachMs), durationSeconds: heldSeconds, includingDrainSeconds: (performance.now() - reached) / 1000, sustainSeconds: durationSeconds, successfulActivations: last.metrics.successfulActivations - before.metrics.successfulActivations, failedActivations: last.metrics.failedActivations - before.metrics.failedActivations, completedLogouts: drained.metrics.completedLogouts - before.metrics.completedLogouts, failedSaves: drained.metrics.failedSaves - before.metrics.failedSaves, movementDecisions: last.metrics.movementAttempts - before.metrics.movementAttempts, movementFailures: last.metrics.movementFailures - before.metrics.movementFailures, completedMoves: last.metrics.completedMoves - before.metrics.completedMoves, movingCharacters: [...positions.values()].filter(tiles => tiles.size > 1).length, tick: last.performance.tickWindow ? distribution(last.performance.tickWindow.values.slice(Math.max(0, admitted.performance.tick.count - last.performance.tickWindow.first))) : last.performance.tick, tickCumulative: last.performance.tick, cpuAverage: samples.reduce((sum, s) => sum + s.performance.cpuPercent, 0) / samples.length, cpuPeak: Math.max(...samples.map(s => s.performance.cpuPercent)), rssPeak: Math.max(...samples.map(s => s.performance.memory.rss)), auth: last.performance.authentication, logout: drained.performance.logout, unresolvedSessions: drained.unresolvedSessions, regions: last.regions };
            measurements.push(value); write('measurements.json', measurements); write(`samples-${target}.json`, samples);
        });
    }
    await phase('five autonomous sessions with two ordinary human browser observers and native movement', async () => {
        await control('target', 5); await waitPopulation(5);
        const { chromium } = createRequire(path.join(root, 'rs2b0t/package.json'))('playwright-core');
        browser = await chromium.launch({ executablePath: process.env.HALLUMINA_CHROMIUM_BIN ?? '/usr/bin/chromium', headless: true, args: ['--disable-dev-shm-usage', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
        const first = await pageFor(credentials.first); await scene(first); const second = await pageFor(credentials.second); await scene(second);
        const active = await control('status');
        const names = new Set(active.sessions.map(s => s.username));
        const visible = page => page.evaluate(() => rs2b0t.reader.players());
        const observed = await poll('human-human and human-bot visibility', async () => {
            const players = await visible(first), others = await visible(second);
            return players.some(p => p.name.toLowerCase().replaceAll(' ', '_') === credentials.second.username) && players.some(p => names.has(p.name.toLowerCase().replaceAll(' ', '_'))) && others.some(p => names.has(p.name.toLowerCase().replaceAll(' ', '_'))) ? { first: players, second: others } : false;
        });
        write('human-visibility.json', observed);
        await first.screenshot({ path: path.join(evidenceDir, 'human-observes-population.png') });
        assert(await first.evaluate(() => { const c = rs2b0t.client; return rs2b0t.actions.walkTo(3225 - c.mapBuildBaseX, 3222 - c.mapBuildBaseZ); }));
        await first.waitForFunction(() => rs2b0t.reader.worldTile()?.x === 3225, undefined, { timeout: 20000 });
        assert.equal(db.prepare('SELECT count(*) AS n FROM account WHERE staffmodlevel<>0').get().n, 0);
        await logout(first); await logout(second); await browser.close(); browser = null; await drain();
    });
    await phase('50 to 20 reduction and native scheduled shutdown with acknowledged mass saves', async () => {
        await control('target', 50); await waitPopulation(50);
        await control('target', 20); const reduced = await waitPopulation(20); write('reduced.json', reduced);
        const initial = reduced.sessions.map(s => ({ id: s.id, username: s.username }));
        const { chromium } = createRequire(path.join(root, 'rs2b0t/package.json'))('playwright-core');
        browser = await chromium.launch({ executablePath: process.env.HALLUMINA_CHROMIUM_BIN ?? '/usr/bin/chromium', headless: true, args: ['--disable-dev-shm-usage'] });
        const observer = await pageFor(credentials.first); await scene(observer);
        assert((await control('shutdown', 5)).ok);
        await observer.waitForFunction(() => rs2b0t.client.rebootTimer > 0, undefined, { timeout: 4000 });
        write('native-shutdown-countdown.json', await observer.evaluate(() => ({ timer: rs2b0t.client.rebootTimer, ingame: rs2b0t.client.ingame })));
        await observer.screenshot({ path: path.join(evidenceDir, 'human-maintenance-countdown.png') });
        assert.equal((await control('target', 100)).ok, false);
        const owned = server; let timer;
        try { await Promise.race([owned.closed, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Scheduled shutdown timeout')), 90000); })]); } finally { clearTimeout(timer); }
        assert.equal(owned.child.exitCode, 0); assert(fs.readFileSync(owned.file, 'utf8').includes('Server shutdown complete')); server = null; await browser.close(); browser = null;
        assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n, 0);
        const saved = initial.map(bot => ({ ...bot, snapshot: inspect(bot.username, `saved-${bot.id}.json`) }));
        await start(); assert.equal((await control('status')).active, 0); await control('pause');
        for (const bot of saved.slice(0, 5)) {
            await control('resume'); assert((await control('activate', bot.id)).ok);
            const status = await poll('saved restart admission', async () => { const s = (await control('status')).sessions.find(s => s.id === bot.id && s.active); return s || false; });
            assert.deepEqual(status.location, bot.snapshot.location);
            await control('pause');
        }
        await drain(); await stop();
    });
    await phase('native original client, rs2b0t and MultiBox regression with multiple autonomous sessions', async () => {
        await start(); await control('target', 5); await waitPopulation(5);
        for (const mode of ['native', 'bot', 'multibox']) {
            // Each original browser regression gets a fresh process, preserving
            // native device/address limits without earlier test attempts accruing.
            if (mode !== 'native') { await drain(); await stop(); await start(); await control('target', 5); await waitPopulation(5); }
            command('scripts/browser-acceptance.mjs', [mode], { env: { HALLUMINA_CREDENTIALS_FILE: path.join(evidenceDir, 'credentials.json') } });
        }
        await drain(); await stop();
    });
    evidence.result = 'PASS'; evidence.measurements = measurements; console.log(`PASS: population evidence at ${evidenceDir}`);
} catch (error) { evidence.result = 'FAIL'; evidence.error = error.message; throw error; }
finally { await browser?.close().catch(() => {}); await stop().catch(error => { evidence.shutdownError = error.message; }); db?.close(); persist(); }
