# Resource acquisition validation

## Final review status — 2026-12-03: PASS

Existing PR #11 is ready for review. Frozen implementation and acceptance source:
`d942ab728db76d78fcfb82d2ccc56fa8d04ccda4`. Later commits contain documentation and
anonymous evidence only. No acceptance work remains pending. Do not merge or deploy
automatically. **Next action: review the existing PR #11.** The historical progress
and failed attempts below are retained as history, not current next actions.

| Requirement | Final supported result |
| --- | --- |
| Pinned NPC drop knowledge | PASS: identical artifact reproduced; 1,596 definitions, 234 death entries, 1,486 mapped NPCs, 15,035 emissions, 268 explicit unresolved analyses |
| Independent extraction tests | PASS: 5; conditional/unknown probabilities and unsupported routes stay explicit |
| Goals, accounting, reservations and eligibility | PASS: current resource model, including private persistence/isolation, inventory/bank/equipment, full slots, native-loss invalidation and blocked herbs |
| Authenticated acquisition | PASS: preserved sequential feathers → cowhide and independent goals; final mixed cohort independently killed, newly collected and natively banked 15 feathers, 1 cowhide and 3 raw chicken |
| Full mixed population | PASS: exact 3 Woodcutting / 3 Fishing / 3 Mining / 3 Combat / 13 Wander, all authenticated and continuously active for **900,145 ms** |
| Gathering and Wander | PASS: fresh native XP and deposits for all nine gatherers; all 13 Wander characters still moved in the final 100 ticks |
| Native events | PASS: preserved seven-box/Genie goal interruption and native Mime restart/recovery; final mixed Genie/Old Man/Plant resolutions resumed ordinary activity; goal definitions/assignments unchanged |
| Inventory, equipment, death and restart | PASS: preserved genuine full-inventory, native banking/Prayer, equipped loss/death, completion invalidation and process-restart evidence; final all-25 item/XP deltas exactly match native script receipts and equipment is preserved |
| Human and legacy compatibility | PASS: retained ordinary browser combat/loot/banking/competition and default-off legacy results; their input/ownership paths are unchanged |
| Complete 100-Wander regression | PASS: retained all 11 phases, six loads through 100, native shutdown/restart, original client, rs2b0t and MultiBox; changed code is not executed by that default-off campaign |
| Autosave and shutdown | PASS: native tick-1503 autosave under 25 authenticated owners; 25 acknowledged logout saves; zero controller errors, failed saves, unresolved sessions or SQL owners; clean server exit |
| Final checks | PASS: 5 independent index tests, 27 fast checks, current resource/committed-loot/suspended-gathering models, strict staged Engine typecheck, stock Engine and rs2b0t typechecks, native Content build/protocol smoke, exact overlay and all 26 retained native saves |

Primary evidence: `mixed25-final-summary.json`, complete anonymous observations in
`mixed25-final.json`, and `final-checks.json`, under `docs/evidence/resource-acquisition/`.
All source hashes, native progression, events, conservation checks, admission/logout
timings and actual performance observations are included. No credentials, native save
payloads, private databases or private logs are committed.

World processing mean/p95/p99/max: **20.773 / 30 / 46 / 459 ms** across 1,499
full-population ticks; native interval **600 ms**, **0 overruns**. Full-population
process CPU mean/p95/max: **4.443 / 6.420 / 10.201%** (one core = 100%); peak sampled
RSS **1,015.93 MiB**. Cumulative campaign controller dispatch cost: **1,847.899 ms**,
maximum **9.122 ms**; planner cost **23.818 ms** total, maximum replan **4.486 ms**.
Admission including readiness **30.193 s**; all-save drain **3.033 s**. Native
authentication mean/p95/max **603.76 / 610 / 660 ms**, logout **506 / 510 / 510 ms**.
Persisted route/discovery histograms cover 1,459 full-population observations and
stay within budgets **4 / 2**; per-turn assertions never failed. Index retained
heap: **11,734,048 bytes** in a separate explicit-GC measurement; artifact
**9,854,412 bytes**. Population measurements include acceptance instrumentation.

