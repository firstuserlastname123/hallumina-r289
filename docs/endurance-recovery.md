# PR #17: Autonomous Endurance Recovery and Resilience

Latest Maze follow-up: [pinned rs2b0t algorithm reuse, native watchdog correction and validation](maze-rs2b0t-resilience.md). The December 20 four-hour result at `db9b1e4` is user-reported; acceptance of the subsequent corrections remains independent.

Latest follow-up: [native Maze, Big Fish, recovery metrics and independent acceptance](endurance-maze-fishing.md). The user reports a successful four-hour campaign at `c23abb4`; acceptance of the subsequent corrections remains pending.

Current follow-up: [native recovery hardening, targeted validation and independent acceptance commands](endurance-native-hardening.md). Earlier measurements below remain historical; four-hour acceptance of the latest code is pending.

The four-hour campaign correction, current acceptance procedure and remaining limits are in [four-hour corrections](endurance-four-hour-corrections.md). Earlier short campaigns below are historical validation; current population acceptance uses only a full four-hour observation.

PR #16 merged to `main` on 2026-12-13 as `f23b78f829ca2313c9ea3c3c6b912b27f80ec19a` (head `6d827c478a4a49ee314d2e82f4bebc3df45aad93`). PR #17 branches from that merge. Engine, Content and rs2b0t pins remain unchanged. The existing VM and its 100 characters are outside this development runtime.

## Implementation plan and safety contract

1. Observe lethal health and the native death variable before allowing another activity input. Record an unresolved death in a private journal. Wait for the pinned `[queue,player_death]` script to finish; suspended and aborted scripts cannot certify completion.
2. Reconcile inventory and worn changes against the actual death script segments. A death can lose items or transfer kept equipment to inventory, but cannot create items. Require exact unchanged bank contents and XP, native restored hitpoints, and the pinned Lumbridge respawn area. Missing evidence, unexplained mutations, unsupported events and repeated deaths require intervention. Live transient holds require independent native event termination/completion evidence before death recovery can resume a plan; restored holds remain closed.
3. For regional planners, rebuild the controller from the reconciled native character. Preserve the original goal, session commitment, failed sites, supply dependencies and cooldowns. The existing planner revalidates tools, equipment, food and route eligibility. Ordinary navigation and native actions must produce subsequent progress. Legacy fixed activities and standalone navigation retain intervention where safe recovery is not established.
4. Preserve unresolved event holds across process restarts. Genie/dwarf completion requires a native reward receipt and cleared native event state. NPC disappearance alone does not complete an event. Suspend a training journey only once so later event inputs survive repeated controller ticks. Bound interrupted interactions to four attempts; retain the wider event deadline and existing unsupported maze restriction.
5. Retry interrupted bank opening up to three total attempts with backoff and alternative booths. Keep the original protected inventory signature and verify every native transfer. Distinguish a missing banked tool from inventory capacity. Permit native withdrawal into an existing stack even when other slots are occupied. Never discard protected items or broadly deposit valuables to create space.
6. Count repeated unavailable-resource observations toward the existing inactivity grace period and two-attempt recovery window. Existing resource target cooldowns and regional alternate-site selection remain in force, with the same training goal preferred.
7. Report mutually exclusive current population categories, death verification attempts and results, event/bank retries, explicit failure reasons, Cooking, food supply, native XP by skill and exact native-save round trips. Report verified native respawn separately from subsequent productive gameplay.

The journal lives under private `playerbots/endurance-recovery/`. It contains control intent, not gameplay state. A restart during death verification becomes `RESPAWN_EVIDENCE_INTERRUPTED`; reloading cannot manufacture a completion receipt. A third death within ten minutes becomes `DEATH_RECOVERY_LIMIT`. Death verification expires after 120 native ticks. Journal files and native saves are never committed. `event-retry` still re-observes native state and cannot certify an unobserved death or disappeared reward.

The Player overlay now reports the root native script identity and whether execution finished. This preserves script identity across suspended shared procedures; it changes observation only. Installation recognizes the exact merged PR #16 fingerprints, refuses unknown staged edits and retains the stopped-world backup and code-only overlay procedure.

## Codex implementation prompt

> Implement and review Hallumina PR #17 on a feature branch from merged PR #16. Preserve pinned upstream revisions, authentication, SQLite ownership, all native saves, Cooking and durable planning constraints. Use only a fresh marked disposable runtime. Add observational death verification, bounded event and bank retries, resource exhaustion recovery, private restart-safe intervention intent and anonymous endurance reporting. Do not grant XP, inject progression items, teleport to recover gameplay, bypass mazes, infer completion from disappearance or clear unexplained inventory changes. Exercise positive native outcomes and adversarial failures, preserve the larger training goal, run parent/upstream checks and native Cooking/banking/navigation regressions, and produce one genuine 14,400-second authenticated 100-character disposable campaign on the final corrected revision, with native coverage, hourly trends and exact native-save/ownership validation. Do not run preliminary population campaigns. Push corrections to existing PR #17. Do not merge or deploy into the persistent VM before approval.

## Reproduction

Use the pinned toolchain and `bash scripts/install.sh`. All runtime directories below must be new and external to the checkout.

```sh
export HALLUMINA_RUNTIME_DIR=/tmp/hallumina-pr17-fixture
node scripts/runtime.mjs prepare --disposable-playerbots
node scripts/runtime.mjs build
HALLUMINA_EVIDENCE_DIR=/tmp/pr17-fixture-evidence \
  node --test scripts/endurance-recovery.integration.test.mjs
node --test scripts/native-cooking.integration.test.mjs
node --import ./engine/node_modules/tsx/dist/loader.mjs --test \
  scripts/guards.test.mjs scripts/playerbot-runtime.test.mjs \
  scripts/playerbots.test.mjs scripts/productivity.test.mjs \
  scripts/regional-planning.test.mjs scripts/playerbot-profiles.test.mjs \
  scripts/resource-movement.test.mjs scripts/world-navigation.test.mjs
```

The endurance fixture explicitly labels synthetic initial prerequisites and adversarial mutations. It executes native death, bank, NPC and navigation scripts in memory, verifies native save round trips and writes no registered character save. It does not claim authenticated deaths or real-time endurance.

For a separate authenticated world, use new absolute paths from a clean committed checkout:

```sh
export HALLUMINA_RUNTIME_DIR=/tmp/hallumina-pr17-four-hour-final
export HALLUMINA_EVIDENCE_DIR=/tmp/hallumina-pr17-four-hour-final-evidence
bash scripts/run-endurance-four-hour.sh
```

This provisions 100 disposable characters and observes 14,400 real seconds after first reaching the target. Native tick-level population coverage exposes subsequent dips. Campaign PASS describes technical observation/save checks; evaluate productivity and intervention targets separately. Compare host quotas/profile mix before comparing performance with the PR #16 VM. Do not touch the persistent world or run preliminary population campaigns.

Export a completed campaign with `node scripts/summarize-endurance-evidence.mjs /private/evidence/campaign.json`. Pass consecutive campaign files from the same world to verify exact restart hashes and native state. The exporter checks complete tick-window coverage and reports whole-run and full-population percentiles.

Measured results and outstanding limits are in [PR #17 validation](endurance-recovery-validation.md).
