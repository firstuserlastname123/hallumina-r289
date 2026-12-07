# Woodcutting contention and productivity correction

## Evidence and root cause

The two supplied terminal captures contain a live status summary and a short
log tail. The summary records 100 active characters, 12,456 ticks, 22.217 ms mean,
31 ms rolling p95, max 386 ms, 857 bank cycles, nine native deaths and respawns,
and zero controller errors, failed saves or overruns. It reports 82 operating
region associations with Draynor. The accompanying request reports 15
woodcutters on two tiles, 782 selections, 657 failed interactions and 17 event
interventions. Per-character historical logs for those totals are absent from
the supplied excerpts. Region association is stored intent. Native coordinates
are the location evidence.

Before changing source, a 1,200-tick native fixture placed 15 characters near
the affected northern training trees, with Woodcutting levels 1, 15 and 30.
Seven initially earned zero XP. Several repeatedly selected oak 1281 at (3101,3286), normal
tree 1276 at (3103,3289), and oak 1281 at (3105,3290). Recorded target clears for
these selections had zero XP and zero native tree scripts executed. Accepted
clicks were counted as successful interactions, then target loss was counted as
a failed interaction. That counter does not measure individual native chops.

The pinned native OpLocHandler immediately sets the player target. The native
routefinder may return a nearest reachable tile when it cannot reach a location.
The controller checked circuit and safety boundaries along that path, but did
not establish that its endpoint satisfied the native location reach predicate.
Engine Player.processInteraction clears an unreachable target after no movement
and no successful native interaction. This explains a verified class of repeated
RESOURCE_INTERRUPTED outcomes before any chop script starts.

The per-tree exclusion is 100 ticks, while repeated failures back off for up to
200 ticks. The exclusion can therefore expire before the next selection, making
the same ineffective tree eligible again. Competition is observable immediately
through native targets. The existing score's 12-point occupancy penalty can be
outweighed by the preference for a higher-level tree. No asynchronous target
reservation race is required to explain clustering.

Normal native chopping reschedules hidden op 3 through p_oploc. Successful
normal-tree depletion changes its Loc type to a stump, and native lifecycle
tracking later reverts it. The original controller already treats changed tree
types as depletion. XP and native log gains must be checked before classifying
other target clears. Native target clearing alone is insufficient evidence of
an unsuccessful chop.

NativeActions requests clear the previous interaction through the ordinary
handler and queue native location routes. Travel also cancels pending actions
when starting movement. Within Woodcutting these paths are serialized by the
controller's route/bank/target branches. Replacement must retain those guards
and wait for native scripts, banking, random events and safety recovery.

At (3101,3290), the collision audit found that only three of 52 training trees
had a route endpoint satisfying native `reachedLoc`. These included normal
trees at (3101,3289) and (3102,3291), and an oak at (3098,3290). The permitted
training rectangle alone establishes neither reachability nor availability.
The later paired fixture also seeds native JavaRandom, yielding the reproducible
before/after measurements below. Its baseline has six characters without XP.

Source witnesses are the pinned Engine's `OpLocHandler.handle`,
`GameMap.findPathToLoc` / `reachedLoc`, and `Player.processInteraction`, plus
Content's `skill_woodcutting/scripts/woodcut.rs2` (`oploc1`, `oploc3`, `p_oploc`
and `loc_change`). `Resources` provides actual zone locations and metadata;
no generated resource or alternate collision mechanism is introduced.

## Correction

- Woodcutting requests a native reachability preflight before sending OpLoc.
  Each query consumes the existing shared route budget. At most four candidates
  are examined per controller turn, within the existing circuit and 48-tile
  native input range. Rejected candidates are excluded for 400 ticks, exceeding
  the maximum 200-tick retry delay. Existing safety checks still validate the
  entire queued path. Invalid or absent locations are refused before metadata
  lookup, preserving the existing invalid-bank-location behavior.
- A 1,000-point occupancy penalty favors an unoccupied viable tree over a
  higher-level occupied tree. Occupancy remains a preference; a shared tree is
  allowed when native rules permit it and alternatives are unavailable.
- Type changes and removal remain normal depletion. A target clear following
  native Woodcutting XP is completed work. Continuous productive chopping is
  no longer interrupted solely because the initial 300-tick deadline elapsed.
  Movement deadlines and the existing 220-tick lack-of-gain timeout remain.
