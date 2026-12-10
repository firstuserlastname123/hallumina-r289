# Native Cooking and combat resupply

Enable `nativeFoodSupply` in the private regional planning configuration of a new disposable world. It defaults to false. Regional planning, world navigation and combat must be enabled. Fishing must also be enabled for a combatant to catch raw shrimp with its own carried small net.

The planner keeps the combat goal, site, risk preference and session commitment while a temporary supply controller runs. The supply controller checks carried and owned bank food first. If more food is needed, it uses owned raw shrimp or fishes in Draynor with an existing net. It walks the pinned graph to the fireplace, processes one shrimp per public Use action, banks cooked and burnt products, and withdraws prepared food. Combat resumes through the existing site approach and evaluates carried native healing before choosing and engaging an opponent. Each controller journey and bank input consumes the shared discovery or action budgets.

The supply controller limits retries, trip count and active execution ticks. It persists the current stage, active tick count, trip count and fishing failures in the private dependency. Operator and event holds, navigation suspension and offline time preserve the remaining budget. Exhausted food-supply attempts survive site and activity changes. Verified carried food reaching the combat minimum can complete that dependency and reset its attempts after the existing safety gates allow review. Failed dependencies persist with a cooldown and attempt count. The native save owns item quantities and XP, so a restart derives the work to do from saved ownership. The plan tracks a supply dependency and retains its original goal and commitment. Temporary supply ticks and time spent offline do not advance the original combat commitment. Operator pauses and random-event interventions have priority. An unresolved intervention on a pending food dependency survives restart. Use the existing `activity-resume` or `event-retry` control after reviewing the native state.

## Reproduction

Run these commands from the checkout with the pinned toolchain and dependencies installed.

```sh
export HALLUMINA_RUNTIME_DIR=/absolute/new/private-food-fixture-world
node scripts/runtime.mjs prepare --disposable-playerbots
node scripts/runtime.mjs build
node --test scripts/native-cooking.integration.test.mjs
```

For an authenticated campaign, prepare and build a **different** new runtime. The in-memory world loader can initialize SQLite while running fixtures.

```sh
export HALLUMINA_RUNTIME_DIR=/absolute/new/private-food-world
node scripts/runtime.mjs prepare --disposable-playerbots
node scripts/runtime.mjs build
node scripts/accounts.mjs init --offline-sql
node scripts/regional-test-setup.mjs
node --input-type=module -e '
import fs from "node:fs";
const file=process.env.HALLUMINA_RUNTIME_DIR+"/engine/data/config/playerbot-planning.json";
const config=JSON.parse(fs.readFileSync(file));
config.nativeFoodSupply=true;
fs.writeFileSync(file,JSON.stringify(config,null,2)+"\n");
'
node scripts/playerbots.mjs create --batch native-food --count 8 \
  --seed r289-cooking-8 \
  --profiles hallumina/config/playerbot-diverse-disposable.example.json
HALLUMINA_TEST_COUNT=8 HALLUMINA_TEST_SECONDS=240 \
  node scripts/regional-population-campaign.mjs
```

For a separately labelled food-dependency test, use `playerbot-food-supply-disposable.example.json` during initial provisioning in another new world, and disable Woodcutting and Mining in the disposable activity configuration before provisioning. This profile uses the diverse provisioner with low combat tiers and a Draynor spawn. It retains one net, bronze axe, and bronze pickaxe, the usual archetype equipment and ammunition, and the native starter coins. The profile omits the carried and banked shrimp. It starts with no raw fish or prepared food. Accounts and saves remain in the private runtime. A restart uses a fresh evidence path in the same runtime after the first campaign has drained and acknowledged its saves.

## Measured scope

The first supported surface is the Draynor fireplace and the first supported ingredient is raw shrimp. The supply dependency currently fishes only with a carried net. Banked fish can be withdrawn once a valid route and usable inventory space are available. Anchovies, other fish, additional surfaces, banked-net retrieval and autonomous Firemaking require separate evidence. The regular diverse loadout already includes six or ten carried shrimp and twelve stored shrimp. A short ordinary run may never need to produce food.
