# Autonomous native melee PvE

PR9 implements the measured chicken/cow melee circuits. Review exact-source
results and retained native-event failures in [combat validation](combat-validation.md)
before enabling Combat beyond a disposable character.
The [design](combat-design.md) describes the pinned native action boundary.

Combat uses existing authenticated playerbot identities and their own native
characters. It must never provision accounts, grant equipment/food, alter XP or
HP, replace dropped items or recover death by teleporting.
Raw fish is not cooked food. A character without supported supplies waits with
an actionable reason. Its activity assignment remains Combat while waiting.
The [shared random-event controller](random-events.md) handles supported events
before ordinary Combat planning and preserves native attacks, death and penalties.

## Configuration and operation

The global activities switch and Combat are independently disabled by default.
An opt-in activity file can include:

```json
{
  "enabled": true,
  "combat": {
    "enabled": true,
    "maxActive": 3,
    "archetypes": ["combat"],
    "targets": ["chicken"],
    "lootEnabled": true,
    "publicLoot": false,
    "buryBones": true,
    "bankWhenFull": true,
    "eatBelowPercent": 55,
    "retreatBelowPercent": 30,
    "minimumFoodToFight": 2,
    "restockFood": 4,
    "bankAfterKills": 0
  },
  "discoveryBudgetPerTick": 2
}
```

The first target chooses one fixed, measured circuit for that session: Fred's
chickens–Draynor or, with `targets: ["cow"]`, the southern Lumbridge cow field–
Draynor. Native gate Open, collision and exact route endpoints are required.
Saved positions are retained; unknown locations wait. This is not unrestricted
world navigation. Archetype filters can keep combat identities independent from
gatherers. Caps and assignment stay stable while a character waits.

`bankAfterKills: 0` leaves trips driven by capacity/supply policy. A positive value
permits an earlier trip after that many kills. Deposits include approved feathers,
raw chicken, cowhides and raw beef, plus bones when burial is disabled. Food,
equipment, coins, tools and unrelated items remain protected. Native withdrawals
take existing shrimp/bread up to restockFood, subject to real bank stock and slots;
having at least minimumFoodToFight permits return even when the desired stock is
unavailable. No food at the bank produces NO_FOOD.

Food healing comes from the pinned consume_table. Current/max HP and XP are
separate native values. Existing native melee style/equipment are used; selecting
a training style is deferred. Ranged/autocast characters wait. Native NPC
retaliation, damage, death, experience, item ownership and random events remain
enabled. Pause stops new combat decisions and uses legitimate retreat if needed;
even an accepted encounter awaiting its first retaliation must be left before
PAUSED is acknowledged. Resume rechecks the character. Invalidated encounters
with continuing own retaliation retreat before bounded reselection. Interrupted
travel retries the same measured leg at most three times.

An observed death leaves that controller waiting. Explicit resume or a later
admission rechecks the current native state and supplies; there is no persistent
operator-approval flag. Lost equipment remains lost.

Default loot is limited to allowlisted private drops near an attributed kill.
`publicLoot` only permits ordinary public visibility inside that same bounded
kill window; it cannot reveal another player's private items. Metrics distinguish
inputs, positive native damage observations, actual kills, pickups, burial,
consumption, deposits, withdrawals and post-bank kills. Read-only status and
per-character pause/resume use the existing private playerbot control socket.

## Stopped-world Ubuntu upgrade

1. Stop admissions, drain managed characters and gracefully shut down the world.
   Verify native logout/save acknowledgements, zero unresolved sessions and clean
   process exit. If acknowledgement is missing, resolve ownership before upgrade.
2. Make a full private backup of keys, databases, registries, native saves, staged
   code and configuration. Keep the backup outside the source checkout with
   restrictive permissions. Do not publish it as evidence.
3. Verify the three upstream pins. Install only the exact-source-validated
   Hallumina overlay using the existing stopped-world installer and a NEW private
   backup destination. Unknown staged modifications must fail preflight.
4. Typecheck the staged engine. Keep both the global activities switch and
   Combat disabled for the first restart; retain the established population and
   human-slot reserve settings.
5. Verify ordinary human login, movement, combat, item pickup, food, banking and
   logout/save. Confirm gathering behavior before increasing managed population.
6. Enable one eligible disposable Combat identity. Observe an entire native
   kill/loot/Prayer/food/bank/restock/return circuit, acknowledged logout and
   restart progression. Review waiting reasons, tick cost and script errors.
7. Increase Combat population gradually within the measured acceptance scope.
   Existing Wander benchmarks do not establish capacity for 100 combatants.

Rollback changes code using the protected stopped-world overlay workflow. Keep
the latest legitimately earned progression: never restore an older save/database
backup over newer characters merely to roll back code. If an unknown code edit
or failed automatic rollback blocks verification, keep the world stopped and
retain the private backup for repair.

PR9 does not authorize an automatic deployment or merge. PvP, ranged/magic,
dungeons, Chaos Druids, buying supplies and automatic equipment replacement remain
outside its scope.
