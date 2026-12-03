# World navigation validation and recovery

The default-off implementation has completed the applicable authenticated
acceptance and regression checks below. Edgeville's unsafe level-3 landing is an
explicit source-backed capability gap. Every attempt preserves real native
outcomes; all three upstream pins remain unchanged. Historical checkpoints below
retain earlier pending states and failures for recovery.

## Acceptance matrix

| Check | Result | Evidence / boundary |
| --- | --- | --- |
| A. Native connectivity | PASS | Reproducible index, native collision models, connected/disconnected graph checks |
| B. Surface travel | PASS | Exact Draynor -> Varrock arrival beyond legacy corridors |
| C. Native obstruction | PASS | Native Morgan door handlers and verified collision outcome |
| D. Locked obstacle | PASS | Isolated room refused; one plan, no movement, preserved save |
| E. Level transition | PASS | Native Morgan stairs, exact descent and safe return |
| F. Edgeville | Explicit gap | Source-backed entrance/interior/exit; level-3 landing fails spider risk policy |
| G. Additional NPC source | PASS | Native Man kill, private bone pickup, native Draynor deposit |
| H. Bank and original source | PASS | Derived original Man spawn; native bank and return journeys |
| I. Dynamic obstacle | PASS | Native Close after Open; one replan and stable safe stop |
| J. Random event | PASS | Native Genie interruption, suspension and fresh safe route |
| K. Lost supplies / unsafe interruption | PASS | Genuine food exhaustion, retreat, preserved items/XP and pending goal |
| L. Restart | PASS | Exact native position/containers/XP/equipment and fresh destination plan |
| M. Human compatibility | PASS | Cow combat/food, chicken/private loot, competition, gate, bank and logout |
| N. Mixed 25 | PASS | Same saved cohort retry; continuous 900000 ms and all native autosaves required |
| O. 100 Wander | PASS by preserved campaign + continuation | Ten unchanged frozen phases plus full final browser phase; original FAIL retained |
| P. Performance | PASS for measured workload | Offline construction/query evidence plus full-duration native tick/budget observations |

Build/guard checks: exact upstream pins; stock and strict staged Engine typechecks;
pinned Engine/Content build; rs2b0t typecheck (0 errors);
20 focused graph/runtime/activity/movement checks; 16 other parent checks; and
16 fresh registry integration cases all pass. An initial registry invocation
without an external runtime failed its setup guard before touching persistence;
the complete fresh-runtime retry passed. Isolated cache/web/native-handshake
startup and graceful shutdown smoke also pass for the final implementation.

## Completed checkpoints

1. Source audit: `25ead9a`.
2. Reproducible regional graph and bounded queries: `564ab0e`.
3. Exact native walking legs: `9cda3ec`.
4. Native environmental actions and transition receipts: `000e85d`.
5. Durable destination intent and per-character lifecycle: `7068344`.

Graph tests and byte-identical index regeneration pass. Staged strict Engine
typecheck passes. The native collision/model fixture checks exact endpoints,
height mismatch rejection, intermediate safety, shared input/discovery tokens,
pause/resume/cancel and approach-state selection. These offline checks do not
prove authenticated gameplay, native script completion, item acquisition,
banking, random events, death, restart or human compatibility.

## Disposable workspace

Repository: `/workspace/hallumina-r289`.
Offline native index/model runtime: `/workspace/hallumina-navigation-audit`.
This runtime has fresh keys and no accounts. Build output:
`/tmp/hallumina-navigation-build.log`; model output:
`/tmp/hallumina-navigation-model.log`; index reproduction output:
`/tmp/hallumina-navigation-index-check.log`.

No acceptance supervisor is running at this checkpoint. Before any lengthy test,
commit/push the tested implementation, freeze its source hash, and record exact
runtime, process and observer/result paths here. A later session must inspect
those paths and running processes before launching a campaign.

## Findings preserved during implementation

Initial graph generation omitted implicit ground tiles with no textual MAP
record and overcombined hazard envelopes within native zones. Native Engine
loads those implicit ground tiles. Generation now includes the pinned ground
map extent and splits components at hazard/multicombat boundaries. It does not
weaken native collision or aggression. Falador-farm chickens overlap an
aggressive envelope for a level-3 character; they remain ineligible. A safe
graph path to northeastern Lumbridge chickens is an unaccepted candidate.

Initial strict typecheck caught a duplicate diagnostic field and use of a
protected native collision accessor. Those were corrected to use the public
native NORMAL strategy. Guarded overlay installation correctly refused an
unrecognized intermediate staged support hash; explicitly recorded development
hashes allow upgrading only the known implementation. No save was changed.