The final default-heap reproduction attempt failed with a Node heap-limit error.
The unchanged command passed with `--max-old-space-size=4096`; both actual outcomes
are recorded. No extraction assertion, source, rate or generated artifact changed.
The pinned rs2b0t suite remains prior evidence: **12,450 pass / 355 skip / 0 fail**;
the client was unchanged, so it was not repeated and no skip was converted to PASS.

Acceptance found and corrected two small integration defects: attribution of a
protected native Mining result after rival depletion, and preservation of an
encounter's committed resource loot policy when food blocks another fight.
Focused regressions fail on old source and pass with corrections while retaining
mutation refusal and the original food minimum. Four failed campaigns and observer
corrections remain recorded. Every earned native save was preserved. The depleted
cow character remains disabled and supply-blocked with its exact saved state;
one normally provisioned native replacement joined the final 25-person cohort
(26 identities retained, exactly 25 enabled).

Limits remain explicit: executable chicken/cow circuits only; no Chaos Druid
farming, unrestricted navigation, quests, new skills or PvP. Unknown/conditional
drop contributions are not fabricated. Food is a reserved supply: no automatic
food production/procurement or invented restock is provided. All upstream pins,
native drop rates, ownership rules and earned progression are unchanged.

## Historical milestone and recovery record

Base: merged PR #10 `9692284`. All three requested upstream pins verified.
Research milestone records native dispatch, ownership, random rolls, shared
herb distributions and conditional/tertiary limits. Frozen dependency installs
passed without modifying upstream manifests or lockfiles.

The pushed native acceptance below covers acquisition, switching, interruption,
restart, human compatibility and the complete 100-Wander regression. Review
readiness still requires the final mixed 25-character campaign, current-source
checks and population performance evidence. Builds and model tests are not
gameplay evidence.

## Drop-index milestone

`node --test scripts/npc-drop-index.test.mjs`: 5 pass. Independent pinned-script
oracles verify category/type dispatch, chicken feather chance and expectation,
cow guarantees, man's 23/512 guam expectation and druid's three herb emissions
summing to 57/512 on member worlds. Conditional rat-tail and quest-mould entries
retain unknown rates. Lexer tests cover comments, strings, ordered branches and
names beginning with digits. Generated coverage includes 1,596 NPCs, 234 death
entry points, explicit unresolved analyses and zero missing dispatch mappings.

`node scripts/build-npc-drop-index.mjs --check` passed the initial artifact
reproduction. The final generated representation uses one compact emission per
line to keep the checked-in data reviewable. Final-source reproduction is
required again before review readiness.

The first isolated staged Engine typecheck and full native Content build passed.
The resource model passed the 15+40=55 / deficit 45 example, independent accounts,
reservations, private atomic metadata persistence, schema/revision/alias guards,
source selection, unsupported herbs and real-container recount after synthetic
loss. These are **synthetic native-model checks**, not acquired native items.
Their initial benchmark used the prior pretty-printed artifact: 15,406,683 bytes,
about 24.3 MB heap growth, 160.3 ms initial load and 0.363 ms planner p95 over 100
warm queries. Final artifact and authenticated population measurements pending.

The initial push was rejected by GitHub GH007 author-email privacy protection.
The unpushed research commit was amended to use the account's GitHub noreply
address and pushed successfully. No repository settings were changed.

## Integration milestone in progress

Private goals, source selection, dynamic native loot/banking and Combat integration
are implemented and default off. The staged Engine typecheck passes. The existing
12 targeted parent tests pass, including reversible overlays and unknown-edit
refusal. Stock Engine and rs2b0t typechecks pass; the complete pinned rs2b0t suite
reports 12,450 pass / 355 skip / 0 fail across 853 files. Native startup/protocol
smoke passes with acknowledged graceful shutdown. Final generated-index
`--check` reproduction passes.

Authenticated acquisition is running on three independent disposable Combat
identities. Observed so far: actual cow kill/damage/food/pickup; native chicken
kills and feather pickup; actual feather deposit; a circuit switch at the shared
Draynor bank through native movement. The unsupported herb identity retains
its goal with man/druid candidates and zero attacks/kills. The complete sequential
and restart/event/population campaigns remain pending; intermediate success is
not full acceptance.

