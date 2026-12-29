# PR #18 native recovery validation

> Historical first pass. The December 26 owner campaign failed. See [targeted corrections and updated owner commands](pr18-targeted-recovery.md) for the new diagnostic schema, failure export and follow-up evidence.

The [rs2b0t capability comparison](pr18-rs2b0t-parity.md) records source, compatibility, prerequisites and follow-up priorities. The base is merged `main` at `f4e730cff216fd214b6dd79ad54e7fc058cff138`. The four-hour acceptance wrapper and upstream gitlinks retain their PR #17 revisions. The December 21 aggregate, historical receipts and failed attempts remain in the PR #17 evidence files.

## Corrections and limits

| Correction and upstream reference | Observed prior behavior and implementation | Safety boundary and regression |
| --- | --- | --- |
| Maze fallback uses directional door availability. `maze/solveMaze.ts` provides the previous-door step-back and scene resynchronization reference. | The ordinary graph removed a cooling direction, but the fallback appended that direction to its local walk. A native scenario at the base revision selected the cooled direction. Forward routing, fallback selection, retained fallback and final input now share the direction check. | Native wrong-way responses, actual loc visibility, movement, reward/shrine/exit receipts and exact return remain authoritative. The cooldown reproduction uses a real door/approach and models the cooldown from canceled inputs at the coordinator. The 64-input, 1,200-tick and three-resynchronization limits stay in force. |
| Shared spot changes are separate from player-local Fishing loss. `RandomEvents.ts` upstream `GearLossTracker` requires recent local inventory loss before trying the floor pickup. | Native `macro_event_bigfish_spawn` changes a shared fishing NPC and later removes the tool only from the angler running the procedure. A concurrent native fixture at the base revision identified a second angler targeting that spot as a Big Fish recipient. Classification now originates in the affected player's native script context. | Native opcode and completion proofs remain required. The targeted angler retrieves an owned reachable drop or uses a verified own-bank spare through the ordinary withdrawal path. Suppressed or foreign-source deletion still holds. The fixture keeps the second angler's already-issued ordinary interaction live through the NPC's native transformation, then verifies both actors' XP and exact saves. |
| Post-respawn event handoff recognizes a carried puzzle. Upstream `api/tasks/DeathRecovery.ts` revalidates post-death needs and `solvers/StrangeBox.ts` reobserves the visible interface. | A carried Box has no owned NPC to pass the existing Genie/Dwarf handoff. Its native inventory presence after verified death can support opening it again. The event controller discards the stale interface observation and retains its original clock and retry budget. | This is a handoff, with native completion and subsequent XP required for successful recovery. The proof checks native death script, respawn, bank and ownership conservation. A missing box, restored hold, overlap or mismatched receipt remains guarded. |
| Recover temporally unavailable route legs. `routeRecovery.ts` and `test/event/webwalk/doorAvoidLifetime.test.ts` distinguish rerouting and short unavailability. | A stopped walking leg could exclude the only edge for the journey. The executor temporarily cools stalled/unreachable walking legs, looks for an alternate and reobserves at expiry. Oscillation detection returns immediately after a replan and retires stale positions. | Same route retry bound, graph access, native movement, collision and transition checks. A native scenario cancels issued waypoints on a route constrained to one real graph edge and verifies fallback at cooldown expiry through native walking. |
| Keep recent gathering progress when an action settles. `GatheringBot/TargetPick.ts` uses product evidence before cooling an exhausted target. | Gathering used the interrupted path when the native target cleared, even after recent real skill XP. It now records that settled action, reselects, and waits until an existing cooldown can make a candidate available again. A normal depleted rock can reenter selection at native regeneration. | The activity still reports missing XP, invalid targets, unsupported routes and inventory errors. Genuine absence stays under the established inactivity windows. The Fishing follow-up asserts native XP before and after a canceled completed action. |
| Continue bounded plan discovery. Upstream `AccountLeveler/planner.ts` iterates eligible alternatives under commitment and cooldown policies. | The regional plan selector considered two sites per review and blocked for a full minute if both failed, even when further eligible choices remained. It now resumes at the next available discovery budget, using persisted failure cooldowns to advance past already-observed failures. | Membership, skills, supply dependencies, current safety, planned bank routes and per-tick scan limits remain authoritative. The native rescan fixture depletes the two preferred sites, observes the third on the next tick, then earns Woodcutting XP there under the original goal. |
| Rank existing legal melee candidates by ownership and reach. Upstream `AutoFighter.ts` prefers an already-owned opponent and then a reachable candidate. | Hallumina sorted by range and suitability alone and reevaluated healing and suitability repeatedly in the sort. The scan now computes each candidate's risk once and orders eligible owned and in-reach targets before walk-up targets. | Actual Attack still revalidates identity, claims, gear, route and reach, with food, retreat and native loot policy intact. Regional Goblin melee validates native XP with the new selector. |
| Reobserve a sole bank booth after interrupted access. Upstream `api/bank/Banking.ts` and the banking readiness/route/transfer suites provide the approach and observed transaction model. | The first canceled booth open could exclude the only booth and end the transaction after one attempt. Now the native path prefers an unused booth and may retry the only booth under the existing retry limit. Tool withdrawal checks both exact container deltas. | Protected signatures, physical access, ordinary interface operation, no replacement injection. The single-booth fixture interrupts an accepted native open before delivery and requires a real deposit with conserved ore, protected tool and exact save. |

