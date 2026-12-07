// Native gameplay fixture. Administrative setup stays in memory in a disposable
// runtime. Seeded random draws exercise the unchanged native success/depletion rules.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
assert.deepEqual(JSON.parse(fs.readFileSync('../playerbot-disposable.json')), { schemaVersion: 1 });
const at = name => import(pathToFileURL(`${process.cwd()}/src/${name}.ts`));
const { default: JavaRandom } = await at('util/JavaRandom');
const { default: World } = await at('engine/World');
const { default: Font } = await at('cache/config/FontType');
const { PlayerLoading } = await at('engine/entity/PlayerLoading');
const { default: Packet } = await at('io/Packet');
const { default: Inv } = await at('cache/config/InvType');
const { default: Obj } = await at('cache/config/ObjType');
const { Woodcutting } = await at('hallumina/Woodcutting');
const { nearbyLocations, treeMetadata, treeKey, resourceCount } = await at('hallumina/Resources');
const { training } = await at('hallumina/Travel');
const { observeWith } = await at('hallumina/NativeObservation');
const db = new DatabaseSync('../playerbots/registry.sqlite', { readOnly: true });
const bots = db.prepare('SELECT username,save_ref FROM playerbot ORDER BY username LIMIT 15').all(); db.close();
assert.equal(bots.length, 15);
const saves = bots.map(bot => fs.readFileSync(bot.save_ref));
const actors = [], failures = [], lifecycle = [], selections = new Map(), scripts = new Map();
let seed = 130289;
JavaRandom.setSeed(130289);
Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
try {
    Font.load('data/pack'); World.reload(); World.gameMap.init(); World.loginThread.postMessage = () => {};
    observeWith((p, name, aborted, source) => {
        actors.find(actor => actor.p === p)?.c.nativeScript(name, aborted, source);
        if (name.includes('_tree]')) scripts.set(p.username, (scripts.get(p.username) ?? 0) + 1);
    });
    for (const [index, bot] of bots.entries()) {
        const p = PlayerLoading.load(bot.username, new Packet(saves[index]), null);
        p.members = true;
        p.teleport(3100 + index % 2, 3290, 0);
        for (const stat of [0, 1, 2, 3]) p.setLevel(stat, 60);
        p.setLevel(8, [1, 15, 30][index % 3]);
        if (p.stats[8] === undefined) p.stats[8] = 0; // native setLevel(1) has no XP table entry
        p.invClear(Inv.INV); p.invClear(Inv.WORN);
        p.invAdd(Inv.INV, Obj.getId('bronze_axe'), 1);
        p.invAdd(Inv.INV, Obj.getId('shrimp'), 4);
        World.newPlayers.add(p); World.processLogins(); assert(p.isActive);
        const actor = { p, initialXp:p.stats[8], c:undefined, firstExclusion:undefined };
        actor.c = new Woodcutting(p, { enabled:true,bankWhenFull:true,preferHigherTrees:true }, () => true, () => true, (name, detail) => {
            if (name === 'tree_interaction') {
                const key = `${detail.x}:${detail.z}:${detail.type}`;
                selections.set(key, (selections.get(key) ?? 0) + 1);
            }
            if (name === 'activity_waiting' && failures.length < 30) failures.push({tick:World.currentTick,username:p.username,location:[p.x,p.z],...detail});
        }, Math.random, 0);
        actors.push(actor);
    }
    const trees = nearbyLocations(training.minX,training.maxX,training.minZ,training.maxZ).filter(loc=>treeMetadata().has(loc.type));
    const originalTypes = new Map(trees.map(loc=>[loc,loc.type]));
    let changed = 0, reverted = 0;
    const ticks = Number(process.env.HALLUMINA_CONTENTION_TICKS ?? 1200);
    for (let tick = 1; tick <= ticks; tick++) {
        World.currentTick++;
        for (const {p} of actors) p.resetEntity(false);
        World.processNpcs();
        for (const actor of actors) {
            const {p,c}=actor, before=c.metrics.treesSelected;
            c.tick(p,World.currentTick);
            if(process.env.HALLUMINA_ASSERT_CONTENTION==='1'){
                assert(c.metrics.treesSelected-before<=4,'target preflights must be bounded per turn');
                if(c.target) assert(!c.cooldown.has(c.target.key),'excluded targets cannot be selected');
                if(!actor.firstExclusion&&c.metrics.routeRejections>0) actor.firstExclusion=[...c.cooldown].find(([,until])=>until===World.currentTick+400);
                if(actor.firstExclusion&&World.currentTick===actor.firstExclusion[1]-1) assert(c.cooldown.has(actor.firstExclusion[0]),'rejected route exclusion must outlast retry backoff');
            }
        }
        const requested = actors.map(({p,c})=>({target:p.target,selected:c.target?.loc,key:c.target?.key,xp:p.stats[8]}));
        World.processPlayers(); World.processZones(); World.processCleanup();
        for (const [index,{p,c}] of actors.entries()) {
            if(requested[index].target && !p.target && lifecycle.length<35) lifecycle.push({tick:World.currentTick,key:requested[index].key,xpDelta:p.stats[8]-requested[index].xp,selectedType:requested[index].selected?.type,nativeScripts:scripts.get(p.username)??0,location:[p.x,p.z],hadNativeTarget:requested[index].target===requested[index].selected});
        }
        for(const loc of trees){const prior=originalTypes.get(loc);if(prior===loc.type)continue;if(treeMetadata().has(loc.type))reverted++;else changed++;originalTypes.set(loc,loc.type);}
    }
    const rows=actors.map(({p,c,initialXp})=>({username:p.username,level:p.baseLevels[8],xpTenths:p.stats[8]-initialXp,logs:resourceCount(p),location:[p.x,p.z],state:c.state,reason:c.reason,metrics:c.metrics,nativeScripts:scripts.get(p.username)??0}));
    assert(bots.every((bot,index)=>fs.readFileSync(bot.save_ref).equals(saves[index])));
    const result={category:'seeded native contention fixture with administrative setup',ticks,changed,reverted,trees:trees.length,rows,failures,lifecycle,selections:Object.fromEntries(selections)};
    console.log('HALLUMINA_CONTENTION_RESULT='+JSON.stringify(result));
    if(process.env.HALLUMINA_ASSERT_CONTENTION==='1'){
        assert(rows.filter(row=>row.xpTenths>0).length>=12,JSON.stringify(rows));
        assert(rows.every(row=>row.metrics.failedInteractions===0),'native target interruptions should be eliminated in this fixture');
        assert(changed>0&&reverted>0,'native depletion and respawn must occur');
        assert(rows.every(row=>row.metrics.nativeScriptErrors===0));
    }
    process.exit(0);
} catch(error){console.error(error);process.exit(1);}
