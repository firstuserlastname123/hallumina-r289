# Combat validation

The requested native gameplay, population, persistence and browser scenarios are
validated across retained eligible cohorts. Final recovery code is `0fbf25b`;
later commits contain evidence/documentation. Native-event failures below remain
FAIL, including the original gathering suite's strict Mystery Box comparison.

## Acceptance overview

| Check | Evidence and current result |
|---|---|
| A — Native chicken kill | PASS: real damage, removal, Attack/HP XP and ordinary human observation; [kill](evidence/combat/native-kill.json), [native death animation 57](evidence/combat/native-npc-death-animation.json). |
| B — Health and food | PASS: native cow damage, real bread/shrimp removal and HP recovery, cooldowns, low-food retreat/wait; [food](evidence/combat/native-food.json), [retreat](evidence/combat/native-retreat.json). |
| C — Legitimate loot | PASS: attributed private drops, native pickup and protected other-player ownership; [loot](evidence/combat/native-loot-prayer.json), [human competition](evidence/combat/human-native-combat.json). |
| D — Prayer | PASS: real bones consumed for native Prayer XP; [loot/burial](evidence/combat/native-loot-prayer.json), [18-bone endurance](evidence/combat/complete-endurance.json). |
| E — Bank, restock, return | PASS: owned bread withdrawal, capacity-driven loot deposits, protected equipment and another real kill; [bank loop](evidence/combat/native-bank-loop.json), [complete endurance](evidence/combat/complete-endurance.json). |
| F — Boundaries and interruption | PASS: authenticated closed fence/competition checks, native pause/escape/resume, shared-gate route retry; dead/despawned/replaced identity and expiry are explicitly synthetic; [boundaries](evidence/combat/native-boundaries-browser.json), [model checks](evidence/combat/native-model-regressions.json), [final mixed](evidence/combat/final-mixed-performance.json). |
| G — Native death and lost equipment | PASS: real lethal damage, native respawn, exactly one lost equipped dagger, no replacement, valid save/restart and no-food wait; [death](evidence/combat/native-death.json), [restart](evidence/combat/native-death-restart.json). |
| H — Human compatibility | PASS: ordinary browser combat, observation, private pickup, food, banking and native logout; [human evidence](evidence/combat/human-native-combat.json) and linked scene captures. |
| I — Mixed 25 | PASS on final recovery source: 3 each Woodcutting/Fishing/Mining/Combat + 13 Wander, all 12 new XP, all combatants killed, post-bank kill, 25 acknowledged saves and zero owners; [performance](evidence/combat/final-mixed-performance.json). |
| J — Persistence | PASS: exact complete native load/save round trip, three further kills/XP gains and acknowledged saves on final source; [final restart](evidence/combat/final-native-restart.json). Ordinary owned autosave is separately proven by [complete endurance](evidence/combat/complete-endurance.json). |
| K — Existing regressions | Core lifecycle, provisioning, population, Woodcutting, native browser/MultiBox, Tutorial, ownership/recovery, overlay and upstream suites passed below. The full gathering run retained a native Mystery Box failure after owned autosave; [eligible profession restarts](evidence/combat/eligible-gathering-restarts.json) separately completed its deferred restart checks. The original strict assertion is unchanged and remains FAIL. |

The final mixed cohort retained all 25 for 301,956 ms after full admission. Its
last 300 consecutive native processing samples cover 180 seconds: mean 24.703 ms,
p95 41 ms, p99 76 ms, maximum 94 ms, zero overruns of the ordinary 600 ms interval.
Sampled process CPU averaged 5.427% of one core; RSS peaked at 808.457 MiB.
Another native gathering world ran on the same 2-CPU/8-GiB host during this window;
no build, browser or upstream-test workload ran in the selected interval. These
measurements support three Combat characters in this mixed population.

The 907,854-ms owned single-character endurance at the preceding source proved
18 native kills, 18 bones buried, real food use, existing-food withdrawal,
capacity banking, post-bank progression and ordinary native autosave. Later
changes address only native encounter interruption, pause and checked travel
retries; final-source authenticated mixed and full restart results are reported
separately rather than relabeling the earlier endurance source.

