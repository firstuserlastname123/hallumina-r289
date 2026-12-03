# World navigation coverage

This is bounded coverage of the pinned r289 world, not a claim that all RuneScape
locations or indexed NPCs are executable. Content and Engine pins are unchanged.

| Source-derived measurement | Count |
| --- | ---: |
| Native maps indexed for NPC provenance | 534 |
| Maps inspected within navigation bounds | 31 |
| Compact regional components | 4,054 |
| Directed walking connections | 10,584 |
| Directed interaction connections | 370 |
| Directed level/underground connections | 4 |
| Regions connected from Lumbridge, before character risk filtering | 3,353 |
| Regions connected for the level-3 conservative graph policy | 2,601 |
| Native door instances identified | 239 |
| Native gate instances identified | 50 |
| Native NPC spawn records, with source file and line | 8,141 |
| Native bank booths indexed | 27 |
| Explicit conditional/unsupported passage gaps | 12 |

Connectivity uses actual native collision components and directed witnesses.
Character admission still requires current collision, exact endpoints, native
script state, risk, prerequisites, supplies and activity-specific capability.
Static graph reachability alone is not authenticated arrival or safe combat.

## Supported bounds and transitions

Surface coverage is x 2944–3327, z 3200–3511, height zero. Morgan's Draynor house
landing covers x 3096–3103, z 3264–3271 at height one. The Edgeville entrance
research area is x 3096–3119, z 9856–9879 at height zero. Dungeon coordinates
are not inferred from height alone.

Supported obstacle actions use audited generic closed straight doors and closed
main/outer gates, current native type/shape/angle/visible option, native range
and successful script receipts. A location-specific oploc1 handler overrides
category behavior: four such gate instances, including membership gates, were
excluded and recorded as gaps rather than assumed openable. Unsupported states,
locked passages and invalidated dynamic paths fail with bounded recovery.

Morgan's up and down staircase edges come from separate explicit switch cases.
Both native directions and the house door have authenticated observations;
the return campaign completed and natively saved. The two Edgeville directed
edges independently model opening/descent through the trapdoor and ascent
through the actual cellar ladder. Their source existence is verified; safe
authenticated dungeon traversal has not been accepted.

## Edgeville Dungeon capability gap

The pinned map contains the entrance, matching underground coordinates, native
collision and a separate exit ladder. However the tested level-3 character's
entrance landing at (3096, 9868, 0) intersects a native aggressive spider envelope
whose ignore threshold is combat level 4. The conservative planner returns
`UNSAFE_ROUTE`. No tested character was granted combat levels, invulnerability,
a key, a teleport or a dangerous-route override to force a dungeon PASS.

This finding limits the tested cohort, not the existence of the native dungeon.
Deeper dungeon coverage, conditional passages and an authenticated safe round
trip require separate capability validation. The brass-key shortcut remains
`MISSING_KEY`/unsupported item-use traversal; the native key requirement is not
fabricated. No Chaos Druid farming controller is present.

## Banks, resource sources and activities

All 27 indexed booths are source knowledge. Their visible op2 and independent
outward/return graph paths are revalidated before selection, and existing
Banking performs every transfer. Authenticated bank transfers are reported
separately in validation; reaching a bank-area tile is not a deposit claim.

The two legacy executable chicken/cow circuits remain the default-off baseline.
With navigation explicitly enabled, source candidates derive from loaded static
spawn instances, live ownership/availability, native Attack, the unchanged
level-2 melee ceiling, supplies, safe regional paths and independently planned
bank returns. At most two nearby spawn components and three banks are assessed
per NPC discovery. Native wander radii up to 16 tiles define bounded source
areas across component boundaries, with at most 25 discovery zones. Graph costs are bounded route estimates for ranking, not
seconds, exact step counts or death probabilities. Drop knowledge and unknown
drop conditions remain independent. Dynamic/conditional unindexed spawns do
not become executable merely because a drop definition exists.

Authenticated acquisition currently accepts one additional native Man source
(component 2839) and a Draynor deposit. Rat capability is an offline source/route
check; unknown rat drop conditions do not become accepted acquisition knowledge.
The mixed workload exercises native chicken acquisition through generic routes.

Woodcutting, Fishing and Mining retain their established circuits. Navigation
opt-in gives Woodcutting a graph approach to a safe booth within its existing
Draynor bank area, before the unchanged native transfer controller. Their known
resource areas lie within indexed surface bounds where native/risk checks allow;
future controllers can use the same NavigationExecutor with their shared route
and discovery tokens. No new skilling method or higher-level gathering selector
is included.
