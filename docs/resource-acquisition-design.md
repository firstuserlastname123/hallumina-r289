# Goal-driven native resource acquisition

The planner coordinates the merged PR #10 controllers. It has no combat engine,
item factory, save editor, teleport or unrestricted navigation. Human sessions
never receive a planner. The feature is disabled by default.

## Data and authority

`build-npc-drop-index.mjs` lexes RuneScript, parses a restricted structured AST,
and evaluates bounded random domains and ordered branches. Type/category/global
native dispatch is reproduced from all NPC config sections. The generated JSON
includes exact upstream pins, relevant source hashes, every dispatch mapping,
per-emission provenance, conditions, uncertainty and failed analyses. Comments,
strings and numeric-looking item names are lexed; probability extraction is not
regex inference. Stateful/unsupported calls, loops, enums and database selection
remain explicit limitations. Static fallback records possible items only.

The index stores **emissions**, not whole-NPC outcome distributions. Two independent
herb calls are two rows. Sum applicable expected quantities, never sum independent
probabilities as the probability of at least one item. A rate conditional on world
membership retains that condition. Unknown quest/equipment/inventory predicates
carry no probability. Known components of partially analyzed handlers do not
claim exhaustive source coverage. See the source audit and generated coverage.

Inspect metadata with `node scripts/npc-drop-index.mjs`; search feathers with
`node scripts/npc-drop-index.mjs feather`, or restrict the result with
`node scripts/npc-drop-index.mjs unidentified_guam chaos_druid`. Reproduce using
`node scripts/build-npc-drop-index.mjs --check`. Generated knowledge loads once,
at opted-in runtime startup, and is indexed by item. Source extraction never runs
inside a world tick.

`ResourceGoals` stores private UUID records separately from immutable activity
assignments. `ResourceInventory` reads native inventory/bank/equipment totals and
subtracts explicit reservations and essential combat food. `ResourceAcquisition`
reconciles lifecycle states and priorities. Native containers are authoritative
again after pickup, bank, event, loss and restart; no pickup-attempt counter can
complete a goal.

## Selection and accessibility

`ResourcePlanner` looks up possible NPCs and reports why each is eligible or
refused. Only `ResourceSources` grants an executable source capability: the
existing Fred chicken and Lumbridge cow circuits, including their existing bank
routes and gate interactions. Other monsters remain visible as knowledge. Unknown
conditions/rates, source-specific validated combat limits/styles, missing food, low health or
unsupported navigation refuse execution. Registration is explicit; discovering
a native drop does not register a route or grant permissions.

Registry entries carry the validated NPC and player combat limits; future registrations do not require changing ResourcePlanner. Candidate assessments retain observed player stats, health, food and equipment, plus known secondary-goal yields when that policy is enabled.

Expected kills use remaining quantity divided by expected emitted quantity.
The initial deterministic score uses **work units**, combining native NPC HP
relative to player Strength, expected kills, validated-route tile estimates,
expected inventory trips and a conservative level penalty. It does not claim
seconds, exact food consumption or a death probability. Native Combat continues
checking damage, food, health, ownership and live competition. Candidate output
is bounded to 64 entries, with total candidate count retained. The planner has
no per-tick world scan; it reuses cached item groups and replans on count changes
or a bounded refresh interval. Native target discovery remains under the existing
shared route/discovery budget.

## Native execution and switching

Combat selects its NPC from an approved plan when enabled; legacy targets and
loot remain unchanged when disabled. Looting accepts a validated explicit
allowlist and priority list while retaining native private-item visibility,
actual pickup receipts, expiry and capacity checks. Default secondary loot is
none; optional policies collect outstanding goal items or ordinary bones. Bones
that are themselves goal resources are not buried. Banking uses ordinary public
interfaces, exact container deltas, protected worn equipment, reservation retains
and native supply withdrawal.

Completion never interrupts an active encounter unsafely. Combat finishes its
native kill/loot or performs its existing retreat, secures resources and then
selects the next objective. A circuit change first travels using the **old**
circuit to Draynor and completes native banking. Only a live tile inside both
validated bank areas, permitted by both policies, with no native attacker may
switch the active circuit. It then uses the **new** circuit's existing return
path. This is not concatenation of two waypoint arrays. Each actual native route
still passes collision, safety and every-tile permission checks. Missing
connections wait safely; the registry adds no new broad travel permission.

## Interruptions, durability and visibility

The unchanged shared Random Event controller runs first. While it owns the
character, resource goals and the same Combat/planner object remain suspended.
Its native receipt verification and location restrictions authorize resumption.
Combat invalidates cached planning only after successful reconciliation. Unsupported
native event destinations retain the goal and the existing safe waiting rules.
No return teleport, event solver or reward shortcut is added.

Goal lifecycle changes use strict bounded schemas, revision checks, private
permissions, same-directory atomic rename and file/directory fsync. The stopped
runtime operation lock prevents concurrent administrators/server writers. Native
saves and ownership acknowledgements remain independent authorities. Stopped-world
backup copies the whole runtime including both metadata directories. Status
exposes goals, real counts, candidates, emission rates/unknowns, route, work
estimate and bounded planner/Combat metrics without credentials or raw saves.

The resource-source type is extensible to gathering, shops and processing; only
native NPC acquisition is implemented here. New skills, quests, dungeon traversal
and shop execution are outside this PR.