The sections below preserve the milestone chronology, including failed trials.
Later results resolve earlier pending checks without changing their original
outcomes. Raw account-bearing evidence and all interrupted saves stay private.

PR8's merge was confirmed through GitHub and the local HEAD matched its merge
commit. The three submodules were initialized at their recorded pins and their
manifests/lifecycle scripts inspected before the frozen installation.

## Phase 1 native kill gate

PASS in a fresh authenticated disposable world, using the PR8 native NPC adapter
and a milestone-only test controller. A normal browser human independently
walked to Fred's chicken pen and observed the autonomous peer's native animation
through the ordinary client scene. The screenshot camera is obstructed by the
nearby building; the client peer-animation observation is recorded separately
and a clearer visual capture remains required for final acceptance.

The bot walked 30 observed position changes from its saved approach position,
opened the real pen gate through `[oploc1,_gate_main_closed]`, then dispatched
`[apnpc2,_]` and `[opnpc2,_]`. Native animations 422/424 were observed. Chicken HP
changed 3 → 2 → 1 → 0, followed by native removal five ticks after the lethal hit.
Attack increased by 120 XP tenths (12 XP); Hitpoints by 39 tenths (3.9 XP).
The player remained at 10/10 HP. Native damage/retaliation queues ran. Managed
logout was acknowledged and unresolved sessions returned to zero. The human
also used the native logout button. No HP, XP, item, NPC, clock or position was
injected. [Anonymous evidence](evidence/combat/native-kill.json).

The [native survey](evidence/combat/survey.json) confirms real 3-HP chickens,
8-HP cows, public Attack, shrimp healing 3 and bread healing 4 from compiled
consume_table metadata. It asserts exact approach routes and rejection of the
closed fence as unreachable; straight-line proximity is not reachability.

## Retained failures and corrections

- Initial launch omitted `HALLUMINA_RUNTIME_DIR`; the private-socket guard
  rejected startup before admission. The explicit external path fixed it.
- The first farm approach tried to enter the closed pen with pathfinding alone.
  The fixture stopped and completed acknowledged save/logout. The corrected
  route approaches the measured north gate and invokes its public Open action.
- The first browser campaign exposed an unguarded milestone hook on human
  login. It caused a disposable world error before combat. The hook now returns
  immediately for unmanaged Players. The failed browser result remains retained.
- Resuming the saved approach under default Wander regions correctly refused
  admission. A test-only explicit surface region was configured at restart;
  saved coordinates were preserved. The successful run then admitted normally.
- `node --test scripts/*.test.mjs` initially included the provisioning integration
  test without its required external runtime. It failed that precondition.
  The separate 23 parent unit tests pass; fresh provisioning is run through its
  dedicated marked-world workflow.
- The initial unmodified rs2b0t suite had one timeout in `random selection
  retires starter camps while skipping recent or cooling stronger camps`
  (31.53 seconds, 30-second limit). The full run reports 12,449 pass / 355 skip /
  1 fail; the isolated file also times out. No upstream assertion or limit was
  changed. The later complete idle rerun below passed; this failed trial is retained.

## Phase 2 controller

PASS: the actual default-off Combat controller completed two more native chicken
kills after loading the existing earned character, gained another 24 Attack XP
and 7.8 Hitpoints XP, observed six positive native hero-point damage events and
completed acknowledged logout with zero unresolved sessions or script/controller
errors. [Anonymous controller result](evidence/combat/controller-kills.json).
The staged strict typecheck, 12 focused configuration/overlay tests and synthetic
native-model checks pass. All 16 native provisioning integration tests pass in a
separate fresh marked database. Unknown-source refusal remains enforced.

