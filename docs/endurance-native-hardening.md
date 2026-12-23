# PR #17 native recovery hardening

Current status: [December 21 final acceptance and manual merge review](pr17-final-acceptance.md) at tested gameplay commit `898dbe5958b41bab24df1c943712b503ca3eb907`. The independent authenticated four-hour campaign passed infrastructure acceptance; 78/100 recent producers missed the recommended 80% target and ten intervention holds remain. [Prioritized PR #18 comparison backlog](pr18-autonomy-comparison-backlog.md).

The implementation and validation record below is historical. Its pending-acceptance statements, limits and commands describe that stage; the final acceptance record above supersedes current-status claims. Original measurements and evidence files remain preserved.

Starting reference: `fe2a0e00cdb44466cca51ab4bf56c3a109c877b7`. The remote branch had no newer commits when development began. The supplied four-hour results and the retained interrupted 79-minute diagnostic guided this work; neither provides missing per-character evidence. No real-time population campaign was started for this follow-up. The existing four-hour script is preserved for independent VirtualBox acceptance.

## Corrections

- **Completion requires native evidence.** A cleared macro-event flag plus a descriptive outcome no longer completes a missing Genie/dwarf/old-man/plant event. The weaker reward branch that checked a script name without its source was removed. Reward receipts require exact native entry/source, pre-execution NPC ownership/identity, the native flag transition and the expected inventory or newly visible owned ground delivery. An empty delta cannot stand in for a ground reward. Verified native termination remains a distinct valid outcome; disappearance alone does not qualify. A second observable native event blocks resumption rather than inheriting the first event's receipt. Hostile escape also requires its native termination receipt.
- **Death verification stays bounded.** A second death while an earlier completed death is still awaiting event clearance retains intervention. Ordinary successive native deaths retain the two-attempt window, and a third death remains held. Interrupted scripts, wrong ownership, missing receipts, surviving event handoffs, delayed cleanup and restart interruption have explicit native regression coverage. No hold is cleared merely because health or location looks like a respawn.
- **Site failure is not a supply attempt.** Resource absence and failure to reach a training site no longer exhaust pending withdrawal dependencies. Actual bank/supply failures retain their dependency limit and Banking's bounded interactions. Fresh observations after cooldown expiry, native resource regeneration and restored discovery budget can select eligible routes and resources. A banked tool is recovered through ordinary navigation and native withdrawal before training earns XP. Missing replacements, unexplained equipment loss and inventories containing only protected items remain restricted; no new shopping/equipment progression system is introduced.
- **Recovery counters require production at the selected site.** Native skill XP must increase after controller construction, the character must have arrived inside the selected site, and the controller must report native production. Combat additionally requires an appropriate native kill at that site. Bank acknowledgements, replayed labels, old-site progress and FoodSupply cannot certify relocation or an activity switch. A blocked-plan re-observation retains the pending recovery until subsequent native production, so a successful cooldown recovery is not lost from the counters. Same-skill relocation is counted separately from switching activities.
- **Intervention reporting uses one rule.** Native transitions, runtime categories and anonymous samples share classification, including an event already held before the session phase catches up. A soft event reason cannot mask a protected inventory failure. The collector rejects disagreement with runtime intervention totals. Recent productivity and sustained inactivity remain independent time-window observations: a character can have recent XP and enter a hold immediately afterward.

## Maze boundary

The pinned `macro_event_maze.rs2` has four native starting coordinates, directional door entry checks, collision-changing door scripts, a five-tick reward-potential timer, a completion-statue interaction, delayed native return and three randomized reward rolls. The ordinary regional graph does not cover the event room. A safe solver needs observed door traversal and rejection/re-observation, completion/return receipts, exact carried and ground reward validation, and tests from every start with blocked doors and interrupted return scripts. Treating ordinary navigation failure or a cleared macro flag as a solution would skip those mechanics.

This change does not implement or bypass Maze traversal. A focused simulated scenario enters through the pinned native event procedure and verifies that the unsupported hold persists after reward potential expires, without training resumption. Maze, unsupported/interrupted Mime, unexplained mutations and unverified event destinations continue to require intervention.

## Simulated-time scope

The integration harness advances native World, NPC queue, NPC, Player, zone, update-info and cleanup stages in their existing relative order. It supplies a controlled coordinator clock and advances one native tick at a time without changing production timing. A full 24,000-native-tick attempt hit its 200-second fixture deadline and produced no passing receipt. It was not extended or relabelled as success.

The bounded fallback uses **24,000 simulated coordinator ticks / 14,400 simulated seconds** in a pure recovery-window/inactivity test, alongside **5,200 sequential native ticks / 3,120 simulated seconds with one in-memory character** in focused native windows. The latter uses an explicit initial two-hour session commitment to isolate recovery from ordinary session rotation, and yields to the event loop between bounded batches without real-time sleeps. It schedules pinned native event/zone entry points, genuine death queues, native resource despawn/respawn, temporary discovery contention, banking cancellation, alternate-site recovery and a persistent Maze hold through native reward-timer expiry. Native scripts calculate rewards, XP, item loss, movement, banking and regeneration. Synthetic initial prerequisites and controlled faults are explicit.

These are focused simulations, not accelerated full-world acceptance. Population admission/reconciliation, network/client input and AFK sampling, login workers and asynchronous database/save transport are excluded. Compressing those operations would not preserve their real I/O completion order or wall-clock deadlines. Existing native SQLite/session fault and restart fixtures test those boundaries separately. No engine refactor or accelerated 100-character population was attempted. Real elapsed time is recorded separately from simulated time; these tests establish neither real-time performance nor four-hour population acceptance.

## Validation

**197 unique accepted cases passed**: 73 parent/overlay/reporting tests, 38 grouped existing native event/regional/restart/productivity/SQLite fault tests, and 86 native recovery/Cooking/regional activity cases. The first native group had 85 passes and the retained full-world simulation timeout. Only the affected four resource cases and the replacement focused native timeline were rechecked after the bookkeeping repair. Other groups were not repeated. [Check receipt](evidence/endurance-recovery/native-hardening/checks.json) and [73 source-bound seeded native cases](evidence/endurance-recovery/native-hardening/native-tests.json).

The final native timeline completed 5,200 ticks in 62,982 ms of measured fixture time. It earned **2,197.5 native XP**, verified **two native respawns**, confirmed **one productive site recovery**, interrupted a real banking cycle, temporarily depleted **52 native trees**, and retained the unsupported Maze hold for **798 ticks**, including native reward-timer expiry. The final native save round-tripped exactly. This measured fixture duration is not a server-performance benchmark. The source sets retain the initial native pass and final targeted rechecks separately.

Final staged and upstream Engine typechecks, client typecheck, native source/pin audit, fresh build/service smoke and all 12 isolated login-key tests passed. Full staged lint initially found 664 errors, including two newly added comment-indent findings; those two were corrected. Focused lint on the five final changed modules has the same 138 errors as their baseline, leaving the existing 662-error project footprint and 15 warnings. This remains a lint failure; no rules or pins were altered. The unchanged client's previous two full-suite login-key failures remain documented; its full suite was not rerun for these server corrections.

The [incomplete 24,000-native-tick attempt](evidence/endurance-recovery/native-hardening/retained-simulation-timeout.json) remains explicitly unsuccessful. Shortened-fixture development also caught an elapsed-time constant/duplicated trigger and an invalid zone-entry/intro ordering; the final isolated rerun retained the native death, progress, timer and hold assertions and passed. Existing historical evidence and runtimes were preserved. No raw server logs, databases, credentials or native saves are committed.

## Independent four-hour acceptance and deployment

Use the final published PR branch with Node 24 and frozen dependencies installed. Both runtime and evidence paths must be new and external to the checkout; leave the persistent 100-character world stopped or on separate ports. From the checkout:

```sh
git fetch origin
git checkout feat/autonomous-endurance-recovery
git pull --ff-only origin feat/autonomous-endurance-recovery
node scripts/verify-upstreams.mjs
export HALLUMINA_RUNTIME_DIR=/home/admin/hallumina-pr17-four-hour-native-hardening
export HALLUMINA_EVIDENCE_DIR=/home/admin/hallumina-pr17-evidence/four-hour-native-hardening
bash scripts/run-endurance-four-hour.sh
```

The script creates 100 authenticated disposable characters, starts its genuine 14,400-second timer at first full population, exposes later dips, drains native saves and checks exact serialization and SQLite ownership. It produces a private raw campaign and anonymous summary. It runs no preliminary population campaign. Review actual hourly trends and valid intervention causes before evaluating the productivity targets.

Four-hour acceptance remains **pending for the user's independent run**. Deployment and merge remain unapproved. After successful validation and explicit approval, use the [stopped-world backup and code-only overlay procedure](endurance-four-hour-corrections.md#remaining-gameplay-and-deployment). Preserve existing keys, accounts, saves, journals, goals and pins; do not prepare, provision or reset the persistent world.
