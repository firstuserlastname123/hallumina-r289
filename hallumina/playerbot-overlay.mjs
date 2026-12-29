// Validated integration into an external staged runtime; upstreams remain pristine.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { root, manifest } from '../scripts/verify-upstreams.mjs';
import { externalPath } from '../scripts/runtime-lib.mjs';
import { assertAncestry } from './playerbots/paths.mjs';
import { atomicWrite } from './tutorial-skip.mjs';

const hashes = {
    'src/engine/script/handlers/InvOps.ts': 'fdbfdf22cc2b67795305ac68d2d1b034ae99b8fd2c40746c42fff5e3241894bc',
    'src/engine/entity/Npc.ts': '8c8e905fce751cd47bab1b33c696e216798159acd8b7a96611a271a331bd1878',
    'src/network/game/client/handler/OpObjHandler.ts': 'c613b4143e8d7a735f068403ae8102f1c5cf57a390d30b3e6553507058c1763c',
    'src/network/game/client/handler/OpNpcHandler.ts': '23484f95b242019b08b3dc994f13208f64e8c10747d3ed4e7c7cde1403c179fc',
    'src/engine/entity/Player.ts': '1fe09118d6335adf857b1dc3c785c64e10e848d297b41113abf1ed8219f98459',
    'src/network/game/client/handler/OpLocHandler.ts': 'fb9a31977602f5f3bbb78c8aef7688a65220f237c1316c3fc5d814f08b48d4a2',
    'src/network/game/client/handler/OpLocUHandler.ts': 'fd6335dd6f68c079d8bd9dc059c639a6d4380e8e3a75b0dc7d786dbe8aa37557',
    'src/engine/World.ts': '68eee7393120531b64684f57d70e70f56c7fb0f42f26bf9c37be3705b76cefea',
    'src/server/login/LoginThread.ts': '1a7afd3f4935219f1da653e37791132f70e40a084c6ecc6fea2257d730b7b49d',
    'src/server/login/LoginClient.ts': '02dcf1647f631a52c03b647676e685c41461c90e8c5926ba315faccda764a0e9',
    'src/server/login/LoginServer.ts': 'ed149fd7c7aa32b6ea94fe619914bf94d34a802d9b86367911b24a89a75ab717'
};
function once(source, before, after) {
    assert.equal(source.split(before).length, 2, `Overlay anchor must occur once: ${before.slice(0, 100)}`);
    return source.replace(before, after);
}
export function patchedSource(file, source) {
    if (file.endsWith('/Npc.ts')) {
        source = "import {observeBeforeNativeNpcScript} from '#/hallumina/NativeObservation.js';\n" + source;
        source = once(source, '        const state = ScriptRunner.execute(script);', '        const entry = script.fp > 0 ? script.frames[0].script : script.script;\n        const observed = observeBeforeNativeNpcScript(this, entry.name, entry.fileName);\n        const state = ScriptRunner.execute(script);\n        observed(state === ScriptState.FINISHED);');
    }
    if (file.endsWith('/Player.ts')) {
        source = "import { observeNativeScript, observeNativeDamage, observeNativeMessage, observeBeforeNativeScript, scriptContext } from '#/hallumina/NativeObservation.js';\n" + source;
        source = once(source, '        if (this.hitmarkSlot % 2 === 1) {', '        observeNativeDamage(this, damage);\n\n        if (this.hitmarkSlot % 2 === 1) {');
        source = once(source, '    write(message: ServerGameMessage) {', '    write(message: ServerGameMessage) {\n        observeNativeMessage(this, message);');
        source = once(source, '        const state = ScriptRunner.execute(script);', '        const entryName = script.fp > 0 ? script.frames[0].script.name : script.script.name;\n        const entrySource = script.fp > 0 ? script.frames[0].script.fileName : script.script.fileName;\n        observeBeforeNativeScript(this, scriptContext(script));\n        const state = ScriptRunner.execute(script);\n        observeNativeScript(this, entryName, state === ScriptState.ABORTED, entrySource, state === ScriptState.FINISHED, scriptContext(script));');
    }
    if(file.endsWith('/InvOps.ts')){
        source="import {observeNativeInventory,scriptContext} from '#/hallumina/NativeObservation.js';\n"+source;
        source=once(source,'        const overflow = count - player.invAdd(invType.id, objType.id, count);','        const observedBefore = player.invTotal(invType.id,objType.id);\n        const overflow = count - player.invAdd(invType.id, objType.id, count);');
        source=once(source,'        }\n    },\n\n    // inv write\n    [ScriptOpcode.INV_CHANGESLOT]',"        }\n        observeNativeInventory(player,{inventory:invType.id,item:objType.id,requested:count,delta:player.invTotal(invType.id,objType.id)-observedBefore,operation:'add',context:scriptContext(state)});\n    },\n\n    // inv write\n    [ScriptOpcode.INV_CHANGESLOT]");
        source=once(source,'        state.activePlayer.invDel(invType.id, objType.id, count);',"        const observedBefore=state.activePlayer.invTotal(invType.id,objType.id);\n        state.activePlayer.invDel(invType.id, objType.id, count);\n        observeNativeInventory(state.activePlayer,{inventory:invType.id,item:objType.id,requested:count,delta:state.activePlayer.invTotal(invType.id,objType.id)-observedBefore,operation:'del',context:scriptContext(state)});");
    }
    if (file.endsWith('/OpLocHandler.ts') || file.endsWith('/OpNpcHandler.ts') || file.endsWith('/OpObjHandler.ts') || file.endsWith('/OpLocUHandler.ts')) {
        // The handler uses only Player APIs. Share the exact client validation
        // and dispatcher with headless Players; no wire packet or cast required.
        source = once(source, "import { NetworkPlayer } from '#/engine/entity/NetworkPlayer.js';", "import Player from '#/engine/entity/Player.js';");
        source = once(source, 'player: NetworkPlayer', 'player: Player');
        source = once(source, '        player.opcalled = true;', "        if ('opcalled' in player) player.opcalled = true;");
    }
    if (file.endsWith('/World.ts')) {
        source = "import PlayerbotRuntime from '#/hallumina/PlayerbotRuntime.js';\n" + source;
        source = once(source, '    lastAttempt: number;\n', '    lastAttempt: number;\n    headlessSession?: string;\n');
        source = once(source, '        if (startCycle) {\n', '        PlayerbotRuntime.start(this);\n\n        if (startCycle) {\n');
        source = once(source, '            this.cycleStats[WorldStat.CYCLE] = Date.now() - start; // set the main logic stat here, before telemetry.', '            PlayerbotRuntime.recordWorldTick(Date.now() - start);\n            this.cycleStats[WorldStat.CYCLE] = Date.now() - start; // set the main logic stat here, before telemetry.');
        source = once(source, '            this.processClientsOut();', '            PlayerbotRuntime.nativeScene(this);\n            this.processClientsOut();');
        source = once(source, '            this.processPlayers();', '            PlayerbotRuntime.tick(this);\n            this.processPlayers();');
        // Both native input and simulation error handlers must stop a managed entity.
        const catchBlock = '                console.error(err);\n                if (isClientConnected(player)) {';
        assert.equal(source.split(catchBlock).length, 4);
        source = source.split(catchBlock).join('                console.error(err);\n                PlayerbotRuntime.fail(player);\n                if (isClientConnected(player)) {');
        source = once(source, 'if (this.shutdown || this.currentTick - player.lastResponse >= World.TIMEOUT_NO_RESPONSE)', 'if ((this.shutdown && !PlayerbotRuntime.manages(player)) || (PlayerbotRuntime.manages(player) ? PlayerbotRuntime.expired(player, this.currentTick) : this.currentTick - player.lastResponse >= World.TIMEOUT_NO_RESPONSE))');
        source = once(source, '} else if (this.currentTick - player.lastConnected >= World.TIMEOUT_NO_CONNECTION)', '} else if (!PlayerbotRuntime.manages(player) && this.currentTick - player.lastConnected >= World.TIMEOUT_NO_CONNECTION)');
        source = once(source, '                    save: request.save\n', '                    save: request.save,\n                    headlessSession: request.headlessSession\n');
        source = once(source, '        player: for (const player of this.newPlayers) {', '        player: for (const player of this.newPlayers) {\n            if (!PlayerbotRuntime.admit(this, player, this.getNextPlayerSlot() !== -1)) continue;');
        source = once(source, '            player.onLogin();', '            try {\n                player.onLogin();\n                PlayerbotRuntime.entered(player);\n            } catch (error) {\n                if (!PlayerbotRuntime.manages(player)) throw error;\n                PlayerbotRuntime.admissionError(this, player);\n                continue;\n            }');
        source = once(source, "                player.addSessionLog(LoggerEventType.ENGINE, 'Player force removed!');", "                if (PlayerbotRuntime.manages(player)) continue;\n                player.addSessionLog(LoggerEventType.ENGINE, 'Player force removed!');");
        source = once(source, '        if (duration > 2) {', '        if (duration > 2 && PlayerbotRuntime.settled()) {');
        source = once(source, 'if (online === 0 && this.logoutRequests.size === 0)', 'if (online === 0 && this.logoutRequests.size === 0 && PlayerbotRuntime.settled())');
        source = once(source, '                save: player.save()\n', '                save: player.save(),\n                headlessSession: PlayerbotRuntime.token(player)\n');
        source = once(source, '    onLoginMessage(msg: GenericLoginThreadResponse) {', "    headlessRequest(message: unknown) { this.loginThread.postMessage(message); }\n\n    onLoginMessage(msg: GenericLoginThreadResponse) {\n        if (PlayerbotRuntime.onMessage(this, msg)) return;");
        source = once(source, '            save,\n            lastAttempt: -1', '            save,\n            headlessSession: PlayerbotRuntime.token(player),\n            lastAttempt: -1');
        source = once(source, '    flushPlayer(player: Player) {\n', '    flushPlayer(player: Player) {\n        PlayerbotRuntime.saveSubmitted(player);\n');
    } else if (file.endsWith('/LoginThread.ts')) {
        source = "import { handleHeadlessRequest, notifyHeadlessReady } from '#/hallumina/LoginWorker.js';\n" + source;
        source = once(source, '    const { type } = msg;', '    if (await handleHeadlessRequest(client, parentPort, msg)) return;\n    const { type } = msg;');
        source = once(source, '                await client.worldStartup();', '                await client.worldStartup();\n                await notifyHeadlessReady(client, parentPort);');
        source = once(source, "        case 'player_logout': {\n            const { username, save } = msg;", "        case 'player_logout': {\n            const { username, save, headlessSession } = msg;");
        source = once(source, 'await client.playerLogout(username, save)', 'await client.playerLogout(username, save, headlessSession)');
        source = once(source, "                    type: 'player_logout',\n                    username,\n                    success\n", "                    type: 'player_logout',\n                    username,\n                    headlessSession,\n                    success\n");
        source = once(source, 'await client.playerAutosave(username, save)', 'await client.playerAutosave(username, save, msg.headlessSession)');
        // Existing response union deliberately stays upstream-owned.
        source = once(source, 'postMessage: (msg: GenericLoginThreadResponse) => void;', 'postMessage: (msg: GenericLoginThreadResponse | Record<string, unknown>) => void;');
    } else if (file.endsWith('/LoginClient.ts')) {
        source = once(source, 'reconnecting: boolean, hasSave: boolean)', 'reconnecting: boolean, hasSave: boolean, headlessId?: string)');
        source = once(source, '            reconnecting,\n            hasSave', '            reconnecting,\n            headlessId,\n            hasSave');
        source = once(source, 'public async playerLogout(username: string, save: Uint8Array)', 'public async playerLogout(username: string, save: Uint8Array, headlessSession?: string)');
        source = once(source, 'public async playerAutosave(username: string, save: Uint8Array)', 'public async playerAutosave(username: string, save: Uint8Array, headlessSession?: string)');
        const saveField = "            save: Buffer.from(save).toString('base64')";
        assert.equal(source.split(saveField).length, 3);
        source = source.split('\n').map(line => line.trim() === saveField.trim()
            ? line.slice(0, line.indexOf('save:')) + 'headlessSession,\n' + line : line).join('\n');
        source = once(source, '    // in case the player is stuck logged-in', `    public async headlessStats() {
        await this.connect();
        if (!this.wsr) return {};
        const reply = await this.wsr.fetchSync({ type: 'headless_stats', nodeId: this.nodeId, profile: Environment.node.profile });
        return reply.error ? {} : reply.result.stats ?? {};
    }

    public async headlessReady() {
        await this.connect();
        if (!this.wsr) return false;
        const reply = await this.wsr.fetchSync({ type: 'headless_ready', nodeId: this.nodeId, profile: Environment.node.profile });
        return !reply.error && reply.result.response === 0;
    }

    public async headlessAbort(headlessId: string, headlessSession: string) {
        await this.connect();
        if (!this.wsr) return false;
        const reply = await this.wsr.fetchSync({ type: 'headless_abort', headlessId, headlessSession, nodeId: this.nodeId, profile: Environment.node.profile });
        return !reply.error && reply.result.response === 0;
    }

    // in case the player is stuck logged-in`);
    } else if (file.endsWith('/LoginServer.ts')) {
        source = "import { HeadlessSessions } from '#/hallumina/LoginSessions.js';\n" + source;
        source = once(source, '    private loginRequests: Set<string> = new Set();', '    private loginRequests: Set<string> = new Set();\n    private headless = new HeadlessSessions();');
        source = once(source, '                    if (type === \'world_startup\') {', `                    await this.headless.serial(msg, async () => {
                    if (this.headless.blocksUntokenedSave(msg)) { this.rejectLoginForSafety(s, msg.replyTo); return; }
                    if (await this.headless.handle(msg, s)) return;
                    if (type === 'world_startup') {`);
        source = once(source, '                } catch (err) {\n                    console.error(err);', '                    });\n                } catch (err) {\n                    console.error(err);');
        source = once(source, '                            if (!Environment.website.registration && !account) {', `                            if (!this.headless.loginAllowed(msg, account)) {
                                s.send(JSON.stringify({ replyTo, response: 3 })); return;
                            }
                            if (!msg.headlessId && !Environment.website.registration && !account) {`);
        const start = source.indexOf('                            if (!fs.existsSync(`data/players/${profile}/${username}.sav`)) {');
        const end = source.indexOf('                            // Login is valid - update account table', start);
        assert(start > 0 && end > start);
        const block = source.slice(start, end);
        let replacements = 0;
        const deferred = block.replace(/s\.send\(\s+JSON\.stringify\((\{[\s\S]*?\})\)\s+\);/g, (_, response) => {
            replacements++;
            const object = response.split('\n').map((line, index) => index === 0 ? line : line.slice(4)).join('\n');
            return `loginReply = ${object};`;
        });
        assert.equal(replacements, 2);
        source = source.slice(0, start) + '                            let loginReply: Record<string, unknown>;\n' + deferred + source.slice(end);
        source = once(source, '                            // Login is valid - update account table', '                            if (!this.headless.canAcquire(msg)) { this.rejectLoginForSafety(s, replyTo); return; }\n                            // Login is valid - update account table');
        const loginStamp = 'login_time: toDbDate(new Date())';
        assert.equal(source.split(loginStamp).length, 3);
        source = source.split(loginStamp).join('login_time: this.headless.ownershipTime(msg, account)');
        source = once(source, '                        } finally {\n                            this.loginRequests.delete(safeName);', '                            await this.headless.acquired(msg);\n                            s.send(JSON.stringify(loginReply));\n                        } finally {\n                            this.loginRequests.delete(safeName);');
        // Keep the native handler's original indentation relative to its new
        // serialized callback. These are whitespace-only integration changes.
        const wrapper = '                    await this.headless.serial(msg, async () => {\n';
        const bodyStart = source.indexOf(wrapper) + wrapper.length;
        const bodyEnd = source.indexOf('                    });\n                } catch (err)', bodyStart);
        assert(bodyStart >= wrapper.length && bodyEnd > bodyStart);
        source = source.slice(0, bodyStart) + source.slice(bodyStart, bodyEnd).split('\n').map(line => line ? '    ' + line : line).join('\n') + source.slice(bodyEnd);
    }
    return source;
}