- Diverse-character assignment review observes native XP increases, native
  acquisition/kill/deposit receipts, and completed banking. Walking, selection,
  connection, existing XP and controller updates never establish progress.
  Recovery waits for a safe controller boundary, stops the old controller and
  retains the same RandomEvents instance when installing its replacement.

`treesSelected` counts candidate requests, including preflight rejections.
`successfulInteractions` counts accepted decoded requests, rather than logs or
successful chop rolls. `routeRejections` counts rejected candidate routes;
`resourceInterruptions` counts accepted targets subsequently lost without XP.
`failedInteractions` still includes request interruptions/timeouts and is not
a native chop-roll failure counter. `depletions` and `completedActions` expose
normal lifecycle outcomes. The legacy `interruptions` counter counts waiting
transitions, including ordinary pauses; it is not a failed-chop counter either.
Candidate rejection increments aggregate failure
evidence without emitting a per-candidate log.

## Productivity policy and private status

The documented constants in `Productivity.ts` are in native ticks unless
specified otherwise. At the normal 600 ms interval:

| Rule | Threshold |
| --- | --- |
| Recent native progress | Within 300 ticks, about three minutes |
| Sustained inactivity observation | 600 ticks, about six minutes |
| Repeated-failure recovery eligibility | At least three rejected/interrupted/timed-out requests and 600 ticks without progress |
| Inactivity-only recovery eligibility | 1,200 ticks without progress, about twelve minutes |
| Activity and shared-destination failure cooldown | Ten wall-clock minutes |
| Exhaustion recovery limit | Two attempts per ten wall-clock minutes |

Progress resets failure history. Starting an activity restarts its observation
grace without marking the character productive. A switch is confirmed only
when the replacement activity produces a native outcome. Cooldowns, stalled
intent, recovery attempts and pending switch confirmation are stored in the
existing private assignment files. Native saves remain authoritative for game
state. Observation ages start afresh on login, while recovery bounds survive.

Retry and resource exclusion precede assignment recovery. Existing eligible
activities and PR #12 routes are the only alternatives. No eligible alternative
after exhaustion yields `STALLED_NO_ELIGIBLE_ACTIVITY`, with a paused controller
and persisted cooldown. Exhausting the attempt allowance yields
`STALLED_RECOVERY_LIMIT`. Neither state reports native progress. Automatic
reevaluation respects the normal review interval and saved cooldowns. Existing
fixed level-3 populations keep their legacy assignment behavior.

Recovery excludes operator pauses, native scripts/protection/delays, active
targets and paths, pending banking, explicit resource or standalone navigation
goals, attacks, unsafe coordinates, unexplained inventory changes and native
event handling. Death, unsupported maze, missing owned event NPC and unreachable
event refuge remain intervention conditions. This correction adds no broad
event/death recovery and clears none of those conditions.

The existing private `status` response gains aggregate `productivity` counts
and per-session observation ages, interruptions and recovery history. A null
`ticksSinceProgress` means no meaningful progress observed since admission.
The snapshot still includes activity and waiting reason. Aggregate recovery
counters describe this process; per-character history survives restart.
`region` and population `regions` remain recorded operating associations.
`physicalOperatingRegion` and `physicalOperatingRegions` derive from current
native coordinates and the existing region bounds. A character outside those
bounds is reported explicitly; it may still be inside a valid training circuit.

## Verification and measured limitations

Measurements, configuration, source hashes and test summaries are recorded in
[the correction evidence](evidence/diverse-population/productivity-correction.json).
The 100-character comparison used fresh disposable worlds, identical profile
seed `r289-mixed-100`, activity caps of 25, route budget eight, discovery budget
four, density cap 35 and normal 600 ms ticks. Population generation is seeded.
Live native gameplay randomness is not seeded. Other verification processes
shared this machine, so timing and resource yield are observations rather than
an isolated performance benchmark. No production world was opened or modified.

Both comparison phases held 100 authenticated characters for 480 seconds after
admission. Baseline is reviewed commit `344a404`. The corrected phase is the
candidate source recorded by hash in the evidence. It precedes the final
absent-location guard, whose valid-location path is unchanged. A subsequent
authenticated restart exercises that final guarded source.