Retained setup failures: initial asset deployment lacked Bun in PATH (rerunning
only deployment after sourcing the prepared toolchain passed); first observer
sent three admissions against a two-in-flight limit (bounded admission retry,
no scheduler change). The broad parent glob had 28 pass and one integration
preflight failure because no fresh runtime was specified. A subsequent preflight
found a missing marker on the model/smoke runtime, whose empty SQLite file was
preserved. Native provisioning integration is rerunning in a new runtime rather
than resetting any database or character save.

## Native acquisition and circuit switching: PASS

`native-sequential-acquisition.json` records three authenticated identities with
1,290 actual position observations. Character 1 earned 5 feathers, deposited them,
switched at native Draynor banking, earned/deposited one cowhide and stopped with
both goals complete. It made 4 native kills and gained 840 Attack / 273 Hitpoints
XP tenths. Character 2 independently killed a cow, banked its hide and stopped.
Character 3 identified man and Chaos Druid herb sources and waited without an
attack or kill. Both known circuits were exercised without any teleport or
position reset. Completion stayed quiescent for 15 ticks. Native save
acknowledgements and zero SQL owners were verified for all three.

## Ordinary human compatibility: PASS

Two ordinary browser clients performed native cow/chicken attacks, genuine damage,
Eat, private loot, bank deposit and logout beside an enabled goal-driven Combat
character. The normal activity was paused through its ordinary safe pause path
while observing competition. Adapters rejected the human's contested NPC,
foreign private drops and already-picked object identities. Evidence includes
`human-native-compatibility.json` and two screenshots. No human receives a planner.

## Partial native goal and restart: initial state PASS, continuation running

The existing character's feather target was raised to 25 while retaining its
actual earned bank contents. It acquired more native feathers, then logged out
partway through; every native save was acknowledged. A complete process restart
compared live initial inventory, bank, XP, equipment, coordinates, goal configuration
and the original immutable activity assignment against the pre-save observation:
all hashes matched before further input (`native-restart-initial-state.json`).
The same goal has resumed. Final continuation/banking is still being observed.

## Conservative extraction and safety corrections

Unanalyzed control-changing statements now prevent exact classification for their
component. Fully resolved shared herb/junk procedures no longer create duplicate
unknown fallback entries. There are 15,035 emission rows over 1,486 mapped NPCs;
268 unresolved definition analyses remain explicit. An unresolved definition
without a known item has no invented item row; it is recorded in the artifact's
`unresolved` analyses rather than as a fabricated drop.

The planner refuses unresolved possible contributions when calculating efficiency.
Validated combat limits live in the route registry. Candidate assessments include
native stats, health, food, equipment and optional outstanding secondary-goal
yields. Every goal has a bounded decision summary, including blocked priorities.
The index loads before opted-in world ticking and status identifies its artifact
hash as well as source digest.

Verified event receipts are projected onto inventory reservation limits, preserving
both essential supplies and legitimate rewards. Unrelated protected mutations
remain refused. Native death reconciliation and live status reads invalidate a
completed goal whose actual owned item has been lost. Synthetic model coverage
now includes full slots, an existing stack at zero free slots, equipped counting,
reserved rewards and completion invalidation after loss. Native loss/full-inventory
campaigns are still pending. These model cases are not claimed as gameplay.

The isolated index allocation check (explicit GC) measured 9,854,412 artifact bytes,
about 11.7 MB retained JS heap and 234.8 ms load time. The separate native-model
query benchmark overlapped extraction work; it is not an isolated population
performance claim. See the final mixed-population evidence when available.

The first full Wander campaign passed its 1/5/10/25/50/100 load phases, including
90 seconds at 100, and human visibility. Its later restart was correctly refused
because support files had changed during the campaign. That failed evidence and
all native saves were retained; the complete campaign is rerun on frozen source.

## Extended native acceptance

The restarted character completed its feather goal and banked 20 carried/new
feathers, retaining its prior 5 banked feathers. All saves acknowledged, zero
owners unresolved (`native-restart-completion.json`).

