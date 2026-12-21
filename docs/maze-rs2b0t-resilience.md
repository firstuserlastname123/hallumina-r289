# PR #17: reuse the pinned rs2b0t Maze recovery logic

Current status: [December 21 final acceptance and manual merge review](pr17-final-acceptance.md) at tested gameplay commit `898dbe5958b41bab24df1c943712b503ca3eb907`. The independent authenticated four-hour campaign passed infrastructure acceptance; 78/100 recent producers missed the recommended 80% target and ten intervention holds remain. [Prioritized PR #18 comparison backlog](pr18-autonomy-comparison-backlog.md).

The implementation and validation record below is historical. Its pending-acceptance statements, limits and commands describe that stage; the final acceptance record above supersedes current-status claims. Original measurements and evidence files remain preserved.

Starting revision: `db9b1e4c4ffbd1332caeb5d1d9dfdb5a46e438b4`; the remote branch matched before edits. All three upstream pins remain unchanged. The source adaptation is from rs2b0t `27e57fa331656df5a0d9b7b1cd1f4ec0c44519bb`, with its full MIT notice and N64Jive copyright retained in both adapted modules.

The user reported a December 20 authenticated four-hour campaign at that starting revision: 100 uninterrupted active bots, 959,814.1 native XP, 100 exact saves/logouts, zero overruns/controller errors/failed saves, 79 recently productive characters, 14 sustained inactive and 11 held in unresolved Maze events. The reasons were six `NATIVE_EVENT_SCRIPT_TIMEOUT`, three `NATIVE_EVENT_RETRY_LIMIT` and two `DEATH_WITH_UNRESOLVED_SAFETY_HOLD`. These are supplied measurements, not an audit of private per-character evidence. This task runs no population endurance campaign and never accesses the persistent VM world.

## Source comparison

The reviewed upstream files are `solveMaze.ts`, `mazeGraph.ts`, `selectRoute.ts`, `mazeWalk.ts`, `randomevents/RandomEvents.ts` and `RandomEventGuardian.ts`. Door progress still requires the finished native script and expected endpoint; issuing Open or observing an unrelated displacement is insufficient. The three Maze unit suites and guardian parked-script/tick-gate suites are run unchanged. The live `maze-at-start-live.ts` and `maze-probe-live.ts` scenarios inform restart/arbitrary-position cases; their cheat-based teleport setup is neither copied nor executed.

| Concern | Pinned rs2b0t | Native adaptation |
| --- | --- | --- |
| Routing | Cardinal BFS, parent reconstruction, route from the actual observed tile | The same algorithm in `MazeRouting.ts`, over scene-observed native walk/door edges and reachable shrine stands |
| Map and direction data | Cached full Maze layout and `DOOR_DIRS` | No cached layout, private direction parameter or direction table; only nearby visible locs, native collision and learned native wrong-way responses |
| Movement | Progress observations, bounded stationary legs, reissue input after a stall | Native-tick progress tracker; replan from the authoritative tile instead of replaying stale waypoints |
| Resynchronization | Up to three previous-door step-backs when the next door is walled off | Bounded graph resynchronization and a reachable previous-door fallback; a learned refused side is excluded |
| Dialogue | Clear native mesboxes before/after doors and shrine | Ordinary native ResumePause input for a verified Maze dialogue; keep event handling independent of the suspended training controller |
| Shrine | Up to six passes, settle a tick, try valid approaches and reopen chamber door | Up to six inputs, native collision/reach checks and alternate observed stands; retry only an undelivered input, never an unverified executed reward script |
| Completion | Outside-Maze observation; handler's `true` also means an attempted pass | Finished issued shrine/root and map-zone-exit receipts, native reward operations, exact native return, protected inventory reconciliation, unchanged bank slots and XP |

Only the Maze algorithms and interaction policy are adapted. Client item-dropping/free-slot logic, broad handler success values and cheat fixtures are not imported.

## Findings and corrections

**The generic script watchdog used total event age.** `RandomEvents.tick` previously tested `tick - detectedAt > 600` whenever any protected/delayed script was active. A valid new door delay after 600 event ticks could therefore create a permanent script-timeout hold. It did not measure how long that particular native action had been waiting. Maze now owns its dialogue/delay handling before that generic guard. A continuous protected native action still has a bounded phase wait; no delayed input is forced.

The independent event loop already runs while the training controller is paused, so it needs no production scheduler or tick-timing refactor. The adaptation preserves that guardian property and sends only verified Maze continuation inputs. An unrelated dialogue or overlapping native event retains a hold.

Hallumina's prior BFS already started at the actual position. The additions are explicit progress/still-leg tracking, transient rejection classification and a previous-door backtrack intent that survives multiple movement legs. The prior movement path discarded its in-progress leg after interruption without an explicit stationary-leg/resynchronization policy. Transient rejected door inputs were immediately treated as permanently forbidden. The corrected controller distinguishes a native public wrong-way rejection from cancellation/busy/unavailable inputs, reobserves after bounded cooldowns, and rebuilds the route from the actual tile. A previous-door fallback is bounded and never overrides a learned refusal.

A canceled shrine request previously expired into a completion hold immediately. The new controller settles movement and retries an input that never began executing, using alternate observed reachable stands. Once the native shrine script starts, missing or interrupted completion proof remains unsafe: it cannot retry a possibly delivered reward or infer completion from a cleared flag.

The `backtracks` diagnostic counts verified door reversals, including a step-back and its forward re-entry; `backtrackAttempts` counts fallback selections. Whole-event success still requires completion receipts.

The 1,200-tick total event deadline, 64-interaction limit, 4,096-tile search bound and private persisted input/time budgets remain. Native dialogue clicks now count toward the interaction limit. Restart cannot replenish those global budgets or manufacture receipts. Critical persisted holds, unresolved deaths and inventory mutations remain closed. The old six/three reasons cannot be assigned to exact character histories without private evidence; these are reproduced mechanisms and targeted corrections, not an invented per-character diagnosis. The two death holds are not cleared merely because a native respawn exists.

## Validation

**180 selected parent/native cases passed**: 86 parent tests (including nine pure Maze graph/walk cases), 33 expanded native Maze/Fishing cases, 48 completed existing native recovery cases, three Cooking cases, seven planning/SQLite ownership groups and three legacy Maze/Mime/box-with-Genie cases. The unchanged upstream Maze/guardian suites passed **31 tests**. Final staged/upstream/client typechecks, fresh build/service smoke, published-overlay upgrade recheck, source audit and pin verification passed. Full staged lint remains failed at its unchanged **662 errors / 15 warnings**; upstream Engine lint has zero errors and 13 existing warnings. The unchanged client's two previously documented full-suite login-key failures remain disclosed; that full suite was not rerun.

[Checks and retained initial failures](evidence/endurance-recovery/rs2b0t-maze/checks.json), [33 native cases](evidence/endurance-recovery/rs2b0t-maze/native-maze-fishing.json), [48 existing recovery cases](evidence/endurance-recovery/rs2b0t-maze/native-recovery.json), [baseline timeout reproduction](evidence/endurance-recovery/rs2b0t-maze/baseline-timeout.json) and [restart holds](evidence/endurance-recovery/rs2b0t-maze/restart-holds.json) distinguish source/fixture revisions and actual outcomes. The broad existing batch was stopped after the relevant completed cases; unexecuted cases are not counted. Earlier accepted native cases precede only the multi-leg fallback-intent correction and do not execute that fallback; its native completion and all affected cases were checked on final source. Cooking initially refused a stale test lock after batch interruption; stopped listeners and a zombie owner were verified before removing only that lock and rerunning all three cases. Coordinator tests and native integration tests are separate. Native fixtures advance world/NPC/controller/player/zone/info/scene/cleanup turns without sleeping; they do not accelerate production, authenticate a real population or establish server performance.

New native scenarios cover a prolonged real Maze briefing with input-budget contention, recovery after the old 600-tick threshold, interrupted walking with actual native movement off the planned leg, verified door backtracking, wrong-side native mesbox rejection, canceled/undelivered shrine inputs, repeated failed shrine requests, mid-Maze native logout/reload, two simultaneous Maze actors, a Maze alongside another actor's Genie, and native refusal to spawn a second general event on the same actor. Successful cases require native return/receipts, exact saves, preserved goals and subsequent genuine Woodcutting XP. No position or progression mutation is used to produce these outcomes. The retained Fishing fixtures now control a possible native throw draw within the observed seven-tile scene: safe retrieval and unsafe-route holds are tested separately, without changing the production route policy. Native item removal/drop creation remains in the pinned script and opcode. The previous global random stream depended on identity-specific activity timing and could legitimately select an unsafe throw in a positive fixture. The route fault is installed once, avoiding stacked test callbacks that repeatedly corrupted the route.

A disposable baseline reproduction uses the original `db9b1e4` event/Maze classes (only import paths are adapted for isolation). Its expected timeout is retained separately from corrected-code successes. A development fixture initially captured a permanently false test callback rather than a live budget gate; that fixture wiring was corrected. Initial child-process wall-clock deadlines and an over-specific negative-test reason expectation are retained. The final harness gives native fixtures 180 seconds of CPU wall time while preserving their 1,300-turn driver ceiling, the production 1,200-tick deadline, all progress/receipt assertions and retry bounds. The negative shrine case verifies at most six shrine inputs, at most 64 event inputs and no certified completion; safe route/resync holds are valid stops. A positive canceled-input case still must finish natively and acquire subsequent XP. Final review added non-vacuous assertions that the negative shrine request was actually canceled and the unrelated dialogue was actually presented; those two native cases passed a selective recheck.

The existing native Maze/Big Fish, death/event, inventory/banking, regional planning/restart, Cooking, SQLite ownership and parent overlay/reporting tests remain relevant. The exact published `db9b1e4` fingerprints are recognized by the code-only installer; unknown edits still fail preflight. Known staged lint and unchanged client full-suite baseline failures remain disclosed.

## Reproduction and limits

Use the existing [focused disposable-runtime procedure](endurance-maze-fishing.md#reproduce-focused-fixtures), with fresh paths and at least two native fixture identities (15 covers the existing contention group). Run `scripts/maze-fishing.integration.test.mjs` for the expanded native suite, `scripts/maze-routing.test.mjs` for the pure graph/walk tests, and the existing regression groups. In `rs2b0t/`, run:

```sh
bun test test/runtime/randomevents/maze \
  test/runtime/randomEventGuardianScriptParked.test.ts \
  test/runtime/randomEventGuardianTickGate.test.ts
```

The unchanged `scripts/run-endurance-four-hour.sh` remains for independent authenticated VirtualBox acceptance, using a clean checkout of the final reported commit and new runtime/evidence paths. No new four-hour acceptance is claimed here. Deployment remains approval-gated and requires the stopped-world backup/code-only overlay procedure. No merge, persistent-world change or PR #18 work is performed.

Concurrent native tests cover two actors and shared door lifetimes, not 100-player performance or every possible scheduling interleaving. Missing completion evidence, unsupported unrelated dialogue, repeated interference beyond the retry budget, unverifiable inventory state, and death during unresolved Maze handling still require intervention.