## First authenticated campaign checkpoint

Runtime: `/workspace/hallumina-navigation-auth`; 25 native identities were
provisioned through the existing resumable CLI. Initial provisioning caught the
import-order cycle described above before any character entered the world.
After restoring the original import evaluation order, the native model passed
and provisioning resumed without resetting the world or its database.

Next supervisor: `scripts/world-navigation-campaign.mjs`. It creates exactly one
`navigation-campaign.lock` with its PID and writes external
`/workspace/hallumina-navigation-auth-navigation-TIMESTAMP.json` plus matching
`-server.log`. Inspect those paths and the lock before resuming. The source
hashes in each result freeze the staged implementation. Planned acceptance:
real authenticated surface walking, individual pause/resume, native Morgan's
stairs, exact destination, native logout/save, unchanged items/XP and clean
shutdown. No PASS is claimed before that result exists.

### Attempt 1: failed safely; native progression retained

Frozen source `4a3f05b` genuinely authenticated, walked across the surface,
paused/resumed, opened Morgan's native door, invoked `[oploc1,stairs]` from
`stairs.rs2` and arrived at the script's exact level-one destination. The
existing random-event movement classifier then treated the legitimate stair
relocation as an unsupported event. This is a **FAIL**, not completed acceptance.
Anonymous observations and the receipt are retained in
`docs/evidence/world-navigation/attempt1-transition-event-failure.json`.

The operator requested a native drain: one acknowledged logout, zero failed
saves and zero unresolved sessions. Server shutdown exited 0. The character's
actual upstairs save was preserved. The supervisor's final socket error occurred
after this controlled stop; the retained annotation identifies the earlier
classification failure. No campaign remains running.

The correction accepts an ordinary navigation relocation only when the pending
visible operation has a successful matching native script receipt, the actual
origin and destination match its source-backed edge, no event/death/penalty
owns the movement, and the bounded receipt is consumed once. Other relocations
still enter the existing event/intervention path. Active native events now
explicitly suspend navigation without discarding its durable destination.

Resource integration separately indexes spawn provenance and queries bounded
safe source/bank/return paths. It retains the level-2 native melee ceiling,
live target ownership, food, private banking and item-conservation guards.
Offline source-model selection passes, including a source-backed rat capability
and rejection of Chaos Druids; this is not an authenticated acquisition PASS.

### Native return through stairs and a door: PASS

Source `5444dfe` loaded the retained upstairs save, descended using the separate
native stairstop handler, opened the native door, paused/resumed and reached
the exact Draynor bank-area destination at tick 78. Both native interactions
were verified; no unknown event, failed leg, oscillation or replan occurred.
Inventory and XP were unchanged. Logout acknowledged, SQL owners returned to
zero, and native shutdown exited 0. Complete anonymous observations and native
save comparisons are in `native-stairs-return.json` under the evidence directory.

### Next frozen acceptance checkpoint

`scripts/world-navigation-acceptance.mjs journey` uses the same external runtime,
its exclusive `navigation-campaign.lock`, and a source-backed Varrock bank tile
outside legacy travel permissions. With `HALLUMINA_NAVIGATION_RESTART=1` and
`HALLUMINA_NAVIGATION_EVENT=genie`, it natively logs out during the journey,
restarts from the saved position, verifies fresh planning and handles a native
Genie interruption. Each process has separate native mutation receipts and
conservation checks. No completion is claimed until the external
`hallumina-navigation-auth-navigation-journey-TIMESTAMP.json` reports PASS.

The `acquire` and `mixed` modes use the same single-owner guard and private
ordinary controls. The full mixed hold defaults to 900,000 ms, with all 25
authenticated characters continuously active, native accounting and clean drain.
Inspect the lock, result and recorded PIDs before any resumption.

### Full legacy population regression checkpoint

Run the unmodified `scripts/playerbot-population-acceptance.mjs` only against
NEW `/workspace/hallumina-navigation-wander100`. Results live in
`/workspace/hallumina-navigation-wander100-evidence/result.json`; each phase and
server log is retained there. This is separate from the navigation runtime and
uses the legacy default ports. Check those results and running processes before
resuming; never recreate an existing runtime. Its six sustained loads remain
1/5/10/25/50/100 and all original human/client/restart phases remain enabled.

### Frozen legacy rerun after source-drift refusal

The first full legacy campaign passed sustained loads 1/5/10/25/50/100 and the
ordinary two-browser phase, then its later restart correctly refused a changed
parent support module. Its final result remains FAIL; see
`wander100-attempt1-source-drift.json`. No save was reset.