The initial controller run falsely classified its own combat as contested:
Player.uid is uint32, while native var/script storage is int32. The comparison now
normalizes both sides without changing the native variable. A high-bit UID
regression verifies this alongside other-player ownership, wrong UID/dead target,
unsupported melee style and 2/10 current HP with 11,540 XP tenths. The failed run
was stopped after diagnosis and saved normally; its samples remain external.
An initial corrected-fixture attempt overlapped the staged installer and still
read the old module. Sequential rerun against the completed installation passed.
One startup also collided with the previous disposable login listener; a clean
restart passed. These are retained failures, not gameplay passes.

## Phase 3 native loot and Prayer

PASS: a subsequent genuine kill produced real private bones/raw chicken. The
normal `[opobj3,_]` handler picked up both; `[opheld1,_bones]` consumed the bone
after its native delay and awarded 4.5 Prayer XP per bone. This run buried both
the retained bone from the failed attempt and the newly picked-up bone: 9 Prayer
XP in total, with no bones remaining in inventory.
The account retained its earlier progression and completed acknowledged logout,
with zero failed saves/unresolved sessions. [Anonymous evidence](evidence/combat/native-loot-prayer.json).
The staged typecheck, focused config/overlay suite and native synthetic privacy/
expiry/public-opt-in fixtures pass. Only privately owned drops near an attributed
kill are eligible by default; public visibility alone does not authorize pickup.

The first Bury attempt used the wrong sidebar component name and stopped after
three rejected attempts, retaining the picked-up bone. The adapter now uses the
pinned operable `inventory:inv` component. The successful acceptance checks actual
bone pickup, bone removal, Prayer XP and raw chicken acquisition. Native creation
time is read from lastLifecycleTick; lastChange alone describes stack changes,
not initial drop creation. No direct inventory transfer or XP award was added.

## Phase 4 native health, food and retreat

PASS in a separate fresh authenticated cow world: native retaliation dealt six
damage in total. At 5/10 current HP the controller consumed its existing native
tutorial bread through `[opheld1,_category_59]`, removed that item and healed to
9/10. It gained real combat/Hitpoints XP, killed a cow, picked up private cowhide
and raw beef and buried genuine bones. [Food evidence](evidence/combat/native-food.json).
It completed acknowledged logout with zero unresolved sessions and no failed save.

After ordinary restart, the same saved character retained 9/10 HP, its XP,
remaining shrimp and position. With one food below the configured minimum of two,
it opened the native cow-field gate, walked out to a reachable refuge and waited
with NO_FOOD. It initiated zero attacks in that run and completed acknowledged
logout again. [Retreat evidence](evidence/combat/native-retreat.json). There was no
HP/position rewrite, supply grant, cooking or equipment replacement.

The initial health typecheck caught a redundant state branch; it was removed.
The first admitted run falsely treated the unset zero PvP clock as recent during
the first eight world ticks. The corrected threat check requires an observed
nonzero timestamp; native combat checks remain unchanged. A sequential native
model regression passes. One restart encountered a transient native TCP bind
collision and is retained as failed; a clean restart passed. The 12 focused
configuration/overlay tests and staged strict typecheck pass.

## Phase 5 native banking and return loop

PASS on the normal Combat controller: genuine chicken kill, private bone/raw
chicken pickup, native burial, measured walking to Draynor, native deposit of two
raw chickens, native withdrawal of one existing bread, native return to Fred's
pen and another genuine kill. The character gained another 24 Attack XP and
7.8 Hitpoints XP and advanced Attack from level 1 to 2. One completed combat loop
was recorded only after the post-bank kill. Inventory/bank deltas matched for
every transfer, protected equipment/unrelated items remained unchanged, logout
was acknowledged and all native owners returned to zero.
[Anonymous bank-loop evidence](evidence/combat/native-bank-loop.json).

For this test, a separate explicitly marked preparation phase walked the same
character to the bank and deposited its existing tutorial bread through native
actions, retaining its existing shrimp. No supplies were created. The normal
controller then used minimumFoodToFight=1, restockFood=2, bankAfterKills=1 to make
the deposit/restock/return circuit observable. Preparation is not counted as an
autonomous combat loop. Default minimum remains two; all activity defaults remain
off. Banking's native deposit/withdraw inputs now share the population budget.

