# r289 regional activity capability audit

Authority: `hallumina/compatibility.json`, Engine `ddd01b3`, Content `a608090`,
rs2b0t `27e57fa`. No upstream revision changes are part of this expansion.

The PR #14 controllers, observation/planning, banking, PR #12 routing and PR #13
productivity recovery were inspected before implementing controllers. Mining and
Fishing share Gathering; only Woodcutting currently receives a selected site.
Combat has native food, retreat, ownership, event, death and inventory guards;
the two-NPC ceiling is a validation boundary rather than a native combat rule.
These guards must remain authoritative when regional policy is supplied.

## Source evidence and admission gates

Mining's `skill_mining/configs/mine.dbrow` defines clay (1), copper/tin (1),
iron (15), silver (20), coal (30), gold (40), mithril (55), adamantite (70),
runite (85). `mining.rs2` owns rolls, depletion, gems and respawns;
`pickaxe_checker.rs2` uses current Mining and each tool's `levelrequire`.
Presence in this table is insufficient: each enabled product needs a live rock,
accepted native Mine action, ore/XP, banking and independently validated return.

Pinned pickaxe `levelrequire` values are bronze/iron **0**, steel **6**, mithril
**21**, adamant **31**, rune **41**. These differ from later game assumptions.
The native checker tests current Mining, then worn right-hand or inventory
ownership, in rune-to-bronze precedence. Resource requirements still apply
independently; possessing a rune pickaxe never makes a low-level miner eligible.

Fishing's `fishing.npc`, `fishing_equipment.struct`, `fishing.struct`,
`fishing.rs2` and `fishing_spots/{saltfish,freshfish,rarefish,memberfish}.rs2`
define public actions. Saltfish Net uses `net` at 1 (anchovies at 15); saltfish
Bait uses `fishing_rod` and `fishing_bait` at 5 (herring at 10). Freshfish Lure
uses `fly_fishing_rod` and `feather` at 20 (salmon at 30); freshfish Bait uses
rod/bait at 25 for pike. Public actions are 1 and 3; hidden actions 4/5 must
never be invoked directly. Native successful rolls consume bait. Raw products
are never combat food. Lobster pot/harpoon have scripts but remain candidates
until access and complete bank loops are verified.

Combat's `player_melee.rs2`, `player_combat.rs2`, `player_combat_stat.rs2`,
`npc_combat{,_melee}.rs2` and `combat.rs2` provide native calculated player
rolls/max hit, NPC stats/bonuses and attack periods. Native accuracy compares
independent inclusive integer rolls (strict greater-than), so modern OSRS
accuracy formulas must not be substituted. Read current calculated player
values; never write style variables. Guard1 is melee; guard2 is ranged and must
be excluded from a melee-only audited target policy. Al-Kharid warriors require
separate group-retaliation investigation. Dungeon giants require separate
entrance, collision, hazard, exit and bank verification.

## Navigation and safety

The existing graph/access policy, directed route budget, live collision and
public native handlers remain mandatory. Site bounds limit discovery and do
not grant travel permission. A selected site must keep its own bank policy;
missing bank or return routes produce a blocked state. No fallback to an
unrelated legacy circuit is allowed. Underground mines, Wilderness runite,
boats, Karamja, members' areas and quest routes remain disabled pending proof.

Native fixture and population evidence, including unfavorable outcomes and
the final enabled-site matrix, will be recorded with the validation report.

## Enabled expansion

All coordinates below are surface anchors. Bounds in `TrainingSites.ts` limit
live discovery. Native map collision, public action handlers, product/XP or
kill/XP, outward bank travel, native deposits and independent return travel
were exercised by the regional activity fixtures. Exact results are in the
[validation report](regional-activities-validation.md).