| Eight-minute hold, ending snapshot | Reviewed baseline | Correction |
| --- | ---: | ---: |
| Native ticks including admission | 847 | 864 |
| Woodcutting / Mining / Fishing / Combat / Navigation / Wander | 25 / 24 / 25 / 11 / 1 / 14 | 24 / 25 / 23 / 16 / 0 / 12 |
| Current woodcutters' request failures | 31 | 0 |
| Current woodcutters' logs acquired | 148 | 194 |
| Current woodcutters' XP, native tenths | 67,625 | 72,100 |
| Current woodcutters' rejected candidate routes | Unavailable | 65 |
| Completed native bank cycles, all activities | 12 | 27 |
| Terminal navigation failures / abandoned goals | 0 / 0 | 0 / 0 |
| Navigation retry attempts | 5 | 4 |
| Accumulated bot controller processing / maximum single update, ms | 3,822.47 / 33.37 | 8,134.25 / 107.75 |
| Tick mean / rolling p95 / max, ms | 30.12 / 57 / 222 | 56.99 / 113 / 473 |
| Controller errors / failed saves / overruns | 0 / 0 / 0 | 0 / 0 / 0 |

Controller-local totals cover the controllers present at the ending snapshot;
replaced-controller history is not a lifetime yield counter. All maximum tick
times remained below 600 ms, with higher observed correction timings. The
eight-minute run does not establish endurance performance. All 100 logouts were
acknowledged and all 100 native saves passed the audit in each phase.

The correction ended with 74 characters progressing within 300 ticks, twelve
in sustained inactivity, zero stalled activity assignments, and zero automatic
productivity recoveries. All twelve sustained-inactivity observations belonged
to Wander controllers: four preferred Wander, six had shared route cooldowns,
and two had no free enabled activity capacity. These are explicit idle/blocked
outcomes. They are not evidence of productive gameplay. One Wander character
retained native death/relocation intervention. A native death and respawn were
observed; automatic death recovery was not validated. Supply withdrawals were
zero. Banking evidence covers completed native deposit/return cycles.

The 60-second restart held 100 again, ending at 147 ticks with 25 Woodcutting,
25 Mining, 21 Fishing, 17 Combat and twelve Wander. It recorded nine bank
cycles, zero terminal navigation failures, zero abandoned goals, zero controller
errors and 100 acknowledged/audited native saves. Short restart observation
ages must not be compared directly with the preceding 300/600-tick windows.

After the final missing-location guard, source commit `cbb44bd` built and
typechecked, then ran another 90-second authenticated restart hold. It ended at
196 ticks with 23 Woodcutting, 24 Mining, 22 Fishing, 19 Combat, two approaches
and ten Wander. Fifty-six characters had observed native progress in this short
process. No 600-tick inactivity window had elapsed. There were eight bank
cycles, zero terminal navigation failures, zero abandoned goals, zero controller
errors, zero failed saves and 100 acknowledged/audited saves. Tick mean/p95/max
was 31.11/52/85 ms. No productivity recovery occurred in that short process. Two
unsupported native relocation/event interventions remained protected. The ten
Wander goals comprised three explicit preferences, five planner-refused routes,
one capacity fallback and one saved goal held by event intervention. The two
approaches were still traveling. These waiting characters remain limitations.

The fully seeded 15-character native contention fixture runs 1,200 ticks with
administrative initial setup, unchanged native interaction scripts and native
JavaRandom/selection seed 130289. It advances native loops without real-time
waiting and is not an endurance run. Native XP, acquired logs, tree depletion,
respawn, executed scripts and unchanged original saves are checked. The
baseline produced XP for nine characters, 187 selections and 156 request
failures; its 28 depletions and 25 respawns demonstrate functional native
gathering alongside the failure. The final-source fixture produced XP for 14
characters, 105 accepted requests, zero request failures, 39 depletions and 38
respawns. Total native XP increased from 30,750 to 66,750 tenths and acquired
logs from 88 to 184. It rejected 1,306 candidate routes before sending native
input, within the per-turn bounds. This concentrated fixture deliberately uses
an unrestricted budget callback; production retains its global route budget.
The remaining character executed native tree scripts but earned no XP within
the bounded observation. Resource availability and success are never guaranteed.

