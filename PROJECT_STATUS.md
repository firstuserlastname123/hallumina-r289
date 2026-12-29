# Hallumina r289 — Project status, roadmap and session handoff

**Last reviewed:** 2026-12-29, PR19 development handoff after the PR18 merge.
**Repository:** https://github.com/firstuserlastname123/hallumina-r289  
**Status:** Living project record. Update this file in every significant PR or acceptance handoff. This is a navigation and decision record, not a replacement for executable code, source-bound receipts, or owner approval.

## PR19 review and next action

**Implemented and validated in focused native tests. Independent endurance acceptance is pending.** No merge or persistent deployment. Main was verified at PR18 merge `bd100c5d14bc03d5107253a6b5ff79870c52dffd`. All three pins in section 3 are unchanged. The exact clean gameplay and test commit is `fdbad4291c7ae4009c69d41a503342ab0cc5a673`. Later documentation and receipts are separate. See the [native capability matrix, test commands and development failures](docs/pr19-progression.md), [anonymous receipts](docs/evidence/pr19-progression/checks.json) and [owner VM procedure](docs/pr19-acceptance.md).

Two controlled actors earned 35 coins each from owned goblin drops. Starting at zero, a woodcutter bought a missing bronze axe for 16 and gained 25 Woodcutting XP. A fighter withdrew its own 25, paid 56 for an iron axe, wielded it and earned 20 melee XP with a kill. Both native logout payloads reloaded with exact holdings and no duplicate purchase. The fixture captures login transport and simulates acknowledgements. A separate sale of a freshly cut log returned one coin. Five buyers depleted shared iron axe stock at rising prices. The sixth retained all funds.

Two short authenticated checks with eight ordinary profiles ran for 60.358 and 35.322 seconds, gaining 275.8 and 369.2 native XP. Both had eight exact saves and acknowledged logouts, zero dips, save failures, unreleased owners, controller errors or overruns. All eight save hashes and decoded states matched across restart. Two woodcutters independently selected iron axes, withdrew 25 coins each and resumed the same funding work after restart without a second withdrawal. Both were still short of the price. No earned coins, purchases or sales were recorded in those short checks.

The clean tree passed pin checks, Engine, staged and rs2b0t typechecks, fresh builds and startup smoke, 96 Hallumina unit checks, ten acquisition cases, 11 recovery and banking cases, ten Maze, fishing and axe cases, seven assignment, contention and ownership checks and 1,162 upstream checks with 200 skips. Compiler, module load and shop reopening problems were corrected. Eleven tests initially refused a provisioned world and passed in an unprovisioned one. A redundant upgrade demonstration was discarded and an owned-weapon veto added. Attack rejection and an earning timeout deferred without purchase. The first push hit GitHub email privacy protection. Reissuing the local commit with the existing no-reply address left the tree unchanged and all ten native receipts reproduced.

The planner flag defaults off. Coverage is limited to supported axes, a missing bronze pickaxe path and existing food and fishing mechanisms. Unexplained losses stay held. Broader gear, purchasing, automatic selling, crafting and player trade are future work.

**Owner action** — review the draft and run the independent procedure once in a new VM test parent. Preserve the ordinary 100-character campaign and separate controlled cohort. Keep the original infrastructure and autonomy gates, including 85 recent and 90% of final-hour samples. Require at least one earned, purchased and productively used tool in the ordinary cohort, exact authenticated reload and the separate melee, sale, contention and interruption proofs. Preserve failures and require explicit owner acceptance of any exceptions.

## 1. Start here in a new Codex session

1. Read [AGENTS.md](AGENTS.md), this file, the latest PR metadata/diff, and the relevant source/evidence referenced below. Refresh the current main SHA, branch head, merge status, and pins before acting. Older docs may say an already merged PR is still pending; distinguish historical statements from live Git state.
2. Check whether the current milestone has passed **native** acceptance, not merely build/unit checks. Treat proposed work, source implemented, focused-native validated, independently endurance-accepted, merged and deployed as different statuses.
3. Continue the current approved milestone; do not open an unrelated feature PR just because context was lost. If acceptance evidence is missing, request it or provide the existing independent-run commands. Do not declare a pass from an aggregate or invented output.
4. Read the phase table below and its linked design docs before starting the next phase. One bounded, independently testable vertical slice per PR; record new dependencies, tested SHA, outcomes, unresolved gaps and next action here. Preserve historical evidence with links, not wholesale copies.
5. User preference: reproduce defects deterministically and use accelerated native fixtures, then concurrent native fixtures. Reserve authenticated 100-bot four-real-hour runs for meaningful release gates, not every patch. Give the owner exact commands for unattended VM campaigns and review anonymized results on return; do not consume agent time watching a timer.
6. Never merge or deploy automatically. Do not modify or access the persistent worlds without explicit approval. The owner authorized PR19 development and a draft only.