Seven native Strange Boxes interrupted acquisition after 5 genuine feathers had
already been carried. The unchanged shared solver resolved all seven, received
its legitimate reward, preserved the equipped starter dagger and original goal,
resumed native acquisition and banked 35 feathers. A separate genuine Genie
interruption also resolved, resumed acquisition and banked the larger objective.
No event state/reward/probability was patched (`native-seven-box-interruption.json`
and `native-genie-interruption.json`).

The authenticated inventory campaign collected 12 non-stackable raw chicken,
reached zero free slots, made two native bank trips, buried ordinary bones for
native Prayer XP, retained its essential food exactly and kept its legitimately
wielded starter dagger equipped. A deliberate isolated native jail-guard death
then dropped that dagger. The goal changed from complete to blocked with deficit
1; 12 banked chicken drops remained. Native death animations/scripts, ground-item
conservation and acknowledged save passed. A further process restart preserved
the lost-equipment state, bank, XP, goals and original assignment, with zero new
attacks (`native-inventory-integrity.json`, `native-death-loss.json`,
`native-death-restart.json`).

The initial expiry observer counted object age after removal and could label an
already-picked object as expired. That instrumentation claim is invalidated in
`expiry-observer-correction.json`; owned-count, pickup, banking and equipment
checks are unaffected. The corrected observer records the actual removal tick;
exact native expiry is repeated during the mixed workload.

Per-character opt-out also passed genuine legacy chicken loot and bone burying
while global resource support remained enabled (`native-opt-out-legacy-loot.json`).

The complete frozen-source 100-Wander driver passed all 11 phases: all six load
levels through 100, native movement/visibility, mass save/shutdown, saved restart,
original native client, rs2b0t and MultiBox (`wander100-final.json`). The earlier
source-drift failure remains retained separately.

The read-only native-query microbenchmark measured planner p95 0.117 ms for
feathers, 7.650 ms for 1,276 bone candidates and 0.016 ms for cowhide; native
bounded-zone target selection p95 was 0.008 ms across 1,000 queries. This is a
synthetic query benchmark, not a population result (`query-performance.json`).
The required 25-character native workload and final budget/CPU/tick observations
are running with three distinct Combat goals and the exact requested role mix.

## Recovery checkpoint — 2026-12-03

Recovered existing PR #11 branch `feat/goal-driven-resource-acquisition` at
`f3c318619240a4c33b23db7584c4b62909aeff9a`, matching GitHub. The available Cloud
checkout was an older clean PR #9 snapshot. No uncommitted newer work, running
campaign, private native saves or unpublished mixed result was available. All
seven PR #11 commits and their evidence remain intact. No progression was reset.

**Next action:** initialize the exact pinned submodules and frozen dependencies,
provision a new external disposable acceptance world, inspect and use
`scripts/resource-acquisition-acceptance.mjs mixed`, and retain its outcome.
The required distribution is 3 Woodcutting, 3 Fishing, 3 Mining, 3 independent
resource-goal Combat and 13 Wander characters, held continuously for at least
900,000 ms. Freeze and hash implementation and instrumentation before admission;
do not edit staged runtime source while the population is active. Preserve failed
outcomes and earned saves, drain and shut down cleanly before any correction.
Record native autosave ownership, all 25 acknowledged logout saves, zero SQL
owners, clean process exit, per-character native progression/deposits, events,
inventory integrity and actual performance observations. Then rerun final-source
index/model/fast/build/typecheck/overlay/protocol checks as appropriate, update
this checkpoint and the existing PR description, and push each completed
milestone. The complete 100-Wander and earlier lengthy native campaigns already
passed; repeat only if source changes invalidate them. PR #11 remains draft.

### Mixed instrumentation freeze

Inspection found a harness defect before admission: Woodcutting exposes
`logsDeposited`, whereas Fishing/Mining expose `itemsDeposited`. The old mixed
predicate read `itemsDeposited` for all nine, so it could not recognize successful
Woodcutting banking. The predicate now uses the existing native metric for each
role. The harness additionally requires continuous full population after admission,
stable per-character roles, three distinct resource objectives, native ownership
and autosave, all Wander movement, no controller/inventory errors and exactly 25
acknowledged logout saves. Native event teleports are identified by the existing
event controller's teleport counter when checking movement.

