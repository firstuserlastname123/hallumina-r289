# Operating autonomous woodcutters

Use [the existing population setup](playerbot-population.md) first. Install the
current overlay only with a stopped world, a full external backup and matching
upstream pins. No additional account provisioning is part of activity assignment.

Skilling is disabled by default. Copy
`hallumina/config/playerbot-activities.example.json` to the external runtime's
`engine/data/config/playerbot-activities.json`. Opt in with both `enabled: true`
and `woodcutting.enabled: true`. Start with `maxActive: 1`; raise it to five only
after validating a complete circuit on the installation. Population mode
(`HALLUMINA_PLAYERBOT_POPULATION=1`) is required. Existing Idle/Wander behavior
continues without that opt-in. Configuration is validated at process start;
unknown keys, invalid booleans, fractional counts and excessive budgets fail closed.

The optional `woodcutting.archetypes` list filters PR3 identities without changing
the registry. An empty list allows all otherwise eligible ordinary playerbots.
Only characters saved in the supported Lumbridge/Draynor surface corridor are
assigned; others retain Wander within their existing operating regions. Activity
assignment neither creates accounts nor grants tools. Characters must already
have a native usable axe in inventory/equipment or in their bank. Only logs,
oak logs and willow logs are deposited. `bankWhenFull: false` stops at full
inventory; it does not drop items. `preferHigherTrees` controls the tested
normal/oak/willow preference while native skill checks remain authoritative.

Private administration, with the usual external `HALLUMINA_RUNTIME_DIR`:

```sh
node scripts/playerbot-runtime.mjs status
node scripts/playerbot-runtime.mjs activity-pause UUID
node scripts/playerbot-runtime.mjs activity-resume UUID
node scripts/playerbot-runtime.mjs deactivate UUID
node scripts/playerbot-runtime.mjs shutdown 300
```

Status includes the reason for waiting and actual native XP, level, inventory
space, hitpoints and bank resource counts. `MISSING_TOOL` does not generate an axe.
`INVENTORY_BLOCKED`, `BANK_FULL_OR_REJECTED`, `BANK_REJECTED`,
`BANK_UNREACHABLE`, `UNSUPPORTED_LOCATION`, `INVENTORY_CHANGED`,
`NATIVE_THREAT`, `REFUGE_UNREACHABLE` and exhausted `ROUTE_UNREACHABLE`
require inspection before resume. Ordinary depletion/interruption and temporary
resource absence recover with bounded cooldowns. Resume clears a waiting decision,
not character state. Supported native events run through the
[shared controller](random-events.md) before Woodcutting decisions; consult its
[coverage matrix](random-event-inventory.md) for unsupported waiting cases.
Native relocation is saved in place and retains the Woodcutting goal. A destination
outside approved routes waits for ordinary player recovery. Reachable owned axe
heads can be recovered and reassembled natively; no replacement tool is created.

The measured approach turns north at `(3142,3238)` and crosses to Draynor at
z3264, avoiding the jail guards. Native hunt metadata excludes dangerous resource
and bank paths; low-level characters avoid the southern willows, dark wizards
and northern highwayman. Recent native combat stops resource decisions. A safe
reachable refuge is attempted through ordinary movement; otherwise the controller
waits. Inspect health, location and equipment before resuming. Passing the route
test does not establish that native gameplay is risk-free.

The exact circuit and source entrypoints are in [the design](woodcutting-design.md).
Evidence and limits are in [validation](woodcutting-validation.md). The fresh
authenticated circuit, human browser actions, restart/resume and 25-player/five-
woodcutter acceptance all pass; see the exact tested revisions and native counters
in that record. Five mixed
woodcutters are a separate workload from PR6's historical 100 wanderers; this PR
does not establish capacity for 100 simultaneous woodcutters.

## Stopped-world Ubuntu upgrade and rollback

This procedure is documentation; acceptance never deploys to an existing VM.

1. Schedule maintenance with the existing private controller. Wait for every
   managed logout/save acknowledgement, zero unresolved sessions, and successful
   native server exit. Stop the service and verify its listeners/workers stopped.
2. Retain a **full backup** outside the checkout/runtime: staged Engine/Content,
   world and population/activity configurations, generated RSA keys, SQLite plus
   associated WAL/SHM where present, native saves, playerbot registry, encrypted
   credential store/key and deployment artifacts. Keep permissions private. Record
   current code/overlay hashes and all three exact upstream pins. Do not print
   secrets or publish raw saves.
3. Check out the reviewed parent commit, retain all upstream pins and run the
   documented frozen installs and pin verification. The installer recognizes the
   exact merged PR6 overlay as well as released PR5 versions. Unknown or edited
   staged source/support files are refused before any write; review them while
   stopped rather than replacing them by force.
4. With the runtime still stopped, run
   `node scripts/playerbot-overlay.mjs install /absolute/NEW/private-backup`.
   It preflights every affected file, backs up the complete runtime, applies the
   exact overlay transactionally and verifies protected persistence. Typecheck
   the staged Engine. Do not overwrite runtime world settings with an example.
5. Start with skilling disabled. Verify normal native human login, saved
   progression and Idle/Wander. Stop again to opt in one existing eligible
   woodcutter, then validate inventory → bank → return before increasing the cap.

To disable the activity, pause or drain woodcutters, wait for acknowledged saves,
stop the server and set either activity enable switch false. To remove the entire
playerbot overlay, while stopped run
`node scripts/playerbot-overlay.mjs rollback /absolute/NEW/private-backup`.
It restores pristine pinned engine integration and removes owned support modules,
preserving current native persistence. Ordinary human gameplay remains available.

For code rollback to the previous release, restore **only code and compatible
configuration**, with playerbots/skilling off until the previous version's region
and overlay checks pass. Do not restore an older full backup over newer account
databases, saves or banks: that would discard legitimately earned progression.
Characters now saved outside PR6's wandering regions must remain offline in the
old controller or be moved legitimately by the player; do not rewrite their saved
coordinates. Retain the full backup for recovery, and keep an installation with
an incomplete automatic rollback stopped until repaired and verified.

## Limits and next steps

Only the measured surface circuit and normal/oak/willow products are supported.
Other cities, stairs, gates, shops, tool purchases and generic dialogue solving
need separate native interaction and route validation. Random events may require
manual resolution; earned items and native progression remain authoritative.
An unexpected crash may lose progress since the last native autosave. There is
no crash journal or per-action save.

Future gathering skills can reuse the input adapter, behavior interface, route
budget and native interface transactions, with their own compiled resource
metadata and minimal skill state machine. Validate each skill's suspension,
depletion and reward rules before extending product or region lists. Larger
woodcutting populations require separate authenticated contention, observer and
endurance measurements; PR6's wandering capacity is not a skilling capacity test.
