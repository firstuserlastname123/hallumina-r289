# r289 capability audit for regional planning

Base: merged PR #13, `4d7ace8`. Engine `ddd01b3f32f0a04a18f05a468da962f57d0a1708`,
Content `a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe`, rs2b0t
`27e57fa331656df5a0d9b7b1cd1f4ec0c44519bb`. No pin changes.
This source audit preceded implementation. Native validation is recorded separately
in regional-planning-validation.md; source presence is not a gameplay result.

| Candidate | Historical / pinned sources | Native gameplay evidence before PR14 | Navigation / autonomous inclusion |
| --- | --- | --- | --- |
| Normal, oak, willow trees | January 2005; `skill_woodcutting/configs/trees.dbrow`, `scripts/woodcut.rs2`; levels 0,15,30 in this pin | PR7/13 native XP, logs, banking, contention evidence | Existing Draynor controller; investigate Lumbridge, Varrock, Falador and Edgeville using bounded map discovery and actual object interaction routes |
| Yews / magic | Same table: 60 / 75; native axes listed per row | Source only for these resources at audit time | Yews at Edgeville (3085,3468), (3085,3481). Gnome example magic (2432,3410), yews (2432,3425); Seers magic (2690,3427), yews (2705,3459). Graph excludes Gnome/Seers/Catherby. Enable only measured in-graph sites |
| Mining | `skill_mining` rock definitions/scripts, packed native DB metadata | PR8 native copper/tin/iron progression, bank return | Existing Rimmington–Draynor circuit. Higher ores and other mines require controller/route validation; not inferred from level |
| Fishing | `skill_fishing/scripts/fishing_spots`, DB rows | PR8 small-net shrimp/anchovies native progression and banking | Draynor small-net circuit only; bait, fly, harpoon, lobster controllers absent |
| Melee | `CombatTargets.ts`, native NPC definitions/drop scripts | PR9 chickens/cows, kills, loot, food, bank and death evidence | Existing Lumbridge farms only; native level/style/supply restrictions remain. Other map NPCs are not automatically safe melee targets |
| Bank / tools / food | `interface_bank` scripts; native booth OP2 and inventory interface actions | PR7–13 native deposits/withdrawals and receipts | Graph bank anchors and reciprocal directed routes; no inventory editing, automatic equipment upgrades or buying |
| Cooking / smithing | `skill_cooking`, `skill_smithing` scripts and native items present | No autonomous end-to-end preparation evidence | Controllers absent; raw fish is not counted as edible food. Food acquisition dependency blocked without banked supported food |
| Rune essence | `skill_runecraft/scripts/essence_mine.rs2`, `essence_mine_teleports.enum` | Script presence only in this audit | Native NPC dialogue/teleport, pickaxe and return route unverified; no autonomous essence acquisition |
| Runecrafting / law | `skill_runecraft/scripts/runecraft.rs2`, `configs/runecraft.dbrow` | Script presence only | Law: level54, members-world, law talisman, `blankrune` essence; no controller or altar/boat graph support. Disabled |
| Player trade | `interface_trade/scripts/trade.rs2`; native Player/interface/ownership checks | No authenticated two-bot transfer/accept/cancel/disconnect evidence | Present in native scripts; autonomous trade absent. Cooperation remains capability gated |
| Quests | `quests/quest_troll/scripts/quest_troll.rs2`, native quest varps | Ordinary saved quest state exists; autonomous progression absent | Completion queue awards law talisman. Planner only reads quest values, never sets them; quest-controlled destinations remain disabled |
| Geographic transitions | `ladders+stairs`, `general_use`, doors, ships and quest handlers; PR12 source audit | PR12 native ordinary doors, curated stairs and trapdoor/cellar return | Only graph confirmed/validated interactions, hazard/access checks and exact native endpoints; ships, arbitrary ladders, locked/conditional doors and quest teleports not generalized |
| Magic / Ranged | Historical skills/equipment present | No autonomous controller | Unsupported, regardless of skill/equipment; resource planning cannot activate them |

The map survey loads the pinned native map and loc definitions. Tree footprints
are normally collision blocked: graph membership of an object's own tile is not
an approach proof. Resource execution must validate the native OP1 interaction
route and its reachable approach; bank anchors are distinct walkable tiles.

Law specifics: the ruins script checks the matching talisman and members world;
the altar checks Runecrafting and `blankrune`, consumes existing essence and
advances native XP. It does **not** explicitly check Troll Stronghold completion
at the altar. Historically the quest supplies the talisman; do not invent an
altar quest check or mark the quest complete. A future law plan must conservatively
require legitimate quest/access eligibility and talisman ownership, then execute
the unchanged native script. No pure essence (a 2006 mechanic) is introduced.
Port Sarim `monk_of_entrana.rs2` checks members world and searches both inventory
and worn equipment for extensive weapon/armour categories before native sailing.
No privileged movement can replace that dialogue and search.

High-level map investigation does not extend the graph: Gnome, Seers, Catherby,
Ardougne and Entrana remain disabled destinations even where loaded resources
exist. January-2005 target fidelity also means unused later-looking definitions
in this reconstruction do not authorize new mechanics.

The Ardougne-area source investigation inspected native LOC sections in map
squares 40–42 / 51–52. Yews occur at (2731,3331) and (2736,3334) in
`maps/m42_52.jm2:6478` and `:6681`, northeast of the city area. These are source
locations only: no approach, banking, quest access or native autonomous action
was validated there. Their coordinates are outside the unchanged PR #12 graph.
No Ardougne site is enabled.
