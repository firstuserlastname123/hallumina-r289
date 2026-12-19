# PR #17 validation

Latest follow-up: [native Maze, Big Fish, recovery metrics and independent acceptance](endurance-maze-fishing.md). The user reports a successful four-hour campaign at `c23abb4`; acceptance of the subsequent corrections remains pending.

Current follow-up: [native recovery hardening, targeted validation and independent acceptance commands](endurance-native-hardening.md). Earlier measurements below remain historical; four-hour acceptance of the latest code is pending.

The subsequent four-hour corrections and current acceptance record are documented in [four-hour corrections](endurance-four-hour-corrections.md). Results below retain the earlier PR #17 history; they are not the corrected four-hour acceptance result.

Development started from merged PR #16 (`f23b78f`). Exact Engine, Content and rs2b0t pins are unchanged. Every runtime is new, marked disposable and external to the checkout. The persistent VM and its character saves were not accessed.

## Revisions and evidence

The gameplay implementation is `2a928f3`; `50296f3` adds a released-overlay regression and anonymous campaign export. The first two commits were rewritten before publication to use the account's GitHub no-reply address. Early private campaign metadata retains the original source SHA: `11e7340` has an identical tree to `2a928f3`, and `103abb5` to `50296f3`. Runtime module hashes bind the measured code independently of that metadata. The two 25-character campaigns and the 100-character campaign use identical runtime modules.

No account names, credentials, databases, native saves or backups are included in committed evidence. Private raw campaign files and server logs remain under `/tmp/pr17-*`; anonymous exports are under [evidence/endurance-recovery](evidence/endurance-recovery/). Evidence scripts assert exact native save serialization, acknowledged native logout, released SQLite ownership and unchanged staged module hashes.

## Deterministic and native checks

| Check | Result |
| --- | --- |
| Pinned frozen install and pin verification | PASS; all three gitlinks and upstream source trees unchanged |
| Engine content/cache/RuneScript build | PASS |
| Engine upstream and staged overlay TypeScript | PASS |
| rs2b0t TypeScript | PASS |
| Parent unit/regression suite with locked tsx loader | 54 passed on the final code |
| Overlay install, rollback, released upgrade and unknown-edit protection | 14 passed |
| New endurance native cases | 27 unique cases passed; [individual anonymous receipts](evidence/endurance-recovery/fixtures/) |
| Existing native Cooking/resupply/restart tests | 3 passed |
| Existing regional activity tests | 10 passed, including advanced ores, bait/fly Fishing and stronger native combat |
| Existing regional planning/restart tests | 5 passed, including 16 captured restart scenarios |
| Existing legacy activity recovery fixture | PASS; 10 recovery scenarios and four regional approaches |
| Existing productivity/contention fixtures | 4 passed; 14 of 15 contenders gained native XP, with native depletion/respawn observed |
| Isolated native startup/protocol smoke | PASS; cache/scripts, r289 TCP handshake, web assets and graceful exit 0 |
| Unmodified rs2b0t full suite | 12,448 passed, 355 skipped, **2 failed** across 853 files |
| Isolated rs2b0t login-key file | 12 passed, 0 failed |

The two upstream full-suite failures are `a missing /loginkey falls back to the same-origin client bundle` and `/loginkey wins when both answer`, in unchanged `rs2b0t/test/client/config/loginKey.test.ts`. The isolated file passes. No upstream test, source, lockfile or skip was changed, and no all-green upstream-suite claim is made.

The new native fixtures explicitly label controlled initial prerequisites, captured transport or adversarial mutations. A positive native death fixture proves actual item loss, the pinned death queue, restored hitpoints, ordinary navigation and new Woodcutting XP on the preserved goal. A second fixture obtains lethal damage from an actual native Swarm event. Negative cases reject missing completion evidence, timeouts, exhausted retries, unsupported-event holds, extra items, bank/XP changes and wrong respawn locations. Operator holds remain in force during recovery; pending evidence survives private journal reload. Bank tests exercise native reopening, conservation after partial deposits, missing tools, protected full inventories and withdrawal into a full inventory's existing stack. These are fixtures, not authenticated population deaths.

## Authenticated campaigns

The Cloud host has a two-CPU cgroup quota (`200000 100000`) and an 8 GiB memory limit. The r289 native tick rate, XP rate and authentication are unchanged. The two short runs overlapped development checks and each other; their latency measurements are **not** a matched performance comparison. The longer 100-character run starts after those checks drain.

