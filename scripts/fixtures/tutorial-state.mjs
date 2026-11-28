// Disposable acceptance only. Native API fixture and interpreter guard probes;
// this is never used by runtime preparation or deployment.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const at = relative => import(pathToFileURL(`${process.cwd()}/src/${relative}.ts`));
assert.equal(JSON.parse(fs.readFileSync('../tutorial-acceptance-marker.json')).purpose, 'fresh-tutorial-acceptance');
const { default: World } = await at('engine/World');
const { default: Packet } = await at('io/Packet');
const { PlayerLoading } = await at('engine/entity/PlayerLoading');
const { default: Npc } = await at('engine/entity/Npc');
const { default: NpcType } = await at('cache/config/NpcType');
const { default: InvType } = await at('cache/config/InvType');
const { default: ObjType } = await at('cache/config/ObjType');
const { default: VarPlayerType } = await at('cache/config/VarPlayerType');
const { default: Component } = await at('cache/config/Component');
const { default: FontType } = await at('cache/config/FontType');
const { default: ScriptProvider } = await at('engine/script/ScriptProvider');
const { default: ScriptRunner } = await at('engine/script/ScriptRunner');
const { default: ScriptState } = await at('engine/script/ScriptState');
try {
    FontType.load('data/pack'); World.reload(); World.gameMap.init();
    const { username, save } = JSON.parse(fs.readFileSync(0, 'utf8'));
    const raw = Buffer.from(save, 'base64');
    assert(PlayerLoading.verify(new Packet(raw)));
    const load = () => PlayerLoading.load(username, new Packet(raw), null);
    const tutorial = VarPlayerType.getId('tutorial');
    const player = load();
    assert.equal(player.vars[tutorial], 1000, 'Fixture starts from a genuinely completed disposable character.');
    player.addXp(8, 2000, false);
    player.invAdd(InvType.INV, ObjType.getId('logs'), 3);
    player.invAdd(InvType.getId('bank'), ObjType.getId('coins'), 12);
    player.vars[VarPlayerType.getId('cookquest')] = 1;
    // Put a completed character beside the guide to exercise the actual NPC
    // trigger. Production has no teleport command or route back to this house.
    player.teleJump(3094, 3106, 0);
    const progressed = Buffer.from(player.save()).toString('base64');
    const npc = new Npc(0, 3093, 3107, 1, 1, 0, 1, NpcType.getId('newbie_basics_instructor'), 0);
    const welcome = ScriptProvider.getByName('[label,newbie_basics_instructor_welcome]');
    const yes = Component.getId('multi2:com_1');
    const checks = [];
    for (const [stage, x, z] of [[0, 3094, 3106], [4, 3094, 3106], [1000, 3094, 3106], [1, 3223, 3222]]) {
        const probe = load(); probe.vars[tutorial] = stage; probe.teleJump(x, z, 0);
        const before = Buffer.from(probe.save());
        assert.equal(probe.runScript(ScriptRunner.init(welcome, probe, npc), true), ScriptState.FINISHED);
        assert(Buffer.from(probe.save()).equals(before), 'Ineligible direct welcome invocation changed persistent state.');
        checks.push(`ineligible-${stage}-${x}`);
    }
    for (const change of ['tutorial-completed', 'left-island']) {
        const probe = load();
        probe.vars[tutorial] = 1;
        probe.teleJump(3094, 3106, 0);
        const state = ScriptRunner.init(welcome, probe, npc);
        assert.equal(probe.runScript(state, true), ScriptState.PAUSEBUTTON); // question
        assert.equal(probe.runScript(state, true), ScriptState.PAUSEBUTTON); // choice
        if (change === 'tutorial-completed') probe.vars[tutorial] = 1000;
        else probe.teleJump(3223, 3222, 0);
        const before = Buffer.from(probe.save());
        probe.lastCom = yes;
        assert.equal(probe.runScript(state, true), ScriptState.FINISHED);
        assert(Buffer.from(probe.save()).equals(before), 'Stale Yes must not run completion or mutate persistent state.');
        checks.push(change);
    }
    process.stdout.write('\nHALLUMINA_TUTORIAL_FIXTURE=' + JSON.stringify({ progressed, staleChoiceGuards: checks }) + '\n', () => process.exit(0));
} catch (error) { console.error(error); process.exit(1); }
