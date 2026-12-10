# Native food supply validation

All gameplay runs used fresh private disposable worlds, pinned r289 sources, and the ordinary 600 ms native tick. The authenticated profiles were provisioned before admission. The campaigns used the native account service and drained through acknowledged saves.

## Native and regression checks

- The in-memory conversion fixture checks used inventory slots, level and route rejection, the graph door round trip, native withdrawal of 24 previously owned raw shrimp, cooked and burnt results, ingredient conservation, 30 XP per success, product deposits, and a three-HP heal through the existing combat food handler. It also checks exact native save serialization and private plan restoration.
- The independent in-memory supply fixture starts with one net and catches its raw shrimp through the existing Fishing controller. It requires genuine Cooking, deposit, withdrawal and completed-chain receipts. Its bounded retry path handles a temporarily unreachable fishing spot. An unseeded run banked one cooked shrimp and nine burns, then reached the supply timeout on the second fishing trip. The fixture now seeds native random rolls and NPC movement for repeatable coverage while preserving the pinned handlers and assertions.
- The planner fixture holds the original combat goal, preferences and minimum session commitment while starting supply work. It rejects active combat, route and productivity recovery cooldowns. It restores both operator and event intervention holds and requires the appropriate release before resuming.
- The parent tests cover the CLI and overlay guards, profile policies, activity configuration, regional planning, navigation, resource movement and source indices. The native regional activity suite covers the existing Fishing, Mining and Combat sites. The regional banking and blocked-restart fixtures cover native bank receipts and each of the existing safety boundaries. The activity recovery and productivity suite passed with its required 15 disposable identities.
- Engine build, pinned source verification, upstream and staged Engine typechecks, rs2b0t typecheck, and isolated startup/protocol smoke passed. Engine lint reported 13 existing warnings and zero errors. The isolated rs2b0t suite passed 12,450 tests with 355 upstream skips. A timer assertion failed in the initial concurrent run and passed both the targeted and isolated suite reruns.

## Authenticated gameplay and exact restart

| Run | Active bots | Hold | Observed cooked / burnt | Cooking XP in acknowledged saves | Cooked deposited / withdrawn | Completed dependencies | Native kills |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Ordinary diverse profiles | 8 | 180.431 s | 0 / 0 | 0 | 0 / 0 | 0 | 1 goblin |
| Labelled no-food disposable profiles | 8 | 240.735 s | 15 / 14 | 480 | 10 / 4 | 0 | 0 |
| Exact restart of labelled profiles | 8 | 181.022 s | 1 / 9 | 30 | 2 / 4 | 1 | 7 chickens |

The ordinary population started with carried and banked shrimp and did not need Cooking in its observation window. The food-dependency profile used the same provisioner with the shrimp omitted from inventory and bank. All eight began with a net and zero fish. The labelled run captured 66 raw shrimp in Fishing receipts. The runtime saw 29 conversions from 30 attempts, and the acknowledged saves contained one additional native 30 XP conversion completed during drain. After restart the runtime saw all 10 conversions and their native outcomes.

One character demonstrates the complete chain across the restart:

| Native receipt | World tick | Result |
| --- | --- | --- |
| Catch | 136–268 | Eight raw shrimp (317) |
| Outward door crossing | 323 | Graph edge 11863 |
| Cooking results | 335–363 | Four shrimp (315), four burnt fish (323), 120 Cooking XP |
| Return door crossing | 374 | Graph edge 11862 |
| Bank deposit | 411–413 | Four cooked and four burnt |
| First logout acknowledgment | 416 | Zero carried shrimp, four cooked and four burnt in bank |
| Restart and bank withdrawals | 12–18 | Four native Withdraw-1 receipts for the same owned cooked shrimp |
| Supply completion | 20 | Existing combat goal resumed with four carried shrimp |
| Native combat | 237 | Chicken kill |
| Second logout acknowledgment | 317 | Four cooked shrimp carried, four burnt banked, Cooking XP unchanged from the first acknowledged load |