| Measurement | Ordinary 25 | Depleted-food 25 |
| --- | ---: | ---: |
| Full authenticated observation | 180.594 seconds | 240.703 seconds |
| Native XP gained through acknowledged drain | 2,122.9 | 2,810 |
| Exact native-save round trips | 25/25 | 25/25 |
| Controller errors / failed saves / unreleased owners | 0 / 0 / 0 | 0 / 0 / 0 |
| Recently productive at final observation | 10/25 | 16/25 |
| Intervention category at final observation | 0 | 0 |
| Average / p99 tick | 70.38 / 298 ms | 57.16 / 269 ms |
| Maximum tick / overruns | 932 ms / 1 | 331 ms / 0 |
| Peak sampled process RSS | 981.2 MiB | 983.3 MiB |

[Ordinary campaign receipt](evidence/endurance-recovery/authenticated-25.json). [Depleted-food receipt](evidence/endurance-recovery/depleted-food-25.json).

The depleted-food profile starts all 25 characters with no raw fish, carried prepared food or banked prepared food. Woodcutting/Mining are disabled only in that separate disposable world's activity configuration. At the final observation it had completed four native food-supply chains, recorded 31 successful cooks and 27 burns, deposited 15 prepared items and withdrawn 13. One Cooking action was still in flight. Acknowledged saves contain 960 Cooking XP and 1,850 Fishing XP gained, including the last conversion during drain. Native saves own that final outcome; final controller counters need not include work completed during drain. Both ordinary and depleted runs retained all accounts and acknowledged 25 logouts.

Recent productivity means native progress within 300 ticks. The mutually exclusive `endurance.categories` gives intervention, operator hold and waiting precedence over recent progress, so its `productive` count can be lower. `unproductive` also includes characters still travelling before their first gain; phase/site reports explain those cases. Failure counters count reported notifications, not unique failure episodes. The native p95/p99 status metrics describe the latest 512 tick samples; the exporter additionally reconstructs the complete tick sequence from overlapping windows, checks every repeated value and the lifetime count/mean, and reports exact whole-campaign and full-population percentiles. Aggregate native-save digests provide anonymous restart receipts. `eventRetries` counts explicit operator retry requests; per-event attempts and interruption events explain automatic NPC interaction retries.

### 100-character endurance and restart

The initial 100-character campaign passed at `50296f3`, before the subsequent two-line navigation/event correction. It held the complete population for **1,800.914 seconds**, acknowledged 100 logouts, round-tripped all 100 native saves exactly and released every SQLite owner. It recorded zero controller errors, failed saves and tick overruns. [Complete anonymous receipt](evidence/endurance-recovery/authenticated-100-initial.json).

| Measurement | PR #16 VM handoff | PR #17 initial 100 |
| --- | ---: | ---: |
| Native XP gained | 102,596.3 | 89,258.1 |
| Reported mean tick | 38.24 ms | 37.47 ms |
| Reported p99, latest 512 samples | 73 ms | 117 ms |
| Full-population p99, all 3,000 ticks | Not retained here | 114 ms |
| Maximum tick | 371 ms | 249 ms |
| Tick overruns | 0 | 0 |
| Peak sampled process RSS | ~966 MiB | 986.2 MiB |
| Banking cycles | 209 | 176 |
| Recently productive at final status | 78/100 | 67/100 |
| Intervention category | 9 | 7 |
| Deaths / respawns | 4 / 4 | 2 / 2 |
| Failed native saves | 0 | 0 |

These are different hosts, profiles and starting progress: the baseline is the user's retained VM population; this run starts with fresh diverse profiles, including 25 characters from the preceding short run. It is not a matched performance or productivity experiment. Mean tick cost remains within the native budget, while the reported p99 and final productivity are worse than the supplied baseline. The report preserves that result.

At final observation there were 63 mutually exclusive productive actors, 13 waiting, seven intervention holds and 17 others without recent progress; recent-progress accounting independently includes 67 actors. The two deaths occurred after unresolved event holds and stayed manual after genuine respawn. Automatic death verification was not exercised by this authenticated campaign. Native fixtures separately demonstrate successful recovery and retained equipment, followed by new XP. There were 30 productivity recovery attempts and eight confirmed productive site changes. The exported `withoutRecentProgress` entries explain actor phases, sites and reasons, including bank travel, recovery limits, unavailable targets, missing event NPCs and unsupported mazes.