`resource-mixed-campaign.mjs` supervises this existing harness on an explicitly
marked, stopped disposable world. It records source hashes before/after, anonymous
native save round trips, goal/assignment invariance, native item/equipment
conservation, actual performance and clean server shutdown. The read-only batch
save inspector never publishes credentials or native save payloads. No gameplay
implementation changed, so prior frozen-source gameplay and 100-Wander evidence
remain applicable. Required hold remains 900,000 ms. New native provisioning used
3 Combat, 9 skiller and 13 ordinary identities with explicit immutable activity
assignments; goals are feathers (10), cowhide (1) and raw chicken (3).

Next: commit/push this instrumentation, then run
`HALLUMINA_RUNTIME_DIR=/workspace/hallumina-resource-mixed-20261203 node scripts/resource-mixed-campaign.mjs`.
Private logs, database and earned saves stay in that external runtime; the
supervisor writes its durable result to the adjacent `-campaign/result.json`.

### Active recovery campaign checkpoint

The campaign started at `2026-12-03T12:13:00.181Z` on pushed frozen source
`7523c426b369faead4762f2bb766347d2af26b02`. All 25 authenticated and the exact
3/3/3/3/13 population was reached at world tick 42. The full-population hold is
running; no final result is claimed. The 23 fast parent tests passed before
admission, as did frozen installs and the native Content build (12.983 seconds).

**Resume:** first inspect `/workspace/hallumina-resource-mixed-20261203-campaign/result.json`
and the adjacent external `*-resource-mixed-*.json` observer result. Do not start
a second supervisor against a running world. If complete, preserve the actual
outcome and anonymous evidence, verify zero owners/clean exit, then perform final
checks. If interrupted, preserve this runtime's earned saves and private logs;
drain before stopping or correcting instrumentation. Never reset progression.

### Recovery mixed attempt 1: FAIL, safely drained

On frozen `7523c42`, all 25 authenticated with the required roles and remained
active from tick 42 through tick 511. The stricter integrity check stopped the
campaign when Mining character 10 reported `INVENTORY_CHANGED`: one actual copper
ore and 175 tenths of native Mining XP arrived after its target had been
invalidated. The pinned mining script yields via protected `p_delay(0)` before
depletion/reward. Cancellation clears the input but cannot cancel that suspended
native script. Investigation is focused on retaining the pending action's context
until its native result is observed; the unexplained-mutation assertion remains.

The failed evidence is `mixed25-attempt1-failed.json`. All 25 native logout saves
were acknowledged, failed saves/controller errors/unreleased SQL owners were zero,
source/goal/assignment hashes were unchanged, and the server exited cleanly.
Native expiry observation also recorded two genuinely uncollected bone removals.
Every earned item and XP point remains in the external runtime; no save was reset.
Next: isolate the delayed-result race, apply the smallest controller correction,
run a focused regression and typechecks, commit/push, update the stopped runtime
through the guarded overlay installer, then rerun the full 900,000-ms campaign
using the same progressed characters. Preserve completed goals and their items;
raise targets through revisioned goal metadata only if fresh acquisition is needed.

### Mining correction validated; full retry next

The fix retains the invalidated target's attribution context only while its native
script is `ScriptState.SUSPENDED`, cancelling further input immediately. Once the
script finishes, normal counts observe its reward and the stale target is cleared.
The focused synthetic regression fails on the original source, passes with this
six-line correction, and still rejects an unexplained ore/XP increase with no
pending action. The existing gathering failure/progression fixture passes in a
fresh model world; its first run on a progressed character hit the fixture's fresh
inventory assumption and is recorded separately, not reported as passing.

