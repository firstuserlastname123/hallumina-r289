# Native world navigation source audit

Baseline: `443925ecd4f6c1d43f6243d4a2cc092e2c5e2532`, merged PR #11,
verified against remote `main` on 2026-12-03. Initial checkout was clean at
PR #9; no local changes were discarded. Feature branch:
`feat/autonomous-world-navigation`.

Pins remain Content `a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe`,
Engine `ddd01b3f32f0a04a18f05a468da962f57d0a1708`, rs2b0t
`27e57fa331656df5a0d9b7b1cd1f4ec0c44519bb`.

## Movement and map authority

Engine `src/engine/GameMap.ts` loads packed maps produced from Content
`maps/mX_Z.jm2`. The text sections MAP, LOC, NPC and OBJ are authoritative;
NPC definitions alone say nothing about spawn availability. Mapsquares are
64 by 64, native zones 8 by 8, height levels 0–3. Underground coordinates
often add 6400 to z while retaining level zero. `CoordGrid.ts` packs
level/x/z in bits 28/14/0. Bridge flags can move effective collision down one
level; adjacency in a text map is insufficient to establish connectivity.

`GameMap.findPath` uses rsmod NORMAL collision, nearest-reachable fallback
enabled, and at most 25 turning points. `findPathToLoc` additionally supplies
shape, rotation, dimensions and forceapproach; `findPathToEntity` uses entity
reach semantics. A location route endpoint is an interaction point, not proof
that a destination tile was reached. Every walking leg needs an exact endpoint,
matching level, bounded tile expansion, policy and current collision checks.

`Player` / `PathingEntity` consume ordinary queued waypoints and recheck native
step collision. `GameMap.canTravel` also enforces the current world's F2P map
boundary. World location additions/removals update rsmod collision. The
navigator must never call collision mutators, native teleport methods, script
labels, or coordinate setters. Static graph witnesses are candidate paths;
current native collision remains authoritative at execution time.

## Player-visible location interactions

`OpLocHandler.ts` verifies visibility, presence, delayed state and the selected
visible option (including multiloc resolution) and sets the ordinary native
interaction. `Player.processInteraction` validates approach/range and dispatches
the native trigger. Hallumina `NativeActions.locationAction` already invokes
that decoded handler and queues `findPathToLoc`; reuse it under the shared route
budget and validate its queued approach before yielding to the World loop.

Content `general_use/scripts/gates.rs2` handles the closed main/outer gate
categories through `open_gate` and paired locations, with native temporary
removal/replacement and collision updates. `doors/scripts/doors.rs2` and
`open_and_close_doors.rs2` include ordinary and conditional doors. Some door
procedures **move the player using native p_teleport** while changing the door.
An arbitrary Open option therefore does not establish an unconditional safe
connection. Only audited handlers/instances with bounded expected outcomes
may be executable. Never synthesize a door-open state.

`general_use/scripts/locked_doors.rs2` leaves lockeddoor1 closed.
`areas/area_edgeville/scripts/edgeville_dungeon.rs2` gives brasskeydoor an
oploc1 locked response and an oplocu handler requiring an owned
edgevilledungeonkey. This is not an ordinary Open transition. Keys, payment,
quest, member, skill and item-use requirements remain blocked unless an
explicit capability verifies both prerequisites and the native action.

## Elevation and underground traversal

`ladders+stairs/scripts/stairs.rs2` contains explicit per-coordinate switch
cases. For example Morgan's Draynor stairs at `0_48_51_27_2` lead to
`1_48_51_30_2`; the separate top at `1_48_51_28_2` leads to
`0_48_51_26_2`. Reverse edges must be derived independently. Many defaults
only print unhandled_stairs. Do not generalize every stair model.

`ladders+stairs/scripts/ladders.rs2` includes relative ladders, coordinate
exceptions, dialogue choices and conditional quest behavior. `climb_ladder`
animates, delays, then uses p_telejump. `general_use/scripts/trapdoors.rs2`
first changes trapdoor to trapdoor_open; its next Climb-down operation uses
the player's interaction position plus 6400 z. The destination can depend on
approach position; model that explicitly rather than inferring an exact tile
from the object alone. An unrecognized native relocation preserves actual
position and suspends the journey. No invented reverse teleport is permissible.

Edgeville Dungeon investigation must join actual map instances in m48_54 /
m48_154 (and adjoining maps), their resolved loc definitions, trapdoor/ladder
scripts, interior collision, aggressive NPC envelopes and bank return. The
existence of the brass-key script does not verify a safe dungeon round trip.
Authenticated dungeon traversal remains unverified at this audit checkpoint.

## Safety, NPC eligibility and banking

Native aggression uses HuntType, NPC wander/hunt ranges, player combat level
and HuntCheckNotTooStrong.OUTSIDE_WILDERNESS. Existing Safety.ts only indexes
a Draynor-area subset. World navigation requires a separate world-wide cached
spawn hazard index; a geometrically short route must not grant Wilderness,
multicombat, quest or high-risk access. Live native attacker ownership, HP,
poison and supplies must be rechecked during travel. Do not invent death odds.

`CombatTargets.ts` limits existing melee targets to level 2, current player
combat capability, explicit Attack op, live/owned/available native entities and
validated local reach. Navigation cannot expand that combat permission.
PR #11 ResourceSources contains only the chicken/cow capabilities; its drop
index remains independent of new spawn knowledge and navigation reachability.

`interface_bank/scripts/bank_booth.rs2` exposes bankbooth op2 → openbank.
Hallumina Banking.ts already uses native interface buttons, private containers,
protected-item snapshots and conservation checks. Bank locations should be
indexed from actual map instances and live validated booths; reuse Banking
for transfers and independently plan source → bank and bank → source.

## Existing controller integration reviewed

Travel, CombatTravel, GatheringTravel, Regions, Safety, NativeActions,
NativeObservation, PlayerbotRuntime, Combat, CombatRecovery, Gathering, Banking,
ResourcePlanner, ResourceSources, ResourceAcquisition, RandomEvents and
ActivityAssignments were inspected. Shared route/discovery tokens belong to
PlayerbotRuntime. RandomEvents runs before the activity controller and owns
active events; navigation must yield, retain durable intent and discard stale
legs. Native login/save/ownership and human networking remain unchanged.

## Recovery checkpoint — milestone 1

No gameplay or graph acceptance is claimed by this source audit. Next: create
the draft PR, generate bounded source metadata, implement graph queries and
native execution, then validate in fresh external disposable worlds. Preserve
failed evidence. Before any lengthy campaign, push source/checkpoint, record
the frozen commit, runtime, supervisor PID and output/result paths. Inspect
those paths before resuming; never launch duplicate supervisors.