The restart's input records match the prior run's eight acknowledged output saves, including SHA-256, position, inventories and XP. Both runs passed exact native decode/encode and released all eight ownership leases. Saved goals, site IDs, training preferences and minimum commitments matched at restart, with only online ticks advancing elapsed commitment. The controller used existing saved products and native ownership for the resumed withdrawal.

The labelled runs recorded zero native deaths, failed saves, stalled assignments, sustained inactivity, blocked chains and controller errors. The native fixtures cover missing capabilities and rejected actions. The authenticated chicken encounters did not trigger eating, so the healing and consumption receipt is from the separately labelled native fixture. The first labelled run used the development overlay and the restart used `a368e0c`. Durable intervention holds were added in `0ed6c02` and exercised in the native fixture.

## Performance comparison

PR #15 and the Cooking implementation ran sequentially on the same 2-vCPU-quota, 8 GiB memory-limit Cloud host. Both used the same eight starting profiles and saved prerequisites, a 90-second active hold, 600 ms world tick, 8 shared routes and 4 discoveries per tick, and the same combat stock policy of 8 minimum and 10 target shrimp. Latency samples start after all eight bots were active. CPU is the runtime's latest process sample.

| Revision | Active hold | Tick samples | Tick mean / p95 / p99 / max | End RSS | World-process CPU | Tick overruns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| PR #15 `7bd465c` | 90.399 s | 150 | 25.8 / 33 / 99 / 290 ms | 969.3 MiB | 4.03% | 0 |
| Cooking `0ed6c02` | 90.340 s | 150 | 23.8 / 32 / 60 / 83 ms | 975.6 MiB | 4.80% | 0 |

The population did no Cooking in either matched hold. Travel and activity timing varied, and the host logged 87 versus 25 CPU throttling events during the two campaigns. The pair measures the planner with the feature enabled under ordinary profiles. Active Cooking throughput and cost need a separate matched workload. The two labelled gameplay runs had tick p95 of 197 and 114 ms, p99 of 375 and 178 ms, and zero overruns. Those runs overlapped development workloads and serve as gameplay evidence.

## Reproduction boundaries

[Enable and exercise the feature in a private disposable runtime](native-food-supply.md). [Review pinned recipes, handlers and site checks](native-cooking-audit.md).

Only the Draynor shrimp path is enabled. The measured authenticated chain used a restart during the transition from bank deposits to withdrawal, and the in-memory chain completed within one session. Repeated authenticated depletion and eating remain outside the observed window. The aggregate counters can lag an in-flight native result at shutdown. The acknowledged saves preserve the native result.

## Review corrections

The review targets commit `b6dd906aef411e4a6782019514a724c3aeff5a9c`. The planner helpers reproduced the first finding. `dependencyEligible()` returned true for an exhausted food dependency, and `beginPlan()` removed its history. The existing runtime guard prevented ordinary reevaluation from executing the failed chain while carried food remained below the combat minimum. The correction also closes the helper-level gap. Food dependency history now survives alternate sites and other activity selections, and combat eligibility rejects an exhausted food dependency until verified carried food satisfies the minimum. A native withdrawal can satisfy that condition. Banked food alone preserves the block. PR #13 route, activity and productivity cooldowns remain independent.

The absolute deadline reproduced the second finding. An operator hold spanning the deadline produced `FOOD_SUPPLY_TIMEOUT` on the first resumed tick despite only one active invocation. The controller now persists active invocations, the current stage, trip count and fishing failures in the food dependency. Operator and event holds, omitted activity ticks and offline time consume no active ticks. Restart reconstructs navigation and inventory work from native ownership while retaining the active budget. A resumed trip retains its count. The limits remain 1,000 active invocations per attempt, three trips and the configured dependency attempts. Older intents without work counters initialize those counters on their next eligible attempt.

The new labelled native fixture exhausts the default two attempts by withholding shared discovery and input budget while the character continues to own raw fish. It saves the blocked intent, advances the cooldown, invokes regional review, rejects another combat site, preserves history through another activity, and reloads an exact native save and private intent. A subsequent native bank withdrawal provides carried food and clears only the food dependency's exhausted history.