The event holds prompted a regression for a training controller with an active native navigation executor. Both Genie and dwarf cases failed on the earlier implementation: each fresh native interaction was cancelled by the activity's repeated navigation suspension, eventually producing a penalty or hostility. Woodcutting and the shared Fishing/Mining controller now suspend a journey once, matching the existing Combat and WorldNavigation guards. Both corrected cases verify native rewards and new training XP. Explicit stop remains forceful. The final staged TypeScript and all 27 native cases pass. The initial post-event XP fixture also exposed its own missing scheduler budget refresh; it now replenishes the ordinary eight-route/four-discovery budget and fixes both random seeds and its synthetic identity.

The corrected final gameplay code is `28774ad`. Its authenticated 100-character restart held the full population for **300.518 seconds** and gained **16,792.5 native XP**, with all 100 saves exact, zero controller errors/failed saves/unreleased owners, and zero overruns. All 100 pre-login save states equal the prior acknowledged post-drain states exactly, including hashes, inventory, equipment, XP and location. All seven prior manual holds restored with their exact event/death reasons. It ended with 66/100 recently productive characters, nine intervention holds (seven restored and two new), and three native event resolutions/resumptions. The two new holds are an exhausted interaction and protected inventory capacity; they are retained. [Paired 100-character restart receipt](evidence/endurance-recovery/authenticated-100-restart.json).

The corrected code also restarted all 25 depleted-food characters from exact acknowledged native saves. All 25 retained their original goals. During **180.898 seconds** it completed **eight more supply chains**, cooked 20 shrimp, burnt 14, deposited 37 prepared items, withdrew 31, killed nine native chickens and gained 2,460.1 XP, including 600 Cooking XP. All 25 were recently productive at final observation. It acknowledged 25 logouts with zero controller errors, failed saves or unreleased owners. [Paired food/restart receipt](evidence/endurance-recovery/depleted-food-restart.json). [Explicit cross-run assertions](evidence/endurance-recovery/restart-verification.json).

The two corrected-code restart runs overlapped each other. They verify final-code authentication, recovery, food work, native progression and save/hold preservation. The 30-minute performance campaign used the earlier candidate; the final two-line handoff change received the complete 27-case native suite, staged typecheck, 54 parent tests and these authenticated restart campaigns. This distinction is retained in every source receipt. A second 30-minute run of the corrected code and a four-hour endurance result remain unverified.

## Reproduction and negative results

Commands and the implementation/Codex prompt are in [endurance recovery](endurance-recovery.md). Use a new external runtime for each provisioning scenario and fresh evidence directories for each campaign. The unprovisioned endurance/Cooking fixtures and the registered native restart fixtures have different prerequisites.

Relevant corrections during validation:

- Running TypeScript parent tests through plain Node failed on unsupported strip-only syntax or `.js` resolution. The locked `./engine/node_modules/tsx/dist/loader.mjs` command passed.
- Concurrent commands initially hit operation locks or shared default port 8888. No guard was removed. Fixture and food worlds were given separate free service ports, and commands sharing a runtime were serialized. Two endurance cases blocked by the occupied-port guard passed after isolation; the separately added full-stack case also passed.
- Registered restart fixtures initially failed on the unprovisioned fixture world's missing SQLite registry. All five passed in the stopped registered disposable world. The legacy recovery fixture initially ran with regional planning enabled; it passed with its expected legacy configuration and the regional configuration was restored exactly afterward.
- The generic startup smoke rejects authenticated-login-service configurations by design. It passed in the separate unprovisioned fixture world.

## Deployment boundary and remaining limits

No merge or VM deployment occurred. The existing 100-character world remains intact. Deployment after approval must stop the world, retain a full private backup and use the reviewed code-only overlay installer. Exact merged PR #16 fingerprints are accepted; unknown source edits still refuse installation. Re-run native save and ownership audits before activation.

Automatic death recovery requires a regional plan and a completely observed native death. Legacy fixed activities, standalone navigation, unsupported maze/mime deaths, interrupted evidence and unexplained state retain intervention. There is no automatic corpse looting, equipment acquisition, new event solver, teleport bypass or arbitrary protected-item deposit. Bank retries are bounded; genuinely full/protected inventories and rejected transfers remain explicit intervention cases. Longer unattended operation remains to be validated.
