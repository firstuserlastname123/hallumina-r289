// Complete disposable-world scenario. Never attaches to or resets an existing world.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { root, manifest } from './verify-upstreams.mjs';
import { externalPath, runtimeInfo, lock, assertStopped } from './runtime-lib.mjs';
import { openStore, native } from '../hallumina/playerbots/store.mjs';

assert.equal(process.argv.length, 2, 'Usage: playerbot-review-population-acceptance.mjs (NEW external runtime only)');
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert(!fs.existsSync(runtime), 'Acceptance requires a NEW runtime; existing worlds are protected.');
const evidenceDir = runtime + '-evidence'; fs.mkdirSync(evidenceDir, { mode: 0o700 });
const evidence = { started: new Date().toISOString(), pins: manifest.upstreams, phases: [], result: 'RUNNING' };
const write = (name, value) => fs.writeFileSync(path.join(evidenceDir, name), JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
let info, server, browser, credentials, db;
let bots = [], humanPages = [];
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
    console.log(`Review population acceptance: ${name}`); const at = performance.now();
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
        socket.on('error', reject); socket.on('connect', () => socket.write(JSON.stringify({ command, ...(typeof id === 'number' ? { target: id } : id ? { id } : {}) }) + '\n'));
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
    if (pilot) await poll('login service ownership barrier', async () => fs.existsSync(path.join(runtime, 'playerbot-control.sock')) && (await control('status')).ready && (await control('status')).eligible === 25);
}
async function stop() {
    if (!server) return; const owned = server; owned.child.kill('SIGTERM'); let timer;
    try {
        await Promise.race([owned.closed, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Graceful shutdown timeout')), 45_000); })]);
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
const waitPopulation = target => poll(`population ${target}`, async () => {
    const status = await control('status');
    assert(status.pendingActivation <= 2, 'Authentication concurrency exceeded');
    return status.active === target && status.pendingActivation === 0 && status.pendingDeactivation === 0 ? status : false;
}, 150000);
try {
    await phase('new authenticated runtime, 25 identities and unchanged density default', async () => {
        command('scripts/runtime.mjs', ['prepare']); command('scripts/runtime.mjs', ['build']); command('scripts/accounts.mjs', ['init', '--offline-sql']); info = runtimeInfo();
        fs.writeFileSync(path.join(runtime, 'playerbot-acceptance-marker.json'), JSON.stringify({ purpose: 'fresh-playerbot-acceptance' }), { flag: 'wx', mode: 0o600 });
        command('scripts/playerbots.mjs', ['create', '--batch', 'admission-review', '--count', '25', '--seed', 'admission-review']);
        const config = { initialTarget: 0, activationBatchSize: 2, activationIntervalSeconds: 1, maxConcurrentActivations: 2, staggerWithinBatch: false, retryCooldownSeconds: 1 };
        fs.writeFileSync(path.join(info.engine, 'data/config/playerbot-population.json'), JSON.stringify(config), { flag: 'wx', mode: 0o600 }); write('configuration.json', config);
        const suffix = randomBytes(3).toString('hex');
        credentials = { first: { username: `hu${suffix}`, password: randomBytes(9).toString('hex') }, second: { username: `hv${suffix}`, password: randomBytes(9).toString('hex') } }; write('credentials.json', credentials);
        await stopped(store => {
            bots = store.db.prepare('SELECT * FROM bots.playerbot ORDER BY id').all();
            const require = createRequire(path.join(root, 'engine/package.json'));
            for (const account of Object.values(credentials)) {
                const [data] = native(store, 'generate', [{ username: account.username }]);
                store.db.prepare('INSERT INTO account(username,password) VALUES (?,?)').run(account.username, require('bcrypt-ts').hashSync(account.password, 10));
                fs.writeFileSync(path.join(info.engine, `data/players/main/${account.username}.sav`), Buffer.from(data.save, 'base64'), { flag: 'wx', mode: 0o600 });
            }
        });
        command('engine/node_modules/typescript/bin/tsc', ['--noEmit', '-p', info.engine]);
        command('scripts/deploy-rs2b0t.mjs'); command('scripts/verify-deployment.mjs');
        db = new DatabaseSync(path.join(info.engine, 'db.sqlite'), { readOnly: true }); db.exec('PRAGMA busy_timeout=5000');
    });
    await phase('default-off, opt-in target zero and two ordinary human clients', async () => {
        await start(false); assert(!fs.existsSync(path.join(runtime, 'playerbot-control.sock'))); await stop();
        await start(); const status = await control('status'); assert.equal(status.active, 0); assert.equal(status.desiredPopulation, 0); assert.equal(status.configuration.localDensityLimit, 10);
        const { chromium } = createRequire(path.join(root, 'rs2b0t/package.json'))('playwright-core');
        browser = await chromium.launch({ executablePath: process.env.HALLUMINA_CHROMIUM_BIN ?? '/usr/bin/chromium', headless: true, args: ['--disable-dev-shm-usage', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
        const first = await pageFor(credentials.first); await scene(first); const second = await pageFor(credentials.second); await scene(second);
        humanPages = [first, second];
        assert.equal((await control('status')).humans, 2);
    });
    await phase('concurrent authentication, native density enforcement and 25 independently moving bots', async () => {
        const started = performance.now(), samples = []; let peakInFlight = 0, peakPendingNative = 0;
        assert((await control('target', 25)).ok);
        await poll('25 admissions', async () => {
            const status = await control('status'); samples.push(status);
            peakInFlight = Math.max(peakInFlight, status.pendingActivation);
            peakPendingNative = Math.max(peakPendingNative, status.sessions.filter(s => s.phase === 'ACTIVATING' && s.location).length);
            assert(status.pendingActivation <= 2); assert.equal(status.humans, 2);
            return status.active === 25 && status.pendingActivation === 0 && status.pendingDeactivation === 0;
        }, 150000);
        const admitted = await control('status'), reachMs = performance.now() - started, observed = new Map(), at = performance.now();
        assert.equal(new Set(admitted.sessions.map(s => s.slot)).size, 25); assert.equal(new Set(admitted.sessions.map(s => s.username)).size, 25);
        assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n, 27);
        while (performance.now() - at < 30000) {
            const status = await control('status'); samples.push(status); assert.equal(status.active, 25);
            for (const s of status.sessions) { if (!observed.has(s.id)) observed.set(s.id, new Set()); observed.get(s.id).add(`${s.location.x},${s.location.z}`); }
            await delay(600);
        }
        const last = await control('status'); assert(last.metrics.completedMoves > admitted.metrics.completedMoves);
        assert([...observed.values()].filter(tiles => tiles.size > 1).length >= 20);
        assert.equal(peakInFlight, 2, 'The run must exercise concurrent authentication');
        assert(peakPendingNative > 0, 'The run must observe authenticated pending native players');
        assert(last.metrics.admissionDeferrals > 0, 'The default density gate must be exercised');
        assert.equal(last.metrics.failedLogins, 0);
        const names = new Set(last.sessions.map(s => s.username)), [first] = humanPages;
        await poll('ordinary human-to-bot and human-to-human native visibility', async () => {
            const visible = await first.evaluate(() => rs2b0t.reader.players());
            return visible.some(p => names.has(p.name.toLowerCase().replaceAll(' ', '_'))) && visible.some(p => p.name.toLowerCase().replaceAll(' ', '_') === credentials.second.username);
        });
        assert(await first.evaluate(() => { const c = rs2b0t.client; return rs2b0t.actions.walkTo(3225 - c.mapBuildBaseX, 3222 - c.mapBuildBaseZ); }));
        await first.waitForFunction(() => rs2b0t.reader.worldTile()?.x === 3225, undefined, { timeout: 20000 });
        await first.screenshot({ path: path.join(evidenceDir, 'human-observes-corrected-population.png') });
        evidence.population = { eligible: admitted.eligible, target: 25, peak: 25, durationSeconds: (performance.now() - at) / 1000, reachMs, peakInFlight, peakPendingNative, movingCharacters: [...observed.values()].filter(tiles => tiles.size > 1).length, metrics: last.metrics, performance: last.performance };
        write('samples.json', samples);
    });
    await phase('named deactivation remains idempotent across an actual failed native save and retry', async () => {
        const before = await control('status'), selected = before.sessions[0], bot = bots.find(bot => bot.id === selected.id);
        const token = db.prepare('SELECT uuid FROM session WHERE account_id=? AND profile=? ORDER BY rowid DESC LIMIT 1').get(bot.account_id, 'main').uuid;
        const blocked = path.join(info.engine, `${bot.save_ref}.${token}.pending`); fs.mkdirSync(blocked, { mode: 0o700 });
        try {
            assert((await control('deactivate', selected.id)).ok);
            for (let i = 0; i < 3; i++) assert.equal((await control('deactivate', selected.id)).desiredPopulation, 24);
            await poll('save failure preserving ownership', async () => (await control('status')).metrics.failedSaves > before.metrics.failedSaves);
            const pending = await control('status'); assert.equal(pending.active, 24); assert.equal(pending.desiredPopulation, 24); assert.equal(ownership(bot.username), info.config.node.id);
            for (let i = 0; i < 3; i++) assert.equal((await control('deactivate', selected.id)).desiredPopulation, 24);
            assert(pending.sessions.filter(s => s.id !== selected.id).every(s => s.active && s.phase !== 'DEACTIVATING'));
        } finally { fs.rmdirSync(blocked); }
        const done = await waitPopulation(24); assert.equal(ownership(bot.username), 0); assert.equal(done.desiredPopulation, 24);
        assert.equal((await control('deactivate', selected.id)).ok, false, 'Unknown UUID must retain its documented error');
        evidence.afterNamedDeactivation = done;
        await control('target', 10); await waitPopulation(10); await control('target', 0); const drained = await waitPopulation(0);
        assert.equal(drained.sessions.length, 0); assert.equal(drained.unresolvedSessions, 0); assert.equal(drained.performance.nativeSaveQueue, 0); assert.equal(drained.metrics.completedLogouts, 25);
        evidence.drained = drained;
        for (const page of humanPages) await logout(page); await browser.close(); browser = null; humanPages = [];
        await stop(); assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n, 0);
        evidence.audit = parse(command('scripts/playerbots.mjs', ['audit'])); assert(evidence.audit.ok);
    });
    evidence.result = 'PASS'; console.log(`PASS: ${evidenceDir}`);
} catch (error) { evidence.result = 'FAIL'; evidence.error = error.message; throw error; }
finally { humanPages = []; await browser?.close().catch(() => {}); await stop().catch(error => { evidence.shutdownError = error.message; }); db?.close(); persist(); }