The staged strict typecheck and 12 focused config/overlay tests pass. The existing
Woodcutting browser/banking campaign is running separately to verify the shared
banking changes. Native autosave, final mixed population and broader regression
results are still pending.

## Remaining acceptance (after phase 5)

Death,
mixed population, restart and ordinary autosave endurance remain pending.
Engine typecheck and lint pass (13 pre-existing lint warnings); rs2b0t typecheck
passes. Gameplay performance was not measured in the native gate because
independent baseline test processes were running concurrently.

Private runtime files, credentials, raw saves and account-bearing logs remain
external. Failed attempts are retained alongside successful results.

## Native death and lost equipment

PASS in a fresh authenticated disposable world on the phase 5 source. A test-only
entry wielded the character's existing bronze dagger through the ordinary held
operation, walked to a real jail guard and requested native Attack. The guard's
ordinary damage killed the character. The production Combat damage observer and
waiting logic handled lethal HP; native content performed the death, item loss
and Lumbridge respawn. The equipped dagger disappeared from inventory/equipment/
bank and exactly one corresponding native public ground dagger remained. No
item was replaced. After respawn the controller stayed at NATIVE_DEATH with
10 current HP, one death, acknowledged logout and zero unresolved SQL owners.
[Anonymous evidence](evidence/combat/native-death.json). Restart persistence is
checked separately; the test-only guard is not a production target.

## Retained failures during final validation

Two unchanged Woodcutting browser campaigns on phase 5 encountered an actual
native giant spider on the inherited Lumbridge approach (type 59, observed at
3204,3237). Both safely waited with NATIVE_THREAT and failed their required
chopping animation assertion. They are not counted as successful regressions.
The measured route correction moves the shared approach north, within the
existing permitted bounds. An offline native collision survey verifies exact
endpoints in both directions, the production per-tile route policy, and
separation from all seven local spider spawn wander/hunt envelopes.
[Collision evidence](evidence/combat/travel-collision.json) is not authenticated
travel proof; the original gathering campaign is being rerun unchanged.

A fresh cow endurance attempt legitimately consumed its carried shrimp, withdrew
its own previously banked bread and consumed that bread, but retreated before
finishing either cow and later encountered the old route's native threat. It
remained online beyond 15 minutes and was explicitly interrupted and drained;
its result remains FAIL because the required kills and loop did not occur.
No food, progression, HP or saves were created or reset to satisfy the test.

Two fresh browser-observer attempts failed before gameplay: one started before
HTTP readiness; the other used a generated 24-character password rejected by the
pinned world's 20-character limit. The fixture now waits for HTTP readiness and
creates eligible 18-character passwords. The unused invalid account, save and
credential descriptor were preserved; a new native observer account was created.

## Corrected route and authenticated collision boundary

PASS on the corrected northern corridor: an ordinary human and a native playerbot
both walked to Fred's farm using native pathfinding. With a live chicken visible
across the closed gate, the production Attack adapter refused the collision
fallback, left no target and awarded no XP. The fixture then used native Open and
Attack; observed real HP 3→2→1→0→inactive and +12 Attack/+3.9 Hitpoints XP. The
independent human saw peer animation 422. [Anonymous boundary/browser evidence](evidence/combat/native-boundaries-browser.json).
The [combat image](evidence/combat/native-combat.png) now clearly shows the native
attack, and the [post-death image](evidence/combat/native-death.png) shows the
resulting scene. Captures include only the game scene and no account UI.

The corrected route has also reached genuine Woodcutting resource gains without
a native threat; its original complete banking/restart/mixed campaign is still
running. The mixed 25 campaign is running on the same frozen route source.
The strict staged typecheck, native model fixture, pin verification and all 23
parent tests pass. The original review suite passed native SQL ownership/save
faults, cancellation, WebSocket withholding/disconnect/recovery and stopped-world
overlay install/rollback recovery. [Results](evidence/combat/ownership-recovery-regressions.json).

