# Diverse player populations

## Integration plan

The base is main at PR #12 merge `3c13740`. The existing stopped-world
provisioner reserves catalog identities, excludes canonical account and save
collisions, creates ordinary authenticated accounts, and publishes native saves
without overwriting an existing character. Diversity is an opt-in provisioning
policy. Keep the original provisioning and fixture paths as the default.

Initialize experience with the pinned Engine thresholds and check the resulting
combat tier with the native formula. Use only curated r289 equipment and supplies.
Use the PR #12 collision graph and live collision checks for surface spawn tiles.
Leave quest variables at the native post-Tutorial Island defaults. Carry
activity preferences through the registry and evaluate them in the existing
scheduler alongside its controller-specific safety and capacity checks.

The pinned controllers cover Woodcutting, Mining, Fishing, melee Combat, and
Wander. Ranged and Magic gear represents player state. These combat styles do
not have autonomous controllers. Regional spawn coverage depends on the pinned
navigation graph and runtime admission regions. The scheduler can only offer
controller-supported routes and sources.

## Provision and run

Start with a stopped, built and authenticated r289 runtime. Install the current
playerbot overlay through the [stopped-world procedure](playerbot-population.md).
Omitting `--profiles` retains fixed level-3 provisioning and the existing
`--archetype` catalog filter. For diverse batches, the filter still selects
catalog identities. The generated gameplay archetype is independent of that
catalog label.

```sh
profiles=hallumina/config/playerbot-diverse.example.json

node scripts/playerbots.mjs preview --count 25 --seed r289-mixed-25 --profiles "$profiles"
node scripts/playerbots.mjs create --batch mixed25 --count 25 --seed r289-mixed-25 --profiles "$profiles"
node scripts/playerbots.mjs resume --batch mixed25
node scripts/playerbots.mjs audit
```

For the 100-character preset, use a separate fresh runtime with batch
`mixed100`, count `100` and seed `r289-mixed-100`. Reproduce a preset with the
same seed, config, pinned game assets and available names. Names, profile
choices, appearance and initial native state are deterministic. Account
credentials and registry UUIDs are generated independently. Once a batch is
reserved, its profile choices are stored with the reservation and `resume` uses
them. A ready save retains its location, experience, equipment, quest variables
and inventory as it progresses. Account membership comes from the native
account. New profiles start with Tutorial Island completed and ordinary quest
defaults.

| Setting | Default | Meaning |
| --- | --- | --- |
| `mode` | `persistent` | `disposable` requires a runtime explicitly prepared for test populations |
| `tierWeights` | `[20,30,30,15,5]` | Sampling weights for 3–15, 16–40, 41–70, 71–100 and 101–126 |
| `regionWeights` | 1 per registered region | Relative spawn weights. A zero disables a region |
| `regionCaps` | 1000 per registered region | Maximum reservations per region in a single batch |
| `activityWeights` | 4 per gathering/combat controller, 1 for Wander | Relative preference weights, adjusted by archetype. A zero removes an activity preference |

Each batch samples the tier distribution. A small batch can omit a tier or a
region by chance. The provisioner fails if weighted regional caps cannot
accommodate the requested population. The running world still applies its
`regionCapacity`, density, human-slot reserve and controller caps. Compact
spawn areas can defer simultaneous admissions at default density limits.

For disposable tests, use a new runtime path and run
`node scripts/runtime.mjs prepare --disposable-playerbots`. Build and initialize
authentication as usual, then use
`hallumina/config/playerbot-diverse-disposable.example.json` in the same
commands. Test saves survive restart for verification. To regenerate the
designated cohort, repeat its preset in another newly prepared disposable
runtime. The previous runtime remains available to compare measurements or
inspect saves. There is no account deletion or in-place reset command.

Enable the desired existing activity controllers in the runtime's
`engine/data/config/playerbot-activities.json`, then use the native population
commands:

```sh
HALLUMINA_PLAYERBOT_POPULATION=1 node scripts/runtime.mjs start
# In another terminal with the same HALLUMINA_RUNTIME_DIR:
node scripts/playerbot-runtime.mjs target 25
node scripts/playerbot-runtime.mjs status
node scripts/playerbot-runtime.mjs target 0
```

The current regional registry covers free-to-play surface tiles in Lumbridge,
Draynor, Varrock, Falador, Al Kharid and Edgeville. Provisioning checks each
candidate against the pinned PR #12 hazard and collision index, free-to-play
access, and reciprocal movement in live native collision data. Karamja,
Catherby, Seers' Village, Ardougne and Taverley remain outside the verified
registry. Quest and membership gates still apply to subsequent movement and
gameplay.

