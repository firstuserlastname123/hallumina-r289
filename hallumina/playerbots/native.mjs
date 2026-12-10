// Run from a prepared runtime's engine directory with --import tsx.
// No world start, listeners, player registration, authentication bypass or AI.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomInt } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { loadout, profileLevels, seededRandom, spawnBounds, tiers } from './profiles.mjs';
import { worldGraph } from './autonomous/WorldGraph.ts';

const at = relative => import(pathToFileURL(`${process.cwd()}/src/${relative}.ts`));
const { default: Environment } = await at('util/Environment');
const { default: World } = await at('engine/World');
const { default: Packet } = await at('io/Packet');
const { PlayerLoading } = await at('engine/entity/PlayerLoading');
const { default: Player, getLevelByExp } = await at('engine/entity/Player');
const { default: IdkType } = await at('cache/config/IdkType');
const { default: VarPlayerType } = await at('cache/config/VarPlayerType');
const { default: InvType } = await at('cache/config/InvType');
const { default: ObjType } = await at('cache/config/ObjType');
const { default: ScriptProvider } = await at('engine/script/ScriptProvider');
const { default: ScriptRunner } = await at('engine/script/ScriptRunner');
const { default: ScriptState } = await at('engine/script/ScriptState');
const { default: FontType } = await at('cache/config/FontType');
const { canTravel } = await at('engine/GameMap');
const { CollisionType } = await at('engine/routefinder/index');
const { default: IdkSaveDesign } = await at('network/game/client/model/IdkSaveDesign');
const { default: IdkSaveDesignHandler } = await at('network/game/client/handler/IdkSaveDesignHandler');

function appearance(random = randomInt) {
    const gender = random(2);
    const body = Array.from({ length: 7 }, (_, part) => {
        if (gender === 1 && part === 1) return -1;
        const choices = Array.from({ length: IdkType.count }, (_, id) => IdkType.get(id)).filter(kit => !kit.disable && kit.type === part + gender * 7);
        assert(choices.length, 'Missing native identity kits');
        return choices[random(choices.length)].id;
    });
    const colors = Player.DESIGN_BODY_COLORS.map(palette => random(palette.length));
    return { gender, body, colors };
}

const combatAt = levels => Player.prototype.getCombatLevel.call({ baseLevels: levels });

function initializeProfile(player, profile) {
    const random = seededRandom(profile.seed + ':spawn');
    const levels = profileLevels(profile, combatAt);
    levels.forEach((level, stat) => {
        if (level > 1) player.setLevel(stat, level);
        assert.equal(getLevelByExp(player.stats[stat]), level);
    });
    const [minimum, maximum] = tiers[profile.tier];
    assert(player.getCombatLevel() >= minimum && player.getCombatLevel() <= maximum);

    const graph = worldGraph();
    const [minX, maxX, minZ, maxZ] = spawnBounds[profile.region];
    const destinations = [];
    for (let x = minX; x <= maxX; x++) {
        for (let z = minZ; z <= maxZ; z++) {
            const node = graph.at({ x, z, level: 0 });
            if (!node || node.hazard !== -1 || !World.gameMap.isFreeToPlay(x, z)) continue;
            if (!graph.outgoing.get(node.id)?.some(edge => edge.status === 'confirmed')) continue;
            const exits = [[0, 1], [1, 0], [0, -1], [-1, 0]];
            if (exits.some(([dx, dz]) => graph.at({ x: x + dx, z: z + dz, level: 0 })?.hazard === -1 &&
                canTravel(0, x, z, dx, dz, player.width, player.blockWalkFlag(), CollisionType.NORMAL) &&
                canTravel(0, x + dx, z + dz, -dx, -dz, player.width, player.blockWalkFlag(), CollisionType.NORMAL))) {
                destinations.push({ x, z });
            }
        }
    }
    assert(destinations.length, 'No safe native spawn in ' + profile.region);
    const { x, z } = destinations[random(destinations.length)];
    player.teleport(x, z, 0);
    assert.deepEqual([player.x, player.z, player.level], [x, z, 0]);

    const { equipment, supplies } = loadout(profile.archetype, levels);
    const item = name => {
        const id = ObjType.getId(name);
        assert(id >= 0, 'Unknown native item: ' + name);
        const object = ObjType.get(id);
        assert(player.members || !object.members, 'Members-only loadout item: ' + name);
        return object;
    };
    const inventory = InvType.getId('inv'), worn = InvType.getId('worn');
    assert(inventory >= 0 && worn >= 0);
    player.invClear(inventory);
    for (const [name, count] of supplies) {
        if (profile.foodSupplyFixture && name==='shrimp') continue;
        assert.equal(player.invAdd(inventory, item(name).id, count), count);
    }
    for (const [name, count] of equipment) {
        const equipped = item(name);
        assert(equipped.wearpos >= 0, 'Invalid native wield slot');
        player.invSet(worn, equipped.id, count, equipped.wearpos);
    }
    if (!profile.foodSupplyFixture) assert.equal(player.invAdd(InvType.getId('bank'), item('shrimp').id, 12), 12);
    player.buildAppearance(worn);
}

