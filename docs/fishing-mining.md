# Operating mixed gathering populations

Use the existing [population setup](playerbot-population.md). Each activity is
independently disabled by default. Place the reviewed configuration in the
external runtime's `engine/data/config/playerbot-activities.json`, and enable the
global switch plus the desired skill. Keep `HALLUMINA_PLAYERBOT_POPULATION=1`.
Begin with one character per new skill before raising independent caps.

```json
{
  "enabled": true,
  "woodcutting": { "enabled": true, "maxActive": 3 },
  "fishing": { "enabled": true, "maxActive": 3 },
  "mining": { "enabled": true, "maxActive": 3 },
  "discoveryBudgetPerTick": 2
}
```

This is an opt-in example, not installed runtime configuration. Existing
archetype filters can constrain assignments without altering the registry.
Assignments last for the active session; no account or registry migration is
needed. Other characters retain Idle/Wander. A character needs an existing native
usable tool in inventory/equipment or its own bank. No supplies are generated or
purchased. Fishing currently supports the small-net method; Mining supports
copper, tin, clay and level-15 iron in the selected surface mine.

Only approved resources are deposited. Nets, usable pickaxes, axes, food, coins,
runes, bait, feathers, quest items and unrelated equipment remain protected.
Pre-existing gems remain protected; the Mining policy can deposit earned excess
through native bank interactions. A full bank or unexpected inventory change
waits for inspection rather than removing or dropping items.

Use the private runtime CLI for `status`, `activity-pause UUID`,
`activity-resume UUID`, `deactivate UUID`, or `shutdown 300`. Resume acknowledges
the actual current inventory; it does not restore items, health or location.
`MISSING_TOOL`, `UNSUPPORTED_LOCATION`, `INVENTORY_CHANGED`,
`BANK_FULL_OR_REJECTED`, `BANK_UNREACHABLE`, `NATIVE_THREAT` and
`REFUGE_UNREACHABLE` describe actionable waiting reasons. Normal depletion,
relocation and interruption use bounded retries. A character relocated by a
native random event remains at its real position with its original goal and may
need manual recovery. The [shared event controller](random-events.md) handles
supported hazards, puzzles and owned tool recovery before ordinary gathering;
the [coverage matrix](random-event-inventory.md) identifies unsupported cases.

The [design](fishing-mining-design.md) specifies native entrypoints and supported
circuits. The [validation record](fishing-mining-validation.md) distinguishes
actual authenticated gameplay, synthetic faults, browsers and endurance evidence.
Only completed measurements in that record establish tested behavior/capacity.

## Stopped-world Ubuntu upgrade

These instructions do not authorize or perform deployment.

1. Schedule maintenance and wait for acknowledged bot and human saves, zero
   unresolved sessions and native shutdown. Stop the service and its workers.
2. Keep a complete private external backup of native saves (including bank and
   new skill progression), account/login SQLite databases and WAL/SHM files,
   playerbot registry, encrypted credentials and credential key, generated RSA
   keys, world/population/activity configuration and staged code. Record the
   parent commit and the three unchanged upstream pins. Preserve private modes.
3. Check out the reviewed PR8 parent commit. Initialize submodules without
   `--remote`, run the frozen installer and verify upstreams. Do not replace
   existing runtime configuration with the example.
4. While stopped, run `node scripts/playerbot-overlay.mjs install
   /absolute/NEW/private-backup` with the existing external runtime variable.
   The exact merged PR7 overlay and initial PR8 overlay (`ee7a7c3`) are recognized
   through their recorded file hashes. The route correction resumes full inventories
   from saved intermediate circuit positions. Unknown staged modifications fail
   preflight; review them rather than overwriting them. Ordinary install errors
   restore previous code automatically; a failed rollback keeps startup blocked.
5. Typecheck the staged engine. Start with skills disabled, verify human login
   and persistence, then stop and opt in one existing character per desired skill.
   Verify an entire gather/bank/return cycle before increasing caps.

To disable new skills, drain and save, stop, then set their flags false. For code
rollback, retain the latest saves, banks, databases, registry and keys. Restore
only compatible code/configuration, with activities disabled until previous
region checks pass. Never restore an older full backup over newer earned
progression merely to roll back code. Characters saved at the new mine may need
legitimate human movement before an older controller can admit them. Full overlay
removal uses `playerbot-overlay.mjs rollback /absolute/NEW/private-backup` while
stopped and preserves native persistence.
