# World navigation operations

Use a **fresh external disposable world**. Never reset an existing database,
replace a character save or deploy this draft to the existing Ubuntu server.
Install through the guarded, stopped-world overlay procedure; native save and
account directories are backed up and checked for unchanged bytes.

## Enable and assign a destination

Navigation is disabled when `engine/data/config/playerbot-navigation.json` is
absent. In a stopped disposable runtime create this private mode-0600 file:

```json
{"enabled":true}
```

Start with normal authenticated population mode
`HALLUMINA_PLAYERBOT_POPULATION=1`. Existing activity circuits retain their
defaults. A standalone journey requires a separate private UUID destination:

```sh
export HALLUMINA_RUNTIME_DIR=/absolute/disposable/world
node scripts/navigation-goals.mjs set UUID '{"schemaVersion":1,"revision":0,"destination":{"x":3098,"z":3266,"level":0},"state":"active"}'
node scripts/runtime.mjs start
node scripts/playerbot-runtime.mjs activate UUID
node scripts/playerbot-runtime.mjs status
```

The assignment stores intent only. Actual native coordinates, supplies, XP,
inventory, equipment, bank and login ownership are never copied into it. On
restart the route is rebuilt from the native saved position. Updates require
the next revision and a stopped world. Unknown fields and unsafe file aliases
are rejected. `show UUID` reads the current intent.

## Inspect, pause and recover

Status exposes the destination, current leg, reason, excluded edges, route
attempts, replans, interaction receipts and planning/execution costs. Existing
private `activity-pause UUID` and `activity-resume UUID` handle individual
journeys. Pausing is durable; cancellation uses a new revision with state
`cancelled` while stopped. Arrival holds for review or native logout.

RandomEvents remains authoritative. A supported event suspends the journey,
verifies its own native receipts and returns control only after safe location
validation. Unsupported event destinations retain their real coordinates and
waiting reason. Do not move the character in a save. Inspect the event through
status and use the existing event-retry operation only for supported recovery.
An unexplained navigation relocation requires manual intervention and a new
validated plan, never a fabricated return teleport.

To stop, use `deactivate UUID` or `drain`, wait for acknowledged logout saves and
zero sessions/save queue, then SIGTERM and wait for clean native shutdown.
Preserve the entire stopped external runtime for progression or restart tests.
Use existing backup/restore tools; never restore isolated character files over
a running world or clear ownership rows manually.

## Reproduce source metadata

Build a separate stopped runtime, then run:

```sh
node scripts/build-world-navigation-index.mjs
node scripts/build-world-navigation-index.mjs --check
```

The generator reads pinned map definitions and native collision in memory. It
does not load accounts or change saves. Index coverage grants no unconditional
permission to farm every NPC or traverse every door; consult coverage and
authenticated validation before enabling a destination.

With navigation enabled, Woodcutting uses a safe graph approach to a booth in
its existing registered Draynor bank area. Fishing and Mining retain their
measured circuits. A blocked approach preserves resources and stops; inspect
the reason before resuming. Completed standalone navigation holds its character
for review. A cancelled intent also holds; archiving a test-only intent while
stopped may return control to the existing durable activity assignment. Preserve
that intent in private history and never edit the native character save.
