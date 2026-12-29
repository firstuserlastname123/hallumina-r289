# Earned tools and melee equipment in r289

PR19 builds on [PR18](pr18-rs2b0t-parity.md) and its [source inventory](pr18-rs2b0t-source-inventory.txt). The three gitlinks in [compatibility.json](../hallumina/compatibility.json) are authoritative. References below start at `content/scripts/`, `engine/src/`, `rs2b0t/src/bot/` and `hallumina/playerbots/autonomous/` respectively.

## Compatibility and implementation plan

| Native capability and source | Existing Hallumina | Upstream policy to adapt | Bounded addition | Required proof |
| --- | --- | --- | --- | --- |
| `skill_woodcutting/configs/trees.dbrow`, `scripts/woodcut.rs2` under that skill check skill, tree and carried or worn axe. Normal tree bronze chance pair 64/200, iron 96/300. Mining uses tool levels | Resources, MiningResources, TrainingSites, PlanObservation | `api/acquisition/{ToolAcquire,Tools,ItemAcquisition}.ts`, `scripts/GatheringBot/ToolAcquireExec.ts` | Replace missing bronze tool or improve bronze to iron. Keep bank-first checks | Native product and XP with appropriate tool |
| `levelrequire/scripts/{tier1,tier5,levelrequire}.rs2`, `player/scripts/equip.rs2`, `cache/config/ObjType.ts` | CombatSuitability, NativeActions, equipment observation | `scripts/AccountLeveler/{equipment,combatProgression,methods}.ts`, `api/{equipment/Equipment,loadout/loadoutPlan}.ts` | Check base Attack, eligible single-hand items and native stats. Bronze/iron require 1, steel 5. The generic steel axe parameter 6 is **not** the equip script threshold | Held option 2, remove through worn interface, exact side effects, melee XP and kill |
| `drop tables/scripts/goblin.rs2`, `engine/entity/Obj.ts`, OpObjHandler | Combat, CombatTargets, Looting, ResourceGoals | `scripts/AccountLeveler/{combat,loot}.ts`, `scripts/AutoFighter/AutoFighter.ts` | Earn only against a shortfall, reuse combat and owned drops near a confirmed kill | Private receiver, disappearance, exact stack delta, exit on sufficient coins |
| `areas/area_lumbridge/configs/lumbridge.{npc,inv}`, `shop/scripts/shop.rs2`, InvType | NativeActions and NavigationExecutor, PR18 test-only Gerrant | `scripts/{ShopRunner/ShopRunner,ShopBuyout/ShopBuyout}.ts`, `api/shop/{Shop,StockModel,shopPrice}.ts` | Trade option 3, visible listeners, shared stock and real modifiers. Bob sells bronze axes (10 units), iron (5), steel (3), bronze picks (5). No quest or member gate on these F2P goods | Competing buyers, finite stock, price change, one-item buttons, exact stock, goods and coins |
| General store allstock, tradeability, shop capacity and sale calculation in same scripts | No automatic disposal | `api/shop/Shop.ts` sell by slot and observe delta | Prove a single gathered log sale separately. Never liquidate arbitrary owned goods | Real product, positive native price and reciprocal changes |
| `network/game/client/handler/{InvButtonHandler,OpHeldHandler}.ts`, bank scripts, stackable coins | Banking, FoodSupply, Cooking, FishingResources | `scripts/AccountLeveler/{shopping,supplies,stock}.ts`, `api/inventory/packRules.ts` | Prefer carried, then bank. Require spare pack space. Preserve existing food and fishing dependency checks | Two-container withdrawal, unaffordable, full and interrupted cases |
| PlayerLoading, native logout acknowledgement | AutonomousPlans, ActivityAssignments, Productivity, RecoveryTrace, RandomEvents, EnduranceRecovery | `scripts/AccountLeveler/{planner,priority,session}.ts` | Persist small dependency under original goal. Bound work and retries, keep event/death priority | Restart before/after transaction, independent ownership and XP |

The strategy borrows decisions from the [MIT-licensed rs2b0t](../rs2b0t/LICENSE) at the pin. No client scripts or assets are bundled. Use the server's live variables, even where upstream defaults differ. The upstream Bob stand (3231,3203) has no admitted graph tile at this pin. The controller uses the adjacent mapped stand at (3233,3203). The shared baseline shop multiplier is 1000 at Bob, with a delta of 20. The general store buys at 400 with a delta of 30. Shared restocking makes a later stock observation alone insufficient.

## From a training goal to a purchase

`nativeAcquisition` is a separate **default-off** planning option. The four-hour wrapper enables it alongside `nativeFoodSupply`. Activity caps, training-site access, combat risk, food, threat, route and discovery checks remain active. The installer recognizes reviewed PR18 support hashes and refuses unexpected edits.