| Site | Anchor | Native target or public method | Requirements and hazards |
| --- | --- | --- | --- |
| Varrock west mine | 3174,3367 | Tin, clay, iron, silver rocks; Mine 1 | Current Mining 1/15/20; usable pickaxe; mugger hunt envelopes rejected for vulnerable characters |
| Varrock east mine | 3285,3365 | Copper, tin, iron rocks; Mine 1 | Current Mining 1/15; native collision excludes rock tiles as standing anchors |
| Al Kharid mine | 3298,3290 | Copper/tin/iron/silver/gold/coal/mithril/adamantite | Native requirements through 70; graph rejects scorpion envelopes until native combat level exceeds hunt cutoff; no dangerous-route override |
| Rimmington coast | 2997,3158 | `0_46_49_saltfish`, Net 1 | Owned `net`; native shrimp/anchovy rolls; reachable bank required |
| Al Kharid coast | 3267,3149 | `0_51_49_saltfish`, Net 1 | Owned `net`; coastal scorpion envelopes checked by graph access |
| Lumbridge river | 3239,3251 | `0_50_50_freshfish`, Lure 1 | Fishing 20, owned fly rod and feathers; salmon native at 30 |
| Barbarian river | 3103,3425 | `0_48_53_freshfish`, Lure 1 | Same native method; Edgeville bank route verified independently |
| Draynor bait | 3090,3225 | `0_48_50_saltfish`, Bait 3 | Fishing 5, owned rod and fishing bait; herring native at 10 |
| Lumbridge goblins | 3254,3240 | `goblin`, Attack 2 | Actual native melee rolls, HP, food and suitability; current ownership and route checks |
| Varrock guards | 3173,3427 | `guard1`, Attack 2 | Melee guard only; displayed level 21 is not the admission rule |
| Falador guards | 2965,3380 | `guard1`, Attack 2 | Same native target policy; separate local bank/return proof |

This adds eleven sites to the existing ten. It does not grant every character
access to all 21. Supplied tools, native current levels, calculated combat
values, membership, hazards, live presence and bank/return planning still gate
each decision. Stable risk, stockpiling, quiet-area and banking preferences are
persisted alongside existing activity preferences and session commitments.

The surface collision index now extends south to z=3136 within the existing
x=2944..3327 envelope: 4,502 components, 11,744 walking and 384 interaction
edges, 32 bank booths. Underground coverage and conditional transitions were
not expanded. Additional graph coverage initially exhausted the old directed
search before an existing Lumbridge bank route was found. A consistent A*
lower bound is derived from every edge's actual cost and planar displacement,
folding underground coordinates. It preserves route costs and the existing
2,048 observation / 4,096 executor expansion limits. Live collision and access
checks are unchanged; the seven Woodcutting fixtures pass again.

## Deliberately unavailable

Runite, blurite, essence, gem rocks and limestone remain outside enabled mining
products. Swamp mines have native rocks but have not received complete site
interaction and bank-loop proof. Dwarven Mine entrances/underground exits,
Mining Guild access, Wilderness rocks and quest-conditioned mines are blocked.

River-bait pike has a source definition but no enabled site in this PR. Lobster
pot, harpoon, big-net/memberfish, Karamja boat fares/return, Catherby membership
routes and fishing guild access remain unaudited end-to-end. Shops, cooking,
crafting and transfers cannot satisfy missing supplies. Existing disposable
profiles own nets, axes, pickaxes and prepared shrimp; they are not amended to
manufacture rods or bait for the population test. Fly/bait acceptance therefore
comes from explicitly labelled in-memory native fixtures with owned initial
supplies, not claims that the population acquired these tools autonomously.

Al Kharid warriors' group retaliation, ranged `guard2`, scorpions as combat
targets, hill/moss giants, dungeons, quest bosses, Magic and Ranged remain
disabled. Higher-level characters can use measured safe melee guards; this is
not coverage of every high-level monster. Native equip/style changes, prepared
food acquisition beyond bank withdrawal and full death recovery remain future
work. No controller equips equipment or writes combat variables.


## Final-review food eligibility correction

Planning and execution now share exact carried prepared-food healing from native
`consume_table` rows (`shrimp` three, `bread` four). Banked food contributes only
to the separate native withdrawal dependency, never immediate risk capacity.
Native food count minimums and all risk limits remain unchanged. See the
[final performance/eligibility review](regional-performance-review.md) for the
reproduced former bank-food mismatch, 120 native food/risk cases, measured VM
scheduling interference, matched control and acknowledged-save restart.
