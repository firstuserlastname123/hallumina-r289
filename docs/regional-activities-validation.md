# Regional activity expansion validation

The implementation extends merged PR #14 on the unchanged r289 pins in
`hallumina/compatibility.json`. New gameplay remains gated by enabled population,
activities, navigation and regional planning. Existing planning-disabled
circuits retain their configuration and public private-control commands.
No production world or upstream submodule is modified.

## Evidence categories

Native fixtures use explicit disposable **in-memory initial prerequisites** for
levels, tools, food, bait and starting position. They do not authenticate, write
registered native saves, grant supplies during execution, or establish real-time
performance. The fixture runner hashes registered saves before/after each case.
Ordinary public handlers, native scripts, collision, rolls, consumption, NPC
spawn queues, damage, deaths, drops and XP execute afterward. Combat success
requires both a native kill and melee XP. A separately labelled supply fixture
exercises actual bank withdrawals, bait exhaustion, deposit, return and renewed
native fishing. Inclusive native accuracy is checked against exhaustive small
integer roll spaces. A fragile character is rejected for guards even with the
adventurous preference.

Authenticated campaigns use the unchanged PR #13 diverse disposable provisioner
and equivalent profile seeds/configurations. After provisioning, observers only
read state and request ordinary activation/drain. They have no item, position,
stat or quest setters. Each drain waits for native logout/save acknowledgement;
checksums, exact save/load bytes and released login ownership are audited.
Restart uses those same acknowledged saves. Raw credentials, accounts, saves,
keys and private runtime logs are excluded from Git.

## Initial authenticated measurements

Completed checks: original pin/source verification; stock and staged Engine
typechecks; rs2b0t typecheck; native Engine/Content build; private startup,
handshake and graceful shutdown smoke; 23 planner/navigation model tests;
20 parent profile/catalog/CLI/overlay tests; all seven native Woodcutting sites;
native banked axe dependency; 14 regional planner scenarios and 16 blocked
restart cases; planning-disabled contention/recover/blocked/safety fixtures.
The unchanged full rs2b0t suite passed 12,450 tests with 355 upstream skips.
Engine lint has zero errors and 13 existing warnings; client lint passed.

The expanded native suite initially passed 13 of 14 cases. The remaining
Fishing-5 case caught/banked a native sardine and returned, but its initial site
observation was empty because the native spot had moved outside the discovery
bounds. The fixture now reobserves live presence at bounded intervals and still
requires an actual positive observation, native product/XP, bank and return.
That corrected targeted case passed. No production eligibility rule was relaxed.
Earlier harness attempts omitted native NPC spawn-event processing, producing
kills without combat XP. Spawn queues now run and combat fixtures require XP;
those earlier attempts are not treated as successful combat-training proof.

Two upstream tests exceeded the default 5-second deadline while native fixtures
were sharing the machine. The full, unmodified suite passed with a 30-second
runner timeout (118.11 s total); no assertion or test was removed. The startup
smoke requires its own unauthenticated bootstrap world, so it was run in a fresh
world rather than disabling login in a provisioned cohort.

| Cohort | Hold after admission | Native XP | Productive sites | Mean / p95 / p99 / maximum tick ms | Overruns |
| --- | ---: | ---: | ---: | --- | ---: |
| Regional 25 | 180.712 s | 2,179.2 | 7 | 55.36 / 160 / 263 / 469 | 0 |

The small run overlapped fixture/build work. It is gameplay evidence, not an
isolated performance comparison. All 25 native saves passed exact round trips;
failed saves, unreleased owners and controller errors were zero. Its source
commit field identifies the base checkout; the implementation was still
uncommitted. Exact frozen support hashes are retained in the evidence, and must
be used to identify the measured implementation.

The 100-character, 30-minute campaign and restart results will be added after
the complete observation and acknowledged save audit. No result is inferred
from the fixture tests or the short campaign.

## Restart goal correction

The first 100-character drain passed independent exact native-save and private
intent audits. On re-admission, all 100 preferences survived, but seven goals
changed before the initial snapshot. Some transitions were legitimate completed
goals or an expired session; others occurred below the minimum commitment.
The captured-native reproduction forces a different activity to score higher:
the original source incorrectly changed an unfinished Woodcutting goal to
Mining after restoring a blocked plan without an installed activity controller.

Regional revalidation now prefers the durable goal's activity when its session
is unfinished, independently of the transient installed activity field. A
temporary activity-capacity conflict waits with the goal/session intact, then
revalidates when capacity returns. Missing native prerequisites or exhausted
verified alternatives can still trigger the existing fallback policy. Operator,
inventory, native-event, ownership and recovery-limit exclusions retain
precedence. Sixteen captured-native planner scenarios, including the new
preference/capacity cases, and the existing blocked-restart/site/bank fixtures
pass. The exact earlier failure and correction proof are retained in
`evidence/regional-activities/goal-continuity-correction.json`.

The long population observations remain frozen on the earlier activity sources;
they are not claimed as endurance verification of this later goal correction.
The corrected source receives a separate authenticated save/restart check after
the long observation. No saved native state is reset to repeat an experiment.

## Reproduce

Use NEW external runtime paths. Source the prepared toolchain where applicable.
Never reuse or reset production persistence.

```sh
source /workspace/.hallumina-env/env.sh
node scripts/verify-upstreams.mjs
bash scripts/install.sh
export HALLUMINA_RUNTIME_DIR=/absolute/new/disposable-world
node scripts/runtime.mjs prepare --disposable-playerbots
node scripts/runtime.mjs build
node scripts/accounts.mjs init --offline-sql
node scripts/regional-test-setup.mjs
node scripts/playerbots.mjs create --batch regional100 --count 100 \
  --seed r289-regional-100 \
  --profiles hallumina/config/playerbot-diverse-disposable.example.json
node --test --test-concurrency=1 scripts/regional-planning.integration.test.mjs
HALLUMINA_EVIDENCE_DIR=/absolute/new/fixture-evidence \
  node --test scripts/regional-activities.integration.test.mjs
node --test scripts/playerbot-productivity.test.mjs
HALLUMINA_TEST_COUNT=100 HALLUMINA_TEST_SECONDS=1800 \
  HALLUMINA_EVIDENCE_DIR=/absolute/new/population-evidence \
  node scripts/regional-population-campaign.mjs
node scripts/summarize-regional-evidence.mjs /absolute/new/population-evidence/campaign.json
node scripts/playerbots.mjs audit
# Repeat the observer with a NEW evidence directory and a 60-second hold
# to inspect the same acknowledged saves after restart.
```

The PR #13 productivity fixture explicitly pins planning off, even if invoked
from a regional test world. Its assertions remain unchanged. Regional goals,
cooldowns, intervention precedence and blocked restart are tested separately.
Use separate disposable worlds for fixture work and measured population runs;
do not overlap heavy verification with a capacity/performance observation.

## Remaining work

Verify ordinary equipment/style actions, richer prepared-food bank policies and
native supply acquisition before adding harder enemies. Audit ship travel and
membership routes before lobster/harpoon sites. Prove dungeon entrances and
independent exits before underground mines or giants. Extend event/death
recovery without weakening persistent blocked intent. Run multi-hour endurance
on the deployment host before making a long-term capacity claim.