1. The regional planner uses `characterFacts` and site eligibility. A missing tool can have an obtainable source. Under an existing goal, `assessment` checks worn, carried and banked gear, base Attack and live object parameters. A banked necessary tool stays on the existing withdrawal path. An XP-focused woodcutter can pursue iron while an underfunded stockpiler keeps a usable bronze tool. Melee compares slash attack, strength and attack period, prefers owned improvements and skips unknown equipped weapons. A stronger spare can veto spending.
2. `PlanIntent.acquisition` records the dependency, reason, selected item, opening wealth, observed earnings, price paid, state, time and retry limits. The original goal remains available and the training clock pauses. `Banking` handles protected stock and checks each one-unit withdrawal. Only an immediate shortfall can start a funding trip. The combat controller needs activity capacity, melee eligibility and carried food. It cannot recursively fund another dependency.
3. Funding uses the normal Lumbridge goblin circuit, native attacks and kill observations. Its loot policy accepts only private coins. Credit requires a receiver-matched ground object, completed `[opobj3,_]` from `player/scripts/pickup.rs2`, disappearance and the corresponding stack increase. Reconcile that one delta before accepting the protected inventory. Stop at a safe break once affordable. The drop table and respawns make this repeatable with no guaranteed completion time.
4. `NavigationExecutor` uses admitted tiles. `NativeShop` checks the local keeper, trade option, shop ID, both visible components and actual inventory listeners. It reads shared stock and price at the counter, rechecks funds and free space, and refuses duplicates. A higher quote can send the actor back for the difference. Persist a pending request **before** calling the one-item button handler. This pin runs the shop request synchronously. Require an accepted action, the matching completed script, exact stock, goods and coin deltas and no other carried or worn changes in the same turn. Close the interface and persist settlement before use. Reobserve an interrupted opening at most twice. A sent button with an uncertain outcome stays held through reload.
5. A tool can work from the pack. For melee, use the native held action and reconcile the new weapon and displaced one across inventory and hand. The native remove action is exercised separately. Restore the training controller. Count resumed productivity only with the intended item, actual post-return skill XP and a product or matching kill at the site.
6. Default bounds are two attempts, ten minutes of cooldown and 2,400 active turns for one dependency, plus any required retreat. Failed access, empty stock, food shortage and full inventory can defer. Events and death keep their existing priority. Unexplained inventory changes and ambiguous receipts hold ordinary work. Reload re-reads actual holdings. A pending request or missing already-paid item cannot authorize another purchase.

### Limits and diagnostics

The catalogue is limited to Bob's bronze, iron and steel axes and bronze pickaxe. The end-to-end purchase proofs below cover the two lowest axes. Fishing continues to use owned method-specific tools, bait and feathers, banked spares and PR18 loss recovery. Food uses prepared stocks, supported fishing, cooking and banking. Confirmed missing Woodcutting and Mining tools can have a new source. Unresolved losses retain their holds. There is no new bait, net or food shopping, universal equipment ranking, crafting, player trade or additional combat style. The general-store test sells one freshly gathered log. No automatic disposal policy runs in the population.

Assessment runs during selection or safe reviews, ordinarily 100 ticks apart. It checks a fixed set of goods and bounded containers for potential melee duplicates. Shop discovery and actions share existing budgets. The last 16 acquisition records per session and counters feed anonymous exports. Private coin receipts from ordinary combat also count towards earnings. Public loot and initial balances do not. `earnedCoinsSpent` counts only a shortfall beyond initial wealth when purchase cash agrees with initial wealth plus recorded earnings. The audit compares pack, equipment and bank at both save boundaries for earners and buyers. Residuals can include other native activity and need investigation. Missing final observations or saves in a failure export cannot establish retention.

## Focused evidence

The [anonymous receipts](evidence/pr19-progression/checks.json) bind gameplay, test source and pinned dependencies to clean published commit `fdbad4291c7ae4009c69d41a503342ab0cc5a673` on PR18 merge `bd100c5d14bc03d5107253a6b5ff79870c52dffd`. The tested Git tree is `b9c8d6afa22e159c8edace55f02d1980b57f964c`. GitHub refused the first push for email privacy. A local metadata-only amendment used the existing repository no-reply address. The tree stayed identical. Build, upstream and regression checks exercised this tree. All 96 unit checks, the staged typecheck and ten acquisition fixtures were repeated at the published SHA. All ten fixture results reproduced exactly. Authenticated checks used that SHA. Documentation and evidence follow separately.

