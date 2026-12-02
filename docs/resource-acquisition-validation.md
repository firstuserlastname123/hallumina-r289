# Resource acquisition validation

Base: merged PR #10 `9692284`. All three requested upstream pins verified.
Research milestone records native dispatch, ownership, random rolls, shared
herb distributions and conditional/tertiary limits. Frozen dependency installs
passed without modifying upstream manifests or lockfiles.

Implementation and acceptance A–L are pending. This draft must remain a draft
until genuine authenticated acquisition, source switching, event interruption,
restart, human compatibility, populations and performance have been verified.
Builds and model tests must not be reported as gameplay evidence.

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
