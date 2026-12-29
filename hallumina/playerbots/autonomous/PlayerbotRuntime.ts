import {observeInventoryWith,type InventoryObservation,type ScriptContext} from './NativeObservation.js';
import {interventionReason} from './EnduranceState.js';
import ObjType from '#/cache/config/ObjType.js';
import {npcDropIndex} from './NpcDropIndex.js';
import {ResourceGoals} from './ResourceGoals.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type Player from '#/engine/entity/Player.js';
import { PlayerLoading } from '#/engine/entity/PlayerLoading.js';
import Packet from '#/io/Packet.js';
import VarPlayerType from '#/cache/config/VarPlayerType.js';
import { pilotEnabled, requirePilot, uuid, type RosterIdentity } from './Accounts.js';
import { PlanningWait, Wander, type BehaviorController, type BehaviorState } from './Behavior.js';
import { activityConfiguration } from './ActivityConfig.js';
import { Woodcutting } from './Woodcutting.js';
import { Fishing, usableNet, fishingTools } from './Fishing.js';
import { Mining } from './Mining.js';
import { Gathering } from './Gathering.js';
import { Combat } from './Combat.js';
import {Productivity,type RecoveryHistory} from './Productivity.js';
import {ActivityAssignments,type Assignment} from './ActivityAssignments.js';
import {updateNativeScene} from './NativeScene.js';
import { RandomEvents } from './RandomEvents.js';
import { combatCircuit } from './CombatTravel.js';
import { FoodSupply, foodSource } from './FoodSupply.js';
import { foodCount } from './CombatSupplies.js';
import { nativeAttacker, safeTile } from './Safety.js';
import { meleeEligible,npcVar } from './CombatTargets.js';
import type Npc from '#/engine/entity/Npc.js';
import { usablePickaxe, pickaxes } from './MiningResources.js';
import { usableAxe, axes } from './Resources.js';
import InvType from '#/cache/config/InvType.js';
import { fishingCircuit, miningCircuit } from './GatheringTravel.js';
import { permittedTravel, refuge } from './Travel.js';
import { observeWith,observeDamageWith,observeMessagesWith,observeBeforeWith,observeNpcsWith } from './NativeObservation.js';
import { configuration, populationEnabled, Pressure, Samples } from './Population.js';
import { inside, pilotRegion, regionAt, regions, seededRandom, type Region } from './Regions.js';

import {WorldNavigation} from './WorldNavigation.js';
import {NavigationGoals,navigationEnabled} from './NavigationGoals.js';
import {worldGraph} from './WorldGraph.js';
import {navigationAccess, navigationCondition} from './NavigationSafety.js';
import {planNavigation,navigationPlanningMetrics} from './NavigationPlanner.js';

import {AutonomousPlans,planningConfiguration,createIntent,siteEligibility,siteSupplies,dependencyEligible,selectSite,scoreSite,beginPlan,continueSession,sessionReviewDue,goalComplete,failSite,type PlanIntent,type SiteObservation} from './AutonomousPlans.js';
import {characterFacts,inspectSite} from './PlanObservation.js';
import {trainingSites,trainingSite,atSite,physicalRegion,geographicContext,type TrainingSite} from './TrainingSites.js';

import {DeathRecovery,RecoveryRecords,nativeDead,type RecoveryRecord} from './EnduranceRecovery.js';
import {EnduranceTimeline} from './EnduranceTimeline.js';
import {WorldStat} from '#/engine/WorldStat.js';
import {RecoveryTrace} from './RecoveryTrace.js';

import {listedPrice} from './NativeShop.js';
import {AccountProgression,assessment,usingItem,wealth} from './AccountProgression.js';
import {retryable} from './AcquisitionPolicy.js';
type NativeWorld = typeof import('#/engine/World.js').default;
type Activity = 'woodcutting' | 'fishing' | 'mining' | 'combat';
const activityNames = ['woodcutting', 'fishing', 'mining', 'combat'] as const;
const goalReviewInterval = 100;
const goalFailureCooldownMs = 600_000;
const assignmentBlocked = 'ASSIGNED_ACTIVITY_DISABLED_OR_AT_CAPACITY';
type ActivityChoice = {activity?: Activity; approach?: boolean; reason: string};
const exhaustionReasons = new Set(['MISSING_BAIT','NO_SUPPLIES','MISSING_TOOL', 'NO_FOOD', 'NO_SUPPORTED_PATH', 'ROUTE_UNREACHABLE',
    'STUCK', 'TARGET_NOT_REACHABLE', 'PATH_BUDGET_EXHAUSTED', 'NATIVE_TRANSITION_FAILED',
    'BANK_UNREACHABLE', 'UNSUPPORTED_LOCATION', 'UNSUPPORTED_DESTINATION', 'NO_ELIGIBLE_SOURCE', 'RESOURCE_GOALS_COMPLETE']);
type Phase = 'ACTIVATING' | BehaviorState | 'DEACTIVATING';
type Session = {
    plan?:PlanIntent;
    acquisitions?:{counts:Record<string,number>;failures:Record<string,number>;recent:Record<string,unknown>[]};
    planClockTick?:number;
    planReviewTick?:number;
    planJourney?:boolean;
    physicalRegion?:string;
    productivity?: Productivity;
    productivityRecovery?: RecoveryHistory;
    nativeXp?: number[];
    stalled?: boolean;
    siteProgressXp?:number[];
    pendingProductivityRecovery?:{site:string;activity:Activity;sameActivity:boolean};
    pendingEventDeathRecoveries?:number;
    routeRetryAfter?: number;
    approach?: boolean;
    operatorPaused?: boolean;
    goalStatus?: string;
    preferences?: string[];
    nextGoalReview?: number;
    goalSwitchAfter?: number;
    goalCooldown?: Map<Activity, number>;
    reviewAfterBank?: boolean;
    wasDead?: boolean;
    deathRecovery?:DeathRecovery;
    trace?:RecoveryTrace;
    lastEventScript?:{name:string;source:string;state:string};
    traceState?:string;
    eventWaitSince?:number;
    recoveryRecord?:RecoveryRecord;
    id: string;
    token: string;
    username: string;
    phase: Phase;
    player?: Player;
    controller?: BehaviorController;
    events?: RandomEvents;
    reservedActivity?: 'woodcutting'|'fishing'|'mining'|'combat';
    desired: boolean;
    leaseTick: number;
    requestedAt: number;
    abortAt: number;
    aborting: boolean;
    progressTick: number;
    lastPosition: string;
    loginReceived: boolean;
    abortAttempts: number;
    retryAt: number;
    recovery: string | null;
    region?: Region;
    activity?: 'woodcutting'|'fishing'|'mining'|'combat';
    enteredAt?: number;
    saveAt?: number;
};
const sharedEntryCooling=(s:Session,site:TrainingSite,now:number)=>(s.routeRetryAfter??0)>now&&site.anchor.x===refuge.x&&site.anchor.z===refuge.z&&site.anchor.level===refuge.level;
type Response = { type?: string; id?: string; token?: string; username?: string; reply?: number; reason?: string; success?: boolean; headlessSession?: string; save?: Uint8Array | null; staffmodlevel?: number; members?: boolean; muted_until?: string; messageCount?: number; identities?: RosterIdentity[]; stored?: number; enabled?: number; service?: Record<string, number>; ineligible?: { id: string; reason: string }[]; };

export class PlayerbotRuntime {
    private sessions = new Map<string, Session>();
    private tokens = new Map<string, Session>();
    private players = new Map<Player, Session>();
    // PR5 fixture/CLI compatibility; population lifecycle never uses this view.
    private get session(): Session | null { return this.sessions.values().next().value ?? null; }
    private config = configuration();
    private pressure = new Pressure(this.config);
    private activities = activityConfiguration();
    private planning = planningConfiguration();
    private plans = new AutonomousPlans();
    private recoveryRecords=new RecoveryRecords();
    private enduranceMetrics={deathAttempts:0,nativeRespawnProofs:0,verifiedRespawns:0,eventPendingRespawns:0,eventCompletedRespawns:0,deathInterventions:0,eventRetries:0,bankRetries:0,failureReasons:{} as Record<string,number>};
    private nativeTotals={xpTenthsBySkill:{} as Record<string,number>,resourcesByType:{} as Record<string,number>,killsByType:{} as Record<string,number>,lootByType:{} as Record<string,number>,bankedByType:{} as Record<string,number>,foodConsumed:0,suppliesWithdrawn:0,retreats:0,interactionFailures:0};
    private cookingTotals={attempts:0,successes:0,burns:0,xpTenths:0,rawConsumed:0,prepared:0,deposited:0,withdrawn:0,rawWithdrawn:0,completedChains:0,blockedChains:0};
    private planMetrics={assessments:0,assessmentMs:0,maxAssessmentMs:0,selectedSiteChanges:0,successfulSiteChanges:0,recoverySelections:0,productiveRecoveries:0,sameActivityProductiveRecoveries:0,activityChangesAfterSessions:0,crossRegionJourneys:0,physicalRegionTransitions:0,blockedSelections:0,observations:0};
    private timeline=new EnduranceTimeline();
    private dropIndex = this.activities.resourceGoals.enabled ? npcDropIndex() : undefined;
    private assignments = new ActivityAssignments();
    private resourceGoals = new ResourceGoals();
    private savedActivities = new Map<string,NonNullable<Session['activity']>>();
    private discoveriesLeft = 0;
    private activityHistory: unknown[] = [];
    private target = populationEnabled() ? this.config.initialTarget : 0;
    private paused = false;
    private shuttingDown = false;
    private inventory: RosterIdentity[] = [];
    private inventoryAt = 0;
    private inventoryPending = false;
    private inventoryRequestedAt = 0;
    private ineligible: { id: string; reason: string }[] = [];
    private stored = 0;
    private enabledIdentities = 0;
    private service: Record<string, number> = {};
    private failures = new Map<string, { attempts: number; retryAt: number; reason: string; blocked: boolean }>();
    private cooldowns = new Map<string, number>();
    private excluded = new Set<string>();
    private batchRemaining = 0;
    private batchAt = 0;
    private nextAdmissionAt = 0;
    private nextDrainAt = 0;
    private routesLeft = 0;
    private routeAfter: string | null = null;
    private lastLocations = new Map<string, { x: number; z: number; level: number }>();
    private routeTick = -1;
    private tickSamples = new Samples();
    private authSamples = new Samples();
    private logoutSamples = new Samples();
    private overruns = 0;
    private timing={controllers:0,maze:0,trace:0,logging:0,scene:0};
    private slowTicks:Record<string,number>[]=[];
    private fullTickMs = 0;
    private pendingSaveTimes = new Map<string, number>();
    private cpuAt = process.cpuUsage();
    private cpuTime = Date.now();
    private cpuPercent = 0;
    private finalAnnouncement = false;
    private ready = false;
    private world?: NativeWorld;
    private ticks = 0;
    private lastSummary = 0;
    private lastSummaryTime = Date.now();
    private metrics = { successfulActivations: 0, failedActivations: 0, failedLogins: 0, admissionDeferrals: 0, movementAttempts: 0, movementFailures: 0, completedMoves: 0, completedLogouts: 0, failedSaves: 0, controllerErrors: 0, controllerMs: 0, maxControllerMs: 0, maxWorldTickMs: 0, stateTicks: {} as Record<string, number> };
    private simulation = { navigationFailures: 0, navigationRecoveryAttempts: 0, deaths: 0, respawns: 0,
        completedBankCycles: 0, resupplyWithdrawals: 0, completedGoals: 0, abandonedGoals: 0,
        unreachableActivities: 0, unsupportedActivities: 0 };

    private productivityMetrics = { recoveryAttempts: 0, activitySwitches: 0, confirmedProductiveSwitches: 0 };

    constructor(private now: () => number = Date.now, private behaviorRandom = seededRandom) {}

