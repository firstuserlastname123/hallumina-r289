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

assert.equal(process.argv.length, 2, 'Usage: autonomous-playerbot-acceptance.mjs (NEW external runtime only)');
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
    console.log(`Autonomous acceptance: ${name}`); const at = performance.now();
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
        socket.on('error', reject); socket.on('connect', () => socket.write(JSON.stringify({ command, ...(id ? { id } : {}) }) + '\n'));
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
    const child = spawn(process.execPath, [path.join(root, 'scripts/runtime.mjs'), 'start'], { cwd: root, env: { ...process.env, HALLUMINA_PLAYERBOT_PILOT: pilot ? '1' : '0' }, detached: true, stdio: ['ignore', fd, fd] }); fs.closeSync(fd);
    server = { child, file, closed: new Promise(resolve => child.once('close', resolve)) };
    await poll('world readiness', async () => {
        if (!fs.readFileSync(file, 'utf8').includes('World ready')) return false;
        try { return (await fetch(`http://127.0.0.1:${info.config.web.port}/rs2.cgi`)).ok; } catch { return false; }
    }, 90_000);
    if (pilot) await poll('login service ownership barrier', async () => fs.existsSync(path.join(runtime, 'playerbot-control.sock')) && (await control('status')).ready);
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
async function activate() {
    assert((await control('activate', bot.id)).ok);
    return poll('native world admission', async () => { const s = await control('status'); return s.active === 1 && s.pendingActivation === 0 ? s : false; });
}
async function deactivate() {
    assert((await control('deactivate')).ok);
    const status = await poll('logout/save acknowledgement', async () => { const s = await control('status'); return s.state === 'OFFLINE' ? s : false; });
    assert.equal(ownership(bot.username), 0); return status;
}