The death character additionally passed a full normal-world restart: admission
verified the native checksum, complete loader consumption and byte-identical
save round trip before entry. Saved XP and position matched; HP remained 10,
the dagger remained lost, native banking found no food and the controller waited
with NO_FOOD without attacking. The second logout was acknowledged and SQL owners
returned to zero. [Restart evidence](evidence/combat/native-death-restart.json).

## Full gathering regression after route correction

PASS: the original Woodcutting acceptance campaign completed all five phases:
default-off startup; authenticated animation, full inventory, native deposit and
return; native restart with further progression; ordinary human competition and
banking; and 25 authenticated players with five woodcutters and acknowledged
shutdown. No assertions were removed or relaxed. Zero failed saves/unresolved
sessions and a clean native-save audit. [Anonymous results](evidence/combat/woodcutting-regression.json).

The first complete PR #5 regression rerun passed headless admission, exclusivity,
native movement, restart, active shutdown and corrupt-save refusal, then failed
its ordinary native-browser login precondition. The preserved failure screenshot
shows the title screen still downloading extra files at 61%; its fixed ten-second
sleep sent login inputs while loading. The browser harness now additionally waits
for network idle before the same inputs and unchanged SQL online/logout
assertions. A complete fresh rerun is in progress; the failed runtime and evidence
remain intact.

The first combined human-combat trial proved native chicken combat, genuine own
bone/raw-chicken pickup, bot rejection of a human-owned contested NPC, rejection
of private drops even with public loot enabled, rejection of a picked object's
stale identity, and a real human bank deposit/logout. The second human proved
cow damage (10→9 HP), native shrimp removal and capped healing (9→10 HP), but its
escape walk timed out. That whole trial remains FAIL. The harness now uses the
measured cow exit waypoint and bounded repeated ordinary movement input to handle
native retaliation interruption. New eligible native humans are used for the
corrected full trial; both original humans' saves/progression are preserved.

## Phase 6 mixed population, native autosave and restart

PASS: 25 authenticated characters with stable assignments of three Woodcutting,
three Fishing, three Mining, three Combat and thirteen Wander. All twelve activity
characters gained new native XP after the complete population was present. Each
combatant killed four chickens, buried four genuinely collected bones, deposited
loot and completed three post-bank combat loops; one withdrew its previously
banked bread. All three retained authenticated ownership for at least 900 seconds.
Actual changed native save files were observed while the correct SQL owner
remained held, with no clock acceleration. The full population was held for
896.19 seconds. All 25 completed acknowledged logout, with zero failed saves,
controller/script errors or unresolved owners. [Anonymous mixed/autosave evidence](evidence/combat/mixed25-autosave.json).

That run overlapped independent validation processes. It is gameplay/autosave
proof; quiet steady-state performance remains separate. Chickens caused no injury
and no food was wasted at full HP. A separate complete endurance trial includes
real prior cow injury so native eating can also be observed.

PASS after a complete world restart of those same three combatants: saved XP and
positions loaded exactly and native admission required a byte-identical full-save
round trip before entry. All three gained further genuine Hitpoints/combat XP and
killed another chicken, retained equipment, completed acknowledged saves and
released all SQL owners. Before/after XP, levels, HP, inventories, bank, location
and permanent variables are recorded anonymously in the [restart evidence](evidence/combat/native-combat-restart.json).

## Ordinary humans and competition

PASS in the corrected full two-human trial: native chicken and cow Attack,
positive combat/HP XP, real cow damage, actual shrimp removal and 9→10 capped
healing, legitimate walking retreat, own private bone/raw-chicken pickup, native
bank deposit, and both native logout buttons. A simultaneously authenticated bot
used the production adapters to refuse the human's otherwise-live contested
chicken, reject private loot with public visibility both off and on, and reject
the picked object's stale identity. Native checksum-verified human saves retained
combat progression, consumed food and banked loot; every SQL owner was zero after
shutdown. [Human evidence](evidence/combat/human-native-combat.json) and the
[retained failed escape trial](evidence/combat/human-native-combat-first-failure.json).
Scene-only images show [food](evidence/combat/human-native-food.png),
[own loot](evidence/combat/human-native-loot.png), and [banking](evidence/combat/human-native-bank.png).