| Concurrent goal | Verified earnings | Bob's transaction | Observed use before reload |
| --- | --- | --- | --- |
| Missing Woodcutting tool | Started at zero. Owned drops of 5, 5, 5 and 20 | Tick 855, stock 10 to 9. Bronze axe cost 16. Balance 19 | Carried axe, product and 25 Woodcutting XP at tick 975 |
| Melee upgrade | Withdrew the original 25. Owned drops of 5, 5, 5 and 20 | Tick 1741, stock 5 to 4. Iron axe cost 56. Balance 4 | Wielded at 1742. Slash 4 to 5, strength 5 to 7, period unchanged at 5. Goblin kill and 20 melee XP at 1834 |

Together the actors conserved 25 + 70 − 72 = 23 coins. At least 47 spent coins had to be earned. Each generated exactly one request and one receipt. Exact native logout and reactivation of both actors followed by another 110 turns produced no additional request. A separate actor restarted after reaching the shop and again just after buying, before resumed training. Another case deliberately withheld the script observation after a real exchange. It produced one request, zero credited purchases and a durable hold.

Six concurrent customers exhausted five iron axes at 56, 57, 58, 59 and 60. Each buyer's holdings and the sixth customer's unchanged balance and inventory were checked. Other tests covered a missing vendor, invalid goods, interrupted interface, insufficient funds, native unequip, full inventory, banked spare, unexplained mutation, Dwarf interruption and native death. Native Woodcutting produced a log and 25 XP. The general store received one log and paid one coin, accounted for separately.

### Fixture boundaries

The accelerated cohort reads disposable provisioned saves and uses controlled **in-memory** initial states. It fixes sites, training goals, balanced risk, session window, start tiles, engine randomness and controller staggering. One character starts without the starter axe or money. The second uses the native wield action to switch to its bronze axe. The fixture first proves the spare sword vetoes spending, then excludes that sword as a starting condition. The original bank balance stays intact. The test supplies no skill, XP, drop, sale product, purchase, upgrade or shop stock result.

Counter, interruption and negative cases use controlled starting goods, funds, missing tools or pack occupancy. Faults include an unexplained item, dropped observation, native damage and an event spawn. The sale case directs a gatherer then drives the navigation and shop controllers explicitly. The positive pair uses the planner for the full dependency. The fixture executes world turns without sleeping. It captures logout transport, verifies native checksums and byte-for-byte serialization, checks ownership through a simulated acknowledgement, reloads the bytes into new sessions and compares exact skills, equipment, inventory and bank. The provisioned save files remain unchanged.

### Authenticated observations

Two short authenticated checks with eight ordinary profiles ran for 60.358 and 35.322 seconds, gaining 275.8 and 369.2 native XP. Both had eight exact saves and acknowledged logouts, zero dips, save failures, unreleased owners, controller errors or overruns. All eight save hashes and decoded states matched across restart. Two woodcutters independently selected iron axes, withdrew 25 coins each and resumed the same funding work after restart without a second withdrawal. Both were still short of the price. No earned coins, purchases or sales were recorded in those short checks.

Full-population P99 was 56 and 57 ms, whole-campaign P99 60 and 98 ms. Eight assessments took 0.614 ms total with a 0.227 ms maximum in the first run. Three took 0.859 ms total with a 0.721 ms maximum after restart. These timings exclude navigation, combat and shop actions. The authenticated observations validate persistence and in-progress goal recovery. A complete authenticated purchase and 100-character performance still need independent evidence.

## Reproduction and regressions

Start with the clean install and ten-case [owner procedure](pr19-acceptance.md). Use its fresh parent directory and `run` variable. These optional short checks are separate from the four-hour gate. Run one service at a time.