All 23 fast parent checks, five independent drop-index tests, artifact reproduction,
resource-planner/accounting/eligibility model, stock/staged Engine and rs2b0t
typechecks pass. Native Content builds pass. See `mining-correction-checks.json`.
The guarded overlay installer backed up and verified all protected state before
updating the stopped mixed runtime. Three revisioned targets are extended to
25 feathers, 2 cowhides and 6 raw chicken; all 25 native save hashes stayed exactly
unchanged (`mixed25-retry-goals.json`). The full retry must earn and bank new
resources and fresh XP without discarding the failed attempt's progression.

Read-only native script receipts now account for genuine item/XP results that may
finish during native logout after ordinary controller ticking stops. Each source
freeze is unchanged throughout a campaign, and each supervisor writes a unique
timestamped `-campaign-*/result.json`, preserving earlier failures. Final native
save deltas must exactly match observed native script receipts.

This correction affects Fishing/Mining's shared gathering controller. The retry
and focused gathering cases cover that change. Combat, planner, random-event
solver, Wander, native clients and all upstream pins are unchanged; prior native
Combat/event/death/restart/human and complete 100-Wander evidence stays applicable.
No full pinned client-suite rerun is required by this server-only delta; the prior
12,450 passes and 355 explicit upstream skips remain recorded as prior evidence.

### Corrected full retry in progress

Frozen implementation/instrumentation is pushed at `8040324`; the full supervisor
has restarted on the same 25 progressed native saves. Heavy offline checks are
finished before population performance measurement. Fresh isolated native
startup/protocol smoke passed web/cache/configuration and the r289 TCP handshake,
then graceful SIGTERM shutdown with exit 0. The independent smoke Content build
took 17.294 seconds. No corrected mixed PASS is claimed until the complete
900,000-ms hold, native receipt/save integrity and clean shutdown finish.

**Next action:** inspect the latest
`/workspace/hallumina-resource-mixed-20261203-campaign-*/result.json` and its
observer result. Keep source frozen while running. Preserve every attempt and
all earned saves; do not attach another supervisor to this world. On completion,
commit the anonymous result/performance and update this document and PR #11.

### Corrected attempt 2: native Mime movement instrumentation failure

The corrected Mining controller ran without the prior mutation failure. All nine
gatherers earned fresh XP, five had deposited, and both chicken-resource Combat
goals banked their new items. At tick 506 a genuine Mime event teleported
Woodcutting character 4 to its native room. The movement observer sampled after
that native script but before the event controller's next scan updated its
teleport counter, so it reported `Non-native coordinate jump` incorrectly.
`mixed25-attempt2-instrumentation-failed.json` preserves this failed attempt.
All 25 logout saves acknowledged, SQL owners and unresolved sessions zero,
source/goal/assignment hashes unchanged, server exit 0. The character's actual
Mime-room state remains saved; it was not returned or reset artificially.

Only instrumentation is corrected for attempt 3: read-only script receipts now
record native teleport source, tick and endpoints immediately. The movement
assertion requires a matching native event-script receipt with both endpoints
and timing; unrelated, aborted, stale and mismatched receipts remain rejected.
Three focused movement tests cover those cases. All ordinary movement bounds
remain enforced. Combat targets are revisioned to 40 feathers, 3 cowhides and
9 raw chicken for fresh native acquisition on the same progressed saves; every
native save hash stayed unchanged during metadata setup.

**Next action:** push/freeze the observer correction and rerun the complete
900,000-ms campaign. The existing Mime event must resume through native mechanics.
No implementation changed since `8040324`; no prior non-mixed evidence is
invalidated by this observer-only correction.

### Attempt 3: native saved Mime solved; return-source observer corrected

The Mime-room character authenticated, solved its saved native event through
ordinary public emote inputs and returned to its original Woodcutting location.
The verified return receipt at tick 147 had entry `[label,mime_random_emote]` but
final procedure source `chat.rs2`. The observer's event-source-file-only predicate
incorrectly refused it. Attempt 3 remains recorded as FAIL with its native receipt,
saved progression, 25 acknowledged saves, zero owners and clean exit in
`mixed25-attempt3-mime-return-observer-failed.json`.

