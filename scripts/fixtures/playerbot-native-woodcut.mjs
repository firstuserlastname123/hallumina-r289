// Native Player and packed map/content with captured login transport. No world
// listener or real authentication; the separate acceptance harness proves that.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose, 'fresh-playerbot-acceptance');
const at = file => import(pathToFileURL(`${process.cwd()}/src/${file}.ts`));
const { default: World } = await at('engine/World');
const { default: FontType } = await at('cache/config/FontType');
const { default: runtime } = await at('hallumina/PlayerbotRuntime');
const { locationAction } = await at('hallumina/NativeActions');
const { default: LocType } = await at('cache/config/LocType');
const { default: ObjType } = await at('cache/config/ObjType');
const { default: InvType } = await at('cache/config/InvType');
const database = new DatabaseSync('../playerbots/registry.sqlite', { readOnly: true });
const bot = database.prepare("SELECT id,username,save_ref FROM playerbot WHERE enabled=1 AND provisioning_state='ready' LIMIT 1").get(); database.close();
try {
    FontType.load('data/pack'); World.reload(); World.gameMap.init();
    World.loginThread.postMessage = () => {};
    runtime.world = World; runtime.ready = true;
    runtime.control({ command: 'activate', id: bot.id });
    const session = runtime.sessions.get(bot.id);
    runtime.onMessage(World, { type: 'headless_login', token: session.token, username: bot.username, reply: 0, save: fs.readFileSync(bot.save_ref), staffmodlevel: 0, members: true });
    World.processLogins();
    const player = session.player; assert(player?.isActive);
    const scripts = [], positions = new Set();
    const execute = player.executeScript.bind(player);
    player.executeScript = (state, ...args) => { scripts.push({ tick: World.currentTick, name: state.script.name }); return execute(state, ...args); };
    const candidates = [];
    for (let x = 3210; x <= 3250; x += 8) for (let z = 3210; z <= 3250; z += 8) {
        for (const loc of World.gameMap.getZone(x,z,0).getAllLocsSafe()) if (LocType.get(loc.type).category === LocType.get(LocType.getId('tree')).category) candidates.push(loc);
    }
    const trees = [...new Set(candidates)].sort((a,b) => Math.hypot(a.x-player.x,a.z-player.z)-Math.hypot(b.x-player.x,b.z-player.z));
    assert(trees.length);
    const xp = player.stats[8], logs = player.invTotal(InvType.INV,ObjType.getId('logs'));
    let animation = false, action = null;
    for (const tree of trees) {
        assert(locationAction(player, tree, 1)); action = {type: tree.type,x:tree.x,z:tree.z};
        for (let step = 0; step < 100; step++) {
            World.currentTick++;
            player.resetEntity(false); World.processPlayers(); World.processZones();
            positions.add(`${player.x},${player.z}`); animation ||= player.animId >= 0;
            if (player.stats[8] > xp || (!player.target && !player.activeScript && !player.hasWaypoints())) break;
        }
        if (player.stats[8] > xp) break;
    }
    assert.equal(player.stats[8] - xp,250); assert.equal(player.invTotal(InvType.INV,ObjType.getId('logs')) - logs,1);
    assert(animation); assert(positions.size > 1); assert.equal(player.staffModLevel,0);
    assert(scripts.some(s=>s.name==='[oploc1,_tree]'));
    console.log(JSON.stringify({type:'captured-transport-native-interaction',action,xpTenthsGained:player.stats[8]-xp,logsGained:1,animation,positions:positions.size,scripts}));
    process.exit(0);
} catch (error) { console.error(error); process.exit(1); }
