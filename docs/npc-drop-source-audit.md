# Native NPC drop source audit

Audited source: Content `a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe`,
Engine `ddd01b3f32f0a04a18f05a468da962f57d0a1708`; rs2b0t remains
`27e57fa331656df5a0d9b7b1cd1f4ec0c44519bb`. No upstream changes.

## Dispatch and ownership

`Npc.ts` maps native queue 3 to `AI_QUEUE3`. `ScriptProvider.getByTrigger`
looks up the NPC type, then its category, then the global handler. Script
subjects `_chicken` and `_cow` are categories; `chaos_druid` is a type.
Men use category `_citizen`, which jumps to `label,man_drop_table`. A script
header is therefore not an NPC ID. IDs come from `content/pack/npc.pack`;
configuration sections supply category, displayed name, visible combat level,
stats, membership and `param=death_drop,...` overrides.

The global handler in `skill_combat/scripts/npc/npc_combat.rs2` calls
`npc_default_death`. This invokes `npc_death`, then emits one configured
`death_drop` only if non-null and `npc_findhero` succeeds. The `death_drop`
parameter default is defined in `skill_combat/configs/npc_combat.param`.
Overrides may explicitly be null. An NPC with a special death handler must
not inherit a presumed default drop when that handler does not emit it.

`npc_death.rs2` handles native animation, delay and removal. `NPC_FINDHERO`
selects the highest native HeroPoints damage contributor and requires that
player to remain in the world. `OBJ_ADD` uses that active player's hash for
private ownership (see Engine `ObjOps.ts`). Public visibility follows native
lifecycle rules. All rates in the index assume an eligible kill owner; they
are not promises of loot for every attacker. No ownership changes are needed.

## Quantities, randomness and shared procedures

`obj_add(coord,item,count,duration)` emits a stack. RuneScript procedures may
return both item and quantity: `obj_add(npc_coord,~randomherb,duration)` is
not a three-argument shortcut with an unspecified quantity.
`random(n)` uses the native uniform integer range 0 through n-1;
`randominc(n)` includes n. `~random_range` must be traced before indexing.
An ordered if/else chain consumes a single roll: successive thresholds are
intervals, not independent chances.

Chicken emits configured bones and one raw chicken. Its feather roll has
32/128 outcomes for 15 and 32/128 for 5: probability 1/2 and expected quantity
5 per eligible kill. Cow emits configured bones, one raw beef and one cowhide.

Man's normal roll selects `randomherb` on [35,58): 23/128. On member worlds
that procedure rolls 128 with herb weights 32,24,18,14,11,8,6,5,4,3,3.
The items are **unidentified** herbs, not the cleaned leaves. Guam's expected
quantity is 23/512. On free worlds the helper returns ten coins instead.

Chaos Druid has one herb roll on [17,52) and two independent herb rolls on
[52,63). Member-world guam expectation is (35+2*11)/128 * 32/128 = 57/512;
probability of at least one guam is 35/128 * 1/4 + 11/128 * (1-(3/4)^2)
= 217/2048. Chance of a drop and expected quantity must stay distinct.
Its unholy symbol mould branch additionally requires
`%itgronigen >= ^itgronigen_complete`; the shared jewel procedure also depends
on the worn ring of wealth, membership, Legends Quest and underground location.
Do not flatten those into unconditional rates.

## Conditional and tertiary logic

`rat.rs2` emits a rat's tail only in two Witch's Potion stages and only if
both inventory and bank lack it. This is a conditional source, not a normal
rat drop. Quest vars, inventory predicates, NPC identity, coordinates and world
membership all occur in the wider source.

Treasure Trail helpers check membership, existing clues and player lookup;
they select clues from enums, sometimes clear progress, and may inspect NPC
identity/category/name. `trail_checkmediumdrop` includes the chicken clue-key
condition. Database-backed `roll_on_drop_table` loops through row weights;
other handlers transform NPCs, award quest progression or perform nested calls.
These require explicit extraction support or an unresolved record. Literal
items found in such code are possibilities only; a syntax search is not a
probability derivation.

## Scope and coverage

The pinned source inventory contains 145 NPC config files, 1,596 NPC sections,
1,542 RuneScript files, 234 queue-3 entry points and 78 files in the drop-table
script directory. The audit includes special handlers outside that directory.
Not every NPC is attackable; some have no drops, some use the global default,
and some have nonstandard death/quest transformations. A mapped handler is
not evidence of an executable farming route.

The generator and its coverage report will distinguish exact structured
analysis, conditional extraction, possible literal items and unresolved calls.
It must retain source hashes, missing mappings and parser limitations. Rates
come from these pinned scripts; their Wiki comments are not external evidence.

## Validation status

Initial research milestone: pins verified; PR #10 merge `9692284` confirmed.
Independent arithmetic above is the oracle for the extraction tests. Native
resource gameplay acceptance has not yet run. See the evolving coverage and
resource-acquisition validation documents for implemented coverage and results.