The observer now recognizes the authoritative native entry name as well as the
final source file, retaining exact endpoint/time/owner matching. Four movement
tests include this shared-procedure return and refusals for unexplained movement.
No gameplay implementation changed. Before attempt 4, targets are revisioned from
actual saved owned quantities plus fresh deficits (10 feathers, 1 cowhide,
3 raw chicken), with all native save hashes unchanged. Next: push/freeze and run
the complete original 900,000-ms campaign again on the same progressed population.

### Attempt 4 running on frozen `08d6cf1`

Started at `2026-12-03T12:40:41.063Z`; all 25 authenticated with the exact required
roles. The implementation still differs from recovery only by the six-line
suspended-gathering correction. The movement observer correction has four passing
focused tests. Three authentic failed attempts are retained with their acknowledged
drains, native save summaries and source hashes; their arrays were compacted with
an exact parsed-JSON equality check to keep the PR reviewable.

**Resume here:** inspect the newest external `-campaign-*/result.json` first.
Leave the source frozen and do not start another supervisor while it is RUNNING.
The required full hold is still 900,000 ms. After PASS, verify saved native deltas
and ownership, preserve anonymous result/performance, rerun the final index/model
checks on identical source, update this document and PR #11, push, then mark the
existing draft ready if all acceptance requirements are supported. Do not merge.

### Attempt 4: full hold/autosave passed, fresh cow acquisition failed

All 25 stayed active beyond the full required hold; all nine gatherers earned new
XP and deposited resources, all 13 Wander characters moved, three ordinary random
events resolved/resumed, native autosave passed at tick 1503 with all ownership
held, and there were no controller/save errors or tick overruns. **Overall FAIL:**
the cow character killed a cow but collected no new hide. It deposited two hides
carried from earlier attempts; the explicit `itemsCollected > 0` requirement
correctly prevented a false PASS. Earlier progress updates overstated that
character's fresh acquisition based on kills/deposits alone.

Diagnosis at tick 1767: one carried food remained, below the unchanged minimum of
two. Replanning dropped the fight's resource plan before its death/loot handling,
so the newly created looter received an empty allowlist. The character safely
banked prior hides, then remained blocked with deficit one. Its actual bank has
zero spare food. The population was deliberately drained for correction: all
25 saves acknowledged, zero SQL owners/unresolved sessions, clean server exit,
unchanged source/goals/assignments. See `mixed25-attempt4-acquisition-failed.json`
and `mixed25-attempt4-low-food-investigation.json`. All earned progression stays.

**Next:** preserve the committed encounter's loot policy through native death,
without relaxing food eligibility for another fight. Add a focused regression,
validate/commit/push, and rerun mixed acceptance on frozen source. The depleted
character must remain preserved and supply-blocked; do not replenish/reset it or
lower the food threshold to manufacture success. Provision a fresh ordinary
native Combat test identity with the existing CLI for the final 25-person cohort,
retaining the earlier identity disabled in the registry with its saves and goals.
This uses legitimate initial native provisioning and preserves all earned state.

### Committed loot correction and final cohort prepared

Combat now records the goal-derived loot policy when selecting its eligible native
target and uses that same policy when the committed encounter dies. A later
food/health replan can still block a new fight, but cannot erase the existing
encounter's legitimate drop allowlist. Legacy Combat still passes no override
and retains its ordinary native loot policy. No food threshold, combat ownership,
drop probability, XP, route or native save behavior changed.

The focused model fails on old source and passes with the correction: after food
falls from two to one and the planner blocks another fight, the committed private
resource drop remains eligible. The full resource model, staged strict Engine
typecheck and 27 fast parent/movement checks pass (`committed-loot-correction.json`).
The corrected model explicitly waits for the planner's normal 30-tick refresh;
an initial test run checked before that deadline and is not claimed as passing.

The exhausted cow character remains disabled with its exact earned native save and
blocked goal retained. One fresh Combat identity was provisioned through the
ordinary native CLI and tutorial-complete state. Registry: 26 retained, exactly
25 enabled. Every earlier native save hash is unchanged, the minimum food remains
two, and fresh feather/cowhide/raw-chicken deficits use ordinary revisioned goals.
See `mixed25-final-cohort-setup.json`. No supplies were injected or replenished.

