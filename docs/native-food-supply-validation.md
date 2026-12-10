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
