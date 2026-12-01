# Native melee PvE design

Baseline: merged PR8, `70de3bfb3c313db644f2029d252f2411487812d8`.
Engine `ddd01b3`, Content `a608090`, rs2b0t `27e57fa`; all remain pinned.

## Native execution boundary

A managed character is an authenticated ordinary `Player`, registered in World,
with the existing token-bound login/save/logout ownership. It needs no socket to
call decoded native gameplay handlers. PR8's `npcAction` updates the native rsbuf
observer list, calls `OpNpcHandler`, and supplies native entity pathfinding.
The exact-source overlay changes that handler's parameter from NetworkPlayer to
Player; it preserves visibility, delay and public-option validation.

Attack is public NPC option 2. `Player.processInteraction` validates the live
target, approaches it and dispatches `[apnpc2,_]` / `[opnpc2,_]` in
`skill_combat/scripts/player/player_combat.rs2`. Content checks single-combat
ownership (`npc_lastcombat`, `npc_aggressive_player`, `lastcombat`, `lastcombat_pvp`)
and enters `player_melee_attack`. The controller must not call those labels.
Content computes accuracy, capped damage, hero points, combat/Hitpoints XP,
animation, weapon attack delay, retaliation and the next native attack.
One accepted input is neither a hit nor a kill.

Current player HP is `levels[3]`, maximum is `baseLevels[3]`, XP in tenths is
`stats[3]`. NPC HP is `npc.levels[NpcStat.HITPOINTS]`, also index 3. These are
distinct arrays and must be tested with critically low HP and nonzero XP.
Existing native melee style/equipment will be retained; ranged/autocast characters
must wait rather than silently train another combat discipline.

## Death, loot and held items

`npc_default_damage` queues native death at zero HP. Chicken and cow queue3
scripts call `npc_death`, play the native death animation, delay, remove the NPC,
find the hero and create real drops. Respawn reuses native objects, so registration
and UID alone are insufficient: also observe zero HP/inactivity and invalidate
the controller's old encounter before respawn.

Ground objects have native lifecycle, count, receiver64, reveal and lastChange.
`World.getObj(..., player.hash64)` and `Obj.isValid(player.hash64)` enforce private
visibility; never enumerate globally and assume ownership. Initial loot policy
accepts only approved drops near an attributed kill, privately owned by that
character. Public-ground collection is separately opt-in. Pickup uses decoded
`OpObj(3,...)`, normal approach and `[opobj3,_]` / `pickup_obj`, with live identity
revalidation and observed inventory deltas. Content controls capacity and removal.

`OpHeldHandler` validates the visible inventory listener, slot, item and public
option. `[opheld1,_bones]` consumes real bones after its native delay and awards
Prayer XP. Food's `[opheld1,_category_58]` uses `player_consume_item`; native
`eat_delay` and `action_delay` remain authoritative. Only supported cooked food
with inspected native healing metadata will be used.

## Controller and preservation

The dedicated activity selects legal low-level chickens/cows, follows one
collision-validated surface circuit, observes combat, recovers interruptions,
loots, buries, eats, retreats, deposits approved loot and withdraws existing food
through the bank interface. It shares population discovery/input/path budgets, keeps
bounded retries/history, preserves assigned activity while waiting, and defaults off.
Equipment and unrelated items are protected; native death and random events stay
enabled. Unknown/unsafe positions wait. No save, XP, HP, drop or supply creation
belongs in the controller.

`CombatTargets`, `CombatTravel`, `CombatRecovery`, `CombatSupplies` and `Looting`
keep native identity/reachability, movement, retreat, food and drops separate from
the main state machine. `Banking` adds optional protected stock withdrawal to the
existing gathering bank path. Gate approach routes receive the same per-tile
permission/safety validation as travel; retreat uses the existing escape policy.
The northern Lumbridge approach avoids the measured spider spawn envelopes.

Native script vars store signed int32 UIDs, while Player.uid is uint32; ownership
comparisons normalize both. Kills require observed zero HP then inactivity,
unchanged registration/UID/type and the character's native hero attribution.
Drop age uses lastLifecycleTick as well as lastChange because newly spawned native
objects can have lastChange=-1. Actual inventory and Prayer deltas acknowledge
pickup and burial; nominal drop quantities do not become metrics.

Pause covers the accepted-input interval before native retaliation is observable:
the controller retains the selected NPC as a retreat threat and reaches refuge
before acknowledging PAUSED. Invalidated encounters with continuing own native
retaliation also retreat before bounded reselection. A gate opened by another
player can rotate collision across an already queued approach; interrupted travel
recomputes the same measured leg at most three times without relaxing path checks.

The full controller was introduced only after the authenticated native chicken
kill gate passed. Measured routes, gameplay evidence and remaining acceptance
belong in `combat-validation.md`; a passing typecheck is not gameplay evidence.