function checkDesign(player, design) {
    assert(design && [0, 1].includes(design.gender));
    assert.equal(design.body.length, 7);
    assert.equal(design.colors.length, 5);
    for (let i = 0; i < 5; i++) assert(Number.isInteger(design.colors[i]) && design.colors[i] >= 0 && design.colors[i] < Player.DESIGN_BODY_COLORS[i].length);
    for (let i = 0; i < 7; i++) {
        const id = design.body[i];
        if (design.gender === 1 && i === 1 && id === -1) continue;
        const kit = IdkType.get(id);
        assert(kit && !kit.disable && kit.type === i + design.gender * 7, 'Invalid native body kit');
    }
    player.allowDesign = true;
    assert(new IdkSaveDesignHandler().handle(new IdkSaveDesign(design.gender, [...design.body], [...design.colors]), player), 'Native appearance handler rejected design');
    player.allowDesign = false;
}

function load(username, raw) {
    assert(PlayerLoading.verify(new Packet(raw)), 'Native save checksum/header invalid');
    const packet = new Packet(raw);
    const player = PlayerLoading.load(username, packet, null);
    assert.equal(packet.pos, raw.length - 4, 'Native loader did not consume the complete save payload.');
    // Current-version saves must survive the native serializer without losing
    // unknown/duplicate fields or out-of-capacity slots. This compares this save
    // with its own decode/encode, never with the original provisioning bytes.
    const header = new Packet(raw); header.pos = 2;
    if (header.g2() === PlayerLoading.SAV_VERSION) assert(Buffer.from(player.save()).equals(raw), 'Native save contains structurally invalid or lossy fields.');
    return player;
}

function snapshot(player) {
    return {
        appearance: { gender: player.gender, body: [...player.body], colors: [...player.colors] },
        location: { x: player.x, z: player.z, level: player.level },
        xpTenths: [...player.stats], levels: [...player.levels], combatLevel: player.getCombatLevel(),
        tutorial: player.vars[VarPlayerType.getId('tutorial')],
        permanentVars: Object.fromEntries([...player.vars.entries()].filter(([id]) => VarPlayerType.get(id)?.scope === VarPlayerType.SCOPE_PERM).map(([id, value]) => [VarPlayerType.get(id).debugname ?? id, value])),
        inventories: Object.fromEntries([...player.invs].map(([id, inv]) => [InvType.get(id).debugname, inv.items.map(item => item && { ...item })]))
    };
}

try {
    assert(Environment.node.production && !Environment.node.debug && Environment.login.enabled && Environment.db.backend === 'sqlite');
    const request = JSON.parse(fs.readFileSync(0, 'utf8'));
    // reload() loads native definitions and scripts, without World.start().
    FontType.load('data/pack');
    World.reload();
    if (request.operation === 'generate') World.gameMap.init(); // native teleport validates loaded map collision
    const results = [];
    for (const item of request.items) {
        assert(/^[a-z0-9](?:[a-z0-9_]{0,10}[a-z0-9])?$/.test(item.username));
        if (request.operation === 'inspect') {
            try {
                const player = load(item.username, Buffer.from(item.save, 'base64'));
                checkDesign(player, { gender: player.gender, body: player.body, colors: player.colors });
                assert(player.x > 0 && player.x < 16384 && player.z > 0 && player.z < 16384 && player.level < 4, 'Invalid coordinates');
                assert(player.stats.every(value => value >= 0), 'Invalid skill experience');
                for (const inventory of player.invs.values()) for (const obj of inventory.items) if (obj) assert(ObjType.get(obj.id) && Number.isInteger(obj.count) && obj.count > 0, 'Invalid native inventory item');
                results.push({ username: item.username, valid: true, ...snapshot(player) });
            } catch (error) { results.push({ username: item.username, valid: false, error: error.message }); }
        } else {
            assert.equal(request.operation, 'generate');
            const player = PlayerLoading.load(item.username, new Packet(new Uint8Array()), null);
            player.members = Environment.node.members;
            const design = item.appearance ?? appearance(item.profile ? seededRandom(item.profile.seed + ':appearance') : randomInt);
            checkDesign(player, design);
            const script = ScriptProvider.getByName('[label,tutorial_complete]');
            assert(script, 'Pinned tutorial completion script missing');
            const state = ScriptRunner.init(script, player);
            assert.equal(player.runScript(state, true), ScriptState.FINISHED, 'Native tutorial completion failed/suspended');
            assert.equal(player.staffModLevel, 0);
            assert.equal(player.vars[VarPlayerType.getId('tutorial')], 1000);
            assert.deepEqual([player.x, player.z, player.level], [3222, 3222, 0]);
            assert.equal(player.levels[3], 10);
            assert(player.levels.every((value, index) => value === (index === 3 ? 10 : 1)));
            if (item.profile) initializeProfile(player, item.profile);
            const raw = player.save();
            assert.deepEqual(snapshot(load(item.username, raw)), snapshot(player), 'Native serializer/loader round trip differs');
            results.push({ username: item.username, appearance: design, save: Buffer.from(raw).toString('base64') });
            World.gameMap.getZone(player.x, player.z, player.level).leave(player);
            player.cleanup(); // release temporary inventories/queues; never a live player
        }
    }
    // World owns idle workers; no World.start() or player sessions were created.
    process.stdout.write('\nHALLUMINA_NATIVE_RESULT=' + JSON.stringify(results) + '\n', () => process.exit(0));
} catch (error) {
    console.error(error);
    process.exit(1);
}
