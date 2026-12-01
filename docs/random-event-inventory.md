# Native random events at the r289 pin

Audited Content `a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe`. Engine and
rs2b0t remain at the three commits in `hallumina/compatibility.json`.
The reproducible [source manifest](evidence/random-event-source-audit.json)
records every entry point and SHA256 for all 39 files under
`content/scripts/macro events/` and all external references. Recheck with
`node scripts/random-event-audit.mjs`. Source inspection is not gameplay validation.

## Common mechanics

`scripts/macro_events.rs2` supplies eligibility, general spawning, ownership,
logout/login, hostile abandonment and failure/return teleport procedures.
`configs/antimacro.npc`, `.obj`, `.varp`, `.varn`, `macro_events.constant`,
`.enum`, `.param`, `.dbrow`, and `macro_events_teleports.enum` define the
native IDs, variants, intervals, items and destinations. All paths in the
matrix below are relative to `content/scripts/macro events/scripts/`.

Eligibility excludes Tutorial Island, duel arena, gnomeball, trawler, games room,
Castle Wars, monkey transformations and an already-positive `%macro_event`.
Free worlds omit Strange Plant. The 500-tick general timer uses `afk_event`.
General spawns find an adjacent walkable square and set `%macro_event_uid`.
Genie/MOM follow the player; native ownership is `%npc_macro_event_target`.
Hostiles generally clear `%macro_event` immediately, so that variable alone
cannot detect them. Six combat variants are selected at player combat levels
11/21/41/61/91, yielding NPC levels 14/29/49/79/120/159.

Logout clears the target of `%macro_event_uid`; login queues a reset and
respawns only types with `follow_player_on_logout` (Genie/MOM). Native NPC
timers remove abandoned hostiles. Permanent `%macro_event_target_coord` supports
Mime/Maze return and chest gas; `%macro_event` and UID are transient.
Failure teleport uses separate free/member destination enums; its script clears
the event, delays one tick and uses the native safe jump. Normal event return
uses the saved target or native Lumbridge fallback when blocked/missing.
Neither is permission for a controller to teleport.

## Complete coverage matrix

Initial audit checkpoint: every controller/test column is **NOT IMPLEMENTED**.
Later implementation and measured outcomes are maintained in
[validation](random-event-validation.md); SAFE WAIT never means solved.
Every listed event has executable native mechanics; historical reconstruction
TODOs below describe limitations of that implementation, not missing handlers.