## 2. What we are building and what we are not

The target is a convincing **private, persistent solo MMORPG community** within the owner's existing r289 server: a human can play manually or optionally use the original personal rs2b0t client; a diverse native playerbot population trains, legitimately acquires tools/gear/food, develops individual goals, explores, trades, cooperates, and participates in fair revision-compatible Wilderness activity. Characters have real native authentication, movement, mechanics, inventory, XP, death, saves and ownership. The world should remain believable over days of play, not just sustain 100 idle connections.

The previous r254 project was [Lost City Singleplayer Progressive](https://github.com/2004sp/2004sp-progressive); owner's fork [hallumina-2004scape](https://github.com/firstuserlastname123/hallumina-2004scape), dev snapshot `2485b1a5c4a2653ca9e731611b5233b3fc6a3e76`. Its broader skiller/fighter/balanced/random/vendor/social/Edgeville and deep-Wilderness roles are useful **design inspiration**, not code to lift indiscriminately. Inspected older implementations directly assigned stats, supplied stock or gear, or used teleports. Do not reintroduce such shortcuts; verify licensing before any code reuse. r289's native server-side architecture is the stronger foundation. Keep it; adapt useful policies from the pinned rs2b0t where license and native compatibility allow. Personal browser automation remains separate from native population ownership.

**Non-negotiable:** no fabricated XP, injected resources/equipment/rewards, forced quest completion, arbitrary teleportation or collision bypass, hidden puzzle answers, direct DB/progression edits, duplicate items/sessions, suppressed random events, or silent clearing of safety holds. Initial provisioning is not earned progression. Native death proof is not event-completion proof. Use ordinary supported actions and verify their resulting native state. Observe legitimate inventory deltas, eligible targets, native restrictions, conservation and saves. Preserve upstream license notices; do not copy proprietary assets/content. Source presence does not prove a playable or bot-trainable feature.

## 3. Baseline at the first PR18 handoff (historical)

| Item | Exact state before this documentation update |
| --- | --- |
| main | [`f4e730cff216fd214b6dd79ad54e7fc058cff138`](https://github.com/firstuserlastname123/hallumina-r289/commit/f4e730cff216fd214b6dd79ad54e7fc058cff138), PR #17 merged Dec 22 ET / Dec 23 UTC; compare against main returned identical |
| [PR #18](https://github.com/firstuserlastname123/hallumina-r289/pull/18) | Open, **draft**, mergeable according to GitHub (not approval), branch `feat/rs2b0t-native-recovery`, pre-handoff head [`e60e987c983b42b62b2f314d2e4385e4493cbbca`](https://github.com/firstuserlastname123/hallumina-r289/commit/e60e987c983b42b62b2f314d2e4385e4493cbbca) |
| PR18 gameplay receipt | [`30f8955612d0614623ca5b16a563d674dbba60ae`](https://github.com/firstuserlastname123/hallumina-r289/commit/30f8955612d0614623ca5b16a563d674dbba60ae). The next commit changed evidence/docs and native test fixtures, not runtime gameplay. A later docs-only handoff commit is **not** a new test run; compare exact heads. |
| CI visibility | No combined commit statuses or PR-triggered workflow runs returned for the pre-handoff head; committed test receipts are evidence, not an all-green CI claim. |
| Engine-TS r289 | `ddd01b3f32f0a04a18f05a468da962f57d0a1708` |
| Content r289 | `a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe` |
| rs2b0t main | `27e57fa331656df5a0d9b7b1cd1f4ec0c44519bb` |
| Toolchain | Node 24.22.3, npm 11.19.1, Bun 1.4.5; [compatibility manifest](hallumina/compatibility.json) |

Do not update pins incidentally. This table predates the PR18 merge. Section 5 records the verified baseline.

### Development history (merged milestones)

| PR | Contribution |
| --- | --- |
| [#1](https://github.com/firstuserlastname123/hallumina-r289/pull/1) | Bootstrap, pinned dependencies, fresh external runtime and native startup. |
| [#2](https://github.com/firstuserlastname123/hallumina-r289/pull/2) | Native login/save/gameplay plus original rs2b0t and MultiBox. |
| [#3](https://github.com/firstuserlastname123/hallumina-r289/pull/3) | Catalog, provisioning and resumable character storage. |
| [#4](https://github.com/firstuserlastname123/hallumina-r289/pull/4) | Optional native tutorial completion. |
| [#5](https://github.com/firstuserlastname123/hallumina-r289/pull/5) | Authenticated native playerbot runtime/ownership pilot. |
| [#6](https://github.com/firstuserlastname123/hallumina-r289/pull/6) | Population admission and lifecycle. |
| [#7](https://github.com/firstuserlastname123/hallumina-r289/pull/7) | Native Woodcutting and banking. |
| [#8](https://github.com/firstuserlastname123/hallumina-r289/pull/8) | Native Fishing and Mining. |
| [#9](https://github.com/firstuserlastname123/hallumina-r289/pull/9) | Native melee PvE, food, loot, Prayer and death. |
| [#10](https://github.com/firstuserlastname123/hallumina-r289/pull/10) | Native random-event detection/handling. |
| [#11](https://github.com/firstuserlastname123/hallumina-r289/pull/11) | Native drop/resource dependency goals. |
| [#12](https://github.com/firstuserlastname123/hallumina-r289/pull/12) | Native world navigation, routes and transition safety. |
| [#13](https://github.com/firstuserlastname123/hallumina-r289/pull/13) | Diverse seeded character profiles and population creation. |
| [#14](https://github.com/firstuserlastname123/hallumina-r289/pull/14) | Native goals, preferences, planning, alternate sites. |
| [#15](https://github.com/firstuserlastname123/hallumina-r289/pull/15) | Regional autonomous training. |
| [#16](https://github.com/firstuserlastname123/hallumina-r289/pull/16) | Native Cooking and sustainable autonomous food acquisition. |
| [#17](https://github.com/firstuserlastname123/hallumina-r289/pull/17) | Endurance recovery, safety holds, exact persistence and intervention evidence. |
| [#18](https://github.com/firstuserlastname123/hallumina-r289/pull/18) | **Open, draft at review**: eight narrow recovery corrections, source inventory and diagnostics. Acceptance outstanding. |

Use the PR links and historical docs for scope; summaries do not prove broad functionality.

## 4. Historical PR17 endurance evidence

[Final acceptance](docs/pr17-final-acceptance.md) and [comparison](docs/pr18-rs2b0t-parity.md). Four user-operated, separate four-hour campaigns with 100 logged-in actors earned a combined 3,366,029.2 native XP. Independent campaign results (not controlled head-to-head experiments):

| Date/commit | Native XP | Recent producers | Sustained inactive | Held |
| --- | ---: | ---: | ---: | ---: |
| Dec 14 / initial campaign (exact tested SHA not independently established here) | 607,262.8 | 31 | 66 | 66 |
| Dec 16 / `c23abb4` | 880,323.1 | 73 | 20 | 17 |
| Dec 20 / `db9b1e4` | 959,814.1 | 79 | 14 | 11 |
| Dec 21 / `898dbe5958b41bab24df1c943712b503ca3eb907` | 918,629.2 | 78 | 12 | 10 |

Latest: 14,400.6567 seconds, uninterrupted 100 over 24,001 tick observations, 100/100 exact saves/logouts; zero failed saves, controller errors, unreleased owners or tick overruns; mean/P99/max 39.007/65/246 ms, peak sampled process RSS 1,044.43 MiB. Infrastructure PASS; autonomy missed prior 80% goal. Seven `NATIVE_EVENT_RETRY_LIMIT`, two `NATIVE_FISHING_TOOL_LOSS_UNOBSERVED`, one `UNRESOLVED_EVENT_AFTER_RESPAWN`. The PR18 report includes 73 recovery attempts / 71 selections / 49 confirmed recoveries and 97/118 final-hour observations at 70+ producers (82.2%). These are aggregate owner-reported observations; event types and individual timelines are absent. Do not equate the seven holds to Maze or count recoveries as distinct people/cross-activity switches. Recent progress, inactivity and holds can overlap. Earlier evidence is preserved; never overwrite historical runs.

## 5. PR18 decision and independent endurance evidence

**December 28, 2026 — owner-reported PASS with two accepted autonomy exceptions.** The independent VirtualBox run used clean `9114841817ea987c385c0442dbd0cc7eaf5b7db6`. Verified GitHub main at PR18 merge `bd100c5d14bc03d5107253a6b5ff79870c52dffd` with that exact second parent. These numbers are from the owner. Private VM artifacts were not independently inspected.

| Measure | Final independent PR18 run |
| --- | --- |
| Population | 100 authenticated, 14,401.002862 seconds, 24,120 full-population native observations, zero dips, 974,610.2 authentic XP |
| Persistence | 100 exact native saves, 100 completed native logouts, zero failed saves, ownership leaks or controller errors |
| Performance | Zero overruns. Full-population mean 47.18 ms, P99 75 ms. Whole-campaign P99 78 ms, maximum 291 ms. Peak sampled RSS 1,061.72 MiB |
| Autonomy | 71 recently productive **below 85**, 9 sustained inactive, 1 intervention-held. 106/118 final-hour samples at 70+ productive (89.83% **below 90%**). Both shortfalls accepted for PR18 only |
| Recovery | 52 confirmed same-activity recoveries, zero confirmed cross-activity. Verified native resolutions for all 13 Maze, one Lost Axe and one Big Fish encounter |

Cross-activity recovery remains unproven in that campaign. The residual hold and earlier outlier have no new causal attribution. PR19 retains all targets. See [earned equipment and supplies](docs/pr19-progression.md).

### Historical December 26 decision

**Keep PR18 open in draft. Infrastructure FAIL. Autonomy targets missed.** The owner ran the December 26, 2026 VirtualBox campaign at exact draft head [`1035a8fba9a614516946b5cc741a447c28b3cc84`](https://github.com/firstuserlastname123/hallumina-r289/commit/1035a8fba9a614516946b5cc741a447c28b3cc84). Main remained `f4e730cff216fd214b6dd79ad54e7fc058cff138`. This is owner-reported evidence. The private VM artifacts were not supplied. Preserve the original **FAIL** and `native_tick_budget_overrun` regardless of subsequent fixes.

| December 26 measure | Result |
| --- | --- |
| Authenticated observation | 14,400.358 seconds, 100 uninterrupted characters, 24,000 observations, 933,460.2 authentic XP |
| Persistence and shutdown | 100 exact saves and completed logouts, zero failed saves, unreleased owners or controller errors, graceful exit |
| Productivity and recovery | 79 recent, 15 sustained inactive, 11 held. 38 confirmed same-activity recoveries, zero confirmed cross-activity. 90.68% of final-hour observations reached 70 recent producers, exceeding 90%. |
| Native performance | 40.139 ms full-population mean, 70 ms full-population P99, 72 ms whole-campaign P99. Peak sampled RSS 1,034.51 MiB. 24,132 tick measurements recovered, zero conflicts. One **640 ms** tick at measurement index 17548, next longest 319 ms. The zero-overrun gate failed. |

Nine Maze deadlines (8–15 inputs each), one lost axe reconciliation failure and one missing owned net accounted for the eleven final holds. See the [targeted corrections, anonymous reproductions, limitations and owner procedure](docs/pr18-targeted-recovery.md). No longer campaign was run in development. No merge, persistent deployment or PR19 authorization.

### Initial review (before the December 26 campaign)

The initial handoff reviewed the following changes before independent PR18 results were available. The review compared the PR, changed-file patches, committed receipts and prior roadmap, not an exhaustive audit of all functions or private VM logs.

| Change (native controller under `hallumina/playerbots/autonomous/`) | Review disposition |
| --- | --- |
| `MazeRecovery.ts` | Directional cooldown used for graph routing, fallback and final input. Native backtrack/concurrent/restart fixture evidence. Do not increase 64-input/1,200-tick limits casually. |
| `RandomEventDetector.ts`, `RandomEventRegistry.ts`, `RandomEvents.ts` | Big Fish uses affected angler's native script/loss evidence rather than shared NPC target alone; test two anglers, unobserved loss remains held, owned banked spare. Box handoff only after native verified death and carried item, retains original clock/budget and inventory reconciliation. |
| `NavigationExecutor.ts` | Temporary walking failures cool/reobserve, oscillation returns immediately after replan. Native constrained-edge case; route safety unchanged. |
| `Gathering.ts` | XP-backed completed action settles normally; regenerated rocks reeligible; existing cooldown expiry respected. Native tests verify product/XP before/after interrupted action. |
| `PlayerbotRuntime.ts` | Rescan remaining eligible sites at next discovery budget; no full-minute wait after only partial inspection. Native third-site progression proof. |
| `CombatTargets.ts` | Rank eligible already-owned and in-reach melee targets, retain legal attack/risk/food/retreat restrictions. Native regional Goblin proof; not PvP or multi-style combat. |
| `Banking.ts` | Bounded re-observation of only booth, both carried/bank deltas for withdrawal; concurrent and interrupted native deposits. |
| `RecoveryTrace.ts`, `scripts/endurance-observations.mjs`, `scripts/summarize-endurance-evidence.mjs` | Bounded 32-entry per-session traces, numeric aliases, event/work/region/activity summaries. Trace history is memory-only; restarts/end-between-polls may lose detail. |

Read [source-backed parity matrix](docs/pr18-rs2b0t-parity.md), [74-script inventory](docs/pr18-rs2b0t-source-inventory.txt), [native validation and commands](docs/pr18-native-recovery-validation.md), [anonymized checks](docs/evidence/pr18-native-recovery/checks.json), [original backlog](docs/pr18-autonomy-comparison-backlog.md) (historical).

### Evidence and limitations

- 8,350 unchanged targeted upstream tests passed, 329 skipped; full suite: 12,449 pass, 355 skip, one AccountLeveler default timeout; isolated 9/9 matrix passed. 87 Hallumina unit/coordinator checks passed; seven native ownership/assignment/productivity groups passed after correct staging. Engine/client/staged typechecks, fresh Content build, startup smoke, stopped-world overlay upgrade and shutdown recorded as passed. Staged lint **649 errors / 15 warnings** remains; known baseline login-key issues disclosed. No blanket all-green claim.
- Controlled native fixtures exercise actual scripts and saves with injected **test setup conditions**, not artificial production progression. Concurrent native Maze, Fishing, banking and 15-Woodcutter contention (14 with XP, 39 depletions, 38 regenerations) support local mechanisms. Fixture source hashes are version-specific; do not silently attribute all intermediate receipts to the final SHA.
- Short authenticated operation at gameplay SHA `30f8955`: 12 actors, 45.829 seconds, 77 native observations, 51.5 native XP, 12 exact saves/logouts, zero failures/owners/errors/overruns, one recent producer, mean/P95/P99 41.675/84/246 ms. P99 equals maximum at 77 observations; above proposed 150 ms. This validates login, persistence and export, **not full population autonomy or performance**.
- **Historical review finding (diagnostics at 1035a8f):** `RandomEvents.finish` emits `random_event_completed` with outcome; `PlayerbotRuntime.controllerEvent` increments trace `verifiedCompletions` for all non-unknown completed kinds, without distinguishing `NATIVE_RESOLUTION`, `NATIVE_ESCAPE`, `NATIVE_EVENT_LIFETIME_ENDED` or `NATIVE_PENALTY_TELEPORT`. Thus this field counts verified terminal settlements, not necessarily successful solves. Do not use it alone to infer solution rates. Add an outcome-specific counter and focused positive/escape/penalty regression or explicitly label the existing metric as settlement before claiming solve-rate improvement. Likewise `native_xp_after_recovery` is a subsequent observed XP marker, not attribution to a specific event. Keep original `solved`, `failed`, `escaped`, hold and productivity metrics distinct. This is a source-level reporting concern, not proof of an unsafe gameplay bypass.
- No certainty that the eight corrections address all ten historical holds. Real-world attribution and durability of productivity improvement remain unverified.

### Historical rerun instructions and PR18 acceptance gates

1. Review the correction evidence and the exact PR head. The December 26 result remains FAIL. The slow tick cannot be attributed from aggregate timing alone.
2. On the owner's VirtualBox VM, independently execute the [post-correction procedure](docs/pr18-targeted-recovery.md#owner-run-acceptance) against the exact chosen full head SHA with a **fresh disposable** source/runtime/evidence parent. Let it run unattended. Verify pins, clean source, adequate free disk/RAM and unused ports. Use head from current review, not a stale historical SHA. Do not run in or overwrite any old test or persistent world.
3. Review anonymous summary, campaign/audit records and trace coverage. Record actual SHA, duration and hardware; report unknowns, dropped traces and all failures. No automatic retries or threshold relaxation.
4. PR18 proposed gates: 100 uninterrupted at native tick resolution, 14,400+ measured real seconds after full activation, 100 exact native saves and acknowledged logouts, zero controller errors/failed saves/ownership leaks/tick overruns; P99 <=150 ms; >=85 recently productive, <=5 intervention-held, <=10 sustained inactive at endpoint; >=90% final-hour samples with >=70 producers. Compare genuine XP/hold types/region/activity/recovery outcomes, not endpoints alone.
5. If withheld thresholds or safety proofs fail, isolate actual distinct failures using trace/event/receipt context; add targeted regressions and rerun focused tiers. Any exception requires explicit owner review. Once satisfied, present merge recommendation; owner merges separately. Deployment also separate approval.

The historical VM used 2 vCPU / 4 GB configured RAM, 25 GB disk. Earlier source and world at `/home/admin/hallumina-pr17-test-src`, `/home/admin/hallumina-pr17-test-world`; persistent PR16 world `/home/admin/hallumina-pr15-bake-world`. Treat all existing paths and evidence as protected, not a target to modify. Verify actual VM connectivity rather than assuming the earlier forwarding/configuration is still in place. For a new test, use the documented mktemp fresh-parent workflow rather than reusing old checkouts. No secrets, usernames, raw native saves or account data in public evidence.

## 6. Current gameplay maturity and architecture

Main (PR18) supports native manual login/gameplay, limited personal rs2b0t (sample Woodcutter/BankSorter/WalkTo/AutoFighter; Fisher failure observed), native persistent playerbots, varied starting levels and equipment, 5 planner archetypes with preferences, gathering/cooking and melee/Prayer, banks, vetted travel, random-event/death recovery. 21 enabled training sites all F2P; Seers yews and Gnome magic trees defined but disabled. 19 enabled native skills, but only narrow autonomous coverage. Native content may support additional human activities; it is not automatically available to bots. Exact gear upgrade, general supplies beyond supported food and tools, broader artisan processing, higher levels/members travel, combat styles, bot trade, economy/social roles, autonomous questing and Wilderness/PvP bots are missing or limited. Native direct trade and PvP scripts exist but no autonomous native transaction/PKer controller is accepted. Neither starter gear diversity nor aggregate XP demonstrates individual self-directed lives.

Prior independent research score (judgment, not test): infrastructure **3.25/5**, gameplay **1.75/5**, overall solo-player experience **2/5**. These historical ratings predate PR18 acceptance. We have a strong autonomous population foundation, not yet a convincing long-term simulated multiplayer society.

Architecture direction: retain native server-side tick controllers and protected account ownership; reuse rs2b0t's algorithms and prerequisite modeling, not full browser clients per simulated character; keep personal bot use separate, prevent same-account simultaneous ownership. Incrementally standardize requested/delivered/settled/verified action receipts, native capability gates and persistent dependency-aware goals. Avoid wholesale rewrite or LLM per bot. Use deterministic seeded utility/goal policy and bounded budgets; role preferences affect choices under actual native eligibility. The 100-bot capacity is demonstrated on historical workload only. 250/500/1,000 active capacities unknown; dormant provisioning and synthetic counts are not live capacity.

## 7. Development timeline (proposed; numbers not reserved)

Advance by dependency and proof, not calendar or arbitrary PR number. New PR should begin from verified merged main. No phase automatically accepted just because earlier work is merged. Where split, add smaller PRs and renumber; preserve milestone IDs.

| Phase / illustrative PR | Prerequisites | Vertical slice and acceptance outcome |
| --- | --- | --- |
| A / #18 — recovery | PR17 main | Merged after owner acceptance with two autonomy exceptions, see section 5. |
| B / #19 — earned gear and supplies | A | Focused native checks passed, independent acceptance pending. Real loot or lawful sales -> coins -> native shop purchase (one tool/gear) -> eligible equip -> train -> exact save/restart. Need-aware bank, food and currency; failed/insufficient funds/stock/requirements, conservation and two simultaneous actors. Start with `AccountLeveler/{equipment,shopping,planner}.ts`, native shop scripts, existing ResourceGoals, Banking and AutonomousPlans. No new gear catalog, PvP or full economy. |
| C / #20 — personal gameplay usability | A; independent of B | Verify human login, manual play, supported rs2b0t scripts, start/stop and handoff/relog, saves and MultiBox distinct accounts. Diagnose Fisher and provide supported script matrix. No replacement UI/API, no duplicate account ownership. |
| D / #21 — processing and broader skilling | B | Native ore -> bar -> usable item -> bank/consumption; general Cooking and other verified artisan skills in separate slices. Native recipe eligibility, input/output/XP receipts, tool access, contention, restart. |
| E / #22 — persistent goals and personalities | B,D | Extend present traits with durable individual goals, preferences/risk/savings, honest opportunity selection, dependency graph and independent progression histories. Test simultaneous divergent paths and exact persistence; do not fake personality by only renaming profiles. |
| F / #23 — geography/members training | B,E | Native pairs of routes, transports, stairs, bank return; verify members/quest/gear/fee gates. Enable a single higher-tier site only after native method and route proven; add other yew/magic/mining/fishing sites as slices. |
| G / #24 — combat breadth | B,F | Native Ranged and Magic PvE separately, earned ammo/runes/equipment, hit/damage/XP, appropriate opponents, food and safe retreat; no PvP yet. |
| H / #25 — authentic trade | B,D,E | Native reciprocal trade bot-to-bot and bot-to-human; offer, confirm/cancel, change/disconnect/restart, ownership and conservation, no global-market assumption. |
| I / #26 — economy/social | H,E | Complementary gatherer/producer/merchant roles, native currency and item flows, legitimate supply/demand and item sinks, opt-in bounded social interaction; no free stock. |
| J1 / #27a — Wilderness access/survival | B,F,G,H | Verify native Wilderness level/entry/exit/target restrictions, threats, escape, death/loot and recovery on controlled accounts; non-PK resource gathering role first. |
| J2 / #27b — diverse autonomous PKers | J1,G,H | Fair native PvP, eligible varied builds/gear/risk, earned supply/gear, retreat, losses and loot; no perfect targeting, repeated human harassment or bypass. |
| K1 / #28a — native quest prerequisites | B,F,G | One complete low-risk native quest, persistent quest state/reward, actual prerequisites and legitimate unlock. Then Rune Mysteries. |
| K2 / #28b — essence and Runecraft | K1,B,F | Native essence mine/portal, talisman/altar link, bank roundtrip and authentic rune/XP; begin Air altar. |
| L / #29 — cooperative runners | H,K2,F | Native two-party resource contract, then Law rune running only after verified level 54, Troll Stronghold/law talisman eligibility and Entrana access/gear scan/travel plus native inventory conservation. Pinned RuneCrafter/JiveRC has no configured Law route; do not assume it. |
| M / #30 — capacity | A–L selected release feature set | Profile actual resource contention/pathfinding/ticks/saves/CPU/RSS; 250 then 500 then 1,000 only if preceding measured tests pass; no linear extrapolation. Independent worlds with separate ownership, storage, ports and keys. |
| N / #31 — release/operations | A–M | Verified stopped-world backup/restore/rollback, health alerts and owner-operated release milestones; human acceptance across new account, training, personal bot handoff, exploration, trade, fair Wildy and restart. |

Relative effort M/L/XL rather than arbitrary dates: A/C/E moderate; B/D/F/G/H/I/L/M/N large; J/K multi-PR. B and C can proceed in separate branches/worlds after A if the owner approves; prioritize B because genuine self-supply unlocks most later content. A partially working milestone with an explicit safety or unsupported-content hold must not enable dependent behavior. The original PR18 parity roadmap prioritizes density/geography earlier; this master roadmap intentionally brings legitimate equipment/coin/supply progression forward to prevent a broader population being dependent on starter grants.

Reference: [PR18 parity matrix and follow-up](docs/pr18-rs2b0t-parity.md), [cooperative feasibility](docs/cooperative-playerbot-feasibility.md), [installation](docs/installation.md), [upstream update policy](docs/upstream-updates.md). Full 49-page research report and 16 standalone prompts: owner's ChatGPT Library, **Hallumina r289 — Comprehensive Solo Server Assessment and Development Roadmap.docx**, dated Dec 24, 2026. This repo file carries essential timeline even if chat/Library access is unavailable. Use that report for fuller domain/skill matrices and phase prompts when accessible.

## 8. Development quality gates and handoff routine

- Baseline failure and exact pins; native source compatibility audit and licensed reuse references; lightweight unit/coordinator tests only for pure policy.
- Deterministic accelerated pinned native engine fixture for successful effect and negative/safety paths. Test real movement, scripts, native XP, item/currency conservation, and save/reload, not mock success. Add concurrent actor cases with identity/ownership and resource contention. Controlled test setups are identified as fixtures, never normal progression.
- Full targeted upstream and staged typecheck/build as appropriate, short authenticated disposable smoke where runtime changes. Record initial failures and reruns honestly. Avoid disabling tests/lint or altering thresholds to report passes.
- Four-hour independent 100-bot campaign at resilience/scale/release gates. Publish anonymous source-bound evidence, not raw saves, credentials or account identity. For human acceptance, actually observe the journey (new account, manual/optional bot mode, earning gear, varied inhabitants/regions, trade, fair PvP, restart); do not infer it from XP.
- Before merge/deployment, stop for owner review. Restore/rollback from verified private backup; never prepare/provision on an existing persistent world. Follow AGENTS.md and existing docs.

### Prefix for future prompts

> Read `AGENTS.md` and `PROJECT_STATUS.md` in this repository first. Refresh the current main, active PR, exact tested SHA, pins and linked evidence. Continue only the current approved roadmap phase. Identify the smallest native vertical slice and reproduce the failure or capability gap before implementation. Preserve real native authentication, inventory, progression, collision, event/death safety, ownership and persistence. Use targeted deterministic/concurrent native tests, actual receipts and independent endurance only at designated gates. Update PROJECT_STATUS.md with what actually changed, source and test SHA, passed/failed/deferred checks, unresolved issues, next owner action and roadmap status. Do not merge or deploy without owner approval.

### Running handoff log

- **2026-12-21:** latest independently reported PR17 100/4h campaign at `898dbe5`: infrastructure PASS, autonomy shortfall 78 recent / 12 inactive / 10 held. 
- **2026-12-22 ET / 23 UTC:** PR17 merged; PR18 opened as behavioral parity and targeted recovery.
- **2026-12-24:** comprehensive assessment/roadmap completed; concluded native infrastructure strong, long-term solo community incomplete. Prioritize earned supplies and personal controls after PR18.
- **2026-12-26:** fresh read-only PR18 source/diff and receipt review at `e60e987c`: still draft and unmerged, no independent 100/4h acceptance found, added event-settlement interpretation finding. This Markdown and its AGENTS pointer are documentation-only; no changes to runtime, tests, pins, worlds or deployments. This entry predates the independent run.
- **2026-12-26, independent owner test:** draft `1035a8fba9a614516946b5cc741a447c28b3cc84` failed the zero-overrun gate. See section 5. Recent, held and inactive endpoints also missed their proposed targets.
- **2026-12-26, targeted correction:** gameplay and diagnostics [`1aa5c9cdbd802bf58283f66c43e32d8201b1fb20`](https://github.com/firstuserlastname123/hallumina-r289/commit/1aa5c9cdbd802bf58283f66c43e32d8201b1fb20) reproduce the deadline under contention, missed nested axe split and an expired net before first pickup. The runtime schedules a denied event within existing caps, reconciles exact split/repair receipts and verifies owned drops and bank spares. First-hold snapshots, separate settlement outcomes, bounded slow ticks and a failure-only export support the next review. The original VM outlier has no identified cause. See [focused evidence and the next independent procedure](docs/pr18-targeted-recovery.md). These are controlled mechanisms. The surviving December evidence cannot establish one cause for all nine Maze holds.
- **2026-12-26, validation:** pin, typecheck, build and isolated startup checks passed, along with 231 upstream regressions, 39 local checks, 28 accelerated Maze/tool cases, seven overlapping final-module replays, eight other native event checks and three ownership/assignment groups. At [`49da99c4a237290e7feee7a7e79b7d35ba3291ba`](https://github.com/firstuserlastname123/hallumina-r289/commit/49da99c4a237290e7feee7a7e79b7d35ba3291ba) six authenticated actors earned zero XP in transit over 25.155 seconds, then reloaded six byte-identical saves and earned 130.3 native XP over 95.777 seconds. Both checks had six exact saves and logouts with zero unreleased owners, failed saves, controller errors or overruns. See [the source-bound results](docs/evidence/pr18-native-recovery/targeted.json). The next gate is independent owner acceptance at the reviewed draft head. No corrected four-hour result exists.

- **2026-12-28:** PR18 merged after independent acceptance. PR19 authorized on the verified merge with pins unchanged.
- **2026-12-29:** PR19 native tool and melee fixtures validated on the published gameplay revision. Next step is independent owner review and acceptance, with merge and deployment separate.
