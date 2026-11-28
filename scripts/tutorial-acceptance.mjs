// Browser gameplay plus stopped-world deployment checks. NEW external world only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { root, manifest } from './verify-upstreams.mjs';
import { runtimeInfo, externalPath, sha256 } from './runtime-lib.mjs';
import { guidePath } from '../hallumina/tutorial-skip.mjs';

assert.equal(process.argv.length, 2, 'Usage: tutorial-acceptance.mjs (fresh disposable runtime only)');
const runtime = externalPath(process.env.HALLUMINA_RUNTIME_DIR);
assert(!fs.existsSync(runtime), 'Acceptance requires a NEW external runtime; existing worlds are protected.');
const evidenceDir = runtime + '-evidence';
fs.mkdirSync(evidenceDir, { mode: 0o700 });
const evidence = { started: new Date().toISOString(), pins: manifest.upstreams, phases: [], result: 'RUNNING' };
const write = (name, data) => fs.writeFileSync(path.join(evidenceDir, name), JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
const suffix = randomBytes(3).toString('hex');
const credentials = Object.fromEntries(['accept', 'decline', 'completed'].map((name, i) => [name, { username: `t${i}${suffix}`, password: randomBytes(9).toString('hex') }]));
write('credentials.json', credentials);
let info, server, browser, page;
const started = performance.now();
function command(script, args = [], env = {}) {
    const file = path.join(evidenceDir, `${path.basename(script)}-${Date.now()}.log`);
    const fd = fs.openSync(file, 'wx', 0o600);
    let result;
    try { result = spawnSync(process.execPath, [path.join(root, script), ...args], { cwd: root, env: { ...process.env, ...env }, stdio: ['ignore', fd, fd], timeout: 300_000 }); }
    finally { fs.closeSync(fd); }
    assert(!result.error && result.status === 0, `${script} failed (${result.error?.message ?? result.status}); see ${file}`);
    return fs.readFileSync(file, 'utf8');
}
const persist = () => { evidence.durationMs = Math.round(performance.now() - started); write('result.json', evidence); };
async function phase(name, fn) {
    console.log(`Tutorial acceptance: ${name}`);
    const at = performance.now();
    try { await fn(); evidence.phases.push({ name, result: 'PASS', durationMs: Math.round(performance.now() - at) }); }
    catch (error) { evidence.phases.push({ name, result: 'FAIL', error: error.message }); throw error; }
    finally { persist(); }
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
async function start() {
    assert(info.config.node.production && !info.config.node.debug && info.config.login.enabled);
    const file = path.join(evidenceDir, `server-${Date.now()}.log`);
    const fd = fs.openSync(file, 'wx', 0o600);
    const env = { ...process.env }; delete env.HALLUMINA_UPSTREAM_TUTORIAL_FIXTURE;
    const child = spawn(process.execPath, [path.join(root, 'scripts/runtime.mjs'), 'start'], { cwd: root, env, detached: true, stdio: ['ignore', fd, fd] });
    fs.closeSync(fd);
    server = { child, file, closed: new Promise(resolve => child.once('close', resolve)) };
    await poll('World and web ready', async () => {
        if (!fs.readFileSync(file, 'utf8').includes('World ready')) return false;
        try { return (await fetch(`http://127.0.0.1:${info.config.web.port}/bot.html`, { signal: AbortSignal.timeout(1000) })).ok; }
        catch { return false; }
    });
}
async function stop() {
    if (!server) return;
    const owned = server;
    owned.child.kill('SIGTERM');
    let timer;
    try {
        await Promise.race([owned.closed, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Graceful shutdown timed out')), 45_000); })]);
        assert.equal(owned.child.exitCode, 0, `Unclean shutdown; see ${owned.file}`);
        const log = fs.readFileSync(owned.file, 'utf8');
        assert(log.includes('Server shutdown complete'));
        assert(!/Invalid save file|Incorrect save checksum|Player script error|Uncaught exception|Unhandled Rejection/.test(log), `Runtime/save errors; see ${owned.file}`);
    } catch (error) { try { process.kill(-owned.child.pid, 'SIGKILL'); } catch { /* already exited */ } throw error; }
    finally { clearTimeout(timer); server = null; }
}
async function login(account) {
    await page.goto(`http://127.0.0.1:${info.config.web.port}/bot.html`);
    await page.waitForFunction(() => globalThis.rs2b0t?.client.constructor.loopCycle > 10, undefined, { timeout: 60_000 });
    assert(await page.evaluate(c => rs2b0t.actions.login(c.username, c.password), account));
    await page.waitForFunction(() => rs2b0t.client.ingame && rs2b0t.client.sceneState === 2 && rs2b0t.reader.statsReady(), undefined, { timeout: 30_000 });
    await delay(1500);
    assert.equal(await page.evaluate(() => rs2b0t.client.staffmodlevel), 0);
}
async function logout() {
    await page.evaluate(async () => { rs2b0t.setAutoLogin(false); rs2b0t.actions.closeModal(); await __rs2b0t.Game.openSideTab(10); });
    await delay(400);
    assert(await page.evaluate(() => rs2b0t.actions.ifButton(2458)));
    await page.waitForFunction(() => !rs2b0t.client.ingame, undefined, { timeout: 20_000 });
    await delay(1000); // login worker acknowledges the native save
}
async function talk() {
    assert(await page.evaluate(() => __rs2b0t.Npcs.query().name('RuneScape Guide').nearest()?.interact('Talk-to')));
    await page.waitForFunction(() => __rs2b0t.ChatDialog.canContinue(), undefined, { timeout: 15_000 });
    return page.evaluate(() => __rs2b0t.ChatDialog.texts().join(' '));
}
async function designAndChoose(account, accept) {
    await login(account);
    const mapping = fs.readFileSync(path.join(runtime, 'content/pack/interface.pack'), 'utf8');
    const id = Number(mapping.match(/^(\d+)=player_kit:accept$/m)?.[1]);
    assert(Number.isInteger(id));
    assert(await page.evaluate(id => rs2b0t.actions.ifButton(id), id));
    await page.waitForFunction(() => rs2b0t.reader.modals().main === -1);
    assert((await talk()).includes('Do you want to skip the tutorial?'));
    await page.evaluate(() => __rs2b0t.ChatDialog.continue());
    await page.waitForFunction(() => __rs2b0t.ChatDialog.options().includes('Yes please.'));
    assert.deepEqual(await page.evaluate(() => __rs2b0t.ChatDialog.options()), ['Yes please.', 'No, thank you.']);
    await page.screenshot({ path: path.join(evidenceDir, `${accept ? 'yes' : 'no'}-choice.png`) });
    await page.evaluate(accept => __rs2b0t.ChatDialog.chooseOption(accept ? 'Yes please.' : 'No, thank you.'), accept);
    if (accept) {
        await page.waitForFunction(() => { const t = rs2b0t.reader.worldTile(); return t?.x === 3222 && t.z === 3222 && rs2b0t.client.sceneState === 2; }, undefined, { timeout: 20_000 });
        await delay(1500);
        assert.equal(await page.evaluate(() => rs2b0t.reader.modals().main), -1);
        assert(!await page.evaluate(() => __rs2b0t.ChatDialog.canContinue()));
        // Normal interfaces and world interaction must work after the jump.
        assert(await page.evaluate(() => { const c = rs2b0t.client; return rs2b0t.actions.walkTo(3223 - c.mapBuildBaseX, 3222 - c.mapBuildBaseZ); }));
        await page.waitForFunction(() => rs2b0t.reader.worldTile()?.x === 3223);
    } else {
        await page.waitForFunction(() => __rs2b0t.ChatDialog.texts().join(' ').includes('Greetings!'));
        const dialogue = [];
        for (let i = 0; i < 5; i++) {
            await page.waitForFunction(() => __rs2b0t.ChatDialog.canContinue());
            dialogue.push(await page.evaluate(() => __rs2b0t.ChatDialog.texts().join(' ')));
            await page.evaluate(() => __rs2b0t.ChatDialog.continue());
            await delay(700);
        }
        evidence.declineDialogue = dialogue;
        assert(dialogue.at(-1).includes('first instructor'));
        // Native door interaction proves the next upstream tutorial stage works.
        assert(await page.evaluate(() => __rs2b0t.Locs.query().name('Door').action('Open').nearest()?.interact('Open')));
        await page.waitForFunction(() => { const t = rs2b0t.reader.worldTile(); return t?.x >= 3098 && t.z === 3107; }, undefined, { timeout: 15_000 });
        await delay(1500); // complete the native door's suspended teleport
    }
    assert.equal(await page.evaluate(() => rs2b0t.client.staffmodlevel), 0);
    await page.screenshot({ path: path.join(evidenceDir, `${accept ? 'lumbridge' : 'tutorial'}-${account.username}.png`) });
    await logout();
}
function inspect(account, label) {
    const output = command('scripts/persistence.mjs', ['inspect', account.username]);
    const value = JSON.parse(output.slice(output.indexOf('{')));
    write(label + '.json', value);
    return value;
}
function hashes(directory) {
    const result = {};
    function visit(relative) {
        if (relative === '.hallumina-operation.lock' || /^(engine\/node_modules|rs2b0t-build-[^/]+)(\/|$)/.test(relative)) return;
        const file = path.join(directory, relative);
        const stat = fs.lstatSync(file);
        assert(!stat.isSymbolicLink());
        if (stat.isDirectory()) for (const name of fs.readdirSync(file)) visit(path.join(relative, name));
        else result[relative] = sha256(file);
    }
    visit(''); return result;
}
function deploy(mode, label) {
    const before = hashes(runtime);
    const backup = path.join(evidenceDir, label + '-backup');
    command('scripts/tutorial-skip.mjs', [mode, backup]);
    assert.deepEqual(hashes(backup), before, 'Full backup must match every stopped runtime file.');
    const after = hashes(runtime);
    const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(file => before[file] !== after[file]).sort();
    assert(changed.every(file => [guidePath, 'hallumina-content.json', 'engine/data/pack/server/script.dat', 'engine/data/pack/server/script.idx'].includes(file)), `Unexpected deployment writes: ${changed}`);
    evidence[label] = { changed, backupVerified: true };
}
try {
    await phase('fresh pinned runtime, native schema and original clients', async () => {
        command('scripts/runtime.mjs', ['prepare']); command('scripts/runtime.mjs', ['build']);
        command('scripts/accounts.mjs', ['init', '--offline-sql']);
        command('scripts/deploy-rs2b0t.mjs'); command('scripts/verify-deployment.mjs');
        info = runtimeInfo();
        write('runtime-mode.json', { production: info.config.node.production, debug: info.config.node.debug, login: info.config.login.enabled, fixture: false });
        fs.writeFileSync(path.join(runtime, 'tutorial-acceptance-marker.json'), JSON.stringify({ purpose: 'fresh-tutorial-acceptance' }), { mode: 0o600 });
        const { chromium } = createRequire(path.join(root, 'rs2b0t/package.json'))('playwright-core');
        browser = await chromium.launch({ executablePath: process.env.HALLUMINA_CHROMIUM_BIN ?? '/usr/bin/chromium', headless: true, args: ['--disable-dev-shm-usage', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
        page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
        evidence.browserErrors = [];
        page.on('pageerror', error => evidence.browserErrors.push(error.message));
        const origin = `http://127.0.0.1:${info.config.web.port}/`;
        await page.route('**/*', route => route.request().url().startsWith(origin) || /^(blob:|data:)/.test(route.request().url()) ? route.continue() : route.abort());
    });
    await phase('A: production Yes, starter supplies, ordinary rights and movement', async () => {
        await start(); await designAndChoose(credentials.accept, true); await stop();
        evidence.accepted = inspect(credentials.accept, 'accepted');
        assert.equal(evidence.accepted.tutorial, 1000);
        assert.equal(evidence.accepted.inventories.inv.filter(Boolean).length, 18);
        assert.deepEqual(Object.fromEntries(evidence.accepted.inventories.inv.filter(Boolean).map(item => [item.name, item.count])), {
            bronze_axe: 1, tinderbox: 1, net: 1, shrimp: 1, bucket_empty: 1, pot_empty: 1,
            bread: 1, bronze_pickaxe: 1, bronze_dagger: 1, bronze_sword: 1, wooden_shield: 1,
            shortbow: 1, bronze_arrow: 25, airrune: 25, mindrune: 15, waterrune: 6, earthrune: 4, bodyrune: 2
        });
        assert.equal(evidence.accepted.inventories.bank.filter(Boolean).length, 1);
        assert.deepEqual(evidence.accepted.inventories.bank.find(Boolean), { id: 995, count: 25, name: 'coins' });
        assert.equal(evidence.accepted.inventories.worn.filter(Boolean).length, 0);
    });
    await phase('B: production No, unchanged welcome dialogue and native door progression', async () => {
        await start(); await designAndChoose(credentials.decline, false); await stop();
        evidence.declined = inspect(credentials.decline, 'declined');
        assert.equal(evidence.declined.tutorial, 10);
        assert.equal(evidence.declined.inventories.inv?.filter(Boolean).length ?? 0, 0);
        assert.equal(evidence.declined.inventories.bank?.filter(Boolean).length ?? 0, 0);
    });
    await phase('C: completed account progression fixture and stale-choice interpreter guards', async () => {
        await start(); await designAndChoose(credentials.completed, true); await stop();
        const saveFile = path.join(info.engine, `data/players/main/${credentials.completed.username}.sav`);
        const result = spawnSync(process.execPath, ['--import', 'tsx', path.join(root, 'scripts/fixtures/tutorial-state.mjs')], {
            cwd: info.engine, input: JSON.stringify({ username: credentials.completed.username, save: fs.readFileSync(saveFile).toString('base64') }), encoding: 'utf8', timeout: 60_000, maxBuffer: 8 * 1024 * 1024
        });
        fs.writeFileSync(path.join(evidenceDir, 'fixture.log'), result.stdout + result.stderr, { mode: 0o600 });
        assert.equal(result.status, 0, 'Native test fixture failed; see fixture.log');
        const fixture = JSON.parse(result.stdout.split('HALLUMINA_TUTORIAL_FIXTURE=')[1]);
        evidence.staleChoiceGuards = fixture.staleChoiceGuards;
        fs.writeFileSync(saveFile, Buffer.from(fixture.progressed, 'base64'), { mode: 0o600 });
        evidence.progressed = inspect(credentials.completed, 'progressed');
        await start(); await login(credentials.completed);
        assert(!(await talk()).includes('skip the tutorial'));
        assert(await page.evaluate(() => __rs2b0t.ChatDialog.texts().join(' ').includes('Welcome back')));
        // Talking can walk toward the roaming NPC. Return through ordinary
        // movement before comparing the complete saved position and belongings.
        await page.evaluate(() => rs2b0t.actions.closeModal());
        assert(await page.evaluate(() => { const c = rs2b0t.client; return rs2b0t.actions.walkTo(3094 - c.mapBuildBaseX, 3106 - c.mapBuildBaseZ); }));
        await page.waitForFunction(() => { const t = rs2b0t.reader.worldTile(); return t?.x === 3094 && t.z === 3106; });
        await logout(); await stop();
        inspect(credentials.completed, 'completed-after-guide');
        command('scripts/compare-persistence.mjs', [path.join(evidenceDir, 'progressed.json'), path.join(evidenceDir, 'completed-after-guide.json')]);
    });
    await phase('stopped existing-world disable/enable/repeat, full backups and exact write scope', async () => {
        command('scripts/playerbots.mjs', ['create', '--batch', 'tutorial-compat', '--count', '1', '--seed', 'tutorial-compat']);
        command('scripts/playerbots.mjs', ['audit']);
        deploy('disable', 'disabled');
        command('scripts/runtime.mjs', ['build']); // respects the persisted opt-out
        assert(!fs.readFileSync(path.join(runtime, guidePath), 'utf8').includes('// Hallumina:'));
        deploy('enable', 'enabled'); deploy('enable', 'repeated');
        command('scripts/playerbots.mjs', ['audit']);
        command('scripts/verify-deployment.mjs');
    });
    await phase('full restart: accepted, declined and progressed accounts retain state', async () => {
        await start();
        for (const [name, account] of Object.entries(credentials)) {
            await login(account);
            await logout();
            await delay(16_000); // preserve native per-device login throttling
        }
        await stop();
        for (const [name, account] of Object.entries(credentials)) {
            inspect(account, name + '-restarted');
            const before = { accept: 'accepted', decline: 'declined', completed: 'completed-after-guide' }[name];
            command('scripts/compare-persistence.mjs', [path.join(evidenceDir, before + '.json'), path.join(evidenceDir, name + '-restarted.json')]);
        }
        const db = new DatabaseSync(path.join(info.engine, 'db.sqlite'), { readOnly: true });
        try { assert(db.prepare('SELECT staffmodlevel FROM account').all().every(row => row.staffmodlevel === 0)); }
        finally { db.close(); }
        assert.deepEqual(evidence.browserErrors, []);
    });
    await phase('full backup restore into a new stopped directory', async () => {
        const restored = runtime + '-restored';
        const backup = path.join(evidenceDir, 'disabled-backup');
        command('scripts/restore.mjs', [backup], { HALLUMINA_RUNTIME_DIR: restored });
        assert.deepEqual(hashes(restored), hashes(backup));
        command('scripts/verify-deployment.mjs', [], { HALLUMINA_RUNTIME_DIR: restored });
    });
    evidence.result = 'PASS';
} catch (error) {
    evidence.result = 'FAIL'; evidence.error = error.message; process.exitCode = 1;
    if (page && !page.isClosed()) await page.screenshot({ path: path.join(evidenceDir, 'failure.png') }).catch(() => {});
} finally {
    await browser?.close();
    try { await stop(); } catch (error) { evidence.result = 'FAIL'; evidence.shutdownError = error.message; process.exitCode = 1; }
    persist(); console.log(`${evidence.result}; evidence: ${path.join(evidenceDir, 'result.json')}`);
}