const originals = Object.fromEntries(Object.entries(hashes).map(([file, hash]) => {
    const source = execFileSync('git', ['show', `${manifest.upstreams.engine.commit}:${file}`], { cwd: path.join(root, 'engine'), encoding: 'utf8' });
    assert.equal(createHash('sha256').update(source).digest('hex'), hash, `Review playerbot overlay for changed pin: ${file}`);
    return [file, source];
}));
export const overlaySources = Object.fromEntries(Object.entries(originals).map(([file, source]) => [file, { original: source, patched: patchedSource(file, source) }]));
export const supportFiles = ['AcquisitionPolicy.ts','AccountProgression.ts','NativeShop.ts','EnduranceTimeline.ts','RecoveryTrace.ts','EnduranceState.ts','MazeRecovery.ts','MazeRouting.ts','EnduranceRecovery.ts','RegionalPolicy.ts','CombatSuitability.ts','FishingResources.ts','Cooking.ts','FoodSupply.ts','Cooperation.ts','AutonomousPlans.ts','PlanObservation.ts','TrainingSites.ts','Productivity.ts','NavigationSources.ts','WorldNavigation.ts','NavigationGoals.ts','NavigationTransitions.ts','WorldGraph.ts','NavigationPlanner.ts','NavigationSafety.ts','NavigationExecutor.ts','world-navigation-index.json','NpcDropTypes.ts','NpcDropIndex.ts','npc-drop-index.json','ResourceGoals.ts','ResourceInventory.ts','ResourceSources.ts','ResourcePlanner.ts','ResourceAcquisition.ts','RandomEvents.ts', 'RandomEventDetector.ts', 'RandomEventRegistry.ts', 'RandomEventInteractions.ts', 'RandomEventRecovery.ts', 'Population.ts', 'Regions.ts', 'Accounts.ts', 'Behavior.ts', 'ActivityConfig.ts', 'ActivityAssignments.ts', 'Resources.ts', 'Safety.ts', 'Travel.ts', 'Banking.ts', 'Woodcutting.ts', 'Gathering.ts', 'GatheringTravel.ts', 'Fishing.ts', 'Mining.ts', 'MiningResources.ts', 'Combat.ts', 'CombatTargets.ts', 'CombatTravel.ts', 'CombatSupplies.ts', 'CombatRecovery.ts', 'Looting.ts', 'NativeActions.ts', 'NativeObservation.ts', 'NativeScene.ts', 'LoginSessions.ts', 'LoginWorker.ts', 'PlayerbotRuntime.ts', 'paths.mjs'];
const supportSource = file => fs.readFileSync(path.join(root, 'hallumina/playerbots', file === 'paths.mjs' ? file : `autonomous/${file}`));