## Complete endurance preparation

A fresh disposable character natively banked its existing tutorial bread while
retaining its existing shrimp. A separate test-only native-input phase then
walked to a cow, took five genuine damage points (with ordinary regeneration),
retreated using the production movement helper and returned to the permitted
Lumbridge approach at 7/10 HP. No HP, inventory, XP, position or clock was assigned.
The authenticated preparation and acknowledged save are [recorded separately](evidence/combat/native-injury-preparation.json), not counted as autonomous kills.
The normal controller then restarted with eatBelowPercent=90, minimumFoodToFight=1,
restockFood=2 and bankAfterKills=0. It has already consumed the real shrimp for
7→10 HP, preserving the native cooldown. Its full capacity-driven banking and
15-minute owned autosave trial are in progress. Repository defaults remain off,
with eatBelowPercent=55 and minimumFoodToFight=2.

## PR #5 regression completion

PASS in a complete fresh rerun, with the original admission, persistence,
corrupt-save, SQL ownership, native-client, rs2b0t, negative authentication,
MultiBox and rollback assertions intact. Native-client readiness now also reads
the pinned bundle's game-loop counter after cache initialization; it does not
modify the native bundle or replace UI input. [Anonymous regression results](evidence/combat/autonomous-regression.json).
The opt-in example configuration now explicitly includes disabled Combat with
the same conservative defaults as the schema; its strict validation and all
12 focused configuration/overlay tests pass.

## Complete ordinary-duration endurance

PASS: the same retained character ran for 1,520 normal 600-ms world ticks and
907,854 ms of continuous authenticated ownership. The production controller ate
its existing shrimp for exactly 7→10 HP, withdrew its own banked bread, completed
18 attributed native chicken kills, collected 18 bones and 18 raw chickens plus
110 feathers, and buried 18 bones for 81 Prayer XP. It gained 244 Attack XP and
79.3 Hitpoints XP, including genuine damage to interrupted/live targets, and
advanced Attack twice. No nominal XP-per-kill arithmetic was used as evidence.

With bankAfterKills=0, capacity triggered the loot trip: zero free slots was
observed from ticks 799–939. Native deposits moved ten raw chickens and 65
feathers; native return and another kill established the completed loop. The
bread remained carried. Actual changed native save bytes were observed while
ownership stayed held, and logout/save was acknowledged with zero SQL owners,
failed saves or native script errors. [Complete endurance](evidence/combat/complete-endurance.json)
and the separate [native supply preparation](evidence/combat/native-supply-preparation.json).
The original failed cow endurance was not reset or relabeled.

PASS after another complete world restart: exact native saved state loaded and
the same character gained more real combat/HP XP and killed another chicken,
retaining equipment and acknowledged ownership release.
[Endurance restart](evidence/combat/complete-endurance-restart.json).

## Population, tutorial and upstream regression completion

PASS: the original population campaign exercised 1/5/10/25/50/100 existing Wander
characters, independent movement, native ownership, acknowledged drains, human
observers, 50→20 reduction, scheduled shutdown and native/rs2b0t/MultiBox clients.
Density deferrals were retained in the reported activation counts; no login/save
failure or unresolved ownership was hidden. This is the existing Wander regression,
not a larger Combat capacity claim. [Population results](evidence/combat/population-regression.json).

PASS: the complete Tutorial Island suite, including production Yes and No paths,
ordinary rights/starter supplies/movement, native door progression, stale-choice
guards, exact stopped-world enable/disable scope, restart and backup restore into
a new directory. [Tutorial results](evidence/combat/tutorial-regression.json).

PASS: the unchanged complete rs2b0t suite with other runtime/browser campaigns
stopped: 12,450 pass, 355 upstream skips, zero failures across 853 files in 75.39 s.
The earlier timeout case took 9.94 s with its original 30-second limit intact.
The prior full/isolated failures under concurrent workload remain documented.
All 23 parent tests pass. Staged strict typechecks pass; staged Engine lint has
zero errors and 15 existing warnings (13 upstream and two in the prior LoginWorker).