Rerun from immutable detached checkout
`/workspace/hallumina-navigation-frozen-65f62da` at `65f62da`, with its own exact
pinned submodules and copied frozen dependencies. The NEW runtime is
`/workspace/hallumina-navigation-wander100-frozen`; inspect
`/workspace/hallumina-navigation-wander100-frozen-evidence/result.json` and
`/tmp/hallumina-navigation-wander100-frozen.log` before any resumption. This
keeps ongoing navigation-only edits from affecting the unmodified legacy
supervisor's subsequent restart guards.

### Native resource acquisition checkpoint

Next single-owner command on `/workspace/hallumina-navigation-auth`:
`HALLUMINA_NAVIGATION_EQUIP=1 node scripts/world-navigation-acceptance.mjs acquire`.
The private selected identity is character ordinal 3, with an ordinary revisioned
one-bone resource goal. It owns its original starter bronze sword and wooden
shield; test preparation may wield those through native inventory actions and
verify the actual inventory-to-equipment transfer before normal Combat resumes.
No item, HP, XP, position, collision or save injection is permitted.

Output pattern:
`/workspace/hallumina-navigation-auth-navigation-acquire-TIMESTAMP.json`, matching
server logs and the exclusive runtime `navigation-campaign.lock`. The result
must show a native kill, private drop collection, native deposit, completed goal,
exact receipt-backed inventory/XP deltas, acknowledged save and clean shutdown.
Do not launch another supervisor against this runtime while its lock/PIDs live.

### Acquisition attempt 1: native kill/drop PASS; banking integration FAIL

A genuine authenticated Man kill granted native Attack/Hitpoints XP and a private
bone drop. The character collected that bone and walked to Draynor with its
owned equipment and both starter foods intact. Banking returned BANK_UNREACHABLE:
the chosen approach was safe, but its booth failed the unchanged Banking safety
predicate. The safe booth's initially selected anchor was behind an inaccessible
counter. Both mismatches are retained in
`acquire-attempt1-bank-policy-failure.json`, including native mutation receipts,
actual saved progression and the acknowledged safe drain. No earned item was
reset or injected.

Selection now applies Banking's existing booth-safety predicate and prefers a
source-connected public interaction anchor. Both directed journeys are still
independently checked. Banking itself and its transfer/protection rules are
unchanged. The same character's goal is extended to two owned bones, preserving
its first earned bone, XP and equipment. The retry must bank that earned item,
complete another native acquisition and deposit it through the normal interface.

### Preserved supply exhaustion and browser continuation

The banking retry at `29ed722` deposited the already-earned bone through the
native interface and returned to another native source. It consumed both owned
starter foods in a genuine fight, retreated, banked safely and stopped with
`INSUFFICIENT_FOOD` among the resource rejection reasons. The second bone remains
pending. The acquisition campaign is still FAIL. It was explicitly drained and
stopped after persistent supply exhaustion; its later control-socket error is
not an acquisition PASS. `native-supplies-exhausted.json` independently checks
all native item/XP deltas against script receipts and the exact saved round trip.
No supplies, XP, equipment or position were reset. This covers acceptance K's
unsafe-interruption alternative without manufacturing a death.

Dynamic source areas now follow the native `wanderrange`, capped at 16 tiles
(at most 25 discovery zones), rather than one 8x8 graph component. Every actual
combat approach still uses unchanged native ownership, level, collision and
route safety checks. Offline source-model and graph checks pass.

Frozen 100-Wander phases 1–10 passed, including all sustained populations,
two-human compatibility and scheduled native shutdown/restart. The last phase
initially failed because the original browser login form had not opened. The
browser harness now observes the native title state before typing. Native and
rs2b0t login/logout retries pass against the same preserved frozen runtime with
five bots. MultiBox continuation is pending. The original FAIL evidence remains.

Next acquisition uses untouched anonymous character 2 and an ordinary revisioned
one-bone goal. Character 3 remains saved with its earned bone and exhausted food;
it is not recreated or replenished. Inspect the exclusive campaign lock, result
and PID before starting or resuming any acceptance supervisor.

The mixed acceptance supervisor now verifies all 25 native autosaves on disk,
continuous population, fresh native progress/deposits, the last 100 ticks of
Wander movement, complete native item/XP accounting and shared budgets. Its
read-only fixture records every world tick and each navigator's bounded metrics.
The dedicated mixed cohort is NEW `/workspace/hallumina-navigation-mixed25-r1`,
ports 18300–18303, prepared with untouched native starter supplies. It does not
replace or reset the preserved supply-exhausted character in the other world.
An earlier setup stopped before creating accounts because disk space ran out;
its partial directory and setup log remain. Identical immutable backup source and
pack files were deduplicated, preserving every backup path and all private data.

