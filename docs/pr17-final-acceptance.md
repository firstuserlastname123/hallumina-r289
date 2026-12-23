# PR #17 final acceptance and manual merge review

**Infrastructure acceptance: PASS, independently executed and reported by the user. Autonomy: recommended productivity target not met; remaining deficiencies. Manual merge approval: pending.**

The December 21, 2026 authenticated VirtualBox campaign tested gameplay commit `898dbe5958b41bab24df1c943712b503ca3eb907`. This finalization changes documentation and adds an anonymous aggregate receipt only; it does not change the tested gameplay. No new campaign, runtime, deployment, upstream update or speculative correction is part of this finalization.

## Evidence scope

The [December 21 receipt](evidence/endurance-recovery/rs2b0t-maze/user-reported-898dbe5-campaign.json) records the user's supplied measurements. The agent did not access the private VM artifacts, independently audit their raw logs/saves, or execute this campaign. UTC start/end times, hourly samples, per-character histories, event-type breakdowns and counter definitions beyond the supplied report were not provided. Missing details are not reconstructed from the aggregate.

The authenticated four-hour observation is distinct from the earlier accelerated native integration fixtures. Those fixtures establish specific native actions and safety paths; they do not establish real-time population performance. The independent campaign provides the reported infrastructure and population evidence below.

## December 21 campaign

| Measurement | Reported result |
| --- | ---: |
| Observed hold | 14,400.6567 seconds |
| Active characters / consecutive native tick observations | 100 / 24,001 |
| Population dips | 0 |
| Authentic native XP earned | 918,629.2 |
| Exact native saves / completed logouts | 100/100 / 100/100 |
| Controller errors / failed saves / unreleased account owners | 0 / 0 / 0 |
| Average / P99 / maximum tick | 39.007 / 65 / 246 ms |
| Tick overruns | 0 |
| Peak sampled process RSS | 1,044.43 MiB |
| Recently productive characters | 78/100 |
| Sustained inactive characters | 12/100 |
| Intervention-held characters | 10/100 |
| Confirmed productive training-site recoveries | 49 |
| Native respawns / verified recoveries | 6 / 5 |

All 100 characters remained active across the full reported 24,001 consecutive observations. An online character is not necessarily productive. Recent native progress, sustained inactivity and intervention are separate observations and can overlap; the three reported counts must not be treated as a proven mutually exclusive partition. The 49 recoveries are confirmed training-site recovery completions, not 49 distinct characters or 49 cross-activity switches. Six respawns and five verified recoveries do not supply the missing sixth character's state or a causal mapping to a particular hold.

## Acceptance and remaining autonomy gaps

| Dimension | Assessment |
| --- | --- |
| Four-hour infrastructure observation | PASS as user-reported: duration and uninterrupted 100-character coverage completed |
| Native persistence and ownership | PASS as user-reported: all exact saves/logouts, no failed saves or retained owners |
| Native tick budget | PASS as user-reported: zero overruns; maximum 246 ms within the 600 ms native tick interval |
| Recommended recent-productivity target | **Not met: 78%, versus 80%; shortfall two characters / two percentage points** |
| End-of-run intervention guidance | Ten holds is below the earlier ceiling of 20; all ten remain real autonomy limitations |
| Productive recovery | 49 confirmed site recoveries and five verified respawn recoveries demonstrate supported recovery paths; attempt counts and per-character attribution are not supplied |
| Final-hour productivity and long-term trend | Not established by the supplied endpoint; no hourly series or final-hour minimum was provided |

The earlier campaign procedure aimed for at least 70 recent producers near completion and throughout most of the last hour. The final 78 exceeds that endpoint floor, but final-hour coverage cannot be assessed from this report. The recommended 80% target is stricter and remains unmet. Infrastructure acceptance must not be presented as complete autonomy acceptance or as evidence that productivity never deteriorates.

Final intervention reasons sum to ten:

| Reason | Characters | Remaining limitation |
| --- | ---: | --- |
| `NATIVE_EVENT_RETRY_LIMIT` | 7 | Event handling exhausted its safety budget. Event types, interrupted phases and cause of exhaustion are not supplied; do not label all seven as Maze or increase limits without a reproduction. |
| `NATIVE_FISHING_TOOL_LOSS_UNOBSERVED` | 2 | Native tool-loss evidence was insufficient. Do not infer a verified Big Fish loss, create a replacement, or bypass inventory reconciliation. |
| `UNRESOLVED_EVENT_AFTER_RESPAWN` | 1 | Respawn did not independently establish event resolution. Preserve the hold until native event/death evidence permits continuation. |