    start(world: NativeWorld) {
        if (!pilotEnabled()) return;
        requirePilot(); this.world = world;
        const runtime = path.dirname(process.cwd()), socketPath = path.join(runtime, 'playerbot-control.sock');
        assert(!fs.existsSync(socketPath), 'Control socket exists; verify old processes stopped before removing it.');
        const server = net.createServer(socket => {
            let buffer = '', handled = false;
            socket.setTimeout(5000, () => socket.destroy());
            socket.on('error', () => {});
            socket.on('data', data => {
                if (handled) return;
                buffer += data.toString('utf8');
                if (buffer.length > 4096) { socket.destroy(); return; }
                if (!buffer.includes('\n')) return;
                handled = true;
                try { socket.end(JSON.stringify(this.control(JSON.parse(buffer))) + '\n'); }
                catch (error) { socket.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : 'control_failed' }) + '\n'); }
            });
        });
        server.on('error', () => { this.event('control_error'); this.target = 0; this.paused = true; for (const session of this.sessions.values()) this.stop('control_error', session); });
        server.listen({ path: socketPath }, () => { fs.chmodSync(socketPath, 0o600); this.event('pilot_control_ready'); });
        process.once('exit', () => { try { fs.unlinkSync(socketPath); } catch { /* no socket after failed listen */ } });
    }

    private control(request: { command?: string; id?: string; target?: number; seconds?: number; after?:number; traces?:boolean }) {
        const world = this.world!;
        assert(Object.keys(request).every(key => ['command', 'id', 'target', 'seconds','after','traces'].includes(key)), 'invalid_control_fields');
        if(request.command==='observe'){
            assert(Number.isSafeInteger(request.after)&&request.after!>=0,'invalid_observation_cursor');
            assert(request.traces===undefined||typeof request.traces==='boolean','invalid_observation_trace_flag');
            const traces=request.traces?[...this.sessions.values()].flatMap(s=>s.trace?[{id:s.id,...s.trace.snapshot()}]:[]):undefined;
            return {ok:true,...this.timeline.read(request.after),traces};
        }
        if(request.command==='event-retry'){const session=this.sessions.get(request.id??'');assert(session?.player?.isActive&&session.events,'event_character_not_active');session.events.retry(world.currentTick);this.setFoodHold(session,'event',false);return {ok:true,...this.status()};}
        if (request.command === 'activity-pause' || request.command === 'activity-resume') {
            const session = this.sessions.get(request.id ?? '');
            const controller = session?.controller;
            assert(controller instanceof Woodcutting || controller instanceof Gathering || controller instanceof Combat || controller instanceof WorldNavigation || controller instanceof PlanningWait || controller instanceof AccountProgression || controller instanceof FoodSupply, 'skiller_not_active');
            if (session) {
                session.operatorPaused = request.command === 'activity-pause';
                this.setFoodHold(session,'operator',session.operatorPaused);
                if(controller instanceof AccountProgression&&session.plan?.acquisition){
                    if(session.operatorPaused)session.plan.acquisition.paused=true;
                    else delete session.plan.acquisition.paused;
                    this.plans.write(session.id,session.plan);
                }
            }
            if (request.command === 'activity-pause') {if(controller instanceof WorldNavigation)controller.pause();else {controller.paused=true;if(controller instanceof FoodSupply&&session?.player)controller.suspendNavigation(session.player);}}
            else if (session?.plan?.stage === 'blocked') {
                session.planReviewTick = world.currentTick;
            } else if (session?.preferences && (session.recovery === assignmentBlocked || session.stalled)) {
                session.goalSwitchAfter = world.currentTick;
                session.nextGoalReview = world.currentTick;
            } else controller.resume(world.currentTick,session?.player);
            return { ok: true, ...this.status() };
        }
        if (request.command === 'status' || request.command === 'failures') return { ok: true, ...this.status() };
        if (request.command === 'shutdown') {
            assert(Number.isSafeInteger(request.seconds) && request.seconds! >= 1, 'invalid_shutdown_seconds');
            assert((world.shutdownTick ?? -1) === -1, 'shutdown_already_scheduled');
            world.rebootTimer(Math.ceil(request.seconds! * 1000 / world.tickRate));
            this.shuttingDown = true; this.target = 0; return { ok: true, ...this.status() };
        }
        if (request.command === 'target') {
            assert(populationEnabled(), 'population_mode_required');
            assert(Number.isSafeInteger(request.target) && request.target! >= 0, 'invalid_target');
            assert(!this.shuttingDown && (world.shutdownTick ?? -1) === -1, 'world_shutting_down');
            this.target = request.target!; this.batchAt = 0; this.excluded.clear(); return { ok: true, ...this.status() };
        }
        if (request.command === 'pause' || request.command === 'resume') {
            this.paused = request.command === 'pause'; return { ok: true, ...this.status() };
        }
        if (request.command === 'drain') { this.target = 0; this.paused = true; return { ok: true, ...this.status() }; }
        if (request.command === 'deactivate') {
            if (request.id) {
                const s = this.sessions.get(request.id); assert(s, 'identity_not_active');
                if (s.desired) { this.excluded.add(s.id); this.target = Math.max(0, this.target - 1); this.stop('administrator', s); }
            } else if (populationEnabled()) { this.target = 0; this.paused = true; }
            else this.stop('administrator');
            return { ok: true, ...this.status() };
        }
        assert.equal(request.command, 'activate', 'unknown_control_command');
        assert(uuid(request.id), 'invalid_identity'); assert(this.ready, 'login_service_not_ready');
        assert(!this.shuttingDown && (world.shutdownTick ?? -1) === -1 && !world.shutdownSoon, 'world_shutting_down');
        assert(!this.sessions.has(request.id), 'identity_capacity_reserved');
        if (!populationEnabled()) assert(!this.session, 'pilot_capacity_reserved');
        else {
            assert(!this.paused && !this.pressure.paused, 'admissions_paused');
            assert(this.inventory.some(item => item.id === request.id), 'identity_not_in_eligible_inventory');
            assert(!this.failures.get(request.id)?.blocked && (this.cooldowns.get(request.id) ?? 0) <= this.now(), 'identity_cooldown_or_blocked');
            assert((this.service.operations ?? 0) < this.config.maxOperationHistory - this.config.maxConcurrentActivations, 'token_history_full');
            assert(this.capacity() > 0 && this.inFlight() < this.config.maxConcurrentActivations, 'admission_capacity_reserved');
            this.target = Math.max(this.target, this.sessions.size + 1); this.excluded.delete(request.id);
        }
        this.activate(request.id);
        return { ok: true, ...this.status() };
    }

    private activate(id: string) {
        const username = this.inventory.find(item => item.id === id)?.username ?? '';
        assert(!username || !Array.from(this.sessions.values()).some(s => s.username === username), 'username_capacity_reserved');
        const s: Session = { id, reservedActivity:this.savedActivities.get(id), token: randomUUID(), username, phase: 'ACTIVATING', desired: true, leaseTick: this.world!.currentTick + 10, requestedAt: this.now(), abortAt: 0, aborting: false, progressTick: this.world!.currentTick, lastPosition: '', loginReceived: false, abortAttempts: 0, retryAt: 0, recovery: null };
        this.sessions.set(id, s); this.tokens.set(s.token, s);
        this.event('activation_requested', {}, s);
        this.world!.headlessRequest({ type: 'headless_login', id: s.id, token: s.token });
    }

    status() {
        const s = this.session;
        const bankHoldings:Record<string,number>={};let carriedFood=0,bankedFood=0;
        for(const current of this.sessions.values())if(current.player?.isActive){
            const p=current.player;carriedFood+=foodCount(p);bankedFood+=foodCount(p,InvType.getId('bank'));
            for(const item of p.getInventory(InvType.getId('bank'))?.items??[])if(item){const name=ObjType.get(item.id).debugname??String(item.id);bankHoldings[name]=(bankHoldings[name]??0)+item.count;}
        }
        const count = (key: (session: Session, player: Player) => string) => {
            const counts: Record<string, number> = {};
            for (const session of this.sessions.values()) {
                if (!session.player?.isActive) continue;
                const name = key(session, session.player);
                counts[name] = (counts[name] ?? 0) + 1;
            }
            return counts;
        };
        const population = {
            combatTiers: count((_, player) => {
                const level = player.getCombatLevel?.() ?? 3;
                return level <= 15 ? '3–15' : level <= 40 ? '16–40' : level <= 70 ? '41–70' : level <= 100 ? '71–100' : '101–126';
            }),
            regions: count(session => session.region?.id ?? 'no-wander-assignment'),
            geographicContexts:count((s,p)=>geographicContext(p,s.plan?.site,Boolean(s.approach||s.controller instanceof WorldNavigation),s.events?.snapshot(this.world?.currentTick??0).kind??null,Boolean(worldGraph().at(p))).context),
            physicalRegions:count((_,player)=>physicalRegion(player)),
            trainingSites:count(session=>session.plan?.site??'legacy-or-wander'),
            physicalOperatingRegions: count((_, player) => regionAt(player.x, player.z, player.level)?.id ?? 'outside-wander-areas'),
            activities: count(session => session.controller?.activity ?? 'wander')
        };
        const observations = [...this.sessions.values()].filter(session => session.player?.isActive).map(session => session.productivity?.snapshot(this.world?.currentTick ?? 0));
        return { planning:{enabled:this.planning.enabled,...this.planMetrics,completedPlans:[...this.sessions.values()].reduce((n,s)=>n+(s.plan?.completedPlans??0),0),failedPlans:[...this.sessions.values()].reduce((n,s)=>n+(s.plan?.failedPlans??0),0),intentionallyIdle:[...this.sessions.values()].filter(s=>s.goalStatus==='PREFERENCE_WANDER'||s.operatorPaused).length,blocked:[...this.sessions.values()].filter(s=>s.plan?.stage==='blocked').length,siteContention:Object.fromEntries(trainingSites.filter(site=>site.enabled).map(site=>[site.id,{assigned:[...this.sessions.values()].filter(s=>s.plan?.site===site.id).length,approximateDensity:site.density}]))}, productivity: { windowTicks: Productivity.windowTicks, failureGraceTicks: Productivity.failureGraceTicks,
                inactivityTicks: Productivity.inactivityTicks, progressWithinWindow: observations.filter(value => value?.progressWithinWindow).length,
                sustainedInactivity: observations.filter(value => value?.sustainedInactivity).length,
                stalledAssignments: [...this.sessions.values()].filter(session => session.stalled).length, ...this.productivityMetrics, recoveryOutcomes:{unproductiveAttempts:this.productivityMetrics.recoveryAttempts,siteSelections:this.planMetrics.recoverySelections,confirmedNativeRecoveries:this.planMetrics.productiveRecoveries,sameActivityRecoveries:this.planMetrics.sameActivityProductiveRecoveries,crossActivitySelections:this.productivityMetrics.activitySwitches,confirmedCrossActivityRecoveries:this.productivityMetrics.confirmedProductiveSwitches,pendingNativeProgress:[...this.sessions.values()].filter(s=>s.pendingProductivityRecovery).length} },
            endurance:{...this.enduranceMetrics,categories:this.enduranceCategories(),pendingEventDeathRecoveries:[...this.sessions.values()].reduce((n,s)=>n+(s.pendingEventDeathRecoveries??0),0),coverage:this.timeline.read(Number.MAX_SAFE_INTEGER).coverage},nativeHoldings:{bank:bankHoldings,carriedFood,bankedFood},nativeTotals:this.nativeTotals,cooking:this.cookingTotals,simulation: { ...this.simulation, population }, navigation:navigationEnabled()?{graph:worldGraph().measurements,planning:navigationPlanningMetrics()}:null,resourceKnowledge:this.dropIndex?{bytes:this.dropIndex.bytes,sha256:this.dropIndex.artifactSha256,sourceDigest:this.dropIndex.sourceDigest}:null, enabled: pilotEnabled(), ready: this.ready, tick: this.world?.currentTick ?? 0,
            active: Array.from(this.sessions.values()).filter(current => current.player?.isActive).length, pendingActivation: this.inFlight(),
            pendingDeactivation: Array.from(this.sessions.values()).filter(current => current.phase === 'DEACTIVATING').length, state: s?.phase ?? 'OFFLINE',
            id: s?.id ?? null, username: s?.username ?? null, slot: s?.player?.slot ?? null,
            location: s?.player ? { x: s.player.x, z: s.player.z, level: s.player.level } : null,
            ownershipUnresolved: Boolean(s?.aborting), recovery: s?.recovery ?? null,
            cancellationAttempts: s?.abortAttempts ?? 0, nextCancellationRetryAt: s?.retryAt ?? null, metrics: this.metrics,
            desiredPopulation: this.target, stored: this.stored, enabledIdentities: this.enabledIdentities,
            eligible: this.inventory.length, ineligible: this.ineligible, queuedActivations: Math.max(0, Math.min(this.target, this.inventory.length) - this.sessions.size),
            sessions: Array.from(this.sessions.values(), current => ({ id: current.id, username: current.username, phase: current.phase, active: Boolean(current.player?.isActive), slot: current.player?.slot ?? null, nativeXpTenths:current.player?[...current.player.stats]:null, geography:current.player?geographicContext(current.player,current.plan?.site,Boolean(current.approach||current.controller instanceof WorldNavigation),current.events?.snapshot(this.world?.currentTick??0).kind??null,Boolean(worldGraph().at(current.player))):null, location: current.player ? { x: current.player.x, z: current.player.z, level: current.player.level } : null, region: current.region?.id, goalStatus: current.goalStatus ?? null, physicalRegion:current.player?physicalRegion(current.player):null, acquisitions:current.acquisitions, plan:current.plan?{...current.plan,remainingCommitmentMs:Math.max(0,current.plan.session.durationMs-current.plan.session.elapsedMs)}:null, productivity: current.productivity?.snapshot(this.world?.currentTick ?? 0) ?? null, physicalOperatingRegion: current.player ? regionAt(current.player.x,current.player.z,current.player.level)?.id ?? null : null, assignedActivity: current.activity ?? 'wander', approach: current.approach ?? false, ownershipUnresolved: current.aborting || Boolean(current.saveAt), ageMs: this.now() - current.requestedAt, recovery: current.recovery, deathRecovery:current.deathRecovery?.snapshot()??null, activity: current.controller?.snapshot?.(current.player!) ?? null, randomEvent:current.events?.snapshot(this.world?.currentTick??0)??null })),
            failures: Array.from(this.failures, ([id, failure]) => ({ id, ...failure })),
            paused: this.paused, pressure: this.pressure.reason, shuttingDown: this.shuttingDown,
            humans: this.world ? Array.from(this.world.playerLoop.all()).filter(player => !this.manages(player)).length : 0,
            regions: Object.fromEntries(Array.from(this.sessions.values()).filter(current => current.region).reduce((counts, current) => counts.set(current.region!.id, (counts.get(current.region!.id) ?? 0) + 1), new Map<string, number>())),
            unresolvedSessions: Array.from(this.sessions.values()).filter(current => current.aborting || current.saveAt).length,
            performance: { slowTicks:this.slowTicks, tick: this.tickSamples.summary(), tickWindow: this.tickSamples.window(), authentication: this.authSamples.summary(), logout: this.logoutSamples.summary(), overruns: this.overruns, tickIntervalMs: this.world?.tickRate, cpuPercent: this.cpuPercent, memory: process.memoryUsage(), saveQueueAgeMs: this.saveAge(), nativeLoginQueue: this.world?.loginRequests?.size ?? 0, nativeSaveQueue: this.world?.logoutRequests?.size ?? 0 },
            service: this.service, configuration: this.config, activities: { configuration: this.activities, activeWoodcutters: Array.from(this.sessions.values()).filter(s => s.desired && s.activity === 'woodcutting').length, activeFishermen: Array.from(this.sessions.values()).filter(s => s.desired && s.activity === 'fishing').length, activeMiners: Array.from(this.sessions.values()).filter(s => s.desired && s.activity === 'mining').length, activeCombatants: Array.from(this.sessions.values()).filter(s=>s.desired&&s.activity==='combat').length, history: this.activityHistory } };
    }

    private enduranceCategories(){
        const counts={productive:0,waiting:0,intervention:0,operatorPaused:0,unproductive:0};
        for(const s of this.sessions.values()){
            if(!s.player?.isActive)continue;
            if(interventionReason({phase:s.phase,deathRecovery:s.deathRecovery?.snapshot(),randomEvent:s.events?.snapshot(this.world?.currentTick??0),activity:s.controller?.snapshot?.(s.player) as {reason?:string}}))counts.intervention++;
            else if(s.operatorPaused)counts.operatorPaused++;
            else if(s.deathRecovery?.state==='waiting'||s.events?.snapshot(this.world?.currentTick??0).kind||s.plan?.stage==='blocked'||['ACTIVITY_WAITING','ROUTE_BLOCKED'].includes(s.phase))counts.waiting++;
            else if(s.productivity?.snapshot(this.world?.currentTick??0).progressWithinWindow)counts.productive++;
            else counts.unproductive++;
        }
        return counts;
    }

    private event(event: string, extra: Record<string, unknown> = {}, s = this.session) {
        const start=performance.now();
        console.log(JSON.stringify({ component: 'playerbot-runtime', event, id: s?.id, username: s?.username || undefined, tick: this.world?.currentTick ?? 0, state: s?.phase ?? 'OFFLINE', ...extra }));
        this.timing.logging+=performance.now()-start;
    }

    tick(world: NativeWorld) {
        if (!pilotEnabled()) return;
        const controllerStart=performance.now();
        this.timing={controllers:0,maze:0,trace:0,logging:0,scene:0};
        this.world = world; this.ticks++;
        this.metrics.maxWorldTickMs = Math.max(this.metrics.maxWorldTickMs, world.lastCycleStats[0]);
        if (populationEnabled()) this.reconcile(world);
        if (world.shutdownSoon && !populationEnabled()) this.stop('world_shutdown');
        if (this.routeTick !== world.currentTick) { this.routeTick = world.currentTick; this.routesLeft = this.pressure.paused ? 1 : this.config.routeBudgetPerTick; this.discoveriesLeft = this.pressure.paused ? 1 : this.activities.discoveryBudgetPerTick; }
        const ordered = Array.from(this.sessions.values());
        const offset = this.routeAfter ? (ordered.findIndex(s => s.id === this.routeAfter) + 1) % (ordered.length || 1) : 0;
        if(offset)ordered.push(...ordered.splice(0,offset));
        // A scan and its input need grants on the same turn. The ordinary
        // cursor moves on either grant, so it can repeatedly skip a two-tick
        // event. Let at most one previously denied, due event go first.
        // Leave every third single-slot tick in ordinary rotation.
        if(Math.min(this.discoveriesLeft,this.routesLeft)>1||world.currentTick%3!==0){
            let first:Session|undefined;
            for(const candidate of ordered){
                if(candidate.eventWaitSince===undefined||!candidate.desired||!candidate.player?.isActive||
                    !candidate.events?.dueForBudget(world.currentTick))continue;
                if(!first||candidate.eventWaitSince<first.eventWaitSince!)first=candidate;
            }
            if(first){first.eventWaitSince=undefined;ordered.unshift(...ordered.splice(ordered.indexOf(first),1));}
        }
        for (const s of ordered) {
            this.metrics.stateTicks[s.phase] = (this.metrics.stateTicks[s.phase] ?? 0) + 1;
            if (s.phase === 'ACTIVATING' && this.now() - s.requestedAt > 30_000) { this.metrics.failedActivations++; this.recordFailure(s, 'activation_timeout'); this.stop('activation_timeout', s); }
            if (s.aborting && this.now() >= s.retryAt) this.abort(s);
            const player = s.player;
            if (player?.isActive && s.desired && !player.loggingOut) {
                s.leaseTick = world.currentTick + 10;
                if (this.shuttingDown) { s.controller?.stop?.(player); player.clearWaypoints(); continue; }
                if(s.plan){
                    const tickDelta=Math.max(0,world.currentTick-(s.planClockTick??world.currentTick));s.planClockTick=world.currentTick;
                    if(!s.operatorPaused&&!(s.controller instanceof FoodSupply)&&!(s.controller instanceof AccountProgression)&&!s.controller?.paused&&!s.events?.kind&&(!s.deathRecovery||s.deathRecovery.state==='idle')&&s.plan.stage!=='blocked')s.plan.session.elapsedMs=Math.min(Number.MAX_SAFE_INTEGER,s.plan.session.elapsedMs+tickDelta*(world.tickRate||600));
                    const actualRegion=physicalRegion(player);if(s.physicalRegion&&s.physicalRegion!==actualRegion)this.planMetrics.physicalRegionTransitions++;s.physicalRegion=actualRegion;
                }
                const position = `${player.x},${player.z},${player.level}`;
                if (position !== s.lastPosition) { s.lastPosition = position; s.progressTick = world.currentTick; }
                if (!s.events?.kind && (!populationEnabled() || s.phase === 'WANDERING') && world.currentTick - s.progressTick > (populationEnabled() ? 200 : 100)) { this.recordFailure(s, 'behavior_stalled'); this.stop('behavior_stalled', s); continue; }
                const started = performance.now();
                const mazeTurn=s.events?.kind==='maze';
                if(!s.events?.timeCritical)s.eventWaitSince=undefined;
                try {
                    if (player.stats && s.nativeXp) {
                        const gained = Array.from(player.stats).some((value, index) => value > s.nativeXp![index]);
                        if (gained) {
                            this.meaningfulProgress(s, world.currentTick);
                            if(s.trace?.takeProgress())this.recordTrace(s,'native_xp_after_recovery',undefined,Array.from(player.stats).reduce((sum,x,i)=>sum+Math.max(0,x-s.nativeXp![i]),0));
                        }
                        s.nativeXp = [...player.stats];
                    }
                    const dead = player.levels?.[3] <= 0 || player.vars?.[VarPlayerType.getId('death')] === 1;
                    if (dead && !s.wasDead) this.simulation.deaths++;
                    if (!dead && s.wasDead) this.simulation.respawns++;
                    s.wasDead = dead;
                    if(this.deathRecoveryTick(s,player,world.currentTick)) {
                        s.controller?.suspendNavigation?.(player);
                    } else if (s.events?.tick(player, world.currentTick)) {
                        s.controller?.suspendNavigation?.(player);
                        s.phase = s.events.state;
                        if (s.phase==='MANUAL_INTERVENTION_REQUIRED') this.setFoodHold(s,'event',true);
                    } else {
                        if (dead && s.controller instanceof FoodSupply) this.finishFoodSupply(s,player,'NATIVE_DEATH');
                        if (!dead) this.reviewGoal(s, player, world.currentTick);
                        const prior = s.controller!.state;
                        // Planning intent is also an execution gate. A freshly
                        // loaded controller, operator resume or event receipt
                        // must not bypass a durable blocked plan.
                        const foodHold=this.planning.nativeFoodSupply?s.plan?.foodHold:undefined;
                        if (s.plan?.acquisition?.state==='held'||s.plan?.acquisition?.state==='requested') {
                            s.controller!.paused=true;s.phase='MANUAL_INTERVENTION_REQUIRED';
                        } else if (s.plan?.stage === 'blocked' || foodHold?.operator || foodHold?.event) {
                            s.controller!.paused = true;
                            if (!dead && !player.activeScript && !player.protect && !player.delayed &&
                                s.controller instanceof WorldNavigation && (nativeAttacker(player) || s.controller.state === 'EVADING_THREAT')) {
                                // Keep its existing native-threat escape path;
                                // paused navigation cannot start the activity journey.
                                s.controller.tick(player, world.currentTick);
                                s.phase = s.controller.state;
                            } else {
                                if (!dead && !player.activeScript && !player.protect && !player.delayed &&
                                    (player.target || player.hasWaypoints())) s.controller!.stop?.(player);
                                s.phase = foodHold?.event?'MANUAL_INTERVENTION_REQUIRED':'ACTIVITY_WAITING';
                            }
                        } else {
                            s.controller!.tick(player, world.currentTick);
                            s.phase = s.controller!.state;
                            if(s.controller instanceof AccountProgression&&(s.controller.done||s.controller.reason))
                                this.finishAcquisition(s,player,s.controller.reason);
                            if(s.controller instanceof FoodSupply && (s.controller.done||s.controller.reason))
                                this.finishFoodSupply(s,player,s.controller.reason);
                        }
                        if (!s.approach && s.phase === 'ARRIVED' && prior !== 'ARRIVED' && s.controller instanceof WorldNavigation) this.simulation.completedGoals++;
                        s.events?.capture(player);
                    }
                }
                catch { this.fail(player); }
                const event=s.events?.snapshot(world.currentTick);
                const death=s.deathRecovery?.snapshot();
                const reason=interventionReason({phase:s.phase,deathRecovery:death,randomEvent:event,activity:s.controller?.snapshot?.(player) as {reason?:string}});
                if(s.trace){
                    const tracing=performance.now();
                    s.trace.advance(world.currentTick,s.phase,Boolean(event?.kind||death&&death.state!=='idle'||s.pendingProductivityRecovery));
                    const state=reason?'held:'+reason:event?.kind||death&&death.state!=='idle'?`${event?.kind}:${s.phase}:${event?.attempts}:${event?.maze?.coolingSides}:${reason}:${death?.state}:${s.lastEventScript?.name}:${s.lastEventScript?.state}`:undefined;
                    if(state&&state!==s.traceState)this.recordTrace(s,'recovery_state',reason??undefined);
                    s.traceState=state;
                    this.timing.trace+=performance.now()-tracing;
                }
                this.timeline.intervention(s.id,reason,event?.kind??null,world.currentTick,this.now());
                const elapsed = performance.now() - started;
                if(mazeTurn)this.timing.maze+=elapsed;
                this.metrics.controllerMs += elapsed; this.metrics.maxControllerMs = Math.max(this.metrics.maxControllerMs, elapsed);
            }
            if (player?.isActive && !s.desired) player.requestLogout = true;
        }
        this.timeline.population([...this.sessions.values()].filter(s=>s.player?.isActive).length,this.target,world.currentTick,this.now());
        if (this.ticks - this.lastSummary >= 100 && Date.now() - this.lastSummaryTime >= 60_000) {
            this.lastSummary = this.ticks; this.lastSummaryTime = Date.now(); this.event('pilot_metrics', this.status());
        }
        this.timing.controllers=performance.now()-controllerStart;
    }

    nativeScene(world:NativeWorld){
        const start=performance.now();
        for(const s of this.sessions.values())if(s.player?.isActive&&!s.player.loggingOut)updateNativeScene(s.player);
        this.timing.scene=performance.now()-start;
    }
    beforeNpcScript(npc:Npc,name:string,source:string){
        const uid=npcVar(npc,'npc_macro_event_target')>>>0;
        const player=this.world?.getPlayer(uid&0x7ff);
        return player&&(player.uid>>>0)===uid?this.players.get(player)?.events?.beforeNpcScript(npc,name,source)??(()=>{}):()=>{};
    }
    nativeScript(player: Player, name: string, aborted: boolean,source?:string,completed=false,context?:ScriptContext) {
        const s=this.players.get(player);
        if(!s)return;
        s.deathRecovery?.script(player,name,aborted,source,completed);
        const leaf=context?.calls.at(-1);
        const script={name:leaf?.name??name,source:leaf?.source??source??'',state:aborted?'aborted':completed?'finished':'yielded'};
        // A housekeeping timer can fire hundreds of times after a failure.
        // Keep the relevant script even if it failed before the next tick.
        const relevant=aborted||!name.startsWith('[timer,')&&
            (!completed||/macro_event|macro_maze|death|opobj|opheld/.test(name)||context?.calls.some(c=>c.source.startsWith('macro_event_')));
        if(relevant&&(s.events?.kind||s.deathRecovery?.state==='waiting'))s.lastEventScript=script;
        s.events?.nativeScript(player,name,aborted,source,completed,context);
        if(relevant&&s.events?.kind)s.lastEventScript=script;
        if(s.controller instanceof AccountProgression||s.controller instanceof Combat)s.controller.nativeScript(name,aborted,source,completed);
        else s.controller?.nativeScript?.(name,aborted,source);
    }
    nativeDamage(player:Player,damage:number){const s=this.players.get(player);if(s)this.beginDeathRecovery(s,player);this.players.get(player)?.events?.damage(player,damage);this.players.get(player)?.controller?.nativeDamage?.(player,damage);}

    nativeInventory(player:Player,o:InventoryObservation){this.players.get(player)?.events?.nativeInventory(player,o);}
    beforeScript(player:Player,context?:ScriptContext){const s=this.players.get(player);if(s){this.beginDeathRecovery(s,player);s.deathRecovery?.beforeScript(player);}this.players.get(player)?.events?.beforeScript(player,context);}
    nativeMessage(player:Player,message:import('#/network/game/server/ServerGameMessage.js').default){this.players.get(player)?.events?.message(message);}
    manages(player: Player) { return this.players.has(player); }
    token(player: Player) { return this.players.get(player)?.token; }
    expired(player: Player, tick: number) { const s = this.players.get(player); return Boolean(s && (!s.desired || tick > s.leaseTick)); }
    settled() { return this.sessions.size === 0; }

    private stop(reason: string, s = this.session) {
        if (!s || !s.desired) return;
        if(s.plan&&s.loginReceived)this.plans.write(s.id,s.plan);
        this.event('deactivation_requested', { reason }, s); s.desired = false; s.phase = 'DEACTIVATING';
        if (s.player) s.controller?.stop?.(s.player);
        s.player?.clearWaypoints();
        if (s.player?.isActive) s.player.requestLogout = true;
        else {
            if (s.player) this.world!.newPlayers.delete(s.player);
            this.abort(s); // token cancellation is authoritative even without a username/Player
        }
    }

    fail(player: Player) { if (this.manages(player)) { this.metrics.controllerErrors++; this.recordFailure(this.players.get(player)!, 'controller_error'); this.event('unexpected_error', {}, this.players.get(player)); this.stop('controller_or_simulation_error', this.players.get(player)); } }

    admit(world: NativeWorld, player: Player, available: boolean) {
        if (!this.manages(player)) return true;
        const s = this.players.get(player)!;
        const duplicate = Array.from(world.playerLoop.all()).some(other => other.username === player.username);
        const locationReason = populationEnabled() ? this.locationRefusal(world, player, player, s) : null;
        if (!s.desired || this.shuttingDown || world.shutdownSoon || world.logoutRequests.has(player.username) || duplicate || !available || (populationEnabled() && world.getTotalPlayers() >= world.players.length - 1 - this.config.humanSlotReserve) || locationReason) {
            this.metrics.failedActivations++; this.recordFailure(s, locationReason ?? 'admission_refused'); this.event('admission_refused', { reason: locationReason ?? (!available ? 'world_full' : 'world_or_session_unavailable') }, s);
            s.desired = false; s.phase = 'DEACTIVATING'; world.newPlayers.delete(player); this.abort(s); return false;
        }
        return true;
    }

    private beginDeathRecovery(s:Session,p:Player){
        if(!s.deathRecovery||s.deathRecovery.state!=='idle'||!nativeDead(p))return;
        const activityReason=(s.controller?.snapshot?.(p) as {reason?:string}|undefined)?.reason;
        const unsafe=['INVENTORY_CHANGED','NATIVE_SCRIPT_ERROR','UNEXPLAINED_EVENT_INVENTORY_CHANGE'].includes(activityReason??'')||!s.events?.deathEvidenceSafe(p);
        s.deathRecovery?.begin(p,this.world!.currentTick,unsafe);
    }

    private deathRecoveryTick(s:Session,p:Player,tick:number){
        this.beginDeathRecovery(s,p);
        const recovery=s.deathRecovery;
        if(!recovery||recovery.state==='idle')return false;
        const result=recovery.tick(p,tick);
        if(result==='verified'){
            if(navigationCondition(p)||nativeAttacker(p)||!safeTile(p,p))return true;
            const eventComplete=Boolean(s.events?.canRecoverDeath(p));
            const handoff=!eventComplete&&Boolean(s.events?.canHandoffDeath(p));
            if(!eventComplete&&!handoff){
                // Keep observing the event's native terminal script within the
                // original deadline. Respawn alone grants no event clearance.
                s.phase='WAITING_FOR_NATIVE_ACTION';return true;
            }
            else if(s.plan&&!this.resourceContext(s.id)&&!(s.controller instanceof WorldNavigation&&!s.approach)){
                // Rebuild from authoritative ownership, then let the ordinary
                // planner revalidate tools, food, equipment and safe routes.
                // Preserve the goal, commitment, failed sites and retry budgets.
                const waiting:BehaviorController=new PlanningWait();waiting.paused=Boolean(s.operatorPaused);
                if(handoff){
                    waiting.locationSupported=tile=>navigationAccess(worldGraph(),p).tile(tile)&&safeTile(tile,p);
                    if(!s.events!.handoffDeath(p,tick,waiting,recovery.verifiedReceipts())){recovery.block('UNEXPLAINED_EVENT_DEATH_HANDOFF');return true;}
                }
                s.controller?.stop?.(p);
                s.activity=undefined;s.approach=false;
                if(s.plan.acquisition?.state==='active'){
                    const w=s.plan.acquisition;
                    w.state=w.spent?'held':'deferred';w.reason='NATIVE_DEATH';w.attempts++;w.retryAt=this.now()+this.planning.failureCooldownMs;
                    this.controllerEvent(s,'acquisition_failed',{reason:w.reason,ticks:w.ticks});
                }
                s.plan.stage='blocked';s.plan.reason='NATIVE_RESPAWN_REVIEW';
                s.planReviewTick=tick;s.nextGoalReview=tick;
                s.controller=waiting;
                if(handoff){
                    s.pendingEventDeathRecoveries=(s.pendingEventDeathRecoveries??0)+1;
                    const e=s.events!.snapshot(tick);s.recoveryRecord!.event={kind:e.kind!,id:e.nativeId!,reason:e.reason??'NATIVE_EVENT_AFTER_RESPAWN'};
                    this.recoveryRecords.write(s.id,s.recoveryRecord!);
                }else{
                    s.events!.recoveredDeath(p,tick,s.controller);this.completeEventDeaths(s);
                    if(s.recoveryRecord?.event){delete s.recoveryRecord.event;this.recoveryRecords.write(s.id,s.recoveryRecord);}
                    this.setFoodHold(s,'event',false);
                }
                this.plans.write(s.id,s.plan);this.assignments.replace(s.id,this.assignment(s));
                recovery.resolve(handoff);s.phase=handoff?'WAITING_FOR_NATIVE_ACTION':'ACTIVITY_WAITING';return true;
            }else recovery.block('RESPAWN_REQUIRES_REGIONAL_PLAN');
        }
        if(recovery.state==='manual'){s.phase='MANUAL_INTERVENTION_REQUIRED';this.setFoodHold(s,'event',true);}
        else s.phase='WAITING_FOR_NATIVE_ACTION';
        return true;
    }

    private resourceContext(id:string){
        if(!this.activities.resourceGoals.enabled)return undefined;
        const record=this.resourceGoals.read(id);return record?.enabled?{id,record,store:this.resourceGoals,secondaryLoot:this.activities.resourceGoals.secondaryLoot}:undefined;
    }

    entered(player: Player) {
        if (!this.manages(player)) return;
        const s = this.players.get(player)!; s.enteredAt = this.now(); this.authSamples.add(this.now() - s.requestedAt); s.phase = 'IDLE'; s.leaseTick = this.world!.currentTick + 10;
        s.productivity = new Productivity(this.world!.currentTick, s.productivityRecovery);
        s.nativeXp = player.stats ? [...player.stats] : undefined;
        this.installController(s, player, true);
        if(s.loginReceived){
            s.trace??=new RecoveryTrace();
            s.recoveryRecord=this.recoveryRecords.read(s.id);
            s.deathRecovery=new DeathRecovery(s.recoveryRecord,()=>this.recoveryRecords.write(s.id,s.recoveryRecord!),
                (name,extra)=>this.controllerEvent(s,name,extra),this.now);
            if(s.recoveryRecord.event)s.events?.restoreHold(s.recoveryRecord.event);
        }
        // Scheduler-only reservations are not native characters and own no goals.
        if (s.loginReceived && (s.activity || this.activities.enabled || s.preferences)) {
            if (s.activity) this.savedActivities.set(s.id, s.activity);
            if (s.preferences && this.assignments.read(s.id)) this.assignments.replace(s.id, this.assignment(s));
            else this.assignments.remember(s.id, this.assignment(s));
        }
        if(s.plan){s.planClockTick=this.world!.currentTick;s.planReviewTick=this.world!.currentTick+1;this.plans.write(s.id,s.plan);}
        s.nextGoalReview = this.world!.currentTick + goalReviewInterval;
        s.goalSwitchAfter = s.nextGoalReview;
        this.metrics.successfulActivations++; this.event('world_entered', { slot: player.slot, x: player.x, z: player.z, level: player.level }, s);
    }

    private assignment(s: Session): Assignment {
        const cooldowns = Object.fromEntries([...(s.goalCooldown ?? [])].filter(([, until]) => until > this.now()));
        return { activity: s.activity ?? 'wander', ...(s.region ? { region: s.region.id } : {}),
            ...(s.stalled ? { stalled: true } : {}),
            ...(s.productivity?.recovery.attempts || s.productivity?.recovery.switches ? { productivityRecovery: {...s.productivity.recovery} } : {}),
            ...(s.approach ? { approach: true } : {}),
            ...((s.routeRetryAfter ?? 0) > this.now() ? { routeRetryAfter: s.routeRetryAfter } : {}), ...(Object.keys(cooldowns).length ? { cooldowns } : {}) };
    }

    private meaningfulProgress(s: Session, tick: number, activity?: string) {
        if (s.productivity?.progress(tick, this.now(), activity)) {
            this.productivityMetrics.confirmedProductiveSwitches++;
            this.assignments.replace(s.id, this.assignment(s));
        }
    }

    private setFoodHold(s:Session,kind:'operator'|'event',hold:boolean) {
        const plan=s.plan;
        if (!this.planning.nativeFoodSupply || !plan || Boolean(plan.foodHold?.[kind])===hold ||
            hold&&!plan.dependencies.some(d=>d.action==='native_food_supply'&&d.state==='pending')) return;
        if (hold) (plan.foodHold??={})[kind]=true;
        else {
            delete plan.foodHold![kind];
            if (!Object.keys(plan.foodHold!).length) {
                delete plan.foodHold;
                if (plan.stage!=='blocked'&&!s.operatorPaused&&!s.stalled&&!s.recovery&&s.controller)s.controller.paused=false;
            }
        }
        this.plans.write(s.id,plan);
    }

    private finishFoodSupply(s:Session,p:Player,reason?:string) {
        const plan=s.plan!, dependency=plan.dependencies.find(d=>d.action==='native_food_supply')!;
        s.controller?.stop?.(p);
        if (reason) {
            dependency.attempts=Math.min(this.planning.maxDependencyAttempts,dependency.attempts+1);
            dependency.state=dependency.attempts>=this.planning.maxDependencyAttempts?'blocked':'pending';
            dependency.failure=reason;
            delete dependency.work;
            plan.stage='blocked';
            plan.reason=reason;
            plan.cooldownUntil=this.now()+this.planning.failureCooldownMs;
        } else {
            dependency.state='complete';
            dependency.attempts=0;
            delete dependency.failure;
            delete dependency.work;
            plan.stage='travel';
            plan.reason='FOOD_SUPPLY_COMPLETE';
            plan.lastMilestone='native_food_supply_completed';
        }
        s.planReviewTick=this.world!.currentTick+this.planning.reviewTicks;
        s.approach=!reason;
        this.installController(s,p);
        this.plans.write(s.id,plan);
    }

    private acquisitionOptions(s:Session,p:Player,facts:ReturnType<typeof characterFacts>){
        const w=s.plan?.acquisition;
        if(w&&w.state!=='active'&&!retryable(w,this.now(),this.planning.maxDependencyAttempts))return;
        const money=wealth(p),earn=this.canEarn(s,p);
        facts.obtainable={woodcutting:earn||money>=listedPrice(ObjType.getId('bronze_axe')),
            mining:earn||money>=listedPrice(ObjType.getId('bronze_pickaxe'))};
    }

    private canEarn(s:Session,p:Player) {
        return this.activities.combat.lootEnabled&&(s.goalCooldown?.get('combat')??0)<=this.now()&&
            (s.plan?.failedSites['lumbridge-goblins']?.until??0)<=this.now()&&
            this.activityCandidates(s,p,this.inventory.find(i=>i.id===s.id)?.archetype,true).some(c=>c.activity==='combat'&&c.hasTool);
    }

    private startAcquisition(s:Session,p:Player){
        const plan=s.plan!,goal=plan.goal,prior=plan.acquisition;
        if(!this.planning.nativeAcquisition||plan.stage==='blocked'||!goal||s.activity!==goal.activity||!plan.site||plan.foodHold||s.stalled||s.recovery||
            s.operatorPaused||plan.dependencies.some(d=>d.action==='native_food_supply'&&d.work)||
            goal.activity==='combat'&&foodCount(p)<this.activities.combat.minimumFoodToFight||
            prior&&!retryable(prior,this.now(),this.planning.maxDependencyAttempts))return false;
        const started=performance.now();
        const choice=assessment(p,goal.activity,plan);
        const elapsed=performance.now()-started;
        this.planMetrics.assessments++;
        this.planMetrics.assessmentMs+=elapsed;
        this.planMetrics.maxAssessmentMs=Math.max(this.planMetrics.maxAssessmentMs,elapsed);
        if(!choice)return false;
        const same=prior?.item===choice.item&&prior.need===choice.need;
        plan.acquisition={...choice,state:'active',attempts:same?prior.attempts:0,retryAt:0,ticks:same?prior.ticks:0,
            earned:same?prior.earned:0,spent:0,equipped:false,initialCoins:same?prior.initialCoins:wealth(p)};
        plan.stage='dependencies';plan.reason='NATIVE_ACQUISITION';
        s.controller?.stop?.(p);s.approach=false;
        this.plans.write(s.id,plan);this.installController(s,p);
        this.controllerEvent(s,'objective_selected',{...choice,cash:wealth(p)});
        return true;
    }

    private finishAcquisition(s:Session,p:Player,reason?:string){
        const plan=s.plan!,w=plan.acquisition!,site=trainingSite(plan.site)!;
        s.controller!.stop?.(p);
        if(reason){
            w.reason=reason;
            if(w.state==='requested'||w.spent||['INVENTORY_CHANGED','INVENTORY_BLOCKED','BANK_FULL_OR_REJECTED','BANK_REJECTED','NATIVE_SCRIPT_ERROR','UNCERTAIN_SHOP_RECEIPT','UNCERTAIN_EQUIPMENT_RECEIPT','UNSAFE_ACQUISITION_ROUTE'].includes(reason)){
                w.state='held';s.phase='MANUAL_INTERVENTION_REQUIRED';
            }else{
                w.state='deferred';w.attempts++;w.retryAt=this.now()+this.planning.failureCooldownMs;
            }
            this.controllerEvent(s,'acquisition_failed',{reason,ticks:w.ticks});
        }else{
            w.state='resumed';
            this.controllerEvent(s,'objective_resumed',{item:w.item,need:w.need,ticks:w.ticks,spent:w.spent});
        }
        if(w.state!=='held'){
            plan.stage='travel';plan.reason=reason??'ACQUISITION_SETTLED';
            if(!reason)for(const d of plan.dependencies)if(d.action==='native_tool_withdrawal')d.state='complete';
            if(reason&&w.need==='missing_tool'){
                plan.stage='blocked';plan.cooldownUntil=w.retryAt;
            }
            s.approach=!atSite(site,p);
            this.installController(s,p);this.assignments.replace(s.id,this.assignment(s));
            s.planReviewTick=this.world!.currentTick+this.planning.reviewTicks;
        }
        this.plans.write(s.id,plan);
    }

    private startFoodSupply(s:Session,p:Player,tick:number) {
        const plan=s.plan!,controller=s.controller!,site=trainingSite(plan.site), now=this.now();
        const minimum=this.activities.combat.minimumFoodToFight;
        let dependency=plan.dependencies.find(d=>d.action==='native_food_supply');
        const processing=dependency?.work?.stage==='cook'||dependency?.work?.stage==='deposit';
        if (!this.planning.nativeFoodSupply || plan.goal?.activity!=='combat' || site?.activity!=='combat' ||
            controller instanceof FoodSupply || s.approach || s.stalled || s.recovery || s.operatorPaused || plan.foodHold?.operator || plan.foodHold?.event ||
            (s.routeRetryAfter??0)>now || (s.goalCooldown?.get('combat')??0)>now ||
            (plan.failedSites[site.id]?.until??0)>now ||
            plan.cooldownUntil>now || (s.productivity?.recovery.attempts??0)>=2 &&
                now-s.productivity!.recovery.windowAt<Productivity.recoveryWindowMs ||
            !controller.canReassign?.(p) || !meleeEligible(p) || foodCount(p)>=minimum&&!processing) return false;
        const choices=this.activityCandidates(s,p,this.inventory.find(i=>i.id===s.id)?.archetype,true);
        if (!choices.some(c=>c.activity==='combat')) return false;
        const canFish=(s.goalCooldown?.get('fishing')??0)<=now && choices.some(c=>c.activity==='fishing');
        if (!foodSource(p,minimum,canFish)) return false;
        if (dependency?.state==='blocked'||(dependency?.attempts??0)>=this.planning.maxDependencyAttempts) return false;
        if (!dependency) {
            dependency={id:'food-supply',requires:[],action:'native_food_supply',state:'pending',attempts:0,
                completion:'Native carried prepared food reaches the combat minimum',fallback:'another_verified_plan'};
            plan.dependencies.push(dependency);
        }
        dependency.state='pending';
        dependency.work??={activeTicks:0,trips:0,fishingFailures:0,stage:'source'};
        plan.stage='dependencies';plan.reason='NATIVE_FOOD_SUPPLY';s.activity='combat';
        controller.stop?.(p);
        const budget=()=>{if(this.routesLeft<=0)return false;this.routesLeft--;this.routeAfter=s.id;return true;};
        const discover=()=>{if(this.discoveriesLeft<=0)return false;this.discoveriesLeft--;this.routeAfter=s.id;return true;};
        s.controller=new FoodSupply(p,minimum,this.activities.combat.restockFood,canFish,budget,discover,
            (name,extra)=>this.controllerEvent(s,name,extra),seededRandom(s.id),dependency.work);
        s.events?.setActivity(s.controller);
        s.planReviewTick=tick+this.planning.reviewTicks;
        this.plans.write(s.id,plan);
        return true;
    }

    private completeEventDeaths(s:Session){
        const count=s.pendingEventDeathRecoveries??0;if(!count)return;
        this.enduranceMetrics.verifiedRespawns+=count;this.enduranceMetrics.eventCompletedRespawns+=count;
        s.pendingEventDeathRecoveries=0;this.event('death_recovery_verified',{afterEvent:true,count},s);
    }
    private recordTrace(s:Session,action:string,reason?:string,xpTenths?:number){
        if(!s.trace||!s.player)return;
        const tick=this.world!.currentTick,event=s.events?.snapshot(tick),goal=s.plan?.goal;
        const active=s.player.activeScript;
        s.trace.record({tick,action,kind:event?.kind??null,activity:s.activity??event?.triggeringActivity??'wander',phase:event?.state??s.phase,
            region:physicalRegion(s.player),site:s.plan?.site??null,goal:goal?{kind:goal.kind,target:goal.target}:null,reason:reason??event?.reason??s.deathRecovery?.reason??null,
            elapsedTicks:event?.kind?event.ageTicks:null,elapsedLimit:event?.kind?1200:null,
            maze:event?.maze?.route??null,tool:event?.tool??null,
            outcome:action==='random_event_waiting'||action==='death_recovery_blocked'||action==='recovery_state'&&reason?'UNRESOLVED_INTERVENTION':event?.outcome??null,
            attempts:event?.kind?event.attempts:s.deathRecovery?.state==='waiting'?s.deathRecovery.snapshot().attempts:null,
            attemptLimit:event?.kind?64:s.deathRecovery?.state==='waiting'?2:null,temporaryReason:event?.maze?.coolingSides?'MAZE_DOOR_COOLDOWN':null,
            lastAttempt:event?.maze?.lastAttempt??event?.lastInteraction??null,
            lastSuccess:event?.maze?.lastSuccess??s.trace.lastSuccess,script:active?{name:active.script.name,source:active.script.fileName,state:String(active.execution)}:s.lastEventScript??null,
            items:event?.kind?(event.items??[]).slice(-8).map(item=>({...item,item:item.item??null})):[],xpTenths:xpTenths??null});
    }
    private controllerEvent(s: Session, name: string, extra?: Record<string, unknown>) {
        // Count ordinary private coin pickups too. The funding controller
        // already emits its own receipt against the outstanding objective.
        if(this.planning.nativeAcquisition&&s.controller instanceof Combat&&name==='native_pickup'&&extra?.ownedCoinReceipt)
            this.controllerEvent(s,'currency_earned',{count:extra.count});
        if(['objective_selected','insufficient_funds','currency_earned','shop_reached','shop_reobserve','purchase_requested','purchase_verified','native_acquisition_withdrawal','equipment_verified','objective_resumed','acquisition_productive','acquisition_failed'].includes(name)){
            const a=s.acquisitions??={counts:{},failures:{},recent:[]};
            const add=(key:string,n=1)=>a.counts[key]=(a.counts[key]??0)+n;
            add(name);
            if(name==='currency_earned')add('earned',Number(extra?.count));
            if(name==='purchase_verified'){
                add('spent',Number(extra?.price));
                add('bought_'+String(extra?.item));
                if(Number(extra?.cash)===Number(extra?.initialCoins)+Number(extra?.earned))add('earnedSpent',Math.min(Number(extra?.earned),Math.max(0,Number(extra?.price)-Number(extra?.initialCoins))));
                if(s.plan?.acquisition?.need!=='melee_upgrade')add('tools');
            }
            if(name==='acquisition_productive'&&extra?.spent)add('productivePurchase');
            if(name==='objective_resumed'&&!extra?.spent)add('ownedAlternative');
            if(name==='equipment_verified'&&s.plan?.acquisition?.spent)add('purchasedEquipment');
            if(name==='acquisition_failed'){const why=String(extra?.reason);a.failures[why]=(a.failures[why]??0)+1;}
            if(name==='native_acquisition_withdrawal')return; // count each coin, don't log every click
            a.recent.push({action:name,tick:this.world!.currentTick,...extra});
            if(a.recent.length>16)a.recent.shift();
        }
        if(s.trace){
            const kind=s.events?.kind;
            if(kind&&(name==='random_event_preempted_box'||name==='random_event_detected'&&!extra?.resumedExisting)){
                s.lastEventScript=undefined;s.trace.encounter(kind);
            }
            if(kind&&kind!=='unknown'&&name==='random_event_completed'&&Number.isSafeInteger(extra?.ageTicks))s.trace.completed(kind,Number(extra?.ageTicks),extra?.outcome);
            if(name==='death_recovery_verified')s.trace.recovered();
            if(name==='random_event_native_completion'||name==='random_event_native_termination'||name==='random_event_completed')s.trace.lastSuccess=String(extra?.script??name);
            if(name.startsWith('random_event_')||name.startsWith('death_recovery_')||['native_respawn_state_verified','native_big_fish_tool_loss','native_tool_withdrawn','bank_retry','navigation_retry','navigation_blocked'].includes(name))this.recordTrace(s,name,typeof extra?.reason==='string'?extra.reason:undefined);
        }
        if(name==='native_respawn_state_verified')this.enduranceMetrics.nativeRespawnProofs++;
        if(name==='death_recovery_started')this.enduranceMetrics.deathAttempts++;
        if(name==='death_recovery_verified')this.enduranceMetrics.verifiedRespawns++;
        if(name==='death_recovery_event_handoff')this.enduranceMetrics.eventPendingRespawns++;
        if(name==='random_event_completed')this.completeEventDeaths(s);
        if(name==='death_recovery_blocked')this.enduranceMetrics.deathInterventions++;
        if(name==='random_event_retry')this.enduranceMetrics.eventRetries++;
        if(name==='bank_retry')this.enduranceMetrics.bankRetries++;
        if(['activity_waiting','combat_waiting','navigation_blocked','random_event_waiting','death_recovery_blocked','bank_retry','resource_rejected'].includes(name)){
            const reason=String(extra?.reason??'UNKNOWN');this.enduranceMetrics.failureReasons[reason]=(this.enduranceMetrics.failureReasons[reason]??0)+1;
        }
        if(s.recoveryRecord&&name==='random_event_waiting'){
            const e=s.events?.snapshot(this.world!.currentTick);
            if(e?.kind){s.recoveryRecord.event=s.events!.hold(this.world!.currentTick,String(extra?.reason));this.recoveryRecords.write(s.id,s.recoveryRecord);}
        }
        if(s.recoveryRecord&&name==='random_event_completed'&&s.recoveryRecord.event){delete s.recoveryRecord.event;this.recoveryRecords.write(s.id,s.recoveryRecord);}

        const add=(map:Record<string,number>,key:string,n:number)=>{if(Number.isFinite(n)&&n>0)map[key]=(map[key]??0)+n;};
        if(name==='random_event_completed')this.setFoodHold(s,'event',false);
        if(name==='native_cooking_attempt')this.cookingTotals.attempts++;
        if(name==='native_cooking_result'){
            if(extra?.result==='cooked')this.cookingTotals.successes++;else this.cookingTotals.burns++;
            this.cookingTotals.xpTenths+=Number(extra?.xpTenths);
            this.cookingTotals.rawConsumed+=Number(extra?.rawConsumed);
            this.cookingTotals.prepared+=Number(extra?.prepared);
            add(this.nativeTotals.xpTenthsBySkill,'cooking',Number(extra?.xpTenths));
        }
        if(name==='native_cooked_food_deposited')this.cookingTotals.deposited+=Number(extra?.count);
        if(name==='native_raw_food_withdrawn')this.cookingTotals.rawWithdrawn+=Number(extra?.count);
        if(name==='native_food_withdrawn'&&s.controller instanceof FoodSupply)this.cookingTotals.withdrawn+=Number(extra?.count);
        if(name==='native_food_supply_completed')this.cookingTotals.completedChains++;
        if(name==='food_supply_blocked')this.cookingTotals.blockedChains++;
        if(name==='native_skill_xp'){add(this.nativeTotals.xpTenthsBySkill,String(extra?.skill),Number(extra?.xpTenthsDelta));return;}
        if(name==='native_resource_gain'){
            add(this.nativeTotals.xpTenthsBySkill,s.controller instanceof FoodSupply?'fishing':s.activity??'unknown',Number(extra?.xpTenthsDelta));
            for(const [item,n] of Object.entries(extra?.products??{}))add(this.nativeTotals.resourcesByType,item,Number(n));
        }
        if(name==='native_kill')add(this.nativeTotals.killsByType,String(extra?.type),1);
        if(name==='native_pickup')add(this.nativeTotals.lootByType,String(extra?.item),Number(extra?.count));
        if(name==='native_deposit')add(this.nativeTotals.bankedByType,ObjType.get(Number(extra?.item)).debugname??String(extra?.item),Number(extra?.count));
        if(name==='native_food')this.nativeTotals.foodConsumed++;
        if(name==='native_supply_withdrawn')this.nativeTotals.suppliesWithdrawn+=Number(extra?.count??1);
        if(name==='native_retreat')this.nativeTotals.retreats++;
        if(name==='resource_rejected'||['activity_waiting','combat_waiting'].includes(name)&&/UNREACHABLE|INTERRUPTED|TIMEOUT|REJECTED|STALLED/.test(String(extra?.reason)))this.nativeTotals.interactionFailures++;

        const site=trainingSite(s.plan?.site),p=s.player;
        const indexes=s.activity==='combat'?[0,1,2]:[s.activity==='woodcutting'?8:s.activity==='fishing'?10:14];
        const production=Boolean(p&&site&&!(s.controller instanceof FoodSupply)&&!(s.controller instanceof AccountProgression)&&!s.approach&&atSite(site,p)&&
            indexes.some(i=>p.stats[i]>(s.siteProgressXp?.[i]??p.stats[i]))&&
            (name==='native_resource_gain'&&Number(extra?.xpTenthsDelta)>0||name==='native_kill'&&site.products.includes(String(extra?.type))&&atSite(site,{x:Number(extra?.x),z:Number(extra?.z),level:p.level})));
        const work=s.plan?.acquisition;
        if(production&&work?.state==='resumed'&&usingItem(p!,work.item,s.activity!)){
            const xpTenths=indexes.reduce((n,i)=>n+Math.max(0,p!.stats[i]-s.siteProgressXp![i]),0);
            work.state='productive';this.plans.write(s.id,s.plan!);
            this.controllerEvent(s,'acquisition_productive',{item:work.item,xpTenths,spent:work.spent});
        }
        if(production)s.siteProgressXp=[...p!.stats];
        if(s.plan){
            if(production&&s.pendingProductivityRecovery&&s.pendingProductivityRecovery.site===s.plan.site&&s.pendingProductivityRecovery.activity===s.activity){
                this.planMetrics.productiveRecoveries++;
                if(s.pendingProductivityRecovery.sameActivity)this.planMetrics.sameActivityProductiveRecoveries++;
                this.recordTrace(s,s.pendingProductivityRecovery.sameActivity?'same_activity_native_recovery':'cross_activity_native_recovery');
                delete s.pendingProductivityRecovery;
            }
            if(production&&s.plan.pendingSiteChange===s.plan.site){this.planMetrics.successfulSiteChanges++;delete s.plan.pendingSiteChange;s.plan.lastMilestone='productive_at_new_site';this.plans.write(s.id,s.plan);}
            if(name==='native_tool_withdrawn'||name==='native_food_withdrawn'||name==='native_supply_withdrawn'){
                for(const d of s.plan.dependencies)if(d.action===(name==='native_food_withdrawn'?'native_food_withdrawal':'native_tool_withdrawal')&&(s.activity!=='fishing'||characterFacts(s.player!,this.activities.combat.minimumFoodToFight,s.plan.training?.risk).siteSupplies?.[s.plan.site!]?.carried)){d.state='complete';s.plan.lastMilestone=name;}
                this.plans.write(s.id,s.plan);
            }
            if(name==='bank_cycle_completed'||name==='native_combat_bank_complete'){s.plan.lastMilestone='native_bank_cycle';this.plans.write(s.id,s.plan);}
        }
        if (name === 'resource_rejected') { s.productivity?.failure(String(extra?.reason)); return; }
        if (name === 'activity_waiting' || name === 'combat_waiting') s.productivity?.failure(String(extra?.reason));
        if (['native_resource_gain','native_kill','native_deposit','bank_cycle_completed','native_combat_bank_complete'].includes(name)) {
            this.meaningfulProgress(s, this.world!.currentTick, s.plan?(production?s.activity:undefined):s.activity);
        }
        if (name === 'navigation_blocked') {
            this.simulation.navigationFailures++;
            if (s.controller instanceof WorldNavigation && !s.approach) this.simulation.abandonedGoals++;
        }
        if (name === 'navigation_retry') {
            this.simulation.navigationRecoveryAttempts++;
            return;
        }
        if (name === 'bank_cycle_completed' || name === 'native_combat_bank_complete') {
            this.simulation.completedBankCycles++;
            this.simulation.completedGoals++;
            s.reviewAfterBank = true;
        }
        if (name === 'native_supply_withdrawn' || name === 'native_food_withdrawn' || name === 'native_tool_withdrawn') this.simulation.resupplyWithdrawals++;
        if (name === 'activity_waiting' || name === 'combat_waiting' || name === 'navigation_blocked') {
            const reason = String(extra?.reason);
            if (reason.includes('UNREACHABLE') || reason === 'NO_SUPPORTED_PATH') this.simulation.unreachableActivities++;
            if (reason.startsWith('UNSUPPORTED')) this.simulation.unsupportedActivities++;
        }
        this.event(name, extra, s);
    }

    private installController(s: Session, player: Player, entering = false) {
        s.siteProgressXp=[...player.stats];
        const denied = () => {
            if(s.events?.timeCritical)s.eventWaitSince??=this.world!.currentTick;
            return false;
        };
        const budget = () => {
            if (this.routesLeft <= 0) return denied();
            this.routesLeft--;
            s.eventWaitSince=undefined;
            this.routeAfter = s.id;
            return true;
        };
        const discover = () => {
            if (this.discoveriesLeft <= 0) return denied();
            this.discoveriesLeft--;
            this.routeAfter = s.id;
            return true;
        };
        const event = (name: string, extra?: Record<string, unknown>) => this.controllerEvent(s, name, extra);
        const random = this.behaviorRandom(s.id), tick = this.world!.currentTick;
        s.controller = s.plan&&!s.activity ? new PlanningWait() : s.activity === 'woodcutting' ? new Woodcutting(player, this.activities.woodcutting, budget, discover, event, random, tick, trainingSite(s.plan?.site))
            : s.activity === 'fishing' ? new Fishing(player, this.activities.fishing, budget, discover, event, random, tick, trainingSite(s.plan?.site))
            : s.activity === 'mining' ? new Mining(player, this.activities.mining, budget, discover, event, random, tick, trainingSite(s.plan?.site),s.plan?.training?.resource==='stockpile'||s.plan?.goal?.kind==='resources')
            : s.activity === 'combat' ? new Combat(player, this.activities.combat, budget, discover, event, random, tick, this.resourceContext(s.id),(trainingSite(s.plan?.site)?.navigation==='graph'?trainingSite(s.plan?.site):undefined),s.plan?.training?.risk,Boolean(s.plan&&this.planning.nativeFoodSupply))
            : new Wander((name, extra) => {
                if (name === 'movement_attempt') { this.metrics.movementAttempts++; return; }
                if (name === 'destination_unreachable') {
                    this.metrics.movementFailures++;
                    this.simulation.unreachableActivities++;
                    if (this.metrics.movementFailures % 10 !== 1) return;
                }
                if (name === 'movement_completed') this.metrics.completedMoves++;
                if (!populationEnabled()) this.event(name, extra, s);
            }, random, s.region ?? pilotRegion, budget, tick);
        if (this.planning.nativeAcquisition&&s.plan?.acquisition?.state==='active'&&s.plan.stage==='dependencies'&&s.activity===s.plan.goal?.activity){
            s.approach=false;
            s.controller=new AccountProgression(player,s.plan,this.activities.combat,()=>this.canEarn(s,player),budget,discover,event,random,()=>this.plans.write(s.id,s.plan!));
        }else if (s.approach && navigationEnabled()) {
            if(s.plan)s.planJourney=physicalRegion(player)!==physicalRegion(trainingSite(s.plan.site)!.anchor);
            s.controller = new WorldNavigation(s.id, { schemaVersion: 1, revision: 0, state: 'active', destination: trainingSite(s.plan?.site)?.anchor??refuge }, undefined, budget, discover, event);
        }
        if ((s.recovery === assignmentBlocked || s.stalled) && (s.controller instanceof Woodcutting || s.controller instanceof Gathering || s.controller instanceof Combat || s.controller instanceof WorldNavigation)) s.controller.paused = true;
        if (entering && s.loginReceived && navigationEnabled()) {
            const goals = new NavigationGoals(), goal = goals.read(s.id);
            if (goal) {
                s.controller.stop?.(player);
                s.approach = false;
                s.controller = new WorldNavigation(s.id, goal, goals, budget, discover, event);
            }
        }
        if (s.plan?.stage === 'blocked' || this.planning.nativeFoodSupply&&s.plan?.foodHold) s.controller.paused = true;
        if (s.events) s.events.setActivity(s.controller);
        else if (s.loginReceived) s.events = new RandomEvents(player, s.controller, budget, discover, event);
    }

    private activityCandidates(s: Session, player: Player, archetype?: string, regional = false) {
        return activityNames.map(activity => {
            const policy = this.activities[activity];
            const active = Array.from(this.sessions.values()).filter(other => other !== s && other.desired && other.recovery !== assignmentBlocked && ((other.activity ?? other.reservedActivity) === activity||activity==='combat'&&other.controller instanceof AccountProgression&&other.controller.earning)).length;
            const permitted = activity === 'woodcutting' ? permittedTravel : activity === 'fishing' ? fishingCircuit.permitted
                : activity === 'combat' ? combatCircuit(this.activities.combat.targets).permitted : miningCircuit.permitted;
            const tool = activity === 'woodcutting' ? usableAxe(player) : activity === 'fishing' ? usableNet(player)
                : activity === 'combat' ? (meleeEligible(player) && (!s.preferences || foodCount(player) >= this.activities.combat.minimumFoodToFight) ? 0 : undefined) : usablePickaxe(player);
            const tools = activity === 'woodcutting' ? axes() : activity === 'fishing' ? fishingTools()
                : activity === 'combat' ? [] : pickaxes(player);
            return { activity, policy, active, eligible: permitted(player), hasTool: tool !== undefined || tools.some(id => player.invTotal(InvType.getId('bank'), id) > 0) };
        }).filter(({ policy, active, eligible }) => policy.enabled && active < policy.maxActive && (eligible || regional) &&
            (!policy.archetypes.length || policy.archetypes.includes(archetype ?? '')));
    }

    private preferredActivity(s: Session, player: Player, excluded?: Activity): ActivityChoice {
        const identity = this.inventory.find(item => item.id === s.id);
        const regional = navigationEnabled();
        const available = this.activityCandidates(s, player, identity?.archetype, regional);
        let reason = 'NO_ENABLED_ACTIVITY_OR_CAPACITY';
        for (const preference of s.preferences ?? []) {
            if (preference === 'wander') return { reason: s.preferences?.[0] === 'wander' ? 'PREFERENCE_WANDER' : 'FALLBACK_' + reason };
            const candidate = available.find(value => value.activity === preference);
            if (!candidate) continue;
            const { activity, eligible, hasTool } = candidate;
            if (activity === excluded || (s.goalCooldown?.get(activity) ?? 0) > this.now()) { reason = 'ACTIVITY_COOLDOWN'; continue; }
            if (!hasTool) { reason = 'MISSING_SUPPLIES'; continue; }
            if (eligible) return { activity, reason: 'LOCAL_ACTIVITY' };
            if ((s.routeRetryAfter ?? 0) > this.now()) { reason = 'ACTIVITY_ROUTE_COOLDOWN'; continue; }
            // All existing circuits accept this measured entry point. The activity
            // controller retains its own resource, banking and native action checks.
            if (this.discoveriesLeft <= 0) return { reason: 'WAITING_FOR_DISCOVERY_BUDGET' };
            this.discoveriesLeft--;
            this.routeAfter = s.id;
            if (navigationCondition(player) || nativeAttacker(player)) return { reason: 'UNSAFE_ACTIVITY_ROUTE' };
            const graph = worldGraph();
            const result = planNavigation(graph, player, refuge, navigationAccess(graph, player));
            if (result.plan) return { activity, approach: true, reason: 'TRAVEL_TO_ACTIVITY' };
            // Every remote candidate uses the same entry, so a second query cannot help.
            s.routeRetryAfter = this.now() + goalFailureCooldownMs;
            return { reason: 'NO_SUPPORTED_ACTIVITY_ROUTE' };
        }
        return { reason };
    }

    private reviewGoal(s: Session, player: Player, tick: number) {
        if(s.plan){this.reviewRegionalGoal(s,player,tick);return;}
        const automaticBlock = s.recovery === assignmentBlocked;
        if (!s.preferences || !s.loginReceived || !s.controller || s.operatorPaused ||
            s.controller instanceof WorldNavigation && !s.approach ||
            s.controller.paused && !automaticBlock && !s.stalled || s.recovery && !automaticBlock ||
            tick < (s.goalSwitchAfter ?? Infinity)) return;
        if (s.goalStatus === 'WAITING_FOR_DISCOVERY_BUDGET' && this.discoveriesLeft <= 0) return;
        const arrived = s.approach && s.controller.state === 'ARRIVED';
        const completed = s.reviewAfterBank && s.controller.state === 'RETURN_TO_TRAINING';
        if (!arrived && !completed && tick < (s.nextGoalReview ?? Infinity)) return;
        // Wait for the native action/event to settle without consuming the bank milestone.
        if (s.events?.snapshot(tick).kind || player.delayed || player.activeScript ||
            !arrived && !completed && player.hasWaypoints() || !player.canAccess() ||
            navigationCondition(player) || nativeAttacker(player) || !safeTile(player, player) || this.resourceContext(s.id)) return;
        s.nextGoalReview = tick + goalReviewInterval;
        const prior = s.activity;
        const snapshot = s.controller.snapshot?.(player) as { reason?: string; navigation?: { reason?: string } } | undefined;
        const routeFailed = s.approach && s.controller.state === 'ROUTE_BLOCKED';
        // Native safety failures, manual intervention, inventory discrepancies and
        // script errors remain owned by the existing controller/event recovery.
        const failureReason = routeFailed ? snapshot?.navigation?.reason : snapshot?.reason;
        const recoverableInactivity = !failureReason || ['RESOURCE_INTERRUPTED','RESOURCE_UNREACHABLE','NATIVE_ACTION_TIMEOUT','NO_SUITABLE_RESOURCE','NO_REACHABLE_RESOURCE','NO_REACHABLE_TREE'].includes(failureReason);
        const unproductive = prior && !s.approach && recoverableInactivity && s.productivity?.exhausted(tick) && (s.controller as BehaviorController).canReassign?.(player);
        const failed = prior && (routeFailed || s.controller.state === 'ACTIVITY_WAITING') && exhaustionReasons.has(failureReason ?? '') || Boolean(unproductive);
        if (s.approach && !arrived && !failed && !automaticBlock) return;
        if (prior && !failed && !completed && !arrived && !automaticBlock && !s.stalled) return;
        const firstExhaustion = unproductive && !s.stalled && (s.goalCooldown?.get(prior!) ?? 0) <= this.now();
        if (s.stalled && s.productivity!.recovery.attempts >= 2 && this.now() - s.productivity!.recovery.windowAt < Productivity.recoveryWindowMs) {
            s.goalStatus = 'STALLED_RECOVERY_LIMIT'; return;
        }
        if (firstExhaustion && !s.productivity!.attempt(this.now())) {
            s.controller.stop?.(player); s.controller.paused = true; s.stalled = true;
            s.goalStatus = 'STALLED_RECOVERY_LIMIT';
            this.assignments.replace(s.id, this.assignment(s));
            return;
        }
        if (firstExhaustion) this.productivityMetrics.recoveryAttempts++;
        if (failed && prior && (s.goalCooldown?.get(prior) ?? 0) <= this.now()) {
            (s.goalCooldown ??= new Map()).set(prior, this.now() + goalFailureCooldownMs);
            this.simulation.abandonedGoals++;
            if (routeFailed) s.routeRetryAfter = this.now() + goalFailureCooldownMs;
            this.assignments.replace(s.id, this.assignment(s));
        }
        const choice = !this.activities.enabled ? { reason: 'ACTIVITIES_DISABLED' } :
            arrived && prior && this.activityCandidates(s, player).some(c => c.activity === prior && c.hasTool)
                ? { activity: prior, reason: 'LOCAL_ACTIVITY' } : this.preferredActivity(s, player, failed || completed ? prior : undefined);
        s.goalStatus = choice.reason;
        if (choice.reason === 'NO_SUPPORTED_ACTIVITY_ROUTE') this.assignments.replace(s.id, this.assignment(s));
        if (choice.reason === 'WAITING_FOR_DISCOVERY_BUDGET') { s.nextGoalReview = tick + 1; return; }
        if ((unproductive || s.stalled) && !choice.activity) {
            s.controller.stop?.(player); s.controller.paused = true; s.stalled = true;
            s.goalStatus = 'STALLED_NO_ELIGIBLE_ACTIVITY';
            this.assignments.replace(s.id, this.assignment(s));
            return;
        }
        const region = regionAt(player.x, player.z, player.level);
        if (!choice.activity && !region) { s.goalStatus = 'NO_ELIGIBLE_ACTIVITY_OUTSIDE_REGION'; return; }
        if (!prior && !choice.activity && !s.approach) return;
        // A successful bank cycle can keep its current goal when every alternative
        // is unavailable. Consume the milestone only after making this decision.
        s.reviewAfterBank = false;
        if (completed && !choice.activity) return;
        const nextRegion = region ?? s.region;
        const nextAssignment: Assignment = { ...this.assignment(s), activity: choice.activity ?? 'wander',
            ...(nextRegion ? { region: nextRegion.id } : {}) };
        delete nextAssignment.approach;
        if (choice.approach) nextAssignment.approach = true;
        // Stop the old controller before publishing a replacement or constructing
        // its inventory signature. The same RandomEvents instance keeps its receipts.
        s.controller.stop?.(player);
        if ((unproductive || s.stalled) && choice.activity && choice.activity !== prior) {
            nextAssignment.productivityRecovery = { ...s.productivity!.recovery, switches: s.productivity!.recovery.switches + 1, pendingActivity: choice.activity };
        }
        delete nextAssignment.stalled;
        this.assignments.replace(s.id, nextAssignment);
        s.region = nextRegion;
        if ((unproductive || s.stalled) && choice.activity && choice.activity !== prior) {
            s.productivity!.switchActivity(choice.activity);
            this.productivityMetrics.activitySwitches++;
        }
        s.stalled = false;
        s.activity = choice.activity;
        s.approach = choice.approach;
        s.recovery = null;
        s.reservedActivity = undefined;
        s.goalSwitchAfter = tick + goalReviewInterval;
        s.progressTick = tick;
        if (s.activity) this.savedActivities.set(s.id, s.activity);
        else this.savedActivities.delete(s.id);
        s.productivity?.beginActivity(tick);
        this.installController(s, player);
        this.event('activity_reassigned', { previous: prior ?? 'wander', activity: s.activity ?? 'wander',
            approach: Boolean(s.approach), failed: Boolean(failed) }, s);
    }

    private reviewRegionalGoal(s:Session,player:Player,tick:number){
        const plan=s.plan!,controller=s.controller;
        const automaticBlock=s.recovery===assignmentBlocked;
        if(!s.loginReceived||!controller||controller instanceof FoodSupply||controller instanceof AccountProgression||plan.acquisition?.state==='held'||plan.acquisition?.state==='requested'||s.operatorPaused||this.planning.nativeFoodSupply&&s.plan?.foodHold||s.aborting||s.saveAt||
            controller instanceof WorldNavigation&&!s.approach||
            controller.paused&&!automaticBlock&&!s.stalled&&plan.stage!=='blocked'||s.recovery&&!automaticBlock)return;
        if(plan.stage==='blocked'&&this.now()<plan.cooldownUntil)return;
        const arrived=Boolean(s.approach&&controller.state==='ARRIVED');
        const bankCheckpoint=Boolean(s.reviewAfterBank&&controller.state==='RETURN_TO_TRAINING');
        if(!arrived&&!bankCheckpoint&&tick<(s.planReviewTick??0))return;
        if(s.events?.snapshot(tick).kind||player.delayed||player.activeScript||!player.canAccess()||
            !arrived&&!bankCheckpoint&&player.hasWaypoints()||navigationCondition(player)||nativeAttacker(player)||!safeTile(player,player)||this.resourceContext(s.id))return;
        s.planReviewTick=tick+this.planning.reviewTicks;
        if((controller as BehaviorController).planningSafe?.(player)===false)return;
        const foodDependency=plan.dependencies.find(d=>d.action==='native_food_supply');
        if (this.planning.nativeFoodSupply&&foodDependency&&!foodDependency.work&&foodCount(player)>=this.activities.combat.minimumFoodToFight) {
            foodDependency.state='complete';foodDependency.attempts=0;
            delete foodDependency.failure;delete foodDependency.work;
        }
        if(this.startFoodSupply(s,player,tick))return;
        const facts=characterFacts(player,this.activities.combat.minimumFoodToFight,s.plan?.training?.risk),site=trainingSite(plan.site);
        if(this.planning.nativeAcquisition){
            if(site&&!s.approach&&(controller as BehaviorController).canReassign?.(player)&&this.startAcquisition(s,player))return;
            this.acquisitionOptions(s,player,facts);
        }
        if(this.planning.nativeFoodSupply&&meleeEligible(player)) {
            const canFish=this.activityCandidates(s,player,this.inventory.find(i=>i.id===s.id)?.archetype,true).some(c=>c.activity==='fishing');
            const source=foodSource(player,this.activities.combat.minimumFoodToFight,canFish);
            facts.foodSupplyAvailable=source==='raw'||source==='fish';
        }
        if (this.planning.nativeFoodSupply && plan.goal?.activity==='combat' && plan.dependencies.some(d=>d.action==='native_food_supply'&&d.state!=='complete') &&
            foodCount(player)<this.activities.combat.minimumFoodToFight) {
            controller.paused=true;
            plan.stage='blocked';
            plan.cooldownUntil=this.now()+this.planning.failureCooldownMs;
            this.plans.write(s.id,plan);
            return;
        }
        const snapshot=controller.snapshot?.(player) as {reason?:string;navigation?:{reason?:string}}|undefined;
        const routeFailed=s.approach&&controller.state==='ROUTE_BLOCKED';
        const nativeReason=routeFailed?snapshot?.navigation?.reason:snapshot?.reason;
        const reason=plan.stage==='blocked'&&nativeReason==='PAUSED'?undefined:nativeReason;
        const recoverable=!reason||['RESOURCE_INTERRUPTED','RESOURCE_UNREACHABLE','NATIVE_ACTION_TIMEOUT','NO_SUITABLE_RESOURCE','NO_REACHABLE_RESOURCE','NO_REACHABLE_TREE','NO_LEGAL_TARGET','TARGET_INTERRUPTED','COMBAT_STALLED','ATTACK_INTERRUPTED','ATTACK_UNREACHABLE_OR_REJECTED'].includes(reason);
        // PR13's intervention exclusions and two attempts per recovery window
        // remain authoritative. A site switch does not reset those counters.
        const unproductive=!!s.activity&&!s.approach&&recoverable&&s.productivity?.exhausted(tick)&&(controller as BehaviorController).canReassign?.(player);
        const failed=Boolean(routeFailed)||!!s.activity&&controller.state==='ACTIVITY_WAITING'&&exhaustionReasons.has(reason??'')||Boolean(unproductive);
        const invalid=site?siteEligibility(site.id,facts):null;
        const due=sessionReviewDue(plan,facts);
        if(invalid&&!arrived&&!bankCheckpoint&&!(controller as BehaviorController).canReassign?.(player))return;
        if(reason&&!recoverable&&!exhaustionReasons.has(reason)&&!routeFailed)return;
        if(s.approach&&!arrived&&!failed&&!automaticBlock&&plan.stage!=='blocked')return;
        if(site&&!failed&&!invalid&&!due&&!automaticBlock&&plan.stage!=='blocked'){
            s.reviewAfterBank=false;
            if(arrived){if(s.planJourney)this.planMetrics.crossRegionJourneys++;s.planJourney=false;s.approach=false;plan.stage=plan.dependencies.some(d=>d.state==='pending')?'dependencies':'train';plan.lastMilestone='arrived_at_site';this.installController(s,player);this.startFoodSupply(s,player,tick);this.assignments.replace(s.id,this.assignment(s));}
            for(const d of plan.dependencies)if(siteSupplies(site.id,facts).carried){d.state='complete';if(d.action==='native_food_supply')delete d.failure;}
            if(siteSupplies(site.id,facts).carried&&!s.approach)plan.stage='train';
            this.plans.write(s.id,plan);return;
        }
        if(due&&!failed&&!invalid&&!arrived&&!bankCheckpoint&&!(controller as BehaviorController).canReassign?.(player))return;
        // Budget contention is neither a recovery attempt nor site failure.
        if(this.discoveriesLeft<=0){s.planReviewTick=tick+1;s.goalStatus='WAITING_FOR_DISCOVERY_BUDGET';return;}
        if((s.stalled||plan.stage==='blocked')&&s.productivity!.recovery.attempts>=2&&this.now()-s.productivity!.recovery.windowAt<Productivity.recoveryWindowMs){plan.reason='STALLED_RECOVERY_LIMIT';return;}
        if(unproductive){
            if(!s.productivity!.attempt(this.now())){controller.stop?.(player);controller.paused=true;s.stalled=true;plan.stage='blocked';plan.reason='STALLED_RECOVERY_LIMIT';plan.cooldownUntil=this.now()+this.planning.failureCooldownMs;this.plans.write(s.id,plan);this.assignments.replace(s.id,this.assignment(s));return;}
            this.productivityMetrics.recoveryAttempts++;
        }
        if((failed||invalid)&&site&&plan.stage!=='blocked'){
            failSite(plan,reason??invalid??'UNPRODUCTIVE_SITE',this.now(),this.planning);this.plans.write(s.id,plan);
        }
        const priorActivity=s.activity,priorSite=plan.site,pendingRecovery=s.pendingProductivityRecovery;
        const continuingRecovery=plan.stage==='blocked'&&Boolean(pendingRecovery);
        const recoveryActivity=priorActivity??pendingRecovery?.activity??plan.goal?.activity;
        // A restored blocked plan may have no installed activity. Its durable
        // goal, rather than that transient controller field, owns the session.
        const preferred=failed?(plan.goal?.activity??priorActivity):!due?plan.goal?.activity:undefined;
        const activityLoad=(activity:Activity)=>[...this.sessions.values()].filter(other=>other!==s&&other.desired&&((other.activity??other.reservedActivity)===activity||activity==='combat'&&other.controller instanceof AccountProgression&&other.controller.earning)).length;
        if(!due&&preferred&&this.activities.enabled&&this.activities[preferred].enabled&&this.activities[preferred].maxActive>0&&
            activityLoad(preferred)>=this.activities[preferred].maxActive&&trainingSites.some(candidate=>candidate.enabled&&candidate.activity===preferred&&!siteEligibility(candidate.id,facts)&&dependencyEligible(candidate.id,plan,facts))){
            controller.stop?.(player);controller.paused=true;plan.stage='blocked';plan.reason='WAITING_FOR_ACTIVITY_CAPACITY';plan.cooldownUntil=this.now()+60000;s.goalStatus=plan.reason;this.plans.write(s.id,plan);return;
        }
        const candidates=trainingSites.filter(candidate=>candidate.enabled&&!sharedEntryCooling(s,candidate,this.now())&&!siteEligibility(candidate.id,facts)&&dependencyEligible(candidate.id,plan,facts)&&
            this.activities.enabled&&this.activities[candidate.activity].enabled&&
            (!this.activities[candidate.activity].archetypes.length||this.activities[candidate.activity].archetypes.includes(this.inventory.find(i=>i.id===s.id)?.archetype??''))&&
            activityLoad(candidate.activity)<this.activities[candidate.activity].maxActive&&
            (s.goalCooldown?.get(candidate.activity)??0)<=this.now()&&
            (plan.failedSites[candidate.id]?.until??0)<=this.now());
        const estimated=(candidate:typeof trainingSites[number]):SiteObservation=>({siteId:candidate.id,travelCost:Math.max(Math.abs(player.x-candidate.anchor.x),Math.abs(player.z-candidate.anchor.z)),bankCost:30,resources:candidate.density,congestion:[...this.sessions.values()].filter(other=>other!==s&&other.plan?.site===candidate.id).length+Array.from(this.world!.playerLoop.all()).filter(other=>!this.manages(other)&&atSite(candidate,other)).length,threat:0});
        candidates.sort((a,b)=>{
            if(preferred){const same=Number(b.activity===preferred)-Number(a.activity===preferred);if(same)return same;}
            if(due&&!failed){const alternative=Number(a.activity===priorActivity)-Number(b.activity===priorActivity);if(alternative)return alternative;}
            return scoreSite(estimated(b),plan,facts,s.username,this.planning)-scoreSite(estimated(a),plan,facts,s.username,this.planning)||a.id.localeCompare(b.id);
        });
        const observations:SiteObservation[]=[];let evaluated=0;
        for(const candidate of candidates.slice(0,2)){
            if(this.discoveriesLeft<=0){if(!observations.length){s.planReviewTick=tick+1;s.goalStatus='WAITING_FOR_DISCOVERY_BUDGET';return;}break;}
            this.discoveriesLeft--;this.routeAfter=s.id;this.planMetrics.observations++;evaluated++;
            const {observation,reason:siteReason}=inspectSite(candidate,player,facts,estimated(candidate).congestion);
            if(observation)observations.push(observation);
            else {
                const attempts=(plan.failedSites[candidate.id]?.attempts??0)+1;
                const delay=siteReason==='NO_CURRENT_NATIVE_RESOURCE'?Math.min(300000,30000*2**Math.min(4,attempts-1)):Math.min(3600000,this.planning.failureCooldownMs*2**Math.min(3,attempts-1));
                plan.failedSites[candidate.id]={until:this.now()+delay,attempts,reason:siteReason??'NO_VERIFIED_RESOURCE_BANK_ROUTE'};
            }
        }
        const selected=selectSite(observations,plan,facts,s.username,this.planning,this.now(),preferred);
        if(!selected){
            if(due&&!failed&&!invalid&&site){continueSession(plan);s.reviewAfterBank=false;this.plans.write(s.id,plan);return;}
            controller.stop?.(player);controller.paused=true;plan.stage='blocked';
            if(evaluated<candidates.length){
                // Failed observations already have their own site cooldowns.
                // Continue from the remaining candidates under the next tick's
                // budget instead of sleeping with an unexamined viable plan.
                plan.reason='WAITING_FOR_SITE_OBSERVATIONS';plan.cooldownUntil=this.now();s.planReviewTick=tick+1;
            }else{
                plan.reason=evaluated?'NO_VERIFIED_SITE':'NO_ELIGIBLE_ACTIVITY_OR_SUPPLIES';plan.cooldownUntil=this.now()+60000;this.planMetrics.blockedSelections++;
            }
            s.goalStatus=plan.reason;this.plans.write(s.id,plan);return;
        }
        const preserve=Boolean((failed||!due)&&plan.goal?.activity===trainingSite(selected.siteId)!.activity);
        if(due&&!failed){plan.completedPlans++;plan.lastMilestone=goalComplete(plan,facts)?'goal_achieved':'session_completed';}
        const decisionScore=scoreSite(selected,plan,facts,s.username,this.planning);
        // A site change is not a new spending allowance. Carry retry counts
        // with the same goal, release the old work only on goal replacement.
        if(!preserve&&plan.acquisition)delete plan.acquisition;
        beginPlan(plan,selected.siteId,facts,s.username,this.planning,preserve);
        const next=trainingSite(selected.siteId)!;
        plan.decision={score:decisionScore,level:facts.levels[next.activity],quality:facts.siteQuality?.[next.id]??0,travelCost:selected.travelCost,bankCost:selected.bankCost,resources:selected.resources,congestion:selected.congestion,threat:selected.threat};
        controller.stop?.(player);
        s.activity=next.activity;s.approach=next.navigation==='graph'?!atSite(next,player):!this.activityCandidates(s,player).some(c=>c.activity===next.activity&&c.eligible);
        s.recovery=null;s.stalled=false;s.reviewAfterBank=false;s.reservedActivity=undefined;s.goalStatus=plan.reason;
        if(priorSite&&priorSite!==next.id)this.planMetrics.selectedSiteChanges++;
        if(due&&!failed&&!continuingRecovery&&priorActivity!==s.activity)this.planMetrics.activityChangesAfterSessions++;
        delete s.productivity!.recovery.pendingActivity;
        if((failed||continuingRecovery)&&recoveryActivity&&recoveryActivity!==s.activity){s.productivity!.switchActivity(s.activity);this.productivityMetrics.activitySwitches++;}
        s.productivity?.beginActivity(tick);this.plans.write(s.id,plan);this.assignments.replace(s.id,this.assignment(s));this.savedActivities.set(s.id,s.activity);
        this.installController(s,player);
        delete s.pendingProductivityRecovery;
        if(failed||continuingRecovery){s.pendingProductivityRecovery={site:next.id,activity:next.activity,sameActivity:recoveryActivity===next.activity};this.planMetrics.recoverySelections++;this.recordTrace(s,'training_recovery_selected',plan.reason);}
        if(!this.startFoodSupply(s,player,tick))this.startAcquisition(s,player);
        this.event('regional_plan_selected',{site:next.id,activity:s.activity,previousSite:priorSite??null,reason:plan.reason,sessionMs:plan.session.durationMs},s);
    }

    admissionError(world: NativeWorld, player: Player) {
        const s = this.players.get(player)!;
        this.metrics.failedActivations++; this.recordFailure(s, 'native_login_trigger_failed'); this.event('native_login_trigger_failed', {}, s);
        s.desired = false; s.phase = 'DEACTIVATING';
        // Registration already allocated a slot. Remove via native cleanup/save, never abort ownership early.
        world.removePlayer(player);
    }

    saveSubmitted(player: Player) {
        if (!this.manages(player)) return;
        const s = this.players.get(player)!;
        if(s.events?.snapshot(this.world!.currentTick).kind){
            this.setFoodHold(s,'event',true);
            if(s.recoveryRecord){s.recoveryRecord.event=s.events.hold(this.world!.currentTick);this.recoveryRecords.write(s.id,s.recoveryRecord);}
        }
        if(s.plan)this.plans.write(s.id,s.plan);
        s.saveAt = this.now();
        s.desired = false; s.phase = 'DEACTIVATING'; this.event('save_submitted', {}, s);
    }

    onMessage(world: NativeWorld, message: Response): boolean {
        if (message.type === 'headless_ready') { this.ready = Boolean(message.success); return true; }
        if (message.type === 'headless_inventory') {
            this.inventoryPending = false; this.inventoryAt = this.now();
            if (message.success) { this.inventory = message.identities ?? [];this.savedActivities.clear();for(const item of this.inventory){try{const saved=this.assignments.read(item.id);if(saved&&saved.activity!=='wander')this.savedActivities.set(item.id,saved.activity);}catch{/* Native load reports a corrupt goal for this identity in isolation. */}} this.stored = message.stored ?? 0; this.enabledIdentities = message.enabled ?? 0; this.service = message.service ?? {}; this.ineligible = message.ineligible ?? []; }
            return true;
        }
        const s = this.tokens.get(message.token ?? message.headlessSession ?? '');
        if (message.type === 'player_logout') {
            const buffered = message.username ? world.logoutRequests.get(message.username) : undefined;
            if (buffered?.headlessSession && buffered.headlessSession !== message.headlessSession) return true;
            // A delayed acknowledgement from an earlier token must not clear a
            // later headless or human logout buffer in World's native handler.
            if (message.headlessSession && (!s || message.headlessSession !== s.token || message.username !== s.username)) return true;
            if (s && message.username === s.username && message.headlessSession === s.token) {
                if (s.player?.isActive || buffered?.headlessSession !== s.token) return true;
                if (message.success) { this.metrics.completedLogouts++; this.logoutSamples.add(this.now() - (s.saveAt ?? this.now())); this.event('logout_acknowledged', {}, s); this.finish(s); }
                else { this.metrics.failedSaves++; s.recovery = 'Native save failed; ownership retained pending retry.'; this.event('save_failed_retaining_ownership', {}, s); }
            }
            return false; // native code must also clear its logout buffer
        }
        if (!['headless_login', 'headless_abort'].includes(message.type ?? '')) return false;
        if (!s || message.token !== s.token) return true;
        if (message.type === 'headless_abort') {
            if (!s.aborting || s.player?.isActive || (s.username && world.logoutRequests.get(s.username)?.headlessSession === s.token)) return true;
            if (message.success) { this.event('unentered_session_released', {}, s); this.finish(s); }
            else { s.recovery = 'Restore connectivity to the same authoritative login service; ownership remains unresolved.'; this.event('abort_failed_retaining_reservation', {}, s); }
            return true;
        }
        if (s.aborting || !s.desired || s.loginReceived) return true;
        s.loginReceived = true;
        const username = message.username ?? '';
        if (username && Array.from(this.sessions.values()).some(other => other !== s && other.username === username)) { this.recordFailure(s, 'duplicate_username'); this.abort(s); return true; }
        s.username = username;
        if (message.reply !== 0 || !message.save?.length) {
            this.metrics.failedActivations++; this.metrics.failedLogins++; this.recordFailure(s, message.reason ?? `login_reply_${message.reply}`); this.event('activation_failed', { reply: message.reply, reason: message.reason }, s);
            this.abort(s); return true;
        }
        this.event('account_session_acquired', {}, s);
        try {
            assert.equal(message.staffmodlevel, 0, 'privileged_account');
            const raw = Buffer.from(message.save), packet = new Packet(raw);
            assert(PlayerLoading.verify(new Packet(raw)), 'invalid_save');
            const player = PlayerLoading.load(s.username, packet, null);
            player.members = Boolean(message.members);
            assert(packet.pos === raw.length - 4 && Buffer.from(player.save()).equals(raw), 'lossy_save');
            assert(player.vars[VarPlayerType.getId('tutorial')] === 1000, 'tutorial_incomplete');
            this.lastLocations.set(s.id, { x: player.x, z: player.z, level: player.level });
            s.region = populationEnabled() ? regionAt(player.x, player.z, player.level) : pilotRegion;
            const assignment=this.assignments.read(s.id);
            s.approach = assignment?.approach;
            s.stalled = assignment?.stalled;
            s.productivityRecovery = assignment?.productivityRecovery;
            s.routeRetryAfter = assignment?.routeRetryAfter;
            s.goalCooldown = new Map(Object.entries(assignment?.cooldowns ?? {}) as [Activity, number][]);
            if(this.activities.resourceGoals.enabled){const goals=this.resourceGoals.read(s.id);assert(!goals||goals.reservations.every(r=>ObjType.getId(r.item)>=0),'unknown_resource_reservation_item');}
            if(assignment?.region)s.region=regions.find(r=>r.id===assignment.region)??s.region;
            if(assignment&&assignment.activity!=='wander'){s.activity=assignment.activity;if(!this.activities.enabled||!this.activities[s.activity].enabled)s.recovery=assignmentBlocked;}
            const identity = this.inventory.find(item => item.id === s.id);
            s.preferences = identity?.preferences;
            if(this.planning.enabled&&navigationEnabled()&&!this.resourceContext(s.id)&&!new NavigationGoals().read(s.id)){
                s.preferences??=['woodcutting','fishing','mining','combat'];
                s.plan=this.plans.read(s.id)??createIntent(s.username,s.preferences,this.planning);
                if(this.planning.nativeFoodSupply&&s.plan.foodHold?.operator)s.operatorPaused=true;
                const site=trainingSite(s.plan.site),facts=characterFacts(player,this.activities.combat.minimumFoodToFight,s.plan?.training?.risk);
                if(this.planning.nativeAcquisition)this.acquisitionOptions(s,player,facts);
                if(s.plan.acquisition?.state==='requested'){
                    s.plan.acquisition.state='held';s.plan.acquisition.reason='UNCERTAIN_SHOP_RECEIPT';
                    this.controllerEvent(s,'acquisition_failed',{reason:s.plan.acquisition.reason});
                }
                if(s.plan.acquisition?.paused)s.operatorPaused=true;
                if(site&&!sharedEntryCooling(s,site,this.now())&&!siteEligibility(site.id,facts)&&dependencyEligible(site.id,s.plan,facts)&&this.activities.enabled&&this.activityCandidates(s,player,this.inventory.find(i=>i.id===s.id)?.archetype,true).some(c=>c.activity===site.activity)){s.activity=site.activity;s.approach=site.navigation==='graph'?!atSite(site,player):!this.activityCandidates(s,player).some(c=>c.activity===site.activity&&c.eligible);s.recovery=null;}
                else {s.activity=undefined;s.approach=false;if(s.plan.stage!=='blocked'){s.plan.stage='blocked';s.plan.reason=site?'REVALIDATION_REQUIRED':'INITIAL_PLAN';}s.recovery=null;}
            }else{
            if (populationEnabled() && this.activities.enabled) {
                if (!assignment) {
                    if (s.preferences) {
                        // Regional queries share the runtime discovery budget with controllers.
                        const choice = this.preferredActivity(s, player);
                        s.activity = choice.activity; s.approach = choice.approach; s.goalStatus = choice.reason;
                    }
                    else {
                        const candidates = this.activityCandidates(s, player, identity?.archetype);
                        candidates.sort((a, b) => Number(b.hasTool) - Number(a.hasTool) || a.active / Math.max(1, a.policy.maxActive) - b.active / Math.max(1, b.policy.maxActive));
                        s.activity = candidates[0]?.activity;
                    }
                }
                if (s.activity && !this.activityCandidates(s, player, identity?.archetype, Boolean(s.preferences)).some(c => c.activity === s.activity)) s.recovery = assignmentBlocked;
            }
            if (s.preferences && s.activity && !s.recovery) {
                const local = this.activityCandidates(s, player, identity?.archetype).some(candidate => candidate.activity === s.activity && candidate.hasTool);
                if (!local && !s.approach) s.recovery = assignmentBlocked;
                if (s.approach && (!navigationEnabled() || (s.routeRetryAfter ?? 0) > this.now()) || (s.goalCooldown?.get(s.activity) ?? 0) > this.now()) s.recovery = assignmentBlocked;
            }
            }
            assert(s.activity || assignment || s.plan&&navigationAccess(worldGraph(),player).tile(player) || (s.region && inside(s.region, player.x, player.z, player.level)) || player.level===0&&((player.x>>6)===31&&(player.z>>6)===74||(player.x>>6)===45&&(player.z>>6)===71), 'saved_location_outside_operating_regions');
            if (populationEnabled()) {
                const reason = this.locationRefusal(world, player, player, s);
                if (reason) throw new Error(reason);
            }
            s.player = player; this.players.set(player, s); player.session = s.token; player.staffModLevel = message.staffmodlevel!;
            player.muted_until = message.muted_until ? new Date(message.muted_until) : null;
            player.messageCount = message.messageCount ?? 0;
            this.event('native_character_loaded', { x: player.x, z: player.z, level: player.level, activity:s.activity??'wander' }, s);
            if (!s.desired || this.shuttingDown || world.shutdownSoon || (world.shutdownTick ?? -1) !== -1) this.abort(s); else world.newPlayers.add(player);
        } catch (error) {
            this.metrics.failedActivations++;
            const reason = error instanceof Error && /^[a-z_]{1,60}$/.test(error.message) ? error.message : 'invalid_native_character';
            this.recordFailure(s, reason); this.event('native_load_refused', { reason }, s); this.abort(s);
        }
        return true;
    }

    recordWorldTick(duration: number) {
        if (!populationEnabled()) return;
        this.fullTickMs = duration; this.tickSamples.add(duration);
        // Profile outliers only. The existing world timer encloses both
        // engine phases and the controller. Subtimings overlap.
        if(duration>=150&&this.world?.cycleStats){
            const c=this.world.cycleStats;
            const sample={index:this.tickSamples.count-1,duration,...this.timing,
                world:c[WorldStat.WORLD],npc:c[WorldStat.NPC],player:c[WorldStat.PLAYER],
                zone:c[WorldStat.ZONE],login:c[WorldStat.LOGIN],logout:c[WorldStat.LOGOUT],
                clientIn:c[WorldStat.CLIENT_IN],clientOut:c[WorldStat.CLIENT_OUT],cleanup:c[WorldStat.CLEANUP]};
            this.slowTicks.push(sample);
            this.slowTicks.sort((a,b)=>b.duration-a.duration);
            if(this.slowTicks.length>16)this.slowTicks.pop();
        }
        if (this.world && this.world.tickRate > 0 && duration > this.world.tickRate) this.overruns++;
    }
    private inFlight() { return Array.from(this.sessions.values()).filter(s => s.phase === 'ACTIVATING' || s.aborting).length; }
    private capacity() {
        const world = this.world!;
        return Math.max(0, world.players.length - 1 - world.getTotalPlayers() - this.inFlight() - this.config.humanSlotReserve - world.loginRequests.size);
    }
    private saveAge() {
        for (const username of this.world?.logoutRequests.keys() ?? []) if (!this.pendingSaveTimes.has(username)) this.pendingSaveTimes.set(username, this.now());
        for (const username of this.pendingSaveTimes.keys()) if (!this.world?.logoutRequests.has(username)) this.pendingSaveTimes.delete(username);
        const times = [...this.pendingSaveTimes.values()];
        return times.length ? Math.max(...times.map(time => this.now() - time)) : 0;
    }
    private recordFailure(s: Session, reason: string) {
        const attempts = (this.failures.get(s.id)?.attempts ?? 0) + 1;
        const transient = ['saved_location_density', 'region_capacity', 'admission_refused'].includes(reason);
        if (transient) this.metrics.admissionDeferrals++;
        this.failures.set(s.id, { attempts, retryAt: this.now() + this.config.retryCooldownSeconds * 1000 * Math.min(attempts, 5), reason, blocked: !transient && attempts > this.config.maxRetries });
    }
    private locationRefusal(world: NativeWorld, location: { x: number; z: number; level: number }, incoming?: Player, session?: Session) {
        // Pending humans and bots consume density before their native slot is
        // allocated. Deduplicate a player transitioning between the collections.
        const nearby = Array.from(new Set([...world.playerLoop.all(), ...world.newPlayers])).filter(other => other !== incoming && other.level === location.level && Math.max(Math.abs(other.x - location.x), Math.abs(other.z - location.z)) <= this.config.localDensityRadius);
        if (nearby.length >= this.config.localDensityLimit) return 'saved_location_density';
        const region = session?.region ?? regionAt(location.x, location.z, location.level);
        if (region && Array.from(this.sessions.values()).filter(other => other !== session && other.region?.id === region.id).length >= this.config.regionCapacity) return 'region_capacity';
        return null;
    }
    private locationAvailable(id: string) {
        const location = this.lastLocations.get(id);
        if (!location || !regionAt(location.x, location.z, location.level)) return true; // native load reports invalid characters
        return this.locationRefusal(this.world!, location) === null;
    }
    private reconcile(world: NativeWorld) {
        const now = this.now();
        const tickMs = this.fullTickMs;
        this.pressure.observe(tickMs, world.tickRate || 600, process.memoryUsage().rss, this.saveAge(), now);
        if (now - this.cpuTime >= 1000) {
            const usage = process.cpuUsage(this.cpuAt);
            this.cpuPercent = (usage.user + usage.system) / ((now - this.cpuTime) * 10);
            this.cpuAt = process.cpuUsage(); this.cpuTime = now;
        }
        if ((!this.inventoryPending && now - this.inventoryAt >= 5000) || (this.inventoryPending && now - this.inventoryRequestedAt >= 30000)) {
            this.inventoryPending = true; this.inventoryRequestedAt = now;
            world.headlessRequest({ type: 'headless_inventory' });
        }
        if (world.shutdownTick !== -1 || world.shutdownSoon) {
            this.shuttingDown = true; this.target = 0;
            const remaining = Math.max(0, (world.shutdownTick - world.currentTick) * 600 / 1000);
            // The native UpdateRebootTimer already displays the five-minute,
            // one-minute and thirty-second countdown on ordinary clients.
            // Add only the final notice, which the native engine does not send.
            if (remaining === 0 && !this.finalAnnouncement) {
                this.finalAnnouncement = true; world.broadcastMes('Server maintenance now. Saving characters.');
            }
        }
        const desired = Array.from(this.sessions.values()).filter(s => s.desired);
        const excess = desired.length - this.target;
        const rotate = !this.shuttingDown && !this.paused && this.config.rotationMinutes > 0 && excess === 0 && this.inventory.length > this.sessions.size && desired.some(s => s.enteredAt && now - s.enteredAt >= this.config.rotationMinutes * 60000);
        if ((excess > 0 || rotate) && now >= this.nextDrainAt) {
            let count = Math.min(excess > 0 ? excess : 1, this.config.drainBatchSize, Math.max(0, this.config.maxPendingDeactivations - Array.from(this.sessions.values()).filter(s => s.phase === 'DEACTIVATING').length));
            for (const s of desired.sort((a, b) => (a.enteredAt ?? a.requestedAt) - (b.enteredAt ?? b.requestedAt))) {
                if (count-- <= 0) break;
                this.stop(this.shuttingDown ? 'world_shutdown' : rotate ? 'rotation' : 'population_reduction', s);
            }
            this.nextDrainAt = now + this.config.drainIntervalSeconds * 1000;
        }
        if (!this.ready || this.paused || this.shuttingDown || this.pressure.paused || this.sessions.size >= this.target || this.capacity() <= 0 || (this.service.operations ?? 0) >= this.config.maxOperationHistory - this.config.maxConcurrentActivations) return;
        if (now >= this.batchAt) {
            this.batchRemaining = this.config.activationBatchSize;
            this.batchAt = now + this.config.activationIntervalSeconds * 1000;
        }
        if (!this.batchRemaining || now < this.nextAdmissionAt) return;
        const eligible = this.inventory.filter(item => !this.sessions.has(item.id) && !this.excluded.has(item.id) && this.locationAvailable(item.id) && !this.failures.get(item.id)?.blocked && (this.failures.get(item.id)?.retryAt ?? 0) <= now && (this.cooldowns.get(item.id) ?? 0) <= now);
        eligible.sort((a, b) => Number(this.savedActivities.has(b.id))-Number(this.savedActivities.has(a.id)) || (this.cooldowns.get(a.id) ?? 0) - (this.cooldowns.get(b.id) ?? 0) || a.id.localeCompare(b.id));
        while (eligible.length && this.batchRemaining > 0 && this.inFlight() < this.config.maxConcurrentActivations && this.sessions.size < this.target && this.capacity() > 0) {
            this.activate(eligible.shift()!.id); this.batchRemaining--;
            if (this.config.staggerWithinBatch) {
                this.nextAdmissionAt = now + this.config.activationIntervalSeconds * 1000 / this.config.activationBatchSize; break;
            }
        }
    }

    private abort(s: Session) {
        if (s.player?.isActive || (s.username && this.world!.logoutRequests.get(s.username)?.headlessSession === s.token)) return;
        if (s.aborting && this.now() < s.retryAt) return;
        s.phase = 'DEACTIVATING'; s.desired = false; s.aborting = true; s.abortAt = this.now(); s.abortAttempts++;
        s.retryAt = this.now() + Math.min(30_000, 1000 * 2 ** Math.min(s.abortAttempts - 1, 5));
        s.recovery = 'Awaiting authoritative token cancellation; restore connectivity to the same login service if replies remain unavailable.';
        this.world!.headlessRequest({ type: 'headless_abort', id: s.id, token: s.token });
    }
    private finish(s: Session) {
        const player = s.player;
        if (player && s.controller?.snapshot) { this.activityHistory.push({ id: s.id, ...s.controller.snapshot(player) as object }); if (this.activityHistory.length > 128) this.activityHistory.shift(); }
        if (player && !player.isActive) { this.world?.newPlayers.delete(player); player.cleanup(); }
        this.event('playerbot_stopped', {}, s); this.sessions.delete(s.id); this.tokens.delete(s.token); if (player) this.players.delete(player);
        if (player && !s.aborting) this.lastLocations.set(s.id, { x: player.x, z: player.z, level: player.level });
        this.cooldowns.set(s.id, this.now() + this.config.retryCooldownSeconds * 1000);
    }
}

const runtime = new PlayerbotRuntime();
observeWith((player,name,aborted,source,completed,context)=>runtime.nativeScript(player,name,aborted,source,completed,context));
observeInventoryWith((player,o)=>runtime.nativeInventory(player,o));
observeNpcsWith((npc,name,source)=>runtime.beforeNpcScript(npc,name,source));
observeDamageWith((player,damage)=>runtime.nativeDamage(player,damage));
export default runtime;

observeBeforeWith((player,context)=>runtime.beforeScript(player,context));
observeMessagesWith((player,message)=>runtime.nativeMessage(player,message));