const mergedPR16=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr16-merged.json',import.meta.url)));
const mergedPR18=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr18-merged.json',import.meta.url)));
const enduranceMerged=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr17-merged.json',import.meta.url)));
const enduranceBase=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr17-bed5b44.json',import.meta.url)));
const enduranceCandidate=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr17-1769c39.json',import.meta.url)));
const enduranceMaze=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr17-db9b1e4.json',import.meta.url)));
const enduranceAccepted=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr17-c23abb4.json',import.meta.url)));
const enduranceReviewed=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr17-fe2a0e0.json',import.meta.url)));
const reviewed = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr5.json', import.meta.url)));
const population = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr6.json', import.meta.url)));
const skilling = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr7.json', import.meta.url)));
const gathering = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr8-v1.json', import.meta.url)));
const mergedGathering = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr8.json', import.meta.url)));
const initialCombat = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr9-initial.json', import.meta.url)));
const combatPhase2 = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr9-phase2.json', import.meta.url)));
const initialLoot = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr9-loot-initial.json', import.meta.url)));
const combatPhase3 = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr9-phase3.json', import.meta.url)));
const initialHealth = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr9-health-initial.json', import.meta.url)));
const development = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr9-development.json', import.meta.url)));
const combatPhase4 = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr9-phase4.json', import.meta.url)));
const combatPhase5 = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr9-phase5.json', import.meta.url)));
const combatPhase6 = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr9-phase6.json', import.meta.url)));
const eventDevelopment = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr10-development.json', import.meta.url)));
const navigationDevelopment=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr12-development.json',import.meta.url)));
const reviewedPR15=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr15-reviewed.json',import.meta.url)));
const initialPR15=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr15-initial.json',import.meta.url)));
const mergedPR14=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr14-merged.json',import.meta.url)));
const reviewedPR14=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr14-reviewed.json',import.meta.url)));
const mergedPR13=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr13-merged.json',import.meta.url)));
const productivityBase=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr13-productivity.json',import.meta.url)));
const diversePopulation=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr13.json',import.meta.url)));
const mergedResources=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr11.json',import.meta.url)));
const resourceDevelopment=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr11-development.json',import.meta.url)));
const mergedEvents=JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr10.json',import.meta.url)));
const mergedCombat = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-pr9.json', import.meta.url)));
const legacy = JSON.parse(fs.readFileSync(new URL('./playerbot-overlay-v1.json', import.meta.url)));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const failedMarker = runtime => path.join(runtime, '.hallumina-playerbot-install-failed.json');
function statOrNull(file) {
    try { return fs.lstatSync(file); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
function regular(file) {
    assertAncestry(file);
    const stat = statOrNull(file);
    if (stat) assert(stat.isFile() && stat.nlink === 1, `Unsafe overlay file: ${file}`);
    return stat;
}
export function inspectPlayerbotOverlay(requested, { recovering = false } = {}) {
    assertAncestry(requested);
    const runtime = externalPath(requested); assertAncestry(runtime);
    if (!recovering) assert(!statOrNull(failedMarker(runtime)), 'Prior playerbot installation rollback failed; repair while stopped before startup.');
    return Object.entries(overlaySources).map(([relative, sources]) => {
        const file = path.join(runtime, 'engine', relative); assert(regular(file), `Missing staged source: ${relative}`);
        const text = fs.readFileSync(file, 'utf8');
        assert(text === sources.original || text === sources.patched || digest(text)===enduranceBase.engine[relative] || digest(text)===enduranceCandidate.engine[relative] || digest(text)===enduranceMaze.engine[relative] || digest(text)===enduranceAccepted.engine[relative] || digest(text)===enduranceReviewed.engine[relative] || digest(text)===mergedPR16.engine[relative] || eventDevelopment.some(v=>digest(text)===v.engine[relative]) || digest(text) === mergedCombat.engine[relative] || digest(text) === legacy.engine[relative] || digest(text) === reviewed.engine[relative] || digest(text) === population.engine[relative] || digest(text) === skilling.engine[relative] || digest(text) === gathering.engine[relative] || digest(text) === mergedGathering.engine[relative] || digest(text) === initialCombat.engine[relative] || digest(text) === combatPhase2.engine[relative] || digest(text) === initialLoot.engine[relative] || digest(text) === combatPhase3.engine[relative] || digest(text) === initialHealth.engine[relative] || development.some(v=>digest(text)===v.engine[relative]) || digest(text) === combatPhase4.engine[relative] || digest(text) === combatPhase5.engine[relative] || digest(text) === combatPhase6.engine[relative], `Unexpected staged source: ${relative}`);
        return { file, ...sources, enabled: text === sources.patched, pristine: text === sources.original };
    });
}
function supportPreflight(runtime) {
    const directory = path.join(runtime, 'engine/src/hallumina'); assertAncestry(directory);
    const stat = statOrNull(directory); assert(!stat || stat.isDirectory(), 'Support path must be a directory.');
    const files = supportFiles.map(name => {
        const file = path.join(directory, name), present = regular(file);
        const bytes = present ? fs.readFileSync(file) : null, expected = supportSource(name);
        assert(!bytes || bytes.equals(expected) || digest(bytes)===mergedPR18.support[name] || digest(bytes)===enduranceMerged.support[name] || digest(bytes)===enduranceBase.support[name] || digest(bytes)===enduranceCandidate.support[name] || digest(bytes)===enduranceMaze.support[name] || digest(bytes)===enduranceAccepted.support[name] || digest(bytes)===enduranceReviewed.support[name] || digest(bytes)===mergedPR16.support[name] || digest(bytes)===reviewedPR15.support[name] || digest(bytes)===initialPR15.support[name] || digest(bytes)===mergedPR14.support[name] || digest(bytes)===reviewedPR14.support[name] || digest(bytes)===mergedPR13.support[name] || digest(bytes)===productivityBase.support[name] || digest(bytes)===diversePopulation.support[name] || navigationDevelopment.some(v=>digest(bytes)===v.support[name]) || digest(bytes)===mergedResources.support[name] || resourceDevelopment.some(v=>digest(bytes)===v.support[name]) || digest(bytes)===mergedEvents.support[name] || eventDevelopment.some(v=>digest(bytes)===v.support[name]) || digest(bytes) === mergedCombat.support[name] || digest(bytes) === legacy.support[name] || digest(bytes) === reviewed.support[name] || digest(bytes) === population.support[name] || digest(bytes) === skilling.support[name] || digest(bytes) === gathering.support[name] || digest(bytes) === mergedGathering.support[name] || digest(bytes) === initialCombat.support[name] || digest(bytes) === combatPhase2.support[name] || digest(bytes) === initialLoot.support[name] || digest(bytes) === combatPhase3.support[name] || digest(bytes) === initialHealth.support[name] || development.some(v=>digest(bytes)===v.support[name]) || digest(bytes) === combatPhase4.support[name] || digest(bytes) === combatPhase5.support[name] || digest(bytes) === combatPhase6.support[name], `Unexpected staged support module: ${name}`);
        return { file, bytes, expected };
    });
    return { directory, stat, files };
}
export function preflightPlayerbotOverlay(runtime) {
    inspectPlayerbotOverlay(runtime, { recovering: true }); supportPreflight(runtime); regular(failedMarker(runtime));
}

// Synchronous ordinary-error transaction. No other writer is permitted under the
// launcher's stopped-world operation lock. Power-loss durability is not claimed.
export function applyPlayerbotOverlay(requested, enabled = true, { fault = () => {}, verify = () => {} } = {}) {
    assertAncestry(requested);
    const runtime = externalPath(requested);
    const sources = inspectPlayerbotOverlay(runtime, { recovering: true });
    const support = supportPreflight(runtime);
    regular(failedMarker(runtime));
    const changes = [...sources.map(file => ({ file: file.file, desired: Buffer.from(enabled ? file.patched : file.original), kind: 'engine' })),
        ...support.files.map(file => ({ file: file.file, desired: enabled ? file.expected : null, kind: 'support' }))];
    const snapshots = changes.map(change => {
        const stat = regular(change.file);
        return { ...change, before: stat ? fs.readFileSync(change.file) : null, stat };
    });
    const matching = (file, bytes) => bytes === null ? !statOrNull(file) : Boolean(regular(file) && fs.readFileSync(file).equals(bytes));
    const verifyTarget = () => {
        for (const file of snapshots) assert(matching(file.file, file.desired), `Overlay verification failed: ${file.file}`);
        verify();
    };
    try {
        if (enabled && !support.stat) fs.mkdirSync(support.directory, { mode: 0o700 });
        let engineWrites = 0, supportWrites = 0;
        for (const file of snapshots) {
            if (matching(file.file, file.desired)) continue;
            const index = file.kind === 'engine' ? engineWrites : supportWrites;
            fault(`before_${file.kind}_write`, { index, file: file.file });
            if (file.desired === null) fs.unlinkSync(file.file);
            else { atomicWrite(file.file, file.desired); if (file.stat) fs.chmodSync(file.file, file.stat.mode & 0o777); }
            if (file.kind === 'engine') engineWrites++; else supportWrites++;
            fault(`after_${file.kind}_write`, { index, file: file.file });
        }
        if (!enabled && statOrNull(support.directory) && !fs.readdirSync(support.directory).length) fs.rmdirSync(support.directory);
        fault('before_verify', {}); verifyTarget();
        if (statOrNull(failedMarker(runtime))) fs.unlinkSync(failedMarker(runtime));
    } catch (error) {
        const failures = [];
        for (const file of [...snapshots].reverse()) {
            try {
                if (matching(file.file, file.before)) continue;
                fault('before_restore', { file: file.file });
                if (file.before === null) { regular(file.file); fs.unlinkSync(file.file); }
                else {
                    if (!statOrNull(path.dirname(file.file))) fs.mkdirSync(path.dirname(file.file), { mode: support.stat ? support.stat.mode & 0o777 : 0o700 });
                    atomicWrite(file.file, file.before); fs.chmodSync(file.file, file.stat.mode & 0o777);
                    fs.utimesSync(file.file, file.stat.atime, file.stat.mtime);
                }
            } catch (failure) { failures.push(failure); }
        }
        try {
            if (!support.stat && statOrNull(support.directory) && !fs.readdirSync(support.directory).length) fs.rmdirSync(support.directory);
            if (support.stat && !statOrNull(support.directory)) fs.mkdirSync(support.directory, { mode: support.stat.mode & 0o777 });
            for (const file of snapshots) assert(matching(file.file, file.before), `Rollback verification failed: ${file.file}`);
        } catch (failure) { failures.push(failure); }
        if (failures.length) {
            try { atomicWrite(failedMarker(runtime), JSON.stringify({ operation: enabled ? 'install' : 'rollback', recovery: 'Keep stopped; restore staged files from the retained private backup or rerun the validated installer.' }) + '\n'); }
            catch (failure) { failures.push(failure); }
            throw new AggregateError([error, ...failures], 'Playerbot overlay failed and automatic rollback was incomplete. Keep the world stopped; retain the complete backup.');
        }
        throw new Error('Playerbot overlay failed; all affected staged files were automatically restored. The private backup is retained.', { cause: error });
    }
}
export function verifyPlayerbotOverlay(runtime) {
    assert(inspectPlayerbotOverlay(runtime).every(file => file.enabled), 'Install the current playerbot overlay while stopped before starting.');
    const support = supportPreflight(runtime);
    for (const file of support.files) assert(file.bytes?.equals(file.expected), `Staged support module differs: ${path.basename(file.file)}`);
}