`playerbot-browser-continuation.mjs /workspace/hallumina-navigation-frozen-65f62da`
repeats the complete final three-mode phase with five confirmed active bots,
fresh frozen server processes, native drains and zero unreleased ownership. It
requires the earlier ten phases to have passed and preserves their failed result.

### Authenticated source and legacy continuation PASS

`native-additional-source-bank.json` records character 2's genuine native Man
source selection, one kill, private bone pickup and native bank deposit. Both
starter foods remain owned; native Attack/Hitpoints XP increased by 320/104
tenths. All item/XP deltas match native script receipts, exact native save
round trips pass, all logout saves are acknowledged and SQL owners return to
zero. This is a new acquisition from an additional source, independent of the
preserved failed character-3 attempts. Returning to a source for another kill
is separately required by the mixed cohort's first two-item goal.

`wander100-browser-continuation.json` is PASS for the complete final three-mode
phase: original native client, rs2b0t and actual MultiBox. Each has five confirmed
active autonomous characters before and after browser actions, a fresh frozen
server process, clean native drain/shutdown and zero unreleased owners. Combined
with the unchanged frozen campaign's first ten passing phases, all original
legacy phases have passing observations. The original campaign FAIL is retained
because its initial native title click was not consumed; it is not relabeled.

Next authenticated blocked case uses the pinned locked door at 3216,3381
(`maps/m50_52.jm2:5819`, `locked_doors.rs2`) and the isolated destination
3214,3381. Native source/model confirms that the visible Open handler leaves it
locked and no supported graph connection enters its component. The blocked
supervisor requires one plan, zero movement attempts, 20 stable native ticks,
unchanged actual position, receipt-backed save integrity and normal logout.

The locked-room authenticated run is PASS in
`native-locked-route-blocked.json`: one graph search, NO_SUPPORTED_PATH, zero
walking attempts, exact saved position unchanged over 20 native ticks, conserved
items/XP, acknowledged saves and released ownership. Its first harness attempt
asserted before the normal admission delay ended; that FAIL and clean drain are
retained in `locked-attempt1-admission-timing.json`. The corrected check waits for
the first controller plan while still requiring no movement or repeated searches.

The next dynamic-obstacle case uses a test-only ordinary visible Close action
on a generic straight door immediately after the navigator's verified Open.
The same authenticated character invokes Close through `locationAction` under
its existing shared budget; the native script alone changes collision. The
fixture records the native Close receipt and closed location, then requires
bounded replanning and stable arrival or a safe blocked state. There is no
collision/location injection, coordinate change or controller-state rewrite.

### Mixed attempt 1 and registered gathering-bank integration

The first mixed campaign was deliberately cancelled after a Woodcutting banking
failure; it remains FAIL. All 25 native outcomes, every item/XP delta, exact save
round trips, acknowledged drain and exit 0 are independently verified in
`mixed-attempt1-gather-bank.json`. Its first combatant earned two kills with a
native bank deposit and a return to a suitable chicken source; the others each
killed and deposited once. No character, food, earned resource or XP was reset.

At 3084,3289 the unchanged native direct bank route crosses a forbidden tile.
The existing guard correctly rejects it. With navigation opted in, Woodcutting
now independently plans a safe graph approach and return to a booth inside its
already-registered Draynor bank area before reusing unchanged Banking transfers.
Default gathering circuits and default-off behavior remain intact. The offline
native regression explicitly requires the old unsafe shortcut to stay rejected.
Strict staged typecheck, source model, 20 focused/graph checks and isolated
native startup/shutdown smoke pass for this integration.

Retry the SAME `/workspace/hallumina-navigation-mixed25-r1` after guarded stopped
overlay upgrade. Ordinary revisioned resource goals extend each combatant's owned
quantity by one; all real saves/banks/equipment/XP remain authoritative. Require
a fresh continuous 900000 ms hold and all original autosave/progress/deposit,
budget, conservation, save acknowledgement and shutdown assertions. Do not
launch duplicate supervisors; inspect the lock and timestamped result first.

Dynamic native closure is PASS in `native-dynamic-door-recovery.json`: the
navigator's Open was followed by the character's visible Close, with an exact
native `[oploc1,_door_opened]` receipt and closed location. One replan and one
bounded failed leg ended at NO_SUPPORTED_PATH; there were zero oscillations,
no extra movement/transition bypass, and native accounting/save checks passed.

### Live retry checkpoint

