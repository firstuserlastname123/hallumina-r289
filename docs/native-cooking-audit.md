# Native Cooking source audit

Sources are Content `a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe` and Engine-TS `ddd01b3f32f0a04a18f05a468da962f57d0a1708`. Recipe names, items and experience come from `content/scripts/skill_cooking/configs/cooking_source/cooking_generic.dbrow` and `content/pack/obj.pack`.

| Raw item | Product | Burnt item | Required level | XP |
| --- | --- | --- | ---: | ---: |
| raw_shrimp (317) | shrimp (315) | burntfish1 (323) | 1 | 30 |
| raw_anchovies (321) | anchovies (319) | burntfish1 (323) | 1 | 30 |
| raw_sardine (327) | sardine (325) | burntfish5 (369) | 1 | 40 |
| raw_herring (345) | herring (347) | burntfish3 (357) | 5 | 50 |
| raw_giant_carp (338) | giant_carp (337) | burntfish2 (343) | 10 | 0 |
| raw_mackerel (353) | mackerel (355) | burntfish3 (357) | 10 | 60 |
| raw_trout (335) | trout (333) | burntfish2 (343) | 15 | 70 |
| raw_cod (341) | cod (339) | burntfish2 (343) | 18 | 75 |
| raw_pike (349) | pike (351) | burntfish2 (343) | 20 | 80 |
| raw_salmon (331) | salmon (329) | burntfish2 (343) | 25 | 90 |
| raw_tuna (359) | tuna (361) | burntfish4 (367) | 30 | 100 |
| raw_lobster (377) | lobster (379) | burnt_lobster (381) | 40 | 120 |
| raw_bass (363) | bass (365) | burntfish4 (367) | 43 | 130 |
| raw_swordfish (371) | swordfish (373) | burnt_swordfish (375) | 45 | 140 |
| raw_lava_eel (2148) | lava_eel (2149) | lava_eel (2149) | 53 | 140 |
| raw_shark (383) | shark (385) | burnt_shark (387) | 80 | 210 |
| raw_seaturtle (395) | seaturtle (397) | burnt_seaturtle (399) | 82 | 211.3 |
| raw_mantaray (389) | mantaray (391) | burnt_mantaray (393) | 91 | 216.3 |

The members karambwan rows use `tbwt_raw_karambwan` (3142), `tbwt_cooked_karambwan` (3144, 190 XP), `tbwt_poorly_cooked_karambwan` (3146, 80 XP), and `tbwt_burnt_karambwan` (3148). Both rows specify level 1. The Tinsay reward unlocks the native selection dialogue. The separate `tbwt_raw_karambwanji` (3150) row produces `tbwt_cooked_karambwanji` (3151) for 10 XP at level 1 or ashes (592). Each item also needs independent consumption verification before it can be included in a combat food policy.

## Interaction and outcomes

`skill_cooking/scripts/cooking.rs2` binds `oplocu` for `cooking_fire` and `cooking_oven`. Ordinary shrimp cooking requires an unnoted raw shrimp in a visible and listened-to inventory slot, a reachable cooking loc and the effective Cooking level. It uses no other tool and opens no quantity interface. `OpLocUHandler.ts` validates the loc, visible usable component, inventory listener, slot, item and membership before setting a native interaction. The native engine resolves arrival and dispatch. Existing held-item, item-on-item and loc-click adapters cover different public actions, so Cooking needs the decoded item-on-loc handler with collision and route checks before dispatch.

RuneScript checks the recipe, surface restrictions, membership and current stat. A native random event can take priority before any ingredient is consumed. Shrimp uses `stat_random(cooking, 128, 512)` on the standard fireplace. Engine `PlayerOps.ts` clamps the current level to 99, interpolates the low and high values with separate floors and a +1 adjustment, then succeeds when that threshold exceeds a native random integer from 0 to 255. Other recipes can override the roll for ovens, cooking gauntlets or the Cook-o-matic. After a one-tick native delay, the script consumes one raw item and adds its cooked or burnt counterpart. Only success awards XP, stored in tenths. Level-ups can pause the native script.

## Surface candidates

`cooking_sources.loc` defines the regular range (2728), range variants (2729–2731), fireplace (2724), grand fireplaces (2725–2726), cooking pot (2727), and fire (2732). The separate castle range (114) at (3212, 3215, 0) has an explicit Cook's Assistant check in `quest_cook.rs2`. Tutorial Island and Fremennik fires have separate behavior. Player-made fires are temporary.

The static Draynor fireplace at (3100, 3256, 0) is listed in `maps/m48_50.jm2` and is close to the existing Draynor bank area. The collision finder stops at (3100, 3255, 0) on a direct approach from the bank. That tile fails the native reach test. The existing directed door edges 11863 and 11862 at (3101, 3258, 0) give access to the verified interaction tile (3099, 3256, 0), with both journeys subject to current graph and collision checks. The fixture observed `[oploc1,_door_closed]` on entry, a valid open transition on return, and actual native deposits at the Draynor booths. The active bank anchor is (3092, 3245, 0). The autonomous recipe allowlist currently admits only shrimp at this site.
