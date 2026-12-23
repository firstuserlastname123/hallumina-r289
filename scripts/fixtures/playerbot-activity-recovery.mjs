// Native Players and collision with captured login transport. No live account or
// save mutation. Run only in an explicitly disposable, stopped test runtime.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
assert.deepEqual(JSON.parse(fs.readFileSync('../playerbot-disposable.json')), { schemaVersion: 1 });
const at = name => import(pathToFileURL(`${process.cwd()}/src/${name}.ts`));
const { default: World } = await at('engine/World');
const { default: Font } = await at('cache/config/FontType');
const { default: ObjType } = await at('cache/config/ObjType');
const { default: InvType } = await at('cache/config/InvType');
const { PlayerLoading } = await at('engine/entity/PlayerLoading');
const { default: Packet } = await at('io/Packet');
const { PlayerbotRuntime } = await at('hallumina/PlayerbotRuntime');
const { ActivityAssignments } = await at('hallumina/ActivityAssignments');
const { WorldNavigation } = await at('hallumina/WorldNavigation');
const { validateActivities } = await at('hallumina/ActivityConfig');
const { refuge } = await at('hallumina/Travel');
const { worldGraph } = await at('hallumina/WorldGraph');
const { navigationAccess } = await at('hallumina/NavigationSafety');
const db = new DatabaseSync('../playerbots/registry.sqlite', { readOnly: true });
const row = db.prepare('SELECT id,username,save_ref FROM playerbot LIMIT 1').get();
db.close();
assert(row);
const raw = fs.readFileSync(row.save_ref);
const directory = fs.mkdtempSync(path.resolve('../activity-recovery-'));
const results = [], regional = [];
let now = 1800000000000;
function scenario(name, fn) { fn(); results.push(name); }
try {
    Font.load('data/pack'); World.reload(); World.gameMap.init();
    World.loginThread.postMessage = () => {};
    function setup({ preferences = ['woodcutting', 'mining', 'fishing'], assignment, disabled = [], caps = {}, storeDirectory, location = [3222, 3222], legacy = false } = {}) {
        World.currentTick = 0;
        const rt = new PlayerbotRuntime(() => now), id = randomUUID();
        // Exercise the legacy assignment contract independently of the host
        // world's regional-planning setting; regional restart tests cover PR14.
        rt.planning={...rt.planning,enabled:false};
        rt.world = World; rt.ready = true;
        rt.config.localDensityLimit = 1000;
        rt.activities = validateActivities({ enabled: true, ...Object.fromEntries(['woodcutting', 'mining', 'fishing', 'combat'].map(activity =>
            [activity, { enabled: !disabled.includes(activity), maxActive: caps[activity] ?? 10 }])) });
        rt.assignments = new ActivityAssignments(storeDirectory ?? path.join(directory, id));
        rt.inventory = [{ ...row, id, ...(legacy ? {} : { preferences }) }];
        if (assignment) rt.assignments.remember(id, { region: 'draynor', ...assignment });
        rt.control({ command: 'activate', id });
        const s = rt.sessions.get(id);
        let save = raw;
        if (location) {
            const character = PlayerLoading.load(row.username, new Packet(raw), null);
            character.teleport(...location, 0);
            save = character.save();
            World.gameMap.getZone(character.x, character.z, character.level).leave(character);
            character.cleanup();
        }
        rt.onMessage(World, { type: 'headless_login', token: s.token, username: row.username, reply: 0, save, staffmodlevel: 0, members: true });
        assert(s.player, 'native login refused');
        const p = s.player;
        p.teleport(...(location ?? [3222, 3222]), 0);
        for (const stat of [0, 1, 2, 3, 8, 10, 14]) p.setLevel(stat, 60);
        p.invClear(InvType.INV);
        for (const name of ['bronze_axe', 'bronze_pickaxe', 'net']) p.invAdd(InvType.INV, ObjType.getId(name), 1);
        p.invAdd(InvType.INV, ObjType.getId('shrimp'), 6);
        rt.entered(p);
        return { rt, s, p, id };
    }
    function review(test, tick = 100) {
        World.currentTick = tick;
        test.p.clearWaypoints();
        test.rt.discoveriesLeft = 4;
        test.rt.reviewGoal(test.s, test.p, tick);
    }
    scenario('disabled saved activity recovers, stops the old controller and rebinds the existing event handler', () => {
        const t = setup({ assignment: { activity: 'woodcutting', region: 'lumbridge' }, disabled: ['woodcutting'] });
        assert.equal(t.s.recovery, 'ASSIGNED_ACTIVITY_DISABLED_OR_AT_CAPACITY');
        assert(t.s.controller.paused);
        const prior = t.s.controller, events = t.s.events;
        let stops = 0;
        const stop = prior.stop.bind(prior);
        prior.stop = p => { stops++; stop(p); };
        review(t);
        assert.equal(stops, 1);
        assert.equal(t.s.activity, 'mining');
        assert.equal(t.s.recovery, null);
        assert.equal(t.s.events, events);
        assert.equal(events.activity, t.s.controller);
        assert.equal(t.rt.assignments.read(t.id).activity, 'mining');
    });
    scenario('capacity exhaustion chooses a free alternative and releases the blocked reservation', () => {
        const t = setup({ assignment: { activity: 'woodcutting' }, caps: { woodcutting: 0 } });
        review(t);
        assert.equal(t.s.activity, 'mining');
        assert.equal(t.s.reservedActivity, undefined);
        assert.equal(t.s.recovery, null);
    });
    scenario('all caps full falls back to local Wander and later acquires a newly available slot', () => {
        const t = setup({ assignment: { activity: 'woodcutting' }, caps: { woodcutting: 0, mining: 0, fishing: 0 } });
        review(t);
        assert.equal(t.s.activity, undefined);
        assert.equal(t.s.recovery, null);
        assert.equal(t.s.goalStatus, 'NO_ENABLED_ACTIVITY_OR_CAPACITY');
        const prior = t.s.controller;
        t.rt.activities.mining.maxActive = 1;
        review(t, 199); assert.equal(t.s.controller, prior);
        review(t, 200); assert.equal(t.s.activity, 'mining');
        const blocked = { id: randomUUID(), desired: true, activity: 'mining', recovery: 'ASSIGNED_ACTIVITY_DISABLED_OR_AT_CAPACITY' };
        t.rt.sessions.set(blocked.id, blocked);
        assert(t.rt.activityCandidates(t.s, t.p).some(c => c.activity === 'mining'));
        blocked.recovery = null;
        assert(!t.rt.activityCandidates(t.s, t.p).some(c => c.activity === 'mining'));
    });
    scenario('global disable falls back and explicit Wander is reported separately', () => {
        const t = setup({ assignment: { activity: 'woodcutting' }, disabled: ['woodcutting'] });
        t.rt.activities.enabled = false;
        review(t);
        assert.equal(t.s.activity, undefined);
        assert.equal(t.s.goalStatus, 'ACTIVITIES_DISABLED');
        const w = setup({ preferences: ['wander', 'mining'] });
        review(w);
        assert.equal(w.s.activity, undefined);
        assert.equal(w.s.goalStatus, 'PREFERENCE_WANDER');
    });
    scenario('operator pause, random events, native script and inventory failures retain ownership', () => {
        for (const restriction of ['operator', 'event', 'script', 'inventory', 'death', 'resource-goal', 'standalone']) {
            const t = setup({ assignment: { activity: 'woodcutting' } });
            if (restriction === 'operator') { t.s.controller.paused = true; t.s.operatorPaused = true; t.s.recovery = 'ASSIGNED_ACTIVITY_DISABLED_OR_AT_CAPACITY'; }
            if (restriction === 'event') t.s.events.snapshot = () => ({ kind: 'genie' });
            if (restriction === 'script') { t.s.controller.state = 'ACTIVITY_WAITING'; t.s.controller.reason = 'NATIVE_SCRIPT_ERROR'; }
            if (restriction === 'inventory') { t.s.controller.state = 'ACTIVITY_WAITING'; t.s.controller.reason = 'INVENTORY_CHANGED'; }
            if (restriction === 'death') t.p.levels[3] = 0;
            if (restriction === 'resource-goal') t.rt.resourceContext = () => ({ enabled: true });
            if (restriction === 'standalone') t.s.controller = new WorldNavigation(t.id,
                { schemaVersion: 1, revision: 0, state: 'active', destination: refuge }, undefined, () => true, () => true, () => {});
            const before = t.s.controller;
            review(t);
            assert.equal(t.s.controller, before, restriction);
        }
    });
    scenario('failure cooldown persists across restart and prevents immediate reselection', () => {
        const t = setup({ assignment: { activity: 'woodcutting' } });
        t.s.controller.state = 'ACTIVITY_WAITING'; t.s.controller.reason = 'ROUTE_UNREACHABLE';
        review(t);
        assert.equal(t.s.activity, 'mining');
        assert.equal(t.rt.simulation.abandonedGoals, 1);
        const saved = new ActivityAssignments(t.rt.assignments.directory).read(t.id);
        assert(saved.cooldowns.woodcutting > now);
        const restart = setup({ assignment: saved });
        assert.equal(restart.s.activity, 'mining');
        assert.equal(restart.s.goalCooldown.get('woodcutting'), saved.cooldowns.woodcutting);
        restart.s.controller.state = 'ACTIVITY_WAITING'; restart.s.controller.reason = 'MISSING_TOOL';
        review(restart);
        assert.equal(restart.s.activity, 'fishing');
        review(restart, 101);
        assert.equal(restart.rt.simulation.abandonedGoals, 1);
    });
    scenario('bank milestone survives native action and movement, then changes the goal once', () => {
        const t = setup({ assignment: { activity: 'woodcutting' } });
        t.rt.controllerEvent(t.s, 'bank_cycle_completed');
        t.s.controller.state = 'RETURN_TO_TRAINING';
        t.p.activeScript = {};
        review(t); assert(t.s.reviewAfterBank);
        t.p.activeScript = null;
        t.p.queueWaypoints = () => {};
        t.p.hasWaypoints = () => true;
        World.currentTick = 101;
        t.rt.reviewGoal(t.s, t.p, 101);
        assert.equal(t.s.activity, 'mining');
        assert.equal(t.s.reviewAfterBank, false);
        const controller = t.s.controller;
        t.rt.reviewGoal(t.s, t.p, 102);
        assert.equal(t.s.controller, controller);
    });
    scenario('legacy fixed populations retain their paused assignment', () => {
        const t = setup({ legacy: true, assignment: { activity: 'woodcutting' }, disabled: ['woodcutting'] });
        const before = t.s.controller;
        review(t);
        assert.equal(t.s.controller, before);
        assert(t.s.controller.paused);
        assert.equal(t.s.activity, 'woodcutting');
    });
    scenario('regional discovery uses one shared query and resumes a persisted approach', () => {
        for (const [region, x, z] of [['varrock',3210,3433],['falador',2962,3377],['edgeville',3092,3490],['al-kharid',3298,3200]]) {
            const t = setup({ preferences: ['mining', 'woodcutting'], location: [x, z] });
            const initial = t.rt.preferredActivity(t.s, t.p);
            assert.equal(initial.reason, 'WAITING_FOR_DISCOVERY_BUDGET');
            t.rt.discoveriesLeft = 1;
            const choice = t.rt.preferredActivity(t.s, t.p);
            assert.equal(t.rt.discoveriesLeft, 0);
            regional.push({ region, choice });
            assert.equal(choice.reason, 'TRAVEL_TO_ACTIVITY');
            assert(choice.approach);
            t.rt.discoveriesLeft = 1;
            review(t);
            assert(t.s.controller instanceof WorldNavigation);
            assert(t.rt.assignments.read(t.id).approach);
            const saved = t.rt.assignments.read(t.id);
            const restart = setup({ assignment: saved, location: [x, z] });
            assert(restart.s.controller instanceof WorldNavigation);
            assert.deepEqual(restart.s.controller.journey.destination, refuge);
            restart.p.teleport(refuge.x, refuge.z, refuge.level);
            restart.s.controller.state = 'ARRIVED';
            review(restart);
            assert.equal(restart.s.activity, 'mining');
            assert(!restart.s.approach);
            assert.equal(restart.s.controller.activity, 'mining');
            assert.equal(restart.rt.assignments.read(restart.id).approach, undefined);
        }
        const t = setup({ preferences: ['wander'] });
        t.s.preferences = ['mining'];
        t.p.teleport(3600, 3500, 0); // beyond the verified graph
        review(t);
        assert.equal(t.s.goalStatus, 'NO_ELIGIBLE_ACTIVITY_OUTSIDE_REGION');
        assert(!t.s.approach);
        const access = navigationAccess(worldGraph(), t.p);
        assert(!access.tile({ x: 3000, z: 3600, level: 0 }));
    });
    scenario('budget deferrals retry promptly and failed approaches retain a shared destination cooldown', () => {
        const t = setup({ preferences: ['mining', 'woodcutting'], location: [3210, 3433] });
        World.currentTick = 100;
        t.rt.discoveriesLeft = 0;
        t.rt.reviewGoal(t.s, t.p, 100);
        assert.equal(t.s.nextGoalReview, 100); // the cheap budget guard retains the due review
        t.rt.discoveriesLeft = 1;
        t.rt.reviewGoal(t.s, t.p, 101);
        assert(t.s.approach);
        t.s.controller.state = 'ROUTE_BLOCKED';
        t.s.controller.journey.reason = 'STUCK';
        t.p.teleport(3098, 3350, 0);
        review(t, 201);
        assert.equal(t.rt.simulation.abandonedGoals, 1);
        assert.equal(t.s.goalStatus, 'NO_ELIGIBLE_ACTIVITY_OUTSIDE_REGION');
        const saved = new ActivityAssignments(t.rt.assignments.directory).read(t.id);
        assert(saved.routeRetryAfter > now);
        const restart = setup({ preferences: ['mining', 'woodcutting'], assignment: saved, location: [3098, 3350] });
        const before = restart.s.controller;
        review(restart);
        assert.equal(restart.s.controller, before);
        assert.equal(restart.s.routeRetryAfter, saved.routeRetryAfter);
        assert.equal(restart.rt.discoveriesLeft, 4);
        assert.equal(restart.s.goalStatus, 'NO_ELIGIBLE_ACTIVITY_OUTSIDE_REGION');
    });
    console.log('HALLUMINA_RECOVERY_RESULT=' + JSON.stringify({ result: 'PASS', results, regional }));
    process.exit(0);
} catch (error) { console.error(error); process.exit(1); }