These reproduce mechanisms consistent with the PR #17 aggregate reasons. The data supplied from the four-hour run cannot identify which observed characters encountered either mechanism, or assign the seven retry-limit holds to Maze. Event terminal proof and asset loss remain separate following respawn. The existing client-side generalized acquisition path has no server-side equivalent for unaudited shops, gear, lost tools, spells or transport.

## Diagnostics and export

The protected native observation socket accepts the optional `traces` flag used during campaign samples and at the final observation. Each observed session retains at most 32 detailed entries and reports the number discarded. Entries include an action, event type, phase, native tick, physical region, site and goal, last attempted and verified actions where observable, script source/state, used attempts, reason, bounded item receipts and first observed native XP following a recovery. This capture is in-memory. A session that ends between polls can lose its final detail, and a restart begins a new trace. Existing persisted goals and holds remain the load-time evidence.

The anonymous export uses the selected character's ordinal. The trace projection excludes identity, username, ownership tokens, account data, script locals, raw containers and save contents. Only native event completion paths increment verified completion counts. Duration histograms count event ages at settlement. For a preempted Box, the duration describes the final active pass. Native work ticks describe observed controller modes. The existing five-minute, inactivity, recovery and intervention rules still govern the acceptance counters. Version 2 of the observation envelope adds work ticks, event duration distributions, productivity by activity/region and bounded traces. Per-sample bank/resource totals, final per-skill XP from exact saves, recovery outcomes, final-hour trend, and tick-level intervention transitions retain their existing meanings. Keep private `campaign.json` and native logs in the disposable evidence directory.

## Checks and evidence

[Selected test and campaign receipts](evidence/pr18-native-recovery/checks.json) include source fingerprints, the baseline Maze and Fishing reproductions and the short authenticated run. The fixture tiers are distinct.

| Tier | Observed result |
| --- | --- |
| Unchanged upstream | 8,350 pass, 329 skips, zero failures across runtime, events/navigation, API, GatheringBot, AutoFighter and AccountLeveler. Full-suite attempt had 12,449 pass, 355 skips and one default-timeout failure in the AccountLeveler adapter matrix. The isolated matrix passed all nine tests and the unchanged targeted rerun passed. Historical RSA login fixture failures remain documented under PR #17. The optional key fixture was skipped in this environment. |
| Toolchain and startup | All three pins verified. Pinned Engine and client typechecks, staged Engine typecheck, fresh content build, startup protocol smoke, stopped-world overlay upgrade from exact PR #17 modules and graceful shutdown passed. Staged lint still reports 649 errors and 15 warnings. |
| Hallumina unit/coordinator | 87 passed. A discovery command also picked up five native fixtures with unit-style filenames. Those five initially failed due to the unset disposable runtime location and passed when rerun with the registered fixture runtime. The anonymous export test verifies aliases, bounds, completion counts and field projection. |
| Deterministic native | Selected Maze, Fishing, death, bank, navigation, alternate-site, regeneration and regional melee/Fishing cases. Native scripts calculate the outcomes after controlled setup and fault injection. Fixtures advance native world stages without real-time sleeps and test the positive and held boundaries. |
| Concurrent native and ownership | Two native Maze actors, two anglers sharing one Fishing spot, and two simultaneous bank interfaces with independent native deposits and conserved items. All 7 ownership, assignment and productivity test groups passed, including real SQLite write-failure and retry boundaries, restart, and a 15-Woodcutter contention fixture with 14 actors earning XP, 39 depletions and 38 regenerations. |
| Short authenticated operation | At gameplay commit `30f8955612d0614623ca5b16a563d674dbba60ae`, 12 actors remained continuously active for 45.829 seconds across 77 native tick observations. The run earned 51.5 native XP and completed 12 exact saves and logouts, with zero controller errors, failed saves, unreleased owners and tick overruns. The anonymous export contained 12 distinct numeric trace aliases. |

