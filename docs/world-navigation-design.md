# World navigation design

Default-off orchestration layers source-derived regional connectivity, bounded
graph search, current native local pathfinding and ordinary visible location
actions. No upstream gitlink or game mechanic changes.

The reproducible index splits native 8×8 zones into bidirectionally connected
components represented by 64-bit membership masks. Cardinal boundary witnesses
form directed graph edges. Build-time tile flood fills are discarded; bots share
one graph. No per-character whole-world scans or graph copies are required.
Collision and hazard envelopes are loaded from pinned Engine/Content in an
external, stopped disposable world. NPC spawn provenance is indexed independently
of drop knowledge and execution permission. Confirmed connectivity is distinguished
from interactions and unavailable conditional passages.

Dijkstra uses a binary heap, at most 4,096 expanded components by default and
2,048 route edges. Local native routing remains under Population's shared route
budget. Dynamic failure excludes an edge for the current journey and bounds
replanning. Every local endpoint must match exactly; all turning-point segments
must pass current collision, permission, level and safety checks.

Source coverage is deliberately bounded: surface x 2944–3327 / z 3200–3511,
Morgan's stair landing and a small Edgeville entrance research area. An indexed
spawn or bank does not imply a safe executable acquisition capability. Regions
whose aggressive NPC envelopes threaten the current combat level are rejected.
Unknown conditional and high-risk passages remain blocked.

Implementation and authenticated validation are in progress; consult the
validation checkpoint before treating any journey as accepted.
