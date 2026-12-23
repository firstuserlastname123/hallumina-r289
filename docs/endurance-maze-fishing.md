# PR #17: native Maze and Big Fish follow-up

Current status: [December 21 final acceptance and manual merge review](pr17-final-acceptance.md) at tested gameplay commit `898dbe5958b41bab24df1c943712b503ca3eb907`. The independent authenticated four-hour campaign passed infrastructure acceptance; 78/100 recent producers missed the recommended 80% target and ten intervention holds remain. [Prioritized PR #18 comparison backlog](pr18-autonomy-comparison-backlog.md).

The implementation and validation record below is historical. Its pending-acceptance statements, limits and commands describe that stage; the final acceptance record above supersedes current-status claims. Original measurements and evidence files remain preserved.

This follow-up starts at `c23abb4de99b89e1299e5bc8433a152bd7b649c4`. The remote PR head matched that revision before development. PR #17 remains open; no persistent VirtualBox world is accessed or deployed.

## Evidence and causes

The user independently reported a successful authenticated four-hour VirtualBox campaign at that revision: 24,001 consecutive full-population observations, 14,400.60 seconds, 100 characters, 880,323.1 native XP, 100 exact saves/logouts, no failed saves, owners, controller errors, population dips or tick overruns. Average tick was 38 ms, P99 63 ms, peak RSS 1,043.87 MiB. Final recent progress was 73, productive category 70, sustained inactive 20 and intervention-held 17. Three deaths had native respawns; banking completed 2,070 cycles. Events: 255 encountered, 187 solved, 40 escaped, 227 resumptions. Recovery attempts were 63 and activity switches zero. All final holds were 15 Maze and two unobserved fishing-tool losses. This is user-supplied evidence, not a local replay or an audit of private per-character data.

* Maze was an explicit unsupported boundary. The pinned content already contains a complete static maze with four native entry positions, directional doors, a shrine, native rewards and a native return. All four starts now have native integration coverage. This does not imply support for arbitrary future maps.
* Big Fish normally executes as a nested procedure under `[label,macro_event_fishing]`. Matching only the outer script's filename missed its actual inventory deletion, although the old direct-procedure fixture passed. Also, its legitimate thrown tool can land beyond the narrow Fishing circuit. The new fixture reproduces the ordinary Net click, native nested macro selection and deletion, rather than calling Big Fish directly.
* An attempt is not a successful activity switch. Same-skill site recovery should leave the switch counter at zero. Separately, blocked-route/exhaustion selections of a different activity were omitted because counting required the inactivity-only branch. The corrected counter includes those recovery selections. Confirmation still requires a real native stat increase at the selected training site. The supplied aggregate cannot identify which of the 63 attempts selected or completed a relocation; no per-character history is inferred.
* The old geographic fields describe small Wander admission/assignment areas. They do not describe the regional training map. Being outside those boxes is not a route failure. Reporting now separates physical region, registered training sites, assigned-site presence, mapped journeys and native event areas. Travel permission is unchanged.

## Changes and safety

`MazeRecovery` observes nearby locs and native collision, remembers visible walk edges, explores toward the centre and sends ordinary walk/Open/Touch inputs. It never reads private door-direction parameters, changes collision, writes an event variable, supplies a reward, or assigns a position. Public native wrong-way dialogue rejects a door side. Transient cancellation gets bounded retries. Discovery/input budgets, a 4,096-tile map limit, two attempts per observed door side, two shrine inputs, 64 total event inputs and 1,200 active event ticks bound recovery.

Resumption requires the issued shrine's exact native script/loc identity, its finished execution, actual native inventory reward operations, the finished native map-zone exit, a cleared event flag, return to the native recorded origin, unchanged bank slots and XP, and protected inventory reconciliation. A cleared flag or pre-existing outcome is insufficient. Native scripts alone open doors, move across their thresholds, award items and return the player. Missing reward/root/exit evidence retains intervention. Rewards overflowing inventory follow unchanged native ground-delivery behavior.

The new inventory hook observes successful native `INV_ADD`/`INV_DEL` operations and their actual quantities/call stack; the underlying transactions are unchanged. Big Fish loss requires its exact nested pinned procedure and a one-tool deletion. Pickup is restricted to the owned observed item, a 15-tile excursion around the loss position, native accessible tiles and existing threat checks. The controller returns to the loss position before resuming. Expired drops permit the existing native banking dependency only if the exact tool already exists in the bank; otherwise intervention remains. No production purchase or equipment progression system is added.

Active event intent is saved on native logout. Maze logout/reload preserves the global input/time budget and re-observes the actual room; it does not restore a completion receipt. The old unsupported-Maze hold is eligible for this newly implemented capability only inside the native room. Integrity/death/other critical holds stay closed. A Big Fish restart lacking its in-memory loss/termination evidence remains held. Death in an unresolved Maze still requires intervention.

Reports expose unproductive attempts, recovery site selections, same-activity native recoveries, cross-activity selections, confirmed cross-activity recoveries and pending native progress. Hourly anonymous exports retain these separate counters and geographic contexts. Existing native population coverage, intervention transitions, sampled trends, full-run tick statistics and save/ownership validation remain intact.

The overlay recognizes the exact published `c23abb4` source fingerprints, including the new observational inventory overlay's pristine predecessor. Upgrade regressions preserve private save bytes and reject unknown inventory/NPC edits. Authentication, SQLite ownership, upstream pins, Cooking, protected banking, death verification and ordinary goal selection retain their existing rules.

## Validation

**222 unique parent/native cases passed**: 76 parent/overlay/reporting tests, 38 existing registered native groups, 86 recovery/Cooking/regional activity cases, and 22 new Maze/Fishing/relocation scenarios. The initial runs had one parent fixture fingerprint failure, one outdated unsupported-Maze restart fixture failure, and one unseeded guard-combat `TARGET_INTERRUPTED` failure. Only affected tests were rechecked after correction. The restart case now persists a critical missing-completion hold and retains every zero-input assertion. Only the failed level-35 guard scenario gets fixed script/movement seed 289; combat rules, food, health and kill requirements are unchanged. Its initially observed retreat remains a legitimate possible native outcome, not a promise that every combat roll produces a kill.

The fresh native build/service smoke, final staged and upstream Engine/client typechecks, pinned source audit, pin verification and 12 isolated client login-key tests passed. Upstream Engine lint has zero errors and 13 existing warnings. Full staged lint remains failed at **662 existing errors and 15 warnings**; four new indentation findings were corrected before the final check. The unchanged client's two previously documented full-suite login-key failures remain disclosed; its full suite was not rerun.

[Check receipt](evidence/endurance-recovery/maze-fishing/checks.json), [22 new native scenarios](evidence/endurance-recovery/maze-fishing/native-maze-fishing.json), [73 recovery scenarios](evidence/endurance-recovery/maze-fishing/native-recovery.json), and [restart hold cases](evidence/endurance-recovery/maze-fishing/restart-holds.json) retain anonymous evidence. The earlier 86/38-case runtimes differ from the final `TrainingSites.ts` only in whitespace; final build, typecheck and all 22 new native cases use the final gameplay bytes. One banked-tool receipt was rechecked after refining its output to distinguish pickup from bank replacement; native assertions were unchanged. These are focused tests, not real-time population performance or four-hour acceptance. No population campaign was started or supervised in this task. Acceptance of this corrected revision remains pending independent execution.

The new fixture starts with an unchanged, freshly provisioned native save. It does not write progression into that registered save. Actual native ticks advance without sleeps in world/NPC/controller/player/zone/info/scene/cleanup order; asynchronous world-worker/network behavior is excluded. Logout tests use native admission/removal and serialization with captured transport/save acknowledgements, not real network authentication. Existing SQLite/native persistence regression groups separately cover ownership and save failures.

Coverage includes all four entry positions, repeated Maze completion, native wrong-way rejection, canceled input, missing completion receipts, restart with preserved retry budget, exhausted retry limits, actual nested Big Fish, canceled pickup, missing/unobserved tools, wrong receipt source, missing termination, expired drops, restart safety, and native XP after supported recoveries. The cross-activity test injects coordinator route/site exclusions, then requires ordinary navigation and native Fishing XP; the injected exclusions are not evidence that a real resource was depleted. Existing resource tests cover actual native depletion/regeneration and same-skill relocation.

The banked-spare fixture funds a real shop purchase with an actual Maze coin reward, walks and uses native shop/bank inputs, lets the native Big Fish drop expire, and requires native bank withdrawal followed by Fishing XP. It adds no acquisition automation to production.

### Reproduce focused fixtures

Use Node 24+, the pinned dependencies installed by `bash scripts/install.sh`, stopped listeners and **new** external paths. No existing world or evidence path is reusable.

```sh
export HALLUMINA_RUNTIME_DIR=/tmp/hallumina-pr17-maze-unprovisioned-NEW
node scripts/runtime.mjs prepare --disposable-playerbots
HALLUMINA_TEST_PLANNING=1 node scripts/regional-test-setup.mjs
node scripts/runtime.mjs build
node --import ./engine/node_modules/tsx/dist/loader.mjs --test --test-concurrency=1 \
  scripts/endurance-recovery.integration.test.mjs \
  scripts/native-cooking.integration.test.mjs scripts/regional-activities.integration.test.mjs
node scripts/runtime.mjs smoke

export HALLUMINA_RUNTIME_DIR=/tmp/hallumina-pr17-maze-registered-NEW
node scripts/runtime.mjs prepare --disposable-playerbots
HALLUMINA_TEST_PLANNING=1 node scripts/regional-test-setup.mjs
node scripts/runtime.mjs build
node scripts/accounts.mjs init --offline-sql
node scripts/playerbots.mjs create --batch native-follow-up-fixtures --count 15 --seed maze-fish-native-v1
HALLUMINA_EVIDENCE_DIR=/tmp/hallumina-pr17-maze-receipts-NEW \
  node --import ./engine/node_modules/tsx/dist/loader.mjs --test --test-concurrency=1 \
  scripts/maze-fishing.integration.test.mjs
node --import ./engine/node_modules/tsx/dist/loader.mjs --test --test-concurrency=1 \
  scripts/random-event-regressions.integration.test.mjs scripts/regional-planning.integration.test.mjs \
  scripts/playerbot-activity-recovery.test.mjs scripts/playerbot-productivity.test.mjs \
  scripts/playerbot-safety.integration.test.mjs
```

The 15 identities are independent fixture prerequisites; this does not run a population campaign. The contention group uses captured admission to exercise its scheduler limit.

## Independent four-hour acceptance

After fetching the final commit reported with this change, detach at that **exact full SHA** in the source checkout. Do not overlay the persistent world to run acceptance. The existing wrapper rejects existing runtime/evidence directories and a dirty checkout, prepares fresh keys/accounts, provisions 100 disposable authenticated characters and performs the genuine 14,400-second hold, tick-level population coverage and complete native save/logout/ownership validation.

```sh
cd /home/admin/hallumina-pr15-bake-src
git fetch origin feat/autonomous-endurance-recovery
git checkout --detach FINAL_COMMIT_SHA
node scripts/verify-upstreams.mjs
export HALLUMINA_RUNTIME_DIR=/home/admin/hallumina-pr17-maze-four-hour-NEW
export HALLUMINA_EVIDENCE_DIR=/home/admin/hallumina-pr17-evidence/maze-four-hour-NEW
bash scripts/run-endurance-four-hour.sh
```

Use a fresh identifier instead of `NEW` on every run. The pinned toolchain/dependencies and free configured listeners are prerequisites. Inspect the anonymous summary alongside `campaign.json`, native coverage, hourly productivity, intervention reasons and exact saves; performance or productivity acceptance is not established by simulated ticks.

## Persistent VM deployment remains approval-gated

After independent acceptance and explicit deployment approval: stop the persistent world normally; verify complete native saves/logouts and no SQLite ownership; create and verify a stopped-world backup of the runtime, source revision, account/ownership databases, native saves, private keys/configuration, assignments/plans/recovery journals and evidence. Use this exact validated source revision and the code-only overlay installer below. Its preflight recognizes the published `c23abb4` installation and refuses unknown edits. Keep persistent keys, account ownership, character saves, plans and configuration; do not copy a disposable runtime into it. Verify pins/overlay fingerprints before restart, then audit native saves, ownership and resumed goals. Preserve the backup for rollback. This task performs none of those deployment operations. After those prerequisites and approval, the installation command is:

```sh
export HALLUMINA_RUNTIME_DIR=/home/admin/hallumina-pr15-bake-world
node scripts/playerbot-overlay.mjs install /home/admin/hallumina-backups/pr17-maze-code-NEW
(cd "$HALLUMINA_RUNTIME_DIR/engine" && node node_modules/typescript/bin/tsc --noEmit)
node scripts/playerbots.mjs audit
```

The installer takes an additional full stopped-world backup and verifies byte/mode preservation of native data, databases and playerbot intent. Keep the full backup and source/configuration revision for rollback; code rollback must preserve any newer native progression. See also the [existing backup/rollback mechanics](fishing-mining.md), whose historical PR8 checkout references do not apply to this revision.

Remaining holds are intentional when source/ownership/inventory proof is missing, routes are unsafe, tools are unavailable, an event overlaps another unresolved event, or death/restart interrupted verification. Mime's existing public-animation/native-input support is unchanged; unobserved or unsupported event states still require intervention. No PR #18 equipment or area expansion is included.
