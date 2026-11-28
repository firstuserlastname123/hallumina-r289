// Fresh disposable worlds only. No autonomous gameplay or population activation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { root, manifest } from './verify-upstreams.mjs';
import { externalPath, runtimeInfo, lock, assertStopped } from './runtime-lib.mjs';
import { openStore, digest, loginCredential, native } from '../hallumina/playerbots/store.mjs';
import { loadCatalog } from '../hallumina/playerbots/catalog.mjs';

assert(process.argv.slice(2).every(arg => arg === '--bulk'), 'Usage: playerbot-acceptance.mjs [--bulk]');
const bulk = process.argv.includes('--bulk');
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert(!fs.existsSync(runtime), 'Acceptance requires a NEW external runtime; existing worlds are protected.');
const evidenceDir = runtime + '-evidence';
fs.mkdirSync(evidenceDir, { mode: 0o700 });
const evidence = { started: new Date().toISOString(), mode: bulk ? 'bulk-1000' : 'integration-25', pins: manifest.upstreams, phases: [], result: 'RUNNING' };
const started = performance.now();
let info, server, browser, page, credentials;
const write = (name, data) => fs.writeFileSync(path.join(evidenceDir, name), JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
const persist = () => { evidence.durationMs = Math.round(performance.now() - started); write('result.json', evidence); };
function command(script, args = [], { timeout = 300_000, expect = 0, env = {}, nodeArgs = [] } = {}) {
    const file = path.join(evidenceDir, `${path.basename(script)}-${Date.now()}.log`);
    const fd = fs.openSync(file, 'wx', 0o600);
    let result;
    try { result = spawnSync(process.execPath, [...nodeArgs, path.join(root, script), ...args], { cwd: root, env: { ...process.env, ...env }, stdio: ['ignore', fd, fd], timeout }); }
    finally { fs.closeSync(fd); }
    assert(!result.error && result.status === expect, `${script} failed (${result.error?.message ?? result.status}); see ${file}`);
    return fs.readFileSync(file, 'utf8');
}
function parse(output) { return JSON.parse(output.slice(output.indexOf('{'))); }
async function phase(name, fn) {
    console.log(`Playerbot acceptance: ${name}`);
    const at = performance.now();
    try { await fn(); evidence.phases.push({ name, result: 'PASS', durationMs: Math.round(performance.now() - at) }); }
    catch (error) { evidence.phases.push({ name, result: 'FAIL', error: error.message, durationMs: Math.round(performance.now() - at) }); throw error; }
    finally { persist(); }
}
async function stopped(fn, write = false) {
    const release = lock(runtime);
    let store;
    try { await assertStopped(info.config); store = openStore(info, { write }); return await fn(store); }
    finally { store?.close(); release(); }
}
async function poll(label, fn, timeout = 90_000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        if (server) assert(server.child.exitCode === null && server.child.signalCode === null, `Server exited during ${label}; see ${server.file}`);
        if (await fn()) return;
        await delay(250);
    }
    throw new Error(`${label} timed out`);
}
async function startServer() {
    const file = path.join(evidenceDir, `server-${Date.now()}.log`);
    const fd = fs.openSync(file, 'wx', 0o600);
    const child = spawn(process.execPath, [path.join(root, 'scripts/runtime.mjs'), 'start'], { cwd: root, env: process.env, detached: true, stdio: ['ignore', fd, fd] });
    fs.closeSync(fd);
    server = { child, file, closed: new Promise(resolve => child.once('close', resolve)) };
    await poll('world and web readiness', async () => {
        if (!fs.readFileSync(file, 'utf8').includes('World ready')) return false;
        try { return (await fetch(`http://127.0.0.1:${info.config.web.port}/rs2.cgi`, { signal: AbortSignal.timeout(1000) })).ok; }
        catch { return false; }
    });
}
async function stopServer() {
    if (!server) return;
    const owned = server;
    owned.child.kill('SIGTERM');
    let timer;
    try {
        await Promise.race([owned.closed, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Graceful world shutdown timed out')), 45_000); })]);
        assert.equal(owned.child.exitCode, 0, `Unclean shutdown; see ${owned.file}`);
        const log = fs.readFileSync(owned.file, 'utf8');
        assert(log.includes('Server shutdown complete'));
        assert(!/Invalid save file|Incorrect save checksum|Player script error|Uncaught exception|Unhandled Rejection/.test(log), `Runtime/save errors; see ${owned.file}`);
    } catch (error) { try { process.kill(-owned.child.pid, 'SIGKILL'); } catch { /* owned process already exited */ } throw error; }
    finally { clearTimeout(timer); server = null; }
}
async function login(account) {
    await page.goto(`http://127.0.0.1:${info.config.web.port}/bot.html`);
    await page.waitForFunction(() => globalThis.rs2b0t?.client.constructor.loopCycle > 10, undefined, { timeout: 60_000 });
    assert(await page.evaluate(c => rs2b0t.actions.login(c.username, c.password), account));
    await page.waitForFunction(() => rs2b0t.client.ingame && rs2b0t.client.sceneState === 2 && rs2b0t.reader.statsReady(), undefined, { timeout: 30_000 });
    await delay(1500);
    assert.equal(await page.evaluate(() => rs2b0t.client.staffmodlevel), 0, 'Generated account must have ordinary client rights.');
}
async function logout() {
    await page.evaluate(async () => { rs2b0t.setAutoLogin(false); rs2b0t.runner.stop('Manual acceptance logout'); rs2b0t.actions.closeModal(); await __rs2b0t.Game.openSideTab(10); });
    await delay(400);
    assert(await page.evaluate(() => rs2b0t.actions.ifButton(2458)));
    await page.waitForFunction(() => !rs2b0t.client.ingame, undefined, { timeout: 20_000 });
}
function inspect(username) { return parse(command('scripts/persistence.mjs', ['inspect', username], { timeout: 30_000 })); }

try {
    await phase('fresh runtime, pinned build and native SQLite schema', async () => {
        command('scripts/runtime.mjs', ['prepare']);
        command('scripts/runtime.mjs', ['build']);
        command('scripts/accounts.mjs', ['init', '--offline-sql']);
        info = runtimeInfo();
        write('runtime-mode.json', { production: info.config.node.production, debug: info.config.node.debug, xpRate: info.config.node.xpRate, profile: info.config.node.profile, login: info.config.login.enabled });
        fs.writeFileSync(path.join(runtime, 'playerbot-acceptance-marker.json'), JSON.stringify({ purpose: 'fresh-playerbot-acceptance' }), { mode: 0o600 });
    });
    if (bulk) {
        let before, expectedHuman;
        await phase('ordinary non-bot preservation fixture', async () => {
            // A separate native character and account, deliberately outside the catalog.
            await stopped(store => {
                const [data] = native(store, 'generate', [{ username: 'human_guard' }]);
                const require = createRequire(path.join(root, 'engine/package.json'));
                store.db.prepare('INSERT INTO account (username,password) VALUES (?,?)').run('human_guard', require('bcrypt-ts').hashSync('disposable-fixture', 10));
                const file = path.join(info.engine, 'data/players/main/human_guard.sav');
                fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
                fs.writeFileSync(file, Buffer.from(data.save, 'base64'), { flag: 'wx', mode: 0o600 });
                expectedHuman = { row: store.db.prepare("SELECT * FROM account WHERE username='human_guard'").get(), save: digest(fs.readFileSync(file)) };
            }, true);
        });
        await phase('1000 native accounts, metadata records and character saves', () => {
            const at = performance.now();
            const result = parse(command('scripts/playerbots.mjs', ['create', '--batch', 'bulk-1000', '--count', '1000', '--seed', 'r289-bulk'], { timeout: 300_000 }));
            assert.equal(result.successful, 1000); assert.equal(result.failed, 0); assert.equal(result.skipped, 0);
            evidence.provisioning = { ...result, durationMs: Math.round(performance.now() - at) };
        });
        await phase('all 1000 saves audit, distribution, idempotency and preserved human', async () => {
            const result = parse(command('scripts/playerbots.mjs', ['audit']));
            assert(result.ok); assert.equal(result.nativeSavesChecked, 1000); evidence.auditBeforeRestart = result;
            before = await stopped(store => {
                const rows = store.db.prepare('SELECT * FROM bots.playerbot ORDER BY username').all();
                assert.deepEqual(rows.map(row => row.username), loadCatalog().map(row => row.username).sort());
                assert.equal(new Set(rows.map(row => row.account_id)).size, 1000);
                const distribution = Object.fromEntries(Object.entries(Object.groupBy(rows, row => row.archetype)).map(([key, value]) => [key, value.length]));
                evidence.distribution = distribution;
                const saves = rows.map(row => ({ ref: row.save_ref, hash: digest(fs.readFileSync(path.join(info.engine, row.save_ref))) }));
                return { rows, saves };
            });
            const retry = parse(command('scripts/playerbots.mjs', ['resume', '--batch', 'bulk-1000']));
            assert.equal(retry.existing, 1000); assert.equal(retry.successful, 0); assert.equal(retry.failed, 0);
            evidence.retry = retry;
        });
        await phase('full server restart without activating the population', async () => { await startServer(); await delay(1500); await stopServer(); await startServer(); await delay(1500); await stopServer(); });
        await phase('1000 identities and save bytes survive restart', async () => {
            evidence.auditAfterRestart = parse(command('scripts/playerbots.mjs', ['audit']));
            assert(evidence.auditAfterRestart.ok);
            await stopped(store => {
                const rows = store.db.prepare('SELECT * FROM bots.playerbot ORDER BY username').all();
                assert.deepEqual(rows, before.rows);
                for (const save of before.saves) assert.equal(digest(fs.readFileSync(path.join(info.engine, save.ref))), save.hash);
                assert.deepEqual(store.db.prepare("SELECT * FROM account WHERE username='human_guard'").get(), expectedHuman.row);
                assert.equal(digest(fs.readFileSync(path.join(info.engine, 'data/players/main/human_guard.sav'))), expectedHuman.save);
                assert.equal(store.db.prepare('SELECT count(*) AS n FROM account').get().n, 1001);
                assert.equal(store.db.prepare('SELECT count(*) AS n FROM account_login WHERE logged_in<>0').get().n, 0);
                evidence.storage = {
                    nativeSavesBytes: rows.reduce((sum, row) => sum + fs.statSync(path.join(info.engine, row.save_ref)).size, 0),
                    registryBytes: fs.statSync(path.join(runtime, 'playerbots/registry.sqlite')).size,
                    nativeDatabaseBytes: fs.statSync(path.join(info.engine, 'db.sqlite')).size,
                    credentialKeyBytes: fs.statSync(path.join(runtime, 'playerbots/credentials.key')).size
                };
            });
        });
    } else {
        await phase('25-account integration, collisions, retries and interrupted-save recovery', () => { command('scripts/playerbots.integration.test.mjs', [], { timeout: 360_000, nodeArgs: ['--test'] }); });
        await phase('unchanged original rs2b0t deployment', () => { command('scripts/deploy-rs2b0t.mjs'); command('scripts/verify-deployment.mjs'); });
        await stopped(store => {
            const rows = store.db.prepare("SELECT * FROM bots.playerbot WHERE enabled=1 AND provisioning_state='ready' ORDER BY created_at LIMIT 2").all();
            assert.equal(rows.length, 2);
            credentials = { first: loginCredential(store, rows[0]), second: loginCredential(store, rows[1]) };
        });
        const credentialsFile = path.join(evidenceDir, 'credentials.json');
        write('credentials.json', credentials); // disposable acceptance only, 0600; never logged or committed
        await phase('normal browser authentication, native scene and manual step', async () => {
            await startServer();
            const refusal = command('scripts/playerbots.mjs', ['create', '--batch', 'unsafe', '--count', '1'], { expect: 1 });
            assert(refusal.includes('Runtime is locked'), 'Active world must refuse account mutations.');
            const { chromium } = createRequire(path.join(root, 'rs2b0t/package.json'))('playwright-core');
            browser = await chromium.launch({ executablePath: process.env.HALLUMINA_CHROMIUM_BIN ?? '/usr/bin/chromium', headless: true, args: ['--disable-dev-shm-usage', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
            page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            const origin = `http://127.0.0.1:${info.config.web.port}`;
            await page.route('**/*', route => { const url = route.request().url(); return url.startsWith(origin + '/') || url.startsWith('blob:') || url.startsWith('data:') ? route.continue() : route.abort(); });
            await login(credentials.first);
            const initial = await page.evaluate(() => rs2b0t.reader.worldTile());
            assert.deepEqual(initial, { x: 3222, z: 3222, level: 0 });
            assert.equal(await page.evaluate(() => rs2b0t.reader.modals().main), -1);
            assert(await page.evaluate(() => { const t = rs2b0t.reader.worldTile(), c = rs2b0t.client; return rs2b0t.actions.walkTo(t.x + 1 - c.mapBuildBaseX, t.z - c.mapBuildBaseZ); }));
            await page.waitForFunction(() => rs2b0t.reader.worldTile()?.x === 3223, undefined, { timeout: 15_000 });
            evidence.manualMovement = { before: initial, after: await page.evaluate(() => rs2b0t.reader.worldTile()) };
            await page.screenshot({ path: path.join(evidenceDir, 'generated-player.png') });
            await logout(); await browser.close(); browser = null; await stopServer();
            assert.deepEqual(errors, []);
            evidence.saved = inspect(credentials.first.username); write('saved.json', evidence.saved);
        });
        await phase('full restart, ordinary relogin/logout and authoritative state comparison', async () => {
            await startServer();
            const { chromium } = createRequire(path.join(root, 'rs2b0t/package.json'))('playwright-core');
            browser = await chromium.launch({ executablePath: process.env.HALLUMINA_CHROMIUM_BIN ?? '/usr/bin/chromium', headless: true, args: ['--disable-dev-shm-usage'] });
            page = await browser.newPage();
            await login(credentials.first);
            assert.deepEqual(await page.evaluate(() => rs2b0t.reader.worldTile()), evidence.manualMovement.after);
            await logout(); await browser.close(); browser = null; await stopServer();
            evidence.restarted = inspect(credentials.first.username); write('restarted.json', evidence.restarted);
            assert.deepEqual(evidence.restarted.location, evidence.saved.location);
            write('compare-result.json', { output: command('scripts/compare-persistence.mjs', [path.join(evidenceDir, 'saved.json'), path.join(evidenceDir, 'restarted.json')]) });
        });
        await phase('native client, negative authentication and actual MultiBox regressions', async () => {
            await startServer();
            for (const mode of ['native', 'bot', 'multibox']) {
                command('scripts/browser-acceptance.mjs', [mode], { timeout: 120_000, env: { HALLUMINA_CREDENTIALS_FILE: credentialsFile } });
                evidence[mode] = JSON.parse(fs.readFileSync(path.join(runtime, `acceptance-${mode}.json`)));
                if (mode !== 'multibox') await delay(16_000); // preserve native device-login throttle
            }
            await stopServer();
            evidence.finalAudit = parse(command('scripts/playerbots.mjs', ['audit']));
            assert(evidence.finalAudit.ok); assert.equal(evidence.finalAudit.playerbots, 25);
        });
    }
    evidence.result = 'PASS';
} catch (error) {
    evidence.result = 'FAIL'; evidence.error = error.message;
    if (page && !page.isClosed()) await page.screenshot({ path: path.join(evidenceDir, 'failure.png') }).catch(() => {});
    process.exitCode = 1;
} finally {
    await browser?.close();
    try { await stopServer(); } catch (error) { evidence.result = 'FAIL'; evidence.shutdownError = error.message; process.exitCode = 1; }
    persist();
    console.log(`${evidence.result}; evidence: ${path.join(evidenceDir, 'result.json')}`);
}
