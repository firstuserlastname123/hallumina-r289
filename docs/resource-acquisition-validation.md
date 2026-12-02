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
