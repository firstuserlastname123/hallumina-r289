# Autonomous native melee PvE

Implementation and acceptance are in progress on PR9. Keep Combat disabled until
the exact-source results in [combat validation](combat-validation.md) are reviewed.
The [design](combat-design.md) describes the pinned native action boundary.

Combat uses existing authenticated playerbot identities and their own native
characters. It must never provision accounts, grant equipment/food, alter XP or
HP, replace dropped items, solve random events or recover death by teleporting.
Raw fish is not cooked food. A character without supported supplies waits with
an actionable reason. Its activity assignment remains Combat while waiting.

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