| Event / identifier | Source | Trigger / eligibility | Native resolution, success and reward | Failure / deadlines / risk | Initial handler / test |
|---|---|---|---|---|---|
| Swarm / 1, `macro_swarm` | general/macro_event_swarm.rs2 | General selection | Ordinary movement beyond pursuit, then native timer despawn; no reward | Attacks immediately, 20-tick abandonment timer, max range 15; damage/death | NOT IMPLEMENTED |
| Genie / 2, `macro_geni` | general/macro_event_genie.rs2 | General selection | Owned Talk-to gives `macro_genilamp`, closes event; continue dialogue; lamp has separate skill-choice interface | 20-tick timer, warning states 0–2 then native penalty teleport; follows on login | NOT IMPLEMENTED |
| Drunken Dwarf / 3, `macro_dwarf` | general/macro_event_drunken_dwarf.rs2 | General selection | Owned Talk-to adds one kebab and beer and ends event; continue chat | 10-tick timer, states 0–3 warnings, 4 becomes ranged attacker; damage/death, no teleport; no follow-on-login flag | NOT IMPLEMENTED |
| Mysterious Old Man gift / 4, `macro_mage` | general/macro_event_mysterious_old_man.rs2 | General selection | Owned Talk-to; kebab, spinach roll, 240 coins or member casket; native farewell | 20-tick timer, 3 warnings then penalty teleport; follows on login | NOT IMPLEMENTED |
| Strange Plant / 5, `macro_triffidseed` | general/macro_event_triffid.rs2 | General, members only | Wait for visible fruit maturation and Pick; one strange fruit; native delayed despawn | 45-tick maturation then 45-tick hostility transition; angry plant attacks and can kill; no artificial reset | NOT IMPLEMENTED |
| Strange Box / 6, `macro_cube` item | general/macro_event_strange_box.rs2; general/macro_event_mysterious_old_man.rs2 | General MOM delivery; full inventory / 28 boxes changes encounter to Maze | Open held option 1; read `macro_cube` interface question, 3 rendered colored shapes and 3 answers; click answer; removes ONE box; last grants coins (80/160/240/320/640), uncut gem or member half-key | Incorrect answer adds box; 150-tick replication, 16-tick unstack; drop/bank/alch attempts replicate; login restores timers; no damage/transport from box itself | NOT IMPLEMENTED |
| Mime / 7, progression 100/101/102 | general/macro_event_mime.rs2 | General MOM immediate transport; mapzone 0_31_74 | Watch actual Mime animation; click matching one of 8 visible `macro_mime_emotes` buttons, 4 consecutive successes; native return, emote unlock or outfit/500 coins | Wrong answer resets streak; 32-tick global cycle, 2-tick NPC timer; native movement between stage tiles; restart mapzone resets streak; no inherent damage | NOT IMPLEMENTED |
| Maze / 8 | general/macro_event_maze.rs2 | General MOM transport to one of 4 corners; mapzone 0_45_71 | Collision-aware movement, one-way door Open actions, Touch centre statue; native return, 3 native reward rolls; optional chest Search | Reward falls 1% per 5 ticks; zero reward still permits return; chest cooldown 100 ticks; logout keeps permanent return coordinate and mapzone restores timer, transient potential reset; no direct damage | NOT IMPLEMENTED |
| Dryad / `macro_dryhadguardian_1..6` | woodcutting/macro_event_dryad.rs2 | Woodcutting, including achey; ordinary eligibility | Fight owned native NPC or flee beyond range and await native despawn; combat drops axes/runes/banana/knife/herbs/gems | Attack after 1 tick; 20-tick timer; damage/death and consequent native item loss | NOT IMPLEMENTED |
| Ent / `macro_ent_*` | woodcutting/macro_event_ent.rs2 | Chopping eligible tree; absent for achey | Stop native ent interaction, wait for original tree or choose valid tree; no reward | Tree replaced 60 ticks, invisible blocking locs; continued swings increment `%macro_ent_counter`, counter 6 breaks axe via `broken` param; no direct damage | NOT IMPLEMENTED |
| Lost axe / handle and head | woodcutting/macro_event_lost_axe.rs2 | Woodcutting including achey | Native head floor pickup then inventory Use with handle; native reconstruction; otherwise own-bank replacement | Actual equipped/inventory axe becomes handle; head projectile to walkable tile within 1–7; native loot lifetime; possible permanent tool loss; no direct damage/transport | NOT IMPLEMENTED |
| River Troll / `macro_rivertrollguardian_1..6` | fishing/macro_event_river_troll.rs2 | Fishing equipment actions | Fight owned NPC or flee and native despawn; drops bait/feathers/fish/etc | Attack after 2 ticks, timer 20; damage/death | NOT IMPLEMENTED |
| Big Fish / `macro_bigfish` | fishing/macro_event_big_fish.rs2 | Fishing; also whirlpool fallback where unavailable | Wait for script, recover privately thrown native tool via pickup or own-bank replacement; validate changed spot | Spot changes for 5 ticks, delayed projectile removes real tool and floor lifetime is half loot duration; animation disappearance TODO; no HP damage in script | NOT IMPLEMENTED |
| Whirlpool / `macro_whirlpool_*` | fishing/macro_event_whirlpool.rs2 | Fishing at a spot with whirlpool param | Stop interaction, wait 60 ticks / choose ordinary spot | Repeated attempts increment `%macro_whirlpool_counter`; 5 consumes tool; no direct damage | NOT IMPLEMENTED |
| Rock Golem / `macro_golemguardian_1..6` | mining/macro_event_rock_golem.rs2 | Mining incl. rune essence, fallback general if 2x2 unavailable | Fight owned NPC or flee and native despawn; native ore/rune/bar/stout/tool/gem drops | Attack after 2 ticks; melee/ranged attack present despite historical date TODO; timer 20; damage/death | NOT IMPLEMENTED |
| Mining gas / `_mining_rock_macro_gas` | mining/macro_event_gas.rs2 | Mining where rock has `macro_gas` param; absent rune essence | Stop interaction; native rock restore after 60 ticks | `%macro_gas_counter` reaches 4 then queues 10 damage and breaks real pickaxe; can kill; native repair by Nurmof outside supported routes | NOT IMPLEMENTED |
| Lost pickaxe / handle and head | mining/macro_event_lost_pickaxe.rs2 | Mining including rune essence | Floor pickup and Use head with handle or own-bank tool | Equipped/inventory pickaxe transformed; head thrown 1–7 tiles with native lifetime; may lose tool permanently; no direct damage | NOT IMPLEMENTED |
| Zombie / `macro_zombie1..6` | prayer/macro_event_zombie.rs2 | Burying bones | Fight owned NPC or flee, timer despawn; native bones and other drops | Attack after 3 ticks, timer 20; damage/death; drop rates reconstructed | NOT IMPLEMENTED |
| Shade / `macro_shade1..6` | prayer/macro_event_shade.rs2 | Burying bones | Fight owned NPC or flee; member robe drops possible | Attack after 3 ticks, timer 20; no free-world drops; damage/death | NOT IMPLEMENTED |
| Watchman / `macro_watchman1..6` | thieving/macro_event_watchman.rs2 | Pickpocket, stalls, chests, MM market | Fight owned NPC or flee; native drop table | Attack after 2 ticks, timer 20; damage/death; historic rates guessed by pinned content | NOT IMPLEMENTED |
| Poisonous chest gas / `chest_macro_gas` | thieving/macro_event_poisonous_gas.rs2 | Trapped chest random branch | Ordinary movement out of 1-tile damage radius; wait for native loc reversion | Chest 100 ticks; timer initial 1 then 4; 2–3 green damage per tick window, can kill; `%macro_event_target_coord` used; login `check_chest_macro_gas` restores timer | NOT IMPLEMENTED |

