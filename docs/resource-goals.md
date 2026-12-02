# Private character resource goals

Resource acquisition is opt-in twice: set `resourceGoals.enabled` in the private
`engine/data/config/playerbot-activities.json`, and enable that character's goal
record. Population, activities and Combat must also be enabled. Existing activity
assignments remain immutable; goals do not turn a Wander or skiller into Combat.
No goal mode is enabled by either example configuration.

Use a known persistent UUID from the private playerbot registry. Do not use an
account name, password, save path or arbitrary filename. The stopped-world CLI
checks that the UUID exists and belongs to a Combat identity/assignment:

```sh
export HALLUMINA_RUNTIME_DIR=/absolute/private/runtime
node scripts/playerbot-runtime.mjs drain
# Wait for zero sessions, zero pending saves and acknowledged native logouts.
# Stop the world and wait for all of its listeners to close.
node scripts/resource-goals.mjs set UUID '{"schemaVersion":1,"revision":0,"enabled":true,"goals":[{"id":"feathers","item":"feather","targetQuantity":100,"priority":1,"countEquipment":false,"state":"pending"},{"id":"hides","item":"cow_hide","targetQuantity":25,"priority":2,"countEquipment":false,"state":"pending"}],"reservations":[]}'
node scripts/resource-goals.mjs show UUID
```

The first revision is 0. Every replacement must increment the current revision
by exactly one. Lifecycle writes also increment it, so always read before editing.
Unknown fields, duplicate goal IDs, invalid quantities, traversal, symlinks,
hardlinks and non-private files are rejected. Up to 32 goals and 64 explicit
reservations are allowed. Records contain no credentials and never modify native
saves. Only trusted local runtime administrators may write them; the stopped-world
operation lock serializes the CLI with the server.

Lower numeric priority runs first; input order breaks ties. An unsupported goal
is blocked with candidate reasons, allowing the next eligible goal to run. States
are pending, active, blocked, complete, paused and cancelled. Set paused/cancelled
in a stopped-world record replacement to change one goal. Ordinary activity pause
still works. Completed goals are reconciled again after native loss; completion
is not a permanent claim that lost items still exist.

Counts come from that character's actual native inventory and bank. Equipment
counts only when `countEquipment` is true. Native item IDs are resolved from packed
definitions. Identified and unidentified herbs are distinct items: the pinned
`randomherb` returns `unidentified_guam`, not `guam_leaf`.

Reservations use `{ "item":"feather", "inventory":"bank", "quantity":10 }`;
container is inventory, bank or equipment. A reservation excludes up to that
quantity from available owned resources. All supported combat food (shrimp and
bread) in counted containers is reserved automatically for essential use. Native
banking retains explicit inventory reservations; worn equipment always remains
protected. Completion is `availableOwned >= targetQuantity`, so 15 inventory plus
40 bank leaves a deficit of 45 against 100. Pickup-attempt metrics are not counts.

Inspect live progression using `node scripts/playerbot-runtime.mjs status`.
Each Combat snapshot includes `resourceAcquisition`: current goal, native counts,
remaining quantities, state, candidate reasons, chosen route, known emission
rates, work estimate, failed plans and planner timing. Existing Combat metrics
include native kills/XP, food, pickups and deposited items. Status is private;
logs and candidate histories are bounded. This is local orchestration metadata,
not a human-client feature.

Goals survive logout/restart under `playerbots/resource-goals/UUID.json`, separate
from `playerbots/activity-assignments/`. After acknowledged drain and server stop,
`node scripts/persistence.mjs backup /absolute/new/private/backup` includes both
metadata trees and native persistence. Use the existing stopped-world restore
procedure into a new external directory, preserving 0700 directories and 0600
records, keys and saves. Never copy goal records without their corresponding
account registry/native save history or restore an old native save to make a
resource test pass. See the existing persistence documentation for restoring
runtime dependencies. A restored goal grants no new movement permission.