No native event script timeout failures were reported. This is consistent with the tested watchdog correction, but one campaign does not prove that every delayed interaction or concurrency case is resolved. The remaining retry holds, missing tool-loss evidence and unresolved event handoff require the evidence-driven comparison in the [PR #18 backlog](pr18-autonomy-comparison-backlog.md).

## Preserved validation history

The [original PR #17 validation](endurance-recovery-validation.md), [four-hour corrections and interrupted/canceled attempts](endurance-four-hour-corrections.md), [native hardening](endurance-native-hardening.md), [Maze/Fishing follow-up](endurance-maze-fishing.md) and [pinned rs2b0t Maze adaptation](maze-rs2b0t-resilience.md) retain the implementation and validation history. Their pending statements and unsupported capabilities describe their respective stages, not the current acceptance status.

Existing evidence files, including failed/interrupted attempts and source-bound native receipts, are preserved byte for byte. The following user-reported campaigns are separate observations, not matched experiments:

| Tested revision | Recent producers | Sustained inactive | Intervention-held | Native XP |
| --- | ---: | ---: | ---: | ---: |
| [`c23abb4`](evidence/endurance-recovery/maze-fishing/user-reported-c23abb4-campaign.json) | 73 | 20 | 17 | 880,323.1 |
| [`db9b1e4`](evidence/endurance-recovery/rs2b0t-maze/user-reported-db9b1e4-campaign.json), December 20 | 79 | 14 | 11 | 959,814.1 |
| [`898dbe5`](evidence/endurance-recovery/rs2b0t-maze/user-reported-898dbe5-campaign.json), December 21 | 78 | 12 | 10 | 918,629.2 |

These endpoints do not demonstrate a monotonic productivity improvement or isolate a code change's effect; initial states, native randomness and individual event histories are not controlled here. The December 20 six script-timeout holds and December 21 absence of reported script timeouts are retained without assigning private character histories.

The implementation-stage validation remains **180 selected parent/native cases and 31 unchanged upstream tests passed**, with source/version distinctions and initial failures in the [check receipt](evidence/endurance-recovery/rs2b0t-maze/checks.json). Staged/upstream/client typechecks and fresh build/service smoke passed at that stage. Full staged lint still has the existing **662 errors / 15 warnings**. The two previously documented unchanged client full-suite login-key failures remain disclosed; that full suite was not rerun. These are not an all-green full-suite claim. No gameplay tests or builds are rerun for this documentation-only finalization; the [finalization checks](evidence/endurance-recovery/rs2b0t-maze/finalization-checks.json) cover receipt arithmetic, links, historical preservation, pins and the documentation-only diff.

## Manual merge and deployment boundary

PR #17 is prepared for final human merge review, with the infrastructure result accepted as reported and the autonomy gaps explicitly carried forward. It remains open and unmerged; no automatic merge or approval is enabled by this documentation. The reviewer must accept the 78/80 productivity shortfall, ten recorded holds and known baseline test/lint failures as remaining limitations before choosing to merge.

The tested gameplay SHA above remains the acceptance anchor. A later documentation-only PR head is not a new gameplay campaign. Engine `ddd01b3f32f0a04a18f05a468da962f57d0a1708`, Content `a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe` and rs2b0t `27e57fa331656df5a0d9b7b1cd1f4ec0c44519bb` remain pinned. Preserve MIT attribution and all native authentication, save, SQLite ownership, inventory, goal and Cooking safeguards.

Merging is not deployment approval. Any later persistent VM deployment requires explicit approval, ordinary stopped-world shutdown with exact saves and released ownership, a verified complete private backup, and the existing [code-only overlay and rollback procedure](endurance-maze-fishing.md#persistent-vm-deployment-remains-approval-gated). Do not prepare or provision over the persistent world, copy in a disposable world, or discard native progression. The [four-hour reproduction procedure](endurance-maze-fishing.md#independent-four-hour-acceptance) is retained for future independently requested validation; no repeat is requested or initiated here.
