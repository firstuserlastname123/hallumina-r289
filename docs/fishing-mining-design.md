# Native Fishing and Mining design

PR8 builds on merged PR7 (`b9858b3`). All three upstream revisions remain pinned.

## Native input and mechanics

Fishing starts at public `[opnpc1,_saltfish]`. `OpNpcHandler` validates delay,
World slot registration, the native rsbuf observer list and the NPC's public
operation. The Hallumina overlay generalizes only its Player parameter and guards
the network-only `opcalled` flag, as PR7 already does for locations. The adapter
computes the ordinary native NPC observer list, calls that handler and supplies
`findPathToEntity` movement. `Player.processInteraction` remains responsible for
identity, collision, reach, access and script dispatch. No label or hidden op is
called by the controller. Native scripts themselves switch to op4 continuations.

`attempt_fish_shrimp` checks the existing `net`, inventory space and action delay,
plays `human_smallnet`, and invokes native success rolls. Shrimp grant 100 tenths
(10 XP); at current Fishing level 15 anchovies can also award 400 tenths (40 XP).
The small-net method consumes no bait. Freshwater lure spots are incompatible.
The NPC movement timer delays two ticks, teleports to an unoccupied coordinate in
its compiled movement enum and schedules 280–529 ticks until the next movement.
Targets must include NPC object identity, uid, type and observed coordinates;
movement invalidates the pending action before another native player turn.

Mining starts at public `[oploc1,_mining_rock_normal]` (or `_fast` for iron),
through PR7's existing validated location adapter. The compiled `mining_table`
provides rock IDs, products, levels, XP and respawn values. Copper/tin grant 175
tenths (17.5 XP), clay 50 and iron 350. Iron requires level 15. The native
`pickaxe_checker` reads current Mining level, inventory and right-hand equipment;
requirements come from each pickaxe's compiled `levelrequire` parameter. Native
scripts control speed, animation, success, random gems, `loc_change`, depletion
and scaled respawn. A gem can be awarded without ore or Mining XP, so inventory
changes must be counted by item identity, independently of XP changes.

## Shared implementation boundary

PR7 Woodcutting behavior and its default route remain intact. `Banking.ts` and
`Travel.ts` accept explicit policy inputs. `Gathering.ts` shares the lifecycle
between `Fishing.ts` and `Mining.ts`; `MiningResources.ts` reads native metadata. Skill modules own resource metadata, tool checks, live targets and
input differences. The lifecycle owns staggered decisions, inventory capacity,
route retries, banking, cancellation, safety, waiting and bounded metrics.

Banking is an explicit resource policy, never unrestricted inventory deposit-all.
Tools, starter supplies, worn items and pre-existing unrelated gems are protected.
A partially transferred item is verified against both actual native containers.
No controller mutates inventory, XP, bank containers or saved coordinates.

Assignment uses independent opt-in caps and existing archetype filters. Assignment
is stable for an active session; there is no registry migration. Route, discovery
and interaction work consume shared population budgets. Expensive work rotates
between identities and is reduced under existing admission pressure controls.

## Initial world survey

Draynor saltfish move among `(3086,3227)`, `(3086,3228)`, `(3085,3230)` and
`(3085,3231)`. Wizards at `(3084,3236)` and `(3085,3238)` have six-tile conservative
hunt envelopes. A low-level route must approach through the measured eastern passage and reject
unsafe spots rather than walking through those envelopes.

Rimmington has real copper at x2976–2979/z3245–3248, tin at `(2984,3237)` and
`(2986,3235)`, clay and level-15 iron in the same surface mine. Highwaymen at
`(3009,3280)` and `(3007,3273)` have thirteen-tile envelopes. Mine-to-Draynor travel
must pass south of them. Native collision and every traversed tile require
validation; the initial survey alone does not establish a working circuit.

Measured results and observed limitations are in the validation record.

## Implemented state and recovery details

The shared lifecycle staggers decisions and separates resource discovery, native
action waiting, exact-waypoint travel, bank travel, deposits and return. Live
NPC identity/uid/type/coordinates are rechecked before delayed/protected-action
handling and before the next native player turn. Mining checks actual `Loc`
validity/type rather than running a parallel respawn timer. Failed candidates get
bounded cooldowns; unavailable safe spots wait rather than targeting unsafe ones.

Inventory gains are counted independently by item ID. XP is an independent native
stat delta. Gem quantities present at controller construction remain protected
through the entire session; only excess quantities are bankable. The signature
aggregates quantities across unstacked slots and always protects worn equipment.
Native interface transfers synchronously refresh the observed inventory baseline.
No controller reward, account, save-format or registry migration is added.

The Fishing path from the bank approach `(3095,3250)` runs through `(3095,3240)`,
`(3095,3225)` and `(3090,3225)`, with native collision choosing the narrow eastern
passage. The Mining path uses `(3076,3260)`, `(3054,3260)`, `(3032,3255)`,
`(3010,3250)`, `(2988,3250)` and `(2980,3245)`. Native path detours through
z3276 west of Draynor are included in its bounded permission corridor. Return
uses the reverse measured waypoints; the shared bank adapter then opens the
actual Draynor booth. A resumed character joins the nearest measured waypoint
on the return or entry path, so an inventory already full halfway to the bank
does not restart the Lumbridge entry circuit. Both paths validate every traversed tile against native
hunting envelopes. No door, ladder, map obstacle or saved coordinate is changed.

Assignment occurs once after native loading. Enabled skills compete by the
fraction of their independent cap already occupied; tools, current levels, saved
region and optional existing archetype filters gate eligibility. Usable tools are
preferred; when no tool-ready alternative fits the configured caps, the assigned
controller reports `MISSING_TOOL` rather than silently switching to Wander. Unassigned
characters keep Wander. Assignment stability is a session guarantee; no durable
profession field is added. Both resource discovery and path/input initiation use
the population's shared budgets. Discovery also advances the rotating identity
cursor; admission pressure reduces discovery allowance as well as route work.

Snapshots expose current target/region, actual resources/XP/levels, successful
input requests, per-item collections, banking quantities/trips, native failures,
relocations/depletions, state ticks and execution cost. A successful interaction
means the native handler accepted a request; it does not mean a reward occurred.
Script-name history is capped at 64; existing completed-activity history remains
capped at 128. State ticks quantify travel/training/waiting without storing an
unbounded event history. Native safety, random events, logout and autosave retain
their existing engine scheduling and token ownership.