## Final route guard review

A final review added the shared per-tile route check to native gate approach
waypoints, including the existing escape policy during retreat. Native Open
still changes collision. The offline survey now checks both sides of both gates
under normal and escape policies and reads the compiled chicken death animation
(57). Staged strict typecheck, native model checks and staged lint pass. The
interruption metric now counts bounded target/combat interruption retries.
These narrow final changes preserve the native action handlers, combat, food,
loot, banking and save mechanics used by the endurance evidence. Final mixed
pause/resume, native death-animation capture and steady-state performance checks
are running against this final source; the original Fishing/Mining campaign is
also being rerun independently.

## Retained native interruptions during final confirmation

The final-source mixed trial passed individual Combat pause, native retreat,
resume and additional real XP. A normal human independently captured the compiled
chicken death animation 57 with zero current HP and three maximum HP, followed by
new native kill/XP and ordinary human logout.
[Death-animation evidence](evidence/combat/native-npc-death-animation.json) and
[actual scene](evidence/combat/native-npc-dying.png).

That mixed trial later failed its zero-controller-error assertion when a Wander
character left the supported region. Its native save moved from Lumbridge to
2787,3515 while retaining its starter inventory. This destination exactly matches
`macro_event_fail_teleports_members[12]` in the pinned Content; the native
`macro_event_fail_teleport` queue implements that penalty. The character remains
at the saved location. No event solver or teleport-back recovery was added.
All 25 completed acknowledged saves; unresolved ownership and failed saves were
zero. [Retained interrupted result](evidence/combat/interrupted-final-mixed.json).
A fresh eligible disposable cohort is being used for the final confirmation.

The dedicated Fishing/Mining campaign completed collection, native banking and
return, crossed ordinary autosave with all nine skillers owned, and acknowledged
all 25 logouts. Its legacy harness incorrectly expected 26 acknowledgements in a
counter that resets on world restart. The earlier default-off world had exactly
one acknowledgement; the later world had 25. The harness now checks both epochs
separately, preserving the original failed result.

A strict follow-up inspection also found that one fisher had returned to Lumbridge
at 10 HP retaining only a shortbow, bronze sword and wooden shield, matching native
three-item death retention. The protected-inventory assertion correctly failed;
this was not relabeled as a successful no-loss run. The original save, progression
and equipment loss are preserved. A complete fresh eligible campaign is running
with the corrected per-world count assertions. [Interrupted gathering evidence](evidence/combat/interrupted-gathering-regression.json).

Expanded synthetic model checks additionally cover equal-UID unregistered objects,
native NPC despawn and native object expiry. The first expiry test changed the
absolute clock alone, which does not run native lifetime countdowns; the corrected
fixture executes `Obj.turn()` through expiry. That is explicitly synthetic time,
separate from all ordinary-duration authenticated endurance evidence.
[Model results](evidence/combat/native-model-regressions.json).

The first fresh gathering confirmation also stopped at its unchanged 25-active
assertion when another Wander character underwent the same native random-event
relocation to 2787,3515. All 18 inventory slots remained occupied; all 25 managed
characters received native save acknowledgements during graceful shutdown and
SQL ownership returned to zero. This result remains a failure, with its original
save retained. [Confirmation interruption](evidence/combat/interrupted-gathering-confirmation.json).

## Native pause and shared-gate recovery

The next mixed confirmation exposed an input/retaliation race: pausing immediately
after accepted Attack could acknowledge PAUSED before the native aggressive-NPC
variable became visible. Resume discarded the encounter; its late native
retaliation then correctly triggered conservative NATIVE_THREAT waiting. Another
combatant's approach stalled after a shared gate rotated its native collision wall.
The failed trial was explicitly interrupted and all 25 native logout saves were
acknowledged. [Retained states](evidence/combat/interrupted-pause-gate.json).