Activity assignment uses native tool, food, combat-style, location and controller
capacity checks. Wander is the safe local default when the current area offers
no eligible controller. Distant regional spawns therefore spend more time
wandering than characters on the Lumbridge and Draynor circuits. A generated
character rechecks waiting goals at 100-tick intervals and can also reconsider
at a bank milestone. Assignments last at least 100 ticks before a switch. A failed activity can be excluded for up to 1,000 ticks after a
switch. The current assignment and registered region are durable. Native
items, XP and saved position carry the character's progress. Circuit waypoints,
retry timers and transient targets are rebuilt from the saved state. PR #12's
durable navigation and resource goals retain precedence.

`status` reports active players by actual combat tier, operating region and
current controller under `simulation.population`. Additional counters cover
terminal navigation failures, bounded route retries, observed death and respawn
transitions, completed bank cycles, native supply withdrawals, completed goal
milestones and abandoned goals, and observed unsupported or unreachable
operations. Unreachable counts can include individual Wander path attempts.
`performance.tick` exposes the measured tick mean, rolling p95 and lifetime max.
`metrics.controllerMs` totals timed bot processing and
`metrics.maxControllerMs` reports the longest timed bot update. Counters cover
one world process and restart from zero. Status reads and the existing periodic
summary expose aggregates.

## Verification

Node 24.22.3 with the pinned r289 Engine, Content and rs2b0t. The profile,
provisioning CLI and overlay unit suites passed 18 checks. The graph suite
passed four checks with the repository's TSX loader. The fresh SQLite/native
integration suites passed all 17 checks, including the original level-3 path,
collision protection, crash recovery, native XP thresholds, exact seeded
appearance and saves, and all six spawn regions across all five tiers. Native
save audits passed after the authenticated runs. A separate free-to-play
disposable runtime created, resumed and audited six characters, one per region.
The disposable preset was refused in a regular runtime. The stock and staged
Engine typechecks, rs2b0t typecheck, and native startup/protocol smoke passed.

The focused suites can be run from the checkout:

```sh
node --test scripts/playerbot-profiles.test.mjs scripts/playerbots.test.mjs scripts/playerbot-runtime.test.mjs
node --import ./engine/node_modules/tsx/dist/loader.mjs --test scripts/world-navigation.test.mjs
```

For the profile integration suite, prepare a new `--disposable-playerbots`
runtime, build it, and run `accounts.mjs init --offline-sql`. Then run
`node --test scripts/playerbot-profiles.integration.test.mjs` before provisioning
any other accounts in that runtime.

Authenticated bounded simulations used private runtimes at the default 600 ms
tick interval. Admission used 20 per batch, five concurrent activations, a
density cap of 35, eight route requests per tick and four activity discoveries
per tick in mixed runs. Mixed controllers each had a cap of 25. The 25- and
100-character runs overlapped other validation processes on the same machine.
Tick summaries cover the process up to the ending snapshot, including admission.
Controller timings are cumulative elapsed measurements around per-bot updates.

| Run | Active at end | Hold | Tick samples | Tick mean / p95 / max (ms) | Total controller time (ms) |
| --- | ---: | ---: | ---: | --- | ---: |
| Fixed level-3 Wander baseline | 25 | 45 s | 94 | 66.44 / 175 / 229 | 209.04 |
| Diverse 25 | 25 | 75 s | 142 | 48.13 / 108 / 170 | 298.91 |
| Diverse 100 | 100 | 45 s | 136 | 75.61 / 189 / 326 | 1183.74 |
| Same diverse 25 after restart | 25 | 18 s | 54 | 99.43 / 284 / 402 | 189.42 |
| Diverse 25 with extended navigation | 25 | 180 s | 327 | 62.12 / 167 / 385 | 762.37 |

The 100-character cohort contained 22, 25, 34, 14 and 5 characters in ascending
combat-tier order. It had 56 Wander, 15 Fishing, 13 Woodcutting, 11 Mining and 5
Combat controllers at the ending snapshot. All 100 logged out with acknowledged
native saves and zero unresolved sessions. The other three runs also drained
with zero failed saves or unresolved sessions. The first mixed run ended with
15 Wander, 5 Fishing, 4 Woodcutting and one explicit navigation journey. The
restart restored that mix. Its Varrock journey continued toward Draynor from
the native saved position, starting at (3208, 3432) in the initial run and
replanning from (3119, 3417) after restart.

The separate extended run with the same seed made 65 native route attempts
across 33 of 42 legs and ended at (3088, 3323). Its five Fishing and four
Woodcutting controllers produced 37 native resource-gain receipts. After
draining and restarting, the navigation character loaded at (3088, 3323),
replanned nine remaining legs, and reached the exact Draynor destination
(3098, 3266, level 0) at tick 90 of the continuation. Both navigation phases
had zero failed legs or recovery attempts. The final native save audit
validated all 25 characters.

The existing interrupted Mining bank fixture used synthetic setup for two
starting positions and full inventories. Native movement and banking deposited
10 copper ore on each route, then native mining earned 175 XP tenths on each
return. This checks bank recovery under the pinned mechanics. The short
authenticated cohort windows recorded zero completed bank cycles and zero
deaths or respawns, so they do not measure banking throughput or death recovery
under load.
