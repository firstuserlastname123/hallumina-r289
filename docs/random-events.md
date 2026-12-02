# Random-event operations

The shared controller runs for managed authenticated playerbots whenever the
playerbot overlay and pilot/population are enabled. It has no human-player hook
that changes event behavior. Inspect `randomEvent` alongside `activity` in the
existing private control-socket status. Never expose that socket publicly.

`MANUAL_INTERVENTION_REQUIRED` retains the character and activity. Its reason
identifies an unsupported event, inaccessible native NPC/interface, script
failure, deadline, destination or unexplained inventory change. Native attacks,
replication and penalty queues continue. Drain normally and wait for native save
acknowledgements before any intervention. Resolve the event through the ordinary
owned character login; preserve all items, XP and saved coordinates. Never edit
a save, manufacture a replacement tool/reward, or reset event vars to recover.

## Stopped-world upgrade and rollback

Use the same private stopped-world workflow as PR9. Drain the population, verify
zero unresolved ownership/save queues, request graceful shutdown and wait for
process exit. Keep the existing complete private runtime backup outside source
control. Do not install dependencies or overlays into a running world.

Run `HALLUMINA_RUNTIME_DIR=/absolute/runtime node scripts/playerbot-overlay.mjs
install /absolute/NEW/private-backup` with the reviewed source, then strict staged
typecheck and verification. The installer checks known source hashes before any
write and preserves account data, keys, registry and native saves. Start with
automatic activation off and inspect state before enabling the intended cohort.
This PR has not been installed into the existing Ubuntu world.

For rollback while stopped, retain the complete backup and use the same reviewed
installer's `rollback` command to restore pristine upstream staged sources.
That removes the playerbot integration; native human login/saves remain available.
To restore PR9 playerbots, use the exact reviewed PR9 checkout and restore only
its backed-up staged code/configuration after verification. Do not restore old
character saves over newly earned state. Keep activation off until verification
and save ownership are settled. An installer rollback marker requires repair
while stopped; never bypass it.

`event-retry UUID` re-observes the current native state after an operator has
legitimately resolved a blocking condition. It preserves the inventory baseline
and receipts, original assignment and per-character pause. Reobservation waits
for native actions and a discovery budget; known events still require their
native completion checks. Returning to a supported location records recovery
without counting a puzzle solution. An unexplained item change still fails integrity reconciliation.
The existing general activity-resume operation has broader signature-reset
semantics; do not use it to conceal unexplained changes.

Private `playerbots/activity-assignments/UUID.json` records the original goal.
Keep it with the registry in stopped-world backups. Do not delete/reassign it to
make a saved penalty location eligible. Disabling an activity or lowering its
capacity pauses preserved goals; it never silently reassigns them to Wander.

Current limits: Maze has no autonomous path/door/statue solver. Repair NPC routes
for already broken axes/pickaxes and general bank replacement of a lost tool
are not implemented. A private thrown tool or head outside an existing approved
route, an expired drop, an unknown interface, a depleted safe escape, or an
unsupported penalty destination requires intervention. Hostiles are escaped,
not deliberately farmed. Safe waiting can still end in genuine native death.

First logins while global skilling is disabled retain the earlier default Wander
behavior and remain eligible for later configuration-based training assignment.
Wander roles selected with the activity population enabled are durable, as are
all training goals. The PR's early failed disposable Woodcutting trial retained
its prematurely stored Wander goal as evidence; no native save or earned
progression was reset to correct that test.

For a PR9-to-PR10 upgrade, retain a private status/role map before draining.
PR9 did not store the live activity goal in the native character save. PR10
persists goals for its own managed admissions and never guesses a missing legacy
role from XP or a penalty destination. Review any legacy role map while stopped
before seeding a new private UUID assignment; never overwrite an existing goal,
change a native save, or use metadata to grant a broader route. Without an
authoritative prior role, preserve an out-of-region character for ordinary owned
player recovery and operator review.
