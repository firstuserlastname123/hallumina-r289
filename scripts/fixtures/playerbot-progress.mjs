// Disposable integration fixture only: emit native saves, never write a world.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const at = relative => import(pathToFileURL(`${process.cwd()}/src/${relative}.ts`));
assert.equal(JSON.parse(fs.readFileSync('../playerbot-acceptance-marker.json')).purpose, 'fresh-playerbot-acceptance');
const { default: World } = await at('engine/World');
const { default: Packet } = await at('io/Packet');
const { PlayerLoading } = await at('engine/entity/PlayerLoading');
const { default: InvType } = await at('cache/config/InvType');
const { default: ObjType } = await at('cache/config/ObjType');
const { default: VarPlayerType } = await at('cache/config/VarPlayerType');
const { default: FontType } = await at('cache/config/FontType');
try {
    FontType.load('data/pack'); World.reload(); World.gameMap.init();
    const { username, save } = JSON.parse(fs.readFileSync(0, 'utf8'));
    const raw = Buffer.from(save, 'base64');
    assert(PlayerLoading.verify(new Packet(raw)));
    const player = PlayerLoading.load(username, new Packet(raw), null);
    player.addXp(8, 2000, false);
    assert.equal(player.invAdd(InvType.INV, ObjType.getId('logs'), 3), 3);
    player.invAdd(InvType.getId('bank'), ObjType.getId('coins'), 12);
    assert.equal(player.invDel(InvType.INV, ObjType.getId('bronze_axe'), 1), 1);
    player.invSet(InvType.WORN, ObjType.getId('bronze_axe'), 1, 3);
    player.vars[VarPlayerType.getId('cookquest')] = 1;
    player.teleJump(3223, 3222, 0);
    const progressed = Buffer.from(player.save());
    const corrupt = Buffer.from(progressed); corrupt[10] ^= 1;
    const structural = Buffer.concat([progressed.subarray(0, -4), Buffer.from([0x42]), Buffer.alloc(4)]);
    const packet = new Packet(structural); packet.pos = structural.length - 4;
    packet.p4(Packet.getcrc(structural, 0, structural.length - 4));
    assert(PlayerLoading.verify(new Packet(structural)), 'Structural fixture must have a valid native checksum.');
    process.stdout.write('\nHALLUMINA_FIXTURE=' + JSON.stringify(Object.fromEntries(Object.entries({ progressed, corrupt, structural }).map(([key, bytes]) => [key, bytes.toString('base64')]))) + '\n', () => process.exit(0));
} catch (error) { console.error(error); process.exit(1); }