## External triggers, interfaces and recovery dependencies

External callers include woodcutting, every fresh/salt/rare/member/Tai Bwo Wannai
fishing implementation, mining/rune essence, bone burial, pickpockets/stalls/
trapped chests/MM market, magic (alchemy, teleport, enchant, superheat, orb,
bones and telegrab), cooking, flax picking, spinning, smelting/cannonballs and
jewellery. These are in the manifest, including native debug fixtures.
There is no separate native random-event catalog hidden in those callers.
NPC combat rejects another player's `%npc_macro_event_target`.

Interfaces audited: `macro_cube.if`, `macro_mime_emotes.if`, `mazetimer.if`;
lamp interface/script in `content/scripts/general/scripts/xplamp` (see manifest), generic
chat/objbox helpers, bank/alchemy box refusals, equipment `fixed`/`broken`/
`axe_head`/`pickaxe_head` params, Bob/Nurmof repairs, fishing spot configs,
mining gas loc configs and Maze doors/chests/statue. Lamp XP is native skill
choice, not part of receiving the lamp; preserving an unused lamp is legitimate.
Maze is a shared mapzone rather than a private instance. Mime's visible NPC is
shared and must never be required to carry private event ownership.

No Freaky Forester, Sandwich Lady, Evil Chicken, Evil Bob, Security Guard,
Gravedigger or other later historical event is implemented by these dispatchers.
The commented tangle-vine note is not an implemented event.