try {
    await phase('fresh authenticated world, staged typecheck and progressed native characters', async () => {
        command('scripts/runtime.mjs', ['prepare']); command('scripts/runtime.mjs', ['build']); command('scripts/accounts.mjs', ['init', '--offline-sql']); info = runtimeInfo();
        fs.writeFileSync(path.join(runtime, 'playerbot-acceptance-marker.json'), JSON.stringify({ purpose: 'fresh-playerbot-acceptance' }), { flag: 'wx', mode: 0o600 });
        command('scripts/playerbots.mjs', ['create', '--batch', 'autonomous-pilot', '--count', '3', '--seed', 'pr5-pilot']);
        const suffix = randomBytes(3).toString('hex');
        credentials = { first: { username: `hu${suffix}`, password: randomBytes(9).toString('hex') }, second: { username: `hv${suffix}`, password: randomBytes(9).toString('hex') } }; write('credentials.json', credentials);
        await stopped(store => {
            bot = store.db.prepare('SELECT * FROM bots.playerbot ORDER BY username LIMIT 1').get(); botCredential = loginCredential(store, bot);
            const require = createRequire(path.join(root, 'engine/package.json'));
            for (const account of Object.values(credentials)) {
                const [data] = native(store, 'generate', [{ username: account.username }]);
                store.db.prepare('INSERT INTO account(username,password) VALUES (?,?)').run(account.username, require('bcrypt-ts').hashSync(account.password, 10));
                fs.writeFileSync(path.join(info.engine, `data/players/main/${account.username}.sav`), Buffer.from(data.save, 'base64'), { flag: 'wx', mode: 0o600 });
            }
            const output = command('scripts/fixtures/playerbot-progress.mjs', [], { cwd: info.engine, nodeArgs: ['--import', 'tsx'], input: JSON.stringify({ username: bot.username, save: fs.readFileSync(path.join(info.engine, bot.save_ref)).toString('base64') }) });
            const fixture = JSON.parse(output.slice(output.lastIndexOf('HALLUMINA_FIXTURE=') + 'HALLUMINA_FIXTURE='.length));
            fs.writeFileSync(path.join(info.engine, bot.save_ref), Buffer.from(fixture.progressed, 'base64')); write('save-fixtures.json', fixture);
        });
        command('engine/node_modules/typescript/bin/tsc', ['--noEmit', '-p', info.engine]);
        evidence.errorRecovery = command('scripts/fixtures/playerbot-runtime-errors.mjs', [], { cwd: info.engine, nodeArgs: ['--import', 'tsx'], env: { HALLUMINA_PLAYERBOT_PILOT: '1' }, input: JSON.stringify({ username: bot.username, save: fs.readFileSync(path.join(info.engine, bot.save_ref)).toString('base64') }) });
        evidence.initial = inspect(bot.username, 'initial.json'); evidence.identity = { id: bot.id, username: bot.username, displayName: bot.display_name };
        command('scripts/deploy-rs2b0t.mjs'); command('scripts/verify-deployment.mjs');
        db = new DatabaseSync(path.join(info.engine, 'db.sqlite'), { readOnly: true }); db.exec('PRAGMA busy_timeout=5000');
    });
    await phase('default-off startup and existing private provisioning lock', async () => {
        await start(false); assert(!fs.existsSync(path.join(runtime, 'playerbot-control.sock'))); assert.equal(ownership(bot.username), 0);
        assert(command('scripts/playerbots.mjs', ['audit'], { expect: 1 }).includes('Runtime is locked')); await stop();
    });
    await phase('real headless admission, human observers, collision movement and exclusivity', async () => {
        await start(); const admitted = await activate(); evidence.admitted = admitted;
        assert.deepEqual(admitted.location, evidence.initial.location); assert.equal(ownership(bot.username), info.config.node.id);
        assert.equal((await control('activate', bot.id)).ok, false, 'Duplicate admission accepted');
        assert.equal((await control('activate', '00000000-0000-0000-0000-000000000000')).ok, false, 'Second pilot capacity accepted');
        const { chromium } = createRequire(path.join(root, 'rs2b0t/package.json'))('playwright-core');
        browser = await chromium.launch({ executablePath: process.env.HALLUMINA_CHROMIUM_BIN ?? '/usr/bin/chromium', headless: true, args: ['--disable-dev-shm-usage', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
        const first = await pageFor(credentials.first); await scene(first);
        const second = await pageFor(credentials.second); await scene(second);
        const visible = page => page.evaluate(() => rs2b0t.reader.players());
        const findBot = players => players.find(p => p.name.toLowerCase().replaceAll(' ', '_') === bot.username);
        await poll('bot and ordinary human observer visibility', async () => {
            const players = await visible(first); return findBot(players) && players.some(p => p.name.toLowerCase().replaceAll(' ', '_') === credentials.second.username);
        });
        const samples = [];
        await poll('independent native movement visible in browser', async () => {
            const current = findBot(await visible(first)); if (current) samples.push({ tick: (await control('status')).tick, ...current });
            return samples.length > 5 && new Set(samples.map(p => `${p.tile.x},${p.tile.z}`)).size >= 3;
        });
        evidence.visibility = { samples, humans: await visible(first) };
        const rendered = await first.evaluate(name => {
            const raw = rs2b0t.client; const player = Array.from(raw.players).find(p => p?.name?.toLowerCase().replaceAll(' ', '_') === name);
            return player && { name: player.name, ready: player.ready, combatLevel: player.combatLevel, gender: player.gender, colors: Array.from(player.colour), appearances: Array.from(player.appearance) };
        }, bot.username); write('rendered-appearance.json', rendered); assert(rendered?.ready, 'Native appearance was not decoded');
        // Real native hover/menu, so the screenshot identifies the observed player.
        await poll('visible native display name', async () => {
            const target = findBot(await visible(first)); if (!target) return false;
            const point = await first.evaluate(tile => rs2b0t.reader.projectAreaGameWorld(tile.x, tile.z, 65), target.tile);
            if (!point || point.x < 0 || point.x > 505 || point.y < 0 || point.y > 326) return false;
            await first.locator('canvas#canvas').hover({ position: { x: point.x + 4, y: point.y + 4 } }); await delay(100);
            return first.evaluate(name => rs2b0t.reader.menuEntries().some(entry => entry.toLowerCase().includes(name)), bot.username.replaceAll('_', ' '));
        }, 20_000);
        evidence.nativeDisplayNameMenu = await first.evaluate(() => rs2b0t.reader.menuEntries());
        await first.mouse.down({ button: 'right' }); await first.mouse.up({ button: 'right' }); await delay(100);
        await first.screenshot({ path: path.join(evidenceDir, 'human-observes-headless-player.png') });
        await first.locator('canvas#canvas').hover({ position: { x: 700, y: 470 } }); await delay(200);
        assert(await first.evaluate(() => { const c = rs2b0t.client; return rs2b0t.actions.walkTo(3225 - c.mapBuildBaseX, 3222 - c.mapBuildBaseZ); }));
        await first.waitForFunction(() => rs2b0t.reader.worldTile()?.x === 3225, undefined, { timeout: 20_000 });
        const duplicate = await pageFor(botCredential);
        await duplicate.waitForFunction(() => !rs2b0t.client.ingame && /already logged in/i.test(rs2b0t.client.loginMes1 + ' ' + rs2b0t.client.loginMes2), undefined, { timeout: 20_000 });
        assert.equal(ownership(bot.username), info.config.node.id); await duplicate.close();
        assert.equal((await serviceRequest({ type: 'player_login', ...botCredential, nodeMembers: true, socket: randomBytes(16).toString('hex'), remoteAddress: '127.0.0.1', uid: 0, reconnecting: true, hasSave: true })).response, 3, 'Human reconnect bypassed headless ownership');
        // Observe beyond both native socket timeout thresholds (100 ticks / 60s).
        await poll('healthy headless lifetime beyond socket timeout', async () => { const s = await control('status'); assert.equal(s.active, 1); return s.tick - admitted.tick > 105; }, 80_000);
        evidence.beforeDeactivate = await control('status');
        const sessionToken = db.prepare('SELECT uuid FROM session WHERE account_id=? ORDER BY timestamp DESC LIMIT 1').get(bot.account_id).uuid;
        const unchangedSave = fs.readFileSync(path.join(info.engine, bot.save_ref));
        assert.equal((await serviceRequest({ type: 'player_logout', username: bot.username, headlessSession: sessionToken, save: Buffer.from('invalid-save').toString('base64') })).response, 7, 'Invalid headless save was acknowledged');
        assert.equal(ownership(bot.username), info.config.node.id); assert(fs.readFileSync(path.join(info.engine, bot.save_ref)).equals(unchangedSave));
        // Force a durable-write failure, using only this disposable bot's tokened stage.
        const blockedStage = path.join(info.engine, `${bot.save_ref}.${sessionToken}.pending`);
        fs.mkdirSync(blockedStage, { mode: 0o700 });
        assert((await control('deactivate')).ok);
        await poll('failed native save retains ownership', async () => (await control('status')).metrics.failedSaves > 0);
        const pending = await control('status'); assert.equal(pending.state, 'DEACTIVATING'); assert.equal(pending.active, 0);
        assert.equal(ownership(bot.username), info.config.node.id);
        assert.equal((await control('activate', bot.id)).ok, false, 'Activation accepted while native save pending');
        assert.equal((await serviceRequest({ type: 'player_login', ...botCredential, nodeMembers: true, socket: randomBytes(16).toString('hex'), remoteAddress: '127.0.0.1', uid: 0, reconnecting: true, hasSave: true })).response, 3);
        evidence.pendingSave = pending; fs.rmdirSync(blockedStage);
        const done = await deactivate(); evidence.afterDeactivate = done;
        await poll('native observer removal', async () => !findBot(await visible(first)));
        await first.screenshot({ path: path.join(evidenceDir, 'human-after-headless-logout.png') });
        await logout(first); await logout(second); await browser.close(); browser = null; await stop();
        evidence.saved = inspect(bot.username, 'saved.json');
        assert.notDeepEqual(evidence.saved.location, evidence.initial.location, 'Bot did not retain a changed location');
        for (const field of ['xpTenths', 'levels', 'inventories', 'tutorial']) assert.deepEqual(evidence.saved[field], evidence.initial[field], `${field} changed`);
    });
    await phase('full restart restores saved location and progression; active shutdown saves', async () => {
        await start(); const resumed = await activate(); evidence.resumed = resumed;
        assert.deepEqual(resumed.location, evidence.saved.location, 'Saved position was reset on activation');
        await deactivate(); await stop(); evidence.restarted = inspect(bot.username, 'restarted.json');
        evidence.persistenceComparison = command('scripts/compare-persistence.mjs', [path.join(evidenceDir, 'saved.json'), path.join(evidenceDir, 'restarted.json')]);
        await start(); await activate(); await poll('movement before active shutdown', async () => (await control('status')).metrics.completedMoves > 0);
        evidence.beforeActiveShutdown = await control('status'); await stop();
        assert.equal(ownership(bot.username), 0); evidence.shutdownSaved = inspect(bot.username, 'shutdown-saved.json');
        await start(); const again = await activate(); assert.deepEqual(again.location, evidence.shutdownSaved.location); await deactivate(); await stop();
        // Shutdown during a failed/in-flight logout still waits for the native retry.
        await start(); await activate();
        const token = db.prepare('SELECT uuid FROM session WHERE account_id=? ORDER BY timestamp DESC LIMIT 1').get(bot.account_id).uuid;
        const blocked = path.join(info.engine, `${bot.save_ref}.${token}.pending`); fs.mkdirSync(blocked, { mode: 0o700 });
        await control('deactivate'); await poll('in-flight shutdown save failure', async () => (await control('status')).metrics.failedSaves > 0);
        fs.rmdirSync(blocked); await stop(); assert.equal(ownership(bot.username), 0);
        assert.equal(db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n, 0);
    });
    await phase('eligibility and corrupt saves fail closed without account or save rewrites', async () => {
        const original = fs.readFileSync(path.join(info.engine, bot.save_ref));
        const fixtures = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'save-fixtures.json')));
        for (const scenario of ['missing', 'missing-account', 'disabled', 'banned', 'staff', 'missing-save', 'checksum', 'structural']) {
            await stopped(store => {
                if (scenario === 'missing-account') store.db.prepare('UPDATE bots.playerbot SET account_id=-1 WHERE id=?').run(bot.id);
                if (scenario === 'disabled') store.db.prepare('UPDATE bots.playerbot SET enabled=0 WHERE id=?').run(bot.id);
                if (scenario === 'banned') store.db.prepare('UPDATE account SET banned_until=? WHERE id=?').run('2099-01-01', bot.account_id);
                if (scenario === 'staff') store.db.prepare('UPDATE account SET staffmodlevel=2 WHERE id=?').run(bot.account_id);
                if (scenario === 'missing-save') fs.renameSync(path.join(info.engine, bot.save_ref), path.join(info.engine, bot.save_ref) + '.held');
                if (['checksum', 'structural'].includes(scenario)) fs.writeFileSync(path.join(info.engine, bot.save_ref), Buffer.from(fixtures[scenario === 'checksum' ? 'corrupt' : 'structural'], 'base64'));
            });
            await start(); assert((await control('activate', scenario === 'missing' ? '00000000-0000-0000-0000-000000000000' : bot.id)).ok);
            await poll(`${scenario} rejection`, async () => (await control('status')).state === 'OFFLINE'); assert.equal(ownership(bot.username), 0); await stop();
            await stopped(store => {
                if (scenario === 'missing-account') store.db.prepare('UPDATE bots.playerbot SET account_id=? WHERE id=?').run(bot.account_id, bot.id);
                if (scenario === 'disabled') store.db.prepare('UPDATE bots.playerbot SET enabled=1 WHERE id=?').run(bot.id);
                if (scenario === 'banned') store.db.prepare('UPDATE account SET banned_until=NULL WHERE id=?').run(bot.account_id);
                if (scenario === 'staff') store.db.prepare('UPDATE account SET staffmodlevel=0 WHERE id=?').run(bot.account_id);
                if (scenario === 'missing-save') fs.renameSync(path.join(info.engine, bot.save_ref) + '.held', path.join(info.engine, bot.save_ref));
                if (['checksum', 'structural'].includes(scenario)) {
                    assert(fs.readFileSync(path.join(info.engine, bot.save_ref)).equals(Buffer.from(fixtures[scenario === 'checksum' ? 'corrupt' : 'structural'], 'base64')), 'Rejected save was overwritten');
                    fs.writeFileSync(path.join(info.engine, bot.save_ref), original);
                }
            });
        }
        assert(fs.readFileSync(path.join(info.engine, bot.save_ref)).equals(original));
        evidence.audit = parse(command('scripts/playerbots.mjs', ['audit'])); assert(evidence.audit.ok);
    });
    await phase('original native client, rs2b0t, negative authentication and MultiBox regressions', async () => {
        await start();
        for (const mode of ['native', 'bot', 'multibox']) command('scripts/browser-acceptance.mjs', [mode], { env: { HALLUMINA_CREDENTIALS_FILE: path.join(evidenceDir, 'credentials.json') } });
        await stop();
    });
    await phase('stopped-world overlay rollback/reinstall preserves all native persistence', async () => {
        const files = ['engine/db.sqlite', 'playerbots/registry.sqlite', 'playerbots/credentials.key', 'engine/data/config/private.pem', 'engine/data/config/public.pem', ...fs.readdirSync(path.join(info.engine, 'data/players/main')).filter(name => name.endsWith('.sav')).map(name => 'engine/data/players/main/' + name)];
        const snapshot = () => files.map(file => createHash('sha256').update(fs.readFileSync(path.join(runtime, file))).digest('hex'));
        const before = snapshot();
        command('scripts/playerbot-overlay.mjs', ['rollback', runtime + '-rollback-backup']); assert.deepEqual(snapshot(), before);
        command('scripts/runtime.mjs', ['start'], { expect: 1, env: { HALLUMINA_PLAYERBOT_PILOT: '1' } });
        await start(false); await stop(); assert.deepEqual(snapshot(), before);
        command('scripts/playerbot-overlay.mjs', ['install', runtime + '-install-backup']); assert.deepEqual(snapshot(), before);
        await start(); assert.equal((await control('status')).active, 0); await stop();
        assert.deepEqual(snapshot(), before); evidence.rollbackPersistencePreserved = true;
    });
    evidence.result = 'PASS'; console.log(`PASS: autonomous playerbot evidence at ${evidenceDir}`);
} catch (error) {
    evidence.result = 'FAIL'; evidence.error = error.message; throw error;
} finally {
    await browser?.close().catch(() => {}); await stop().catch(error => { evidence.shutdownError = error.message; }); db?.close(); persist();
}