```bash
node scripts/verify-upstreams.mjs
(cd engine && node node_modules/typescript/bin/tsc --noEmit)
(cd rs2b0t && bun run typecheck)
(cd rs2b0t && bun test test/runtime/randomevents test/runtime/randomEventGuardian*.test.ts test/scripts/accountLeveler*.test.ts test/api/acquisition test/api/shop test/scripts/GatheringBot test/scripts/AutoFighter)
loader=./engine/node_modules/tsx/dist/loader.mjs
node --import "$loader" --test --test-concurrency=1 scripts/{activity-config,endurance-observations,endurance-export,guards,maze-routing,npc-drop-index,playerbot-runtime,playerbot-profiles,playerbots,productivity,regional-planning,resource-movement,tutorial-skip,world-navigation,account-progression}.test.mjs
(cd "$run/fixture-world/engine" && node node_modules/typescript/bin/tsc --noEmit)

export HALLUMINA_RUNTIME_DIR="$run/recovery" HALLUMINA_EVIDENCE_DIR="$run/recovery-evidence"
node scripts/runtime.mjs prepare --disposable-playerbots
node scripts/runtime.mjs build
node --import "$loader" --test --test-concurrency=1 --test-name-pattern='death$|death-restart|death-event-held|death-box-carried|death-event-mutation|death-bank-mutation|bank-concurrent|bank-interrupted|event-genie$|event-dwarf$|resource-site-rescan' scripts/endurance-recovery.integration.test.mjs
node scripts/runtime.mjs smoke

export HALLUMINA_RUNTIME_DIR="$run/regression" HALLUMINA_EVIDENCE_DIR="$run/regression-evidence"
node scripts/runtime.mjs prepare --disposable-playerbots
node scripts/runtime.mjs build
node scripts/accounts.mjs init --offline-sql
HALLUMINA_TEST_PLANNING=1 node scripts/regional-test-setup.mjs
node scripts/playerbots.mjs create --batch native-follow-up-fixtures --count 15 --seed maze-fish-native-v1
node --import "$loader" --test --test-concurrency=1 scripts/playerbot-activity-recovery.test.mjs scripts/playerbot-safety.integration.test.mjs scripts/playerbot-productivity.test.mjs
node --import "$loader" --test --test-concurrency=1 --test-name-pattern='maze-pressure|maze-restart|axe/|axe-worn|fish-expired|fish-banked|fish-unobserved|fish-shared-spot|fish-unsafe-drop|fish-restart' scripts/maze-fishing.integration.test.mjs
```

The targeted upstream selection passed 1,162 with 200 skips in 82 files. Hallumina passed 96 unit and coordinator checks, ten acquisition cases, 11 death, bank, event and site-rescan cases, seven assignment, productivity and ownership cases and ten Maze, axe and fishing cases. The 15-actor contention case recorded 14 actors gaining XP, 39 depletions, 38 respawns and zero failed interactions in 1,200 turns. Pin checks, typechecks, fresh builds, startup protocol smoke and graceful shutdown passed.

Run the short authenticated pair in a separate fresh world with unchanged starting profiles.

```bash
export HALLUMINA_RUNTIME_DIR="$run/authenticated"
node scripts/runtime.mjs prepare --disposable-playerbots
node scripts/runtime.mjs build
node scripts/accounts.mjs init --offline-sql
HALLUMINA_TEST_PLANNING=1 node scripts/regional-test-setup.mjs
node --input-type=module <<'JS'
import fs from 'node:fs';
const file=process.env.HALLUMINA_RUNTIME_DIR+'/engine/data/config/playerbot-planning.json';
const config=JSON.parse(fs.readFileSync(file));
config.nativeFoodSupply=config.nativeAcquisition=true;
fs.writeFileSync(file, JSON.stringify(config,null,2)+'\n',{mode:0o600});
JS
node scripts/playerbots.mjs create --batch pr19-auth --count 8 --seed pr19-auth --profiles hallumina/config/playerbot-diverse-disposable.example.json
HALLUMINA_TEST_COUNT=8 HALLUMINA_TEST_SECONDS=60 HALLUMINA_EVIDENCE_DIR="$run/auth1" node scripts/regional-population-campaign.mjs
HALLUMINA_TEST_COUNT=8 HALLUMINA_TEST_SECONDS=35 HALLUMINA_EVIDENCE_DIR="$run/auth2" node scripts/regional-population-campaign.mjs
node scripts/summarize-endurance-evidence.mjs "$run/auth1/campaign.json" "$run/auth2/campaign.json" > "$run/auth-summary.json"
```

### Development failures and reruns

* The initial staged compile exposed incorrect controller type narrowing. Provisioning then caught a module initialization cycle. The typed controller interface and import order were corrected. A stopped PR18 overlay upgrade was exercised during development. The final verifier refused intermediate development bytes. New comparison worlds were prepared.
* The first 11 unprovisioned-world tests correctly refused a registered world. All passed in an unprovisioned one. A shop opening just after reload failed before the keeper entered the scene. Bounded reobservation before any transaction fixed the restart case.
* The first fighter still carried a better provisioned sword. That demonstration was discarded. The ownership veto is now tested. An alternate bow-user setup hit the ordinary attack rejection limit. A later run ended at 54 coins against a price of 56 at the 2,400-turn deadline. Both deferred safely. The published fixture fixes actor staggering independently of random registry IDs and starts from a documented melee shortage. Seeded success does not guarantee completion for every account.
* Historical broad staged lint and upstream suite issues remain [recorded](pr18-native-recovery-validation.md), including 649 lint errors, 15 warnings and a full-suite adapter timeout. Neither broad check was rerun or marked green. The install warned about npm install-script coverage. No upstream test, threshold or dependency was changed. Browser gameplay and the independent four-hour VM campaign were deferred.