The short authenticated run measured P95 at 84 ms and P99 at 246 ms, above the proposed four-hour ceiling. With 77 observations, nearest-rank P99 is the maximum observed duration. One character registered recent progress at the endpoint and most observed work ticks were travel. This run validates startup, authentication, native saves, ownership and export. The full-cohort tick and autonomy targets remain open, along with real-world event/receipt attribution from longer observations.

The native fixtures initially exposed test setup errors. The Box death setup now uses the pinned damage procedure, including modal closure and the native death queue. Its disposable initial inventory allows the native kept-item rule to retain the puzzle. In the concurrent bank fixture the second actor now meets the same Draynor hazard eligibility as the first. The fixture holds deposits at the input budget until both ordinary booth opens have occurred. The isolation and conservation assertions stayed in force.

### Reproduce focused validation

Use the [registered and unprovisioned disposable fixture setup](endurance-maze-fishing.md#reproduce-focused-fixtures). The registered runtime needs 15 provisioned identities for the contention test. In separate stopped worlds, use these selected groups after the setup.

```sh
# Registered disposable runtime
node --import ./engine/node_modules/tsx/dist/loader.mjs --test --test-concurrency=1 \
  --test-name-pattern='maze-backtrack-cooldown|maze-concurrent|maze-restart|fish-shared-spot|fish-unobserved|fish-banked|fish-ended-after-progress|recovery-cross' \
  scripts/maze-fishing.integration.test.mjs
node --import ./engine/node_modules/tsx/dist/loader.mjs --test --test-concurrency=1 \
  scripts/playerbot-activity-recovery.test.mjs scripts/playerbot-productivity.test.mjs scripts/playerbot-safety.integration.test.mjs

# Unprovisioned disposable runtime
node --import ./engine/node_modules/tsx/dist/loader.mjs --test --test-concurrency=1 \
  --test-name-pattern='death-box-carried|death-event-unverified|death-hostile-shade-delayed|bank-single-booth-interrupted|bank-concurrent|navigation-stalled-leg|resource-site-rescan|resource-regeneration|resource-expired-cooldown|lumbridge-goblins|lumbridge-fly' \
  scripts/endurance-recovery.integration.test.mjs scripts/regional-activities.integration.test.mjs
(cd rs2b0t && bun test test/runtime test/event test/api test/scripts/GatheringBot test/scripts/AutoFighter test/scripts/accountLeveler*.test.ts)
```

## Independent four-hour VirtualBox acceptance

Use the exact full PR head SHA supplied with the review. Run from an independent source checkout using Node 24.22.3, npm 11.19.1, Bun 1.4.5 and the installation prerequisites. A newly allocated parent contains fresh source, runtime and evidence directories. The existing wrapper provisions 100 characters and holds them for 14,400 real seconds.

```sh
export PR18_SHA='<exact full SHA from the PR review>'
pr18_run=$(mktemp -d "$HOME/hallumina-pr18-acceptance.XXXXXX")
git clone https://github.com/firstuserlastname123/hallumina-r289.git "$pr18_run/source"
cd "$pr18_run/source"
git fetch origin refs/pull/18/head
git checkout --detach "$PR18_SHA"
git submodule update --init --recursive
bash scripts/install.sh
node scripts/verify-upstreams.mjs
export HALLUMINA_RUNTIME_DIR="$pr18_run/disposable-world"
export HALLUMINA_EVIDENCE_DIR="$pr18_run/private-evidence"
bash scripts/run-endurance-four-hour.sh
```

Review `anonymous-summary.json` for 100 uninterrupted actors at native tick resolution, four authenticated hours, 100 exact saves and logouts, zero controller errors, failed saves, unreleased owners and overruns, and measured P99 at or below 150 ms. The proposed autonomy targets are at least 85 recent producers, at most five held, at most ten sustained inactive and at least 90% of final-hour observations at 70 or more recent producers. Compare genuine XP, event completion and native recovery trends independently of the endpoint productivity percentage. The four-hour targets are pending independent execution. Hardware/load differences and stochastic encounters make separate campaign endpoints observations rather than matched comparisons.