Next: commit/push this correction, use the guarded stopped-world overlay installer,
then freeze and run the full mixed campaign again. Earlier long Wander/legacy/
human/death/restart cases do not execute the changed resource-policy snapshot;
retain those results. The focused regression and new native mixed cohort cover
the changed behavior. The final status remains draft until that cohort passes.

### Final cohort active on `d942ab7`

The final supervisor started at `2026-12-03T13:07:23.730Z` on pushed frozen source
`d942ab728db76d78fcfb82d2ccc56fa8d04ccda4`; all 25 authenticated. The guarded
overlay update verified protected state, and a fresh isolated current-source
Content build and startup/protocol smoke passed with graceful exit 0.

**Exact next action:** inspect the latest external
`/workspace/hallumina-resource-mixed-20261203-campaign-*/result.json`; do not launch
a duplicate or change source while RUNNING. Verify all three Combat characters
have positive **new `itemsCollected`**, native kills and deposits; earlier owned
deposits alone cannot pass. Require the complete 900,000-ms hold, native autosave,
receipt/save integrity, all 25 acknowledgements and clean shutdown. Then preserve
anonymous final performance/evidence, complete final-source checks, update PR #11
and mark it ready only if the supported criteria all pass. Do not merge.

### Final native mixed campaign: PASS — source `d942ab7`

`mixed25-final-summary.json` and `mixed25-final.json` preserve the complete anonymous
PASS. Exactly 3 Combat, 3 Woodcutting, 3 Fishing, 3 Mining and 13 Wander characters
authenticated and remained active for **900,145 ms**. The three Combat characters
made 2/1/3 native kills, collected **15 new feathers / 1 new cowhide / 3 new raw
chicken**, and deposited those actual resources. All three goals completed and
remained quiescent. Every gatherer earned fresh native XP and deposited resources;
all 13 Wander characters still moved during the final 100 ticks.

Natural Genie, Mysterious Old Man and Strange Plant events resolved and resumed
ordinary activity. Goal definitions and immutable assignments stayed unchanged.
Native autosave at tick **1503** passed all 25 checksum/byte-exact save inspections
while all authenticated owners remained held. All 25 logout saves acknowledged;
native item/XP deltas exactly matched observed script receipts for all characters,
equipment stayed unchanged, failed saves/controller errors/unresolved sessions/SQL
owners were zero, and the server exited cleanly. The control socket and operation
lock were removed. The disabled exhausted actor's native save hash is still exact.
All 26 retained saves passed the subsequent native audit with zero issues.

Full-population processing: **1,499** observed world ticks, mean **20.773 ms**,
p95 **30 ms**, p99 **46 ms**, maximum **459 ms**; native interval **600 ms**, zero
overruns. Main-process full-population CPU samples: mean **4.443%**, p95 **6.420%**,
maximum **10.201%** (one core = 100%). Peak sampled RSS: **1,065,279,488 bytes**.
Controller dispatch total **1,847.899 ms**, maximum **9.122 ms**. All three planners
used **23.818 ms** total, maximum individual replan **4.486 ms**. Native authentication
mean/p95/max **603.76/610/660 ms**; native logout **506/510/510 ms**. Full admission
from observer start (including readiness) **30,193 ms**; complete drain **3,033 ms**.
Persisted budget histograms cover **1,459** full-population observations, with
route usage at most **4** and discovery at most **2**; per-turn guards never failed.
Two genuinely expired, uncollected bones were observed. These measurements include
acceptance instrumentation; they are not uninstrumented production benchmarks.

**Final offline checkpoint:** post-run resource model, committed-loot and suspended
gathering regressions, staged strict typecheck, exact overlay verification and all
26 native saves PASS. The first post-run index reproduction exhausted Node's
default heap (exit 134); it is rerunning unchanged with
`node --max-old-space-size=4096 scripts/build-npc-drop-index.mjs --check`, followed
by five independent index tests and 27 fast checks. No source or artifact changed.
Next: inspect those command results, preserve the actual default-heap failure and
rerun outcome, make the current final status authoritative, push all evidence,
update the existing PR description and mark it ready if checks pass. Do not merge.