Pause now retreats from a selected encounter even before the first retaliation
observation, and uses that selected NPC when choosing a real refuge. Native
queued attacks and retaliation remain enabled. Interrupted travel recomputes the
same measured leg with at most three attempts; all endpoint, collision, per-tile
permission and threat checks still apply. A stopped-world exact-source upgrade
preserved this cohort's partial XP, inventory and locations. Strict staged
typechecking and all 23 parent tests pass; authenticated confirmation is running
against the updated source. The harness now also requires observed native retreat
before acknowledging a pause during an accepted encounter.

The updated authenticated pause check passed: pause at tick 53, real refuge and
PAUSED acknowledgement at tick 80, then further native Hitpoints XP at tick 120;
the other combatants stayed unpaused. That trial later retained a separate moving
encounter interruption: invalidating a target discarded its context while its own
native retaliation still ran, causing permanent NATIVE_THREAT waiting after safe
retreat. Its result stays FAIL, with all 25 saves acknowledged and partial XP
preserved. [Interrupted encounter](evidence/combat/interrupted-moving-target.json).
An interrupted selected encounter now finishes legitimate retreat before another
selection, bounded by the existing eight-failure limit. Unexpected attackers still
wait for review. The original target identity/area/ownership checks are unchanged.

On that final recovery source, all three Combat characters subsequently completed
two native kills and a complete loot/deposit/return/kill loop; pause/retreat/resume
again produced additional native XP. The whole mixed goal still remained FAIL:
one previously saved full-inventory woodcutter at 3077,3275 immediately waited at
BANK_UNREACHABLE and earned no new Woodcutting XP. Its ten logs, equipment and
position were retained. All 25 acknowledged logout saves, with zero failed saves
or unresolved ownership. [Exact partial result](evidence/combat/combat-recovery-interrupted-gathering.json).
The fresh confirmation cohort uses approved native provisioning; no earlier
character was moved, emptied, restored or reset to make it eligible.
An offline native collision/policy check reproduces rejection of the direct bank
approach from 3077,3275 to 3091,3245. This is the existing conservative gathering
route policy, with no new Combat action involved; it is not evidence of successful
banking from that saved position. Fixed navigation can legitimately wait rather
than traverse a rejected path. The final performance campaign also records the
concurrent native gathering world explicitly instead of claiming an isolated host.

## Final native gathering interruption and deferred restart checks

The fresh full gathering run completed its authenticated 25-player collection,
banking and return phase at tick 862, saved all sixteen Wander characters, then
held all nine gatherers through normal native autosave at tick 1520. All 25
logout saves were acknowledged, with zero controller errors, failed saves or
unresolved sessions. Its unchanged protected-inventory assertion then failed:
one fisher acquired seven native `macro_cube` Mystery Boxes. Eight protected
inventories match exactly; the ninth retains every original item plus those boxes.
All nine saves have exact native product/XP conservation and unchanged equipment.
[Original failed result and native additions](evidence/combat/interrupted-native-mystery-box.json).

The pinned `macro_event_strange_box.rs2` content creates/multiplies these items.
The box holder, all boxes and all earned progression remain retained. This is an
expected native interruption under the requested no-solver/no-reset policy; it
is not relabeled as an original-suite PASS. Existing conservative gathering
waiting reasons, including late-action inventory guards and rejected bank paths,
also remain visible in the evidence.

The separate `gathering-interrupted-restart-acceptance.mjs` check selects eligible
characters whose original protected inventories match exactly. One character per
profession loaded its complete native save, gained further native XP (250/100/175
tenths for Woodcutting/Fishing/Mining), retained exact protected inventory and worn
equipment, acknowledged logout and released ownership. Its PASS applies only to
these deferred restart checks; it never changes the original failed assertion.
[Eligible restart results](evidence/combat/eligible-gathering-restarts.json).

The final read-only audit found zero held native SQL owners across all 38 marked
runtime/backup trees. [Ownership audit](evidence/combat/final-ownership-audit.json).
All required native behavior is demonstrated across preserved eligible cohorts;
random-event handling remains outside this PR, with the failed trials available
for review. Combat stays disabled by default. No Ubuntu deployment, merge or PR10
work was performed.