The intervention fixture completes one native conversion, pauses for 1,100 controller ticks and suspends navigation for another 1,200 ticks, reloads the native character and intent, and verifies that operator and event holds must both be released. It processes the seven remaining ingredients, deposits the native products and withdraws food without replaying the completed conversion. A separate restored counter at 999 fails with `FOOD_SUPPLY_TIMEOUT` after the remaining active invocation. The initial fixture drafts exposed missing test-harness state and were corrected before acceptance. An early unseeded baseline probe without supplies failed with `NO_VERIFIED_FOOD_SOURCE`; supplying an owned bank food prerequisite reproduced the deadline failure.


The corrected runtime and fixtures were tested at source commit `191d406718359d6a7e53b9e814c1184b4b738f83`. Both authenticated campaigns started with a clean source checkout and recorded every staged support-module hash. The first used eight freshly provisioned, labelled no-food profiles for a 300-second hold. The second used the exact acknowledged native saves in the same disposable runtime for a 180-second hold. The normal runtime control paused one supply dependency during its bank return at native tick 465. Its progress was 449 active invocations, one trip and the deposit stage. The hold remained in the saved private intent and through restarted admission. Another 30 native ticks under the hold left all progress counters unchanged. The ordinary operator resume at restarted tick 45 allowed deposits at ticks 47 and 49, three Withdraw-1 receipts at ticks 54–58, and completion at tick 60. The saved cooked and burnt items supplied those inputs, with no Cooking input or Cooking XP replay for that character.

The source audit and feature scope continue to cover shrimp at the Draynor fireplace. The random-event hold and exhausted retry cases use explicitly labelled fixtures. The authenticated intervention uses an operator pause through the ordinary control socket. Longer authenticated depletion and random-event campaigns remain outside these observation windows.

| Corrected authenticated run | Hold | Cooked / burnt | Saved Cooking XP gain | Cooked deposited / withdrawn | Supply completions | Native kills |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Eight fresh no-food profiles | 300.724 s | 20 / 20 | 600 | 17 / 14 | 4 | 0 |
| Exact acknowledged-save restart | 180.530 s | 0 / 0 | 0 | 3 / 3 | 1 | 11 chickens |

Both runs acknowledged all eight logouts with zero controller errors, failed saves, native deaths, sustained inactivity, blocked supply chains and unreleased owners. The post-run audit compared all eight first-run output saves against the restart inputs, including SHA-256, inventory, bank, equipment, location and XP. All eight original goals, sites, preferences and minimum commitments survived admission. Elapsed commitment grew only by online ticks. The held dependency's work and attempt history survived exactly. The restart produced zero Cooking attempts and no Cooking XP gain across the eight characters.

The committed-source checks passed all three native Cooking/review fixtures, 53 parent tests, and 20 PR #13–15 recovery/regional fixtures. Separate native combat, navigation model and navigation-source fixtures also passed. An initial navigation-source invocation omitted `HALLUMINA_PLAYERBOT_POPULATION=1` and failed its source-eligibility assertion. The rerun with the required opt-in passed. Engine and staged-overlay typechecks, rs2b0t typecheck, pin verification and isolated startup smoke passed. Engine lint retained its 13 existing warnings and zero errors. Source and fixture assertions were preserved during failure diagnosis.

The additional checks are reproducible with the existing test entry points and a fresh marked fixture world. The review case is included in `scripts/native-cooking.integration.test.mjs`. Authenticated setup uses `playerbot-food-supply-disposable.example.json`, enables native food supply, and disables Woodcutting and Mining as described in the disposable-runtime instructions. Use the ordinary `activity-pause` control on a pending bank return, retain its acknowledged native save and private intent, and use `activity-resume` after restarted admission to exercise the measured intervention.

[Anonymous measured counters and restart receipts](evidence/pr16-review-corrections.json) record the tested source and the two authenticated runs. Exhausted-attempt and random-event holds are fixture evidence. The authenticated operator-held bank return demonstrates retained active work and native resupply across restart.
