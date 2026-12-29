# PR18 recovery corrections after the December 26 run

The independent VirtualBox campaign at `1035a8fba9a614516946b5cc741a447c28b3cc84` remains **FAIL** for `native_tick_budget_overrun`. [Project status](../PROJECT_STATUS.md#5-pr18-decision-and-independent-endurance-evidence) records the owner-reported results. [Focused receipts](evidence/pr18-native-recovery/targeted.json) cover separate disposable tests. No private VM files were used. The pinned revisions, native clocks, acceptance gates and persistence safeguards remain in force.

## What the evidence establishes

The nine Maze holds had the following anonymous aliases and input counts.

| Alias | 2 | 10 | 11 | 22 | 48 | 76 | 80 | 86 | 92 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Inputs | 15 | 8 | 10 | 13 | 12 | 12 | 10 | 14 | 11 |

The elapsed-time branch in `RandomEvents.tick` explains the common reason below 64 inputs. It evaluates age **greater than** 1,200 before dispatch to the Maze controller. The inner deadline therefore cannot supply a more specific message on that path. No surviving historical breakdown assigns each actor's elapsed ticks to walking, waiting, scripts or route search. The controlled failures below demonstrate sufficient mechanisms. They cannot reconstruct a missing VM timeline.

### Before and after

The staged behavioral correction was committed at [`1aa5c9cdbd802bf58283f66c43e32d8201b1fb20`](https://github.com/firstuserlastname123/hallumina-r289/commit/1aa5c9cdbd802bf58283f66c43e32d8201b1fb20). In the JSON, `receipt` and `routes` used the same gameplay with two earlier diagnostic expressions. The final version excludes finished timers from script attribution and limits the pending pickup deadline to active objects. `verified` uses the exact committed modules. The source SHA-256 maps and fixture hash identify each run. Do not sum the suites as independent characters.

| Native fixture | Baseline failure or control | Result after correction |
| --- | --- | --- |
| Maze with 14 trainees | Age 1,201, 16 inputs, 15 crossings, no shrine attempt | Age 372, 18 inputs, 16 crossings, three reward operations, return, goal preserved, 25.0 Woodcutting XP and exact save. An earlier replay took 380 ticks. |
| Two Maze actors with 13 trainees | Same shared door locations and budgets | Both completed and earned XP. First actor took 398 ticks, with 61 scan and three action denials. Twelve trainees gained Woodcutting XP. |
| No further scans after seven crossings | Deliberate permanent cutoff | Held at 1,201 ticks and eight inputs. The snapshot retained the last crossing and discovery denial count through another 100 ticks. |
| Four native corners | Ordinary routes without injected failures | 268, 318, 256 and 346 ticks. Each had three reward operations and 25.0 subsequent Woodcutting XP. Wrong-side, interrupted walk, canceled door, canceled shrine and native logout/reload cases also completed. Missing reward evidence stayed held. |
| Carried and worn bronze axe | Both held after real reassembly with the initial split absent | Two and three attempts respectively. The carried tool nets to zero. Worn moves once to the pack. Both earn XP. Foreign source, duplicate debit observation and forged reassembly source remain held. |
| Big Fish with saturated scans and routes | The native net landed one tile away six ticks after the spawn observation. It expired. At age 124, after 58 denied discovery requests across the fixture, zero pickup attempts and −1 net, the angler held. | One pickup, age 18 on the committed modules, then 10.0 Fishing XP. The first corrected replay took 16 ticks. Expired with no spare stays held. An independently owned spare was withdrawn through the bank. |

### Maze execution and scheduling

- Pinned rs2b0t `src/bot/runtime/randomevents/maze/{solveMaze,mazeWalk,mazeGraph,selectRoute}.ts` separates walking, visible door interaction, wrong-way dialogue, previous-door recovery, settlement and shrine attempts. Hallumina retains the attributed MIT adaptation in `MazeRouting.ts` and `MazeRecovery.ts`. A precomputed answer table is unnecessary. Observation uses local valid locations and collision, cardinal search over known tiles, a reachable shrine face or an exploration frontier. A refused direction stays rejected. Both primary and fallback routes check cooldowns.
- Pinned Content `macro_event_maze.rs2` checks entry side, opens and closes a shared location or displays a refusal. The native controller confirms the opposite tile and script identity, waits for pending scripts, reobserves a missing door and replans interrupted legs from the actual tile. The shrine script delays, returns the actor and can issue three rewards while potential remains. The return proof requires matching scripts, exit, reset, exact origin, unchanged XP/bank and reconciled reward operations. A walk, scan, pause, blocked door or unsuccessful budget request consumes time without incrementing the 64 interactions.
- At the tested head a due turn usually occurs every two ticks. Observation and BFS consume a discovery grant. Executing the selected walk, door or shrine also needs an action grant on that turn. Both grants move the same rotation cursor in `PlayerbotRuntime.tick`. Unrelated grants can repeatedly move the cursor past the actor. Even a completed search can be discarded before input. In the reproduced hold, the actor was at (2910,4576) with 15 verified crossings, no refusal, interrupted input, resync or shrine input. The controller performed 59 observations and was denied discovery 455 times and action 17 times. The previous dialogue-only wait counter showed zero.
- The runtime now tracks the oldest outstanding denied request among due Maze and tool recoveries. At most one goes first. Every controller runs at most once per tick, using the existing shared grants. When either cap is one, every third tick stays in ordinary rotation. This avoids a fixed even/odd reservation that could miss the two-tick cadence entirely. The queue is bounded by active sessions. No time extension, hidden door lookup, route bypass, free input, forced event completion or hold release is involved.

### Axe receipts and tool continuity

Upstream `runtime/randomevents/RandomEvents.ts` tracks local gear loss, collects a nearby head and combines it with the handle. Native evidence is stronger than item names alone. Pinned `woodcut.rs2` enters `macro_randomwoodcutting` and then `macro_event_lost_axe_spawn`. The outer script source at the yield can be the Woodcutting event dispatcher. Testing only that entry source missed the initial split. The two subsequent operations were each observed once. The old journal contained exactly the alias 42 pattern of head 0, handle −1, bronze axe +1 after two attempts.

The inventory observer now matches the executing procedure and file at the actual deletion. The same execution segment must exchange one eligible tool for its corresponding handle in the same container. The item parameters must map to the head and back to that tool. A carried split requires the add opcode too. For worn gear the native procedure uses `inv_setslot`, so verify the worn right hand and both deltas. The later ordinary Remove action moves the handle into inventory. An owned ground target, native `pickup.rs2` transaction and matching three-way reattachment are checked separately. The result stays in the pack as a usable tool. No automatic gear upgrade or replacement was added. The shared pickaxe procedure uses the equivalent mapping. A missing split, duplicate observation or unauthenticated reassembly remains unsafe.

### Big Fish ownership and timing

Pinned `macro_event_big_fish.rs2` changes a shared fishing NPC, yields repeatedly, chooses a native square within seven tiles, delays for the projectile and performs `obj_add` immediately before `inv_del`. `ObjOps.ts` and `World.addObj` associate the active player's receiver and lifecycle tick. Duration is half of `lootdrop_duration`, or 100 ticks, and `Obj.turn` also attempts reveal at 100. The same spot visible to a second angler confers no ownership. A missing discovery turn can lose the whole private window. Alias 83 at tick 23649 had a −1 net receipt and zero attempts. Those facts alone cannot distinguish late discovery from another loss of visibility.

The corrected scheduler covers tool search and pickup. The candidate must be visible to the owner, match the actual loss tick and type, and pass ordinary native path and safety checks. The no-drop decision waits through the native lifetime from deletion, replacing the 30-tick test from initial detection. Pinned content creates the drop before the debit. The delay fixture observes the real script delay and withholds controller scans for 45 ticks. An expired drop can only hand off to a spare observed in the same player's bank at loss and still present after native termination. The usual banking controller must then withdraw it. The bank fixture earns native Maze coins, buys a spare from Gerrant via the shop interface, deposits it and verifies both bank and carried quantities plus subsequent fishing. This is controlled fixture setup. Autonomous earned purchases remain gated on a separate PR19 decision. With no spare, retain `OWNED_FISHING_TOOL_UNAVAILABLE`. An unsafe path remains a route hold.

## Diagnostics and performance

The earlier 32-entry ring could drop hundreds of entries and retain only housekeeping scripts. Trace v2 pins a detached first unresolved transition alongside the 32 latest records. A stable hold no longer generates entries when background scripts change. Each session has a fresh trace on restart. The persisted safety state remains independent. A prior v1 ring cannot recover data already discarded.

The new fields separate elapsed ticks and limit from input count and limit. Maze route state includes stage, current and intended tile, pending door or shrine and tick, last observed movement tick, search length, crossings, rejections, cooldowns, resyncs and separate discovery/action denials. Maze tile IDs encode `(x - 2880) * 64 + (z - 4544)`. The shrine target uses −1. Tool state includes the loss tick, scan count, owner observations, blocked grants, candidate deadline and bank spare. Item receipts remain bounded. The trace includes the last interaction and relevant script context. The detailed Maze `budgetWaits` field now includes blocked scans and inputs. The original acceptance counters and deadlines are unchanged.

Observation envelope v3 and summary v2 distinguish `verifiedSettlements` from the outcome breakdown. Only `NATIVE_RESOLUTION` maps to resolved. Escape, lifetime end, penalty and other terminal outcomes have separate counts. An unresolved intervention has no settlement. A pending bank replacement is other, pending subsequent withdrawal and XP. Prior `verifiedCompletions` can be read as settlement totals with an unknown outcome breakdown. Settlement duration histograms are still inclusive. Subsequent XP is evidence of progress, with no claim that every gain was caused by recovery.

The new failure export is diagnostic only. It retains FAIL, never emits a passing acceptance record, and projects numeric measurements and bounded anonymous fields. It omits raw errors, save contents, identities, keys and script locals. Missing values remain unknown. Conflicting repeated indices are excluded from distributions and counted. Complete tick coverage requires the full drained range without conflicts or invalid windows. This does not certify uptime, persistence or acceptance. The wrapper keeps its failure exit status and writes `anonymous-failure.json` when a FAIL artifact is available. The observer preserves a completed drain on a later assertion failure. The success path continues to write `anonymous-summary.json`.

To inspect a prior failed artifact locally, use the new checkout and a new destination. Keep the source private.

```sh
out=$(mktemp -d "$HOME/hallumina-failure-review.XXXXXX")
node scripts/summarize-endurance-evidence.mjs --failed "$PRIVATE_EVIDENCE/campaign.json" > "$out/anonymous-failure.json"
```

### The 640 ms outlier

Measurement index 17548 exceeded the native 600 ms budget. All 24,132 owner measurements were recovered with no conflicts. A full-population P99 of 70 ms and a second-longest tick of 319 ms do not override that failure. No matching engine phase timestamps, controller spans, route samples, process CPU, GC pauses, synchronous writes or host scheduling measurements were supplied for that index. The evidence cannot assign it to a specific cause.

The accelerated benchmark records count, total and maximum elapsed milliseconds per native stage, runtime turn, Maze observation, route search and detailed trace capture. It runs the actual event in a 15-actor native world with a deliberately saturated request pattern. The benchmark does not execute the network loop, native real-time schedule or the VM's other workloads. Host load and clock jitter affect timings. Use grant counts and native receipts for behavioral comparisons. Inclusive subcalls overlap and must never be summed. There is no measured evidence of an overrun fix.

| Maximum per instrumented call, ms | Baseline | Corrected replay | Final module replay |
| --- | ---: | ---: | ---: |
| Native NPC processing | 78.552 | 82.066 | 284.741 |
| Native player processing | 13.148 | 22.449 | 256.449 |
| Native info update | 48.681 | 36.553 | 286.033 |
| All controllers | 56.696 | 31.338 | 119.719 |
| Maze observation | 4.731 | 2.160 | 43.898 |
| Maze route search | 2.294 | 1.591 | 40.430 |
| Detailed trace capture | 0.192 | 0.267 | 0.196 |

These are three `maze-pressure` fixtures, with 59, 50 and 52 searches respectively. Other test or build processes were active on the two-CPU quota during measurement. Each maximum may come from a different tick. The final replay includes a longer subsequent journey to XP. It shows the large variation possible under load, even for native phases unrelated to Maze. It does not measure the historical VirtualBox incident.

For future campaigns, the runtime stores at most 16 of the longest ticks of at least 150 ms. The zero-based measurement index matches the existing tick window. The snapshot takes the current Engine `WorldStat` phase readings before rollover, controller elapsed time, Maze session turns, trace bookkeeping, playerbot logging and native scene refresh. Logging includes synchronous serialization and the console call. It cannot time later kernel flushes. Controller and Maze measurements include nested activity, discovery and input calls. The engine's update-info phase lacks a separate `WorldStat` counter. Wall time includes descheduling and potential GC within a span. Neither a large residual nor an expensive individual span establishes a GC or VM cause. The actual tick sample, overrun predicate and P99 calculation stay unchanged.

## Validation boundaries

All three upstream gitlinks match the compatibility manifest. The pinned Engine, rs2b0t and staged Engine typechecks and fresh cache build passed. The unchanged upstream random-event and guardian selection passed 231 tests. The Hallumina routing, observation, failure export and runtime overlay selection passed 39. Three native assignment and ownership groups covered token fencing, SQLite row mismatches, actual write failures, acknowledgement and release. Eight additional native event regressions passed their assertions, including an expected safe hold after a native penalty. Historical lint issues and the prior broad upstream timeout remain documented in the [earlier validation](pr18-native-recovery-validation.md). This phase did not rerun broad lint or certify global test health.

The two primary fixture groups passed 11 and 17 selected cases. Seven critical cases were replayed on the committed modules after diagnostic cleanup. The replay overlaps the primary groups.

A separate startup smoke passed cache, client assets, native TCP handshake and graceful SIGTERM. At clean commit `49da99c4a237290e7feee7a7e79b7d35ba3291ba`, the authenticated check kept all six characters active for 42 native observations over 25.155 seconds. All six were traveling and earned zero XP. After a full stop, the next login used byte-identical saves and matching decoded state for all six. The second observation lasted 95.777 seconds with 161 uninterrupted observations and 130.3 native XP. Each run had six exact saves, six completed logouts, six anonymous traces, clean server exit, zero unreleased owners, failed saves, controller errors or tick overruns. Whole-run P99 was 96 ms in both checks. These short checks cover authentication and persistence. They cannot predict four-hour performance or autonomy.

During setup, a fixture invocation overlapped provisioning and correctly refused the runtime lock. Plain Node strip-only mode also rejected TypeScript parameter properties. The corrected commands wait for provisioning and use the repository's tsx loader. Early pressure runs saturated discovery during travel and two Fishing actors selected Woodcutting before the trigger. The final Fishing fixture uses the ordinary population budgets until Big Fish starts and asserts prior native Fishing XP and target. This isolates recovery. It does not solve unrelated pre-event route or activity switching. The initial hold snapshot could still identify a periodic Maze timer. The committed version ignores completed background timers and the cutoff check records the actual door script. These are accelerated, source-bound regressions with deliberate fault cases. There is no long-duration result for the corrected code.

## Reproduce the targeted checks

From the corrected checkout with installed dependencies and no running listeners, use the following commands. Each native test starts its own process in a marked, stopped disposable world. The source hash set in each JSON result comes from the staged modules. The fixtures use normal provisioned saves, controlled script triggers and random rolls, native world stages without sleeping, in-memory login transport and actual script transactions. The source saves must remain byte-identical. These results are distinct from authenticated operation.

```bash
set -euo pipefail
node scripts/verify-upstreams.mjs
(cd engine && node node_modules/typescript/bin/tsc --noEmit)
(cd rs2b0t && bun run typecheck && bun test test/runtime/randomevents test/runtime/randomEventGuardian*.test.ts)
loader=./engine/node_modules/tsx/dist/loader.mjs
node --import "$loader" --test scripts/endurance-{observations,export}.test.mjs scripts/maze-routing.test.mjs scripts/playerbot-runtime.test.mjs
work=$(mktemp -d "$HOME/hallumina-pr18-focused.XXXXXX")
export HALLUMINA_RUNTIME_DIR="$work/world"
export HALLUMINA_EVIDENCE_DIR="$work/receipts"
node scripts/runtime.mjs prepare --disposable-playerbots
node scripts/runtime.mjs build
HALLUMINA_TEST_PLANNING=1 node scripts/regional-test-setup.mjs
(cd "$HALLUMINA_RUNTIME_DIR/engine" && node node_modules/typescript/bin/tsc --noEmit)
node scripts/accounts.mjs init --offline-sql
node scripts/playerbots.mjs create --batch native-follow-up-fixtures --count 15 --seed maze-fish-native-v1
node --import "$loader" --test --test-concurrency=1 \
  --test-name-pattern='pressure|cutoff|axe|maze/|maze-(wrong-way|restart|desync|backtrack-cooldown|shrine-cancel|cancel-door|missing-reward)|fish-(expired|banked|unobserved|unsafe-drop|restart|delayed-scan|shared-spot)' \
  scripts/maze-fishing.integration.test.mjs
node --import "$loader" --test --test-concurrency=1 scripts/playerbot-activity-recovery.test.mjs scripts/playerbot-safety.integration.test.mjs
node --import "$loader" --test --test-concurrency=1 \
  --test-name-pattern='lost_axe|lost_pickaxe|genie$|swarm$|penalty$|big_fish' scripts/random-event-regressions.integration.test.mjs
```

To reproduce the original failures, first prepare, build and provision **another fresh** external runtime using the same commands at `1035a8fba9a614516946b5cc741a447c28b3cc84`. Run just the corrected checkout's fixture harness with `--test-name-pattern='maze-pressure|starved|axe/|axe-worn'` against that stopped baseline runtime. It loads the staged baseline code. Expected failures contain the `PRESSURE=` and `AXE=` records. Treat full process output as private. Separate provisioning can change character IDs, plans, scene timings and route choices. The stress hooks make real extra local detection and path requests on trainee turns, with one scan and two routes per tick, after seven crossings or during Big Fish. For the latter, the initial cursor puts the angler behind a scanner and pressure ends after 115 ticks. No grant is invented. The separate discovery-cutoff negative case deliberately denies further scans. It must end in intervention.

## Owner-run acceptance

Use Node 24.22.3, npm 11.19.1, Bun 1.4.5, the [installation prerequisites](installation.md), free configured ports and adequate free disk and RAM in the independent VirtualBox guest. The commands obtain the actual draft ref and refuse changed gameplay or harness files after the tested revision. Compare the printed SHA with the reviewed head. Use a new parent every time. Keep the VM's existing worlds stopped or on separate ports. Do not reuse a checkout, runtime or evidence directory.

```bash
set -euo pipefail
umask 077
pr18=$(mktemp -d "$HOME/hallumina-pr18-owner.XXXXXX")
git clone --no-checkout https://github.com/firstuserlastname123/hallumina-r289.git "$pr18/source"
cd "$pr18/source"
git fetch origin refs/pull/18/head
git checkout --detach FETCH_HEAD
git rev-parse HEAD
tested=1aa5c9cdbd802bf58283f66c43e32d8201b1fb20
git merge-base --is-ancestor "$tested" HEAD
git diff --exit-code "$tested" HEAD -- hallumina scripts engine content rs2b0t .gitmodules
git submodule update --init --recursive
bash scripts/install.sh
node scripts/verify-upstreams.mjs
test -z "$(git status --porcelain)"
export HALLUMINA_RUNTIME_DIR="$pr18/disposable-world"
export HALLUMINA_EVIDENCE_DIR="$pr18/private-evidence"
printf 'Review directory %s\n' "$HALLUMINA_EVIDENCE_DIR"
bash scripts/run-endurance-four-hour.sh
```

Retain the exit status, hardware/load notes and anonymous output. The acceptance gates remain 100 uninterrupted authenticated actors for at least 14,400 seconds, 100 exact saves and logouts, zero controller errors, failed saves, unreleased owners or overruns and P99 ≤150 ms. The proposed autonomy goals remain ≥85 recent, ≤5 held, ≤10 sustained inactive and ≥90% of final-hour samples at ≥70 productive. Compare native XP, intervention types and confirmed same/cross-activity outcomes separately. Keep raw `campaign.json`, accounts, saves, keys and logs private. There is no automatic merge, deployment or PR19 step.