Mixed retry is frozen at `22dc1b6` with PID 28516 and output
`/workspace/hallumina-navigation-mixed25-r1-navigation-mixed-1796323903322.json`;
log `/tmp/hallumina-navigation-mixed25-retry.log`. Its earlier cohort/native
progression is preserved. Inspect its exclusive navigation lock before resuming.

Human compatibility's cow/damage/Eat/retreat/logout phase passed. Its chicken
competition observation timed out with the old fixed pen bounds; this FAIL is
retained in `human-attempt1-source-area.json`. The fixture now observes the real
controller's bounded source area and the browser selects an eligible native
Chicken inside it, preserving all original ownership/private-loot assertions.
The continuation explicitly requires the earlier passing food phase and reuses
the same human saves; no food is restored to replay that phase. It adds failure
browser snapshots for diagnosis. Current private logs are
`/tmp/hallumina-navigation-human-continuation.log` and matching `-server.log`;
results are timestamped `/workspace/hallumina-navigation-auth-combat-human-*`.
The original result remains FAIL; only completed continuation checks may pass.

Human continuation PASS is retained in `native-human-compatibility.json`, together
with its prior food-phase evidence and failed attempt. It verifies genuine human
Chicken combat/XP, private pickups, bot refusal of an eligible contested NPC,
private and already-picked object refusal, ordinary gate use, native bank deposit
and logout. Both human accounts and the bot drained to zero; shutdown exited 0
and SQL login owners returned to zero. All human supplies/progression remain saved.

For acceptance H's exact original-source wording, the additional-source evidence
identifies native `man` in component 2839 and Draynor's selected safe booth.
`world-navigation-bank-return.mjs ACQUISITION_RESULT` derives its original spawn
from the same pinned index and verifies exact bank -> original-spawn journeys,
with real logout/save/restart between durable goals. It does not author routes
or alter native coordinates. The private `/workspace/hallumina-navigation-auth`
world is stopped; this two-step check holds `bank-return.lock` and each child
uses the usual navigation-campaign lock. Inspect its timestamped `-bank-return-`
result, PIDs and logs before any resumption.

### Final mixed and original-source return PASS

`native-mixed25.json` records a continuous **900077 ms** at exactly 25 active
characters: 3 Woodcutting, 3 Fishing, 3 Mining, 3 Combat and 13 Wander. Every
activity progressed and banked; Wander moved during the final 100 ticks. All
25 native autosave requests were verified against the bytes written by the
native login service. All 25 final item/XP deltas match script receipts, native
save round trips are exact, no save acknowledgements failed, no sessions were
unresolved, SQL ownership returned to zero and shutdown exited 0. The same
cohort's earlier earned resources, equipment, food and XP were retained.

`native-original-source-return.json` independently derives the accepted Man
spawn at **3223,3240,0** from `maps/m50_50.jm2:9687`, reaches the selected
Draynor booth approach exactly, then returns to that exact original spawn.
Both journeys pause/resume, use ordinary walking and native save/restart,
conserve items/XP and release native ownership. This supplements the resource
controller's acquisition -> bank -> suitable source -> further kill sequence.

`native-mixed-performance.json` contains every recorded native tick, graph/query
measurements, CPU/RSS samples, all navigator journeys, per-character attempts,
replans/stuck/oscillation counts and route/discovery utilization. Across 1530
observed ticks, processing mean/p95/p99/max was **29.88/60/157/508 ms**, with
**zero** ticks exceeding 600 ms. The workload made 375 graph queries at mean/
p95/p99/max **1.95/5.86/9.48/14.42 ms**. All 375 fit the bounded timing window.
Process CPU samples averaged 7.90%, maximum 70.68%; peak RSS was 1073659904
bytes (about 1024 MiB), including native Engine and the acceptance observer.
The 33 navigator plans made 520 native route attempts with zero replans, failed
legs, stuck detections or oscillations in this passing run. Six passage
transitions were verified against native state: one native Open input and five
traversals of an already-open passage. The shared budgets remained 4 route
requests and 2 discoveries per tick.
These are observations for 25 mixed characters; the 100-Wander regression does
not imply 100 simultaneous world navigators have been measured.

Final validation commands include pinned regeneration `--check`, stock/staged
Engine typechecks, the pinned Engine/Content build, isolated native startup/
handshake/clean shutdown smoke and the focused graph/runtime/activity/movement
checks. The earlier rs2b0t invocation printed Bun usage rather than checking
code; the corrected `bun run typecheck` in the pinned rs2b0t directory completed
`tsc --noEmit` successfully. Both command outputs remain in the workspace.

All acceptance servers are stopped after acknowledged native drains. Preserve
external worlds and their private keys/databases/saves; no production deployment,
upstream pin update or automatic merge is part of this work.