Focused recovery fixtures cancel accepted native requests before processing to
model repeated external interruption. At tick 599 the character keeps its goal
and has no Woodcutting XP. At tick 600 it safely changes activity; real native
Mining produces 175 XP tenths and confirms exactly one recovery switch. Without
an eligible alternative it stops requesting trees, persists one recovery
attempt and reloads the native save with a fresh login token. The stalled
controller and original activity cooldown survive, with zero new requests over
200 more native ticks. Safety exclusions preserve the live native target,
event conditions, pending banking, native scripts and operator pause; ordinary
native Woodcutting subsequently earns 250 XP tenths. Native save checksum and
byte-exact round trips pass; original save files remain untouched by fixtures.

Real native event fixtures for death, maze and penalty teleport were also held
for 1,300 inactive ticks. Each retained its goal and one intervention, with zero
activity recovery attempts or resumptions and passing native save round trips.
Missing-owned-NPC and refuge-unreachable exclusions have targeted guard coverage,
without a claim that their native recovery was implemented or validated.

## Exact verification commands

Run with Node 24.22.3 and the repository's configured toolchain. Each native
suite uses an exclusively locked, stopped, externally staged disposable world.

```sh
node scripts/verify-upstreams.mjs
node --import ./engine/node_modules/tsx/dist/loader.mjs --test \
  scripts/productivity.test.mjs scripts/playerbot-profiles.test.mjs \
  scripts/playerbots.test.mjs scripts/playerbot-runtime.test.mjs \
  scripts/world-navigation.test.mjs scripts/resource-movement.test.mjs \
  scripts/activity-config.test.mjs scripts/npc-drop-index.test.mjs
node --test scripts/playerbots.integration.test.mjs
node --test scripts/playerbot-profiles.integration.test.mjs
node --test scripts/playerbot-activity-recovery.test.mjs
node --test scripts/playerbot-productivity.test.mjs
(cd engine && ./node_modules/.bin/tsc --noEmit)
(cd rs2b0t && bun x tsc --noEmit)
(cd "$HALLUMINA_RUNTIME_DIR/engine" && ./node_modules/.bin/tsc --noEmit)
node scripts/runtime.mjs smoke
```

The focused suites passed 35 tests, native SQLite provisioning/crash recovery
16, native profile integration one, activity recovery one fixture containing
ten scenarios and four regional approach checks, and productivity four native
fixtures. Stock and staged Engine and rs2b0t typechecks, pin verification and
startup/protocol smoke passed. Native content was built in the disposable
worlds before testing.

The existing fixtures were run with `node --import tsx` from the staged Engine:
`playerbot-native-woodcut.mjs` with `HALLUMINA_PLAYERBOT_PILOT=1` and population
disabled; `playerbot-woodcutting.mjs`, `playerbot-woodcutting-failures.mjs`,
`playerbot-gathering-failures.mjs`, `playerbot-population.mjs` and
`playerbot-random-events.mjs` with population enabled; and
`playerbot-gathering.mjs` separately with `HALLUMINA_FIXTURE_SKILL=fishing` and
`mining`. All passed with those required flags. The existing invalid-booth
fixture exposed a missing-location metadata dereference introduced during this
correction. The absence guard was restored and that fixture passed on rerun.
Initial missing pilot/skill/navigation configuration invocations failed setup
and were rerun with their documented prerequisites. No upstream test was changed
or disabled to obtain a pass.

For extended native event exclusions, run `playerbot-random-events.mjs` with
population enabled, `HALLUMINA_EVENT_DIVERSE=1`,
`HALLUMINA_EVENT_INACTIVE_TICKS=1300`, and each
`HALLUMINA_EVENT_SCENARIO=event_death`, `maze`, `penalty`. All three passed.

## PR #13 completion and follow-up boundary

This correction covers native tree reachability, bounded contention/resource
retry, conservative productivity observation and existing-activity reassignment,
private status, regression coverage and bounded validation. It adds no controller,
activity circuit, teleport, item source, XP award, authentication exception or
native save rule. It preserves the reviewed regional approach and fixed level-3
behavior.

A proposed PR #14 can separately review native death/maze/owned-NPC/refuge and
relocation recovery, broader geographic activity coverage, resupply withdrawals,
and multi-hour endurance. These are follow-up proposals, with no automatic
recovery claim here. Ranged/Magic autonomous combat and additional regions remain
unsupported by this change. PR #13 remains unmerged.
