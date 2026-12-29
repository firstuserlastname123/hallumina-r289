# Hallumina r289

The [PR19 account progression draft](docs/pr19-progression.md) adds optional
`nativeAcquisition` work to regional planning. Controlled characters earned
coins from owned goblin drops, bought a missing Woodcutting axe and an eligible
melee upgrade at Bob's, resumed training and reloaded native saves.
The [anonymous measurements](docs/evidence/pr19-progression/checks.json)
distinguish those fixtures from authenticated play. The feature defaults off.
The [owner's four-hour VM check](docs/pr19-acceptance.md) is still required.

PR #18 merged after the owner's December 28 run passed with two accepted
autonomy exceptions. [Project status](PROJECT_STATUS.md) records the figures
and preserves the December 26 tick-overrun failure. See the pinned
[rs2b0t comparison](docs/pr18-rs2b0t-parity.md), [native recovery validation](docs/pr18-native-recovery-validation.md)
and [targeted fixes](docs/pr18-targeted-recovery.md).

PR #17's [final acceptance and manual merge review](docs/pr17-final-acceptance.md)
records the December 21 independent four-hour campaign at `898dbe5`: infrastructure
passed, while 78/100 recent producers missed the recommended 80% target and ten
intervention holds remain. The [PR #18 comparison backlog](docs/pr18-autonomy-comparison-backlog.md)
prioritizes those gaps against the pinned rs2b0t implementation. Merge and deployment
remain separate manual decisions.

The [native melee PvE activity](docs/combat.md) adds default-off chicken/cow
combat, legitimate loot, bone burial, existing-food consumption and protected
banking. See the [native design](docs/combat-design.md) and
[gameplay validation](docs/combat-validation.md).

The [mixed gathering activities](docs/fishing-mining.md) add default-off native
Fishing and Mining alongside Woodcutting, with shared budgets, protected native
banking and independent progression. See the [design](docs/fishing-mining-design.md)
and [measured validation](docs/fishing-mining-validation.md).

The [native Woodcutting activity](docs/woodcutting.md) adds explicitly opted-in
tree discovery, native chopping/XP, log banking and persistent progression on a
limited Lumbridge–Draynor circuit. See its [source analysis](docs/woodcutting-design.md)
and [acceptance evidence](docs/woodcutting-validation.md).

The [diverse population presets](docs/diverse-player-population.md) add opt-in seeded provisioning for persistent regional characters.

The [autonomous population runtime](docs/playerbot-population.md) adds default-off
multi-character sessions, gradual admission, independent native walking and
acknowledged group logout through validated staged Engine hooks. The existing
[single-character pilot](docs/autonomous-playerbots.md) remains compatible.
Account provisioning remains a stopped-world operation.

A self-hosted revision **289** server built from pinned LostCityRS Engine-TS
and Content, with authenticated local gameplay and the original rs2b0t/MultiBox.

| Directory | Purpose |
| --- | --- |
| `engine/` | LostCityRS/Engine-TS, branch `289` (submodule) |
| `content/` | LostCityRS/Content, branch `289` (submodule) |
| `rs2b0t/` | rs2b2t/rs2b0t, branch `main` (submodule) |
| `hallumina/` | Hallumina configuration and staged runtime integrations |
| `scripts/` | Pin verification, frozen installs, isolated runtime and smoke checks |
| `docs/` | Installation, validation evidence and compatibility policy |

Exact commits and tool versions are in [the compatibility manifest](hallumina/compatibility.json).
Upstream source and license files remain in their submodules. See
[license notes](docs/licenses.md).

## Start developing

Requires Linux, Node **24.22.3**, npm **11.19.1**, Bun **1.4.5**, Git, tar and
the native prerequisites in [installation](docs/installation.md). On the prepared
cloud computer, first `source /workspace/.hallumina-env/env.sh`.

```sh
git clone --recurse-submodules https://github.com/firstuserlastname123/hallumina-r289.git
cd hallumina-r289
# Also required after switching to a commit that changes gitlinks:
git submodule sync --recursive
git submodule update --init --recursive
node scripts/verify-upstreams.mjs
bash scripts/install.sh

# Choose a NEW directory outside this checkout; never point this at production.
export HALLUMINA_RUNTIME_DIR="$(mktemp -d /tmp/hallumina-r289.XXXXXX)/world"
node scripts/runtime.mjs prepare
node scripts/runtime.mjs build
# Authenticated gameplay and original bot deployment, before any server start:
node scripts/accounts.mjs init --offline-sql
node scripts/deploy-rs2b0t.mjs
node scripts/runtime.mjs start
```

Open <http://localhost:8888/rs2.cgi>. Stop with Ctrl+C and wait for
`Server shutdown complete`. `smoke` starts and stops its own server; run it while
the runtime is stopped. For bootstrap-only smoke, use a separate fresh runtime:
it opens SQLite, so account initialization must run before the first start/smoke.
Configuration and persistence live in the external runtime,
never the source checkout. Preparation refuses to overwrite an existing directory.
The Hallumina launcher confines upstream TCP/HTTP/WebSocket services and workers
to IPv4 loopback. Always use this launcher; direct upstream entrypoints bind all
interfaces. This remains a local development setup, with no public deployment.

Read [development guidance](docs/development.md), [rs2b0t setup](docs/rs2b0t.md),
[validation results](docs/validation.md) and [upgrade policy](docs/upstream-updates.md).
New players can optionally skip Tutorial Island with the RuneScape Guide in
normal production mode. See [eligibility and safe existing-world deployment](docs/tutorial-skip.md).

See [authenticated gameplay, fixtures and persistence](docs/gameplay.md) and
[PR #2 acceptance evidence](docs/pr2-validation.md) for tested behavior and limits.
For stopped-world account and native character provisioning, see the
[playerbot foundation](docs/playerbots.md) and its
[validation evidence](docs/playerbot-validation.md). See [population measurements and acceptance](docs/playerbot-population-validation.md)
for verified concurrency, policy settings and remaining limits.

Managed activities share the [native random-event controller](docs/random-events.md).
Review the [complete event inventory and coverage](docs/random-event-inventory.md),
[interaction design](docs/random-event-design.md) and
[event/restart/endurance validation](docs/random-event-validation.md) before enabling
a cohort. Native Maze recovery and its remaining safety boundaries are described
in the [Maze follow-up](docs/maze-rs2b0t-resilience.md). Unsupported repair routes,
inaccessible tool recovery and unverifiable event completion retain intervention.

Opt-in [regional training and persistent goals](docs/regional-planning.md) extend
the PR #13 controllers with verified site choice and longer sessions. Review the
[r289 capability audit](docs/regional-capability-audit.md),
[regional validation](docs/regional-planning-validation.md) and
[cooperative activity blockers](docs/cooperative-playerbot-feasibility.md).
Regional Mining, Fishing and melee expansion: [native capability audit](docs/regional-activity-audit.md)
and [validation/reproduction](docs/regional-activities-validation.md). Regional
planning remains optional and defaults off.
