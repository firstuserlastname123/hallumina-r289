# Regional activity expansion validation

This page retains the earlier observations and their source provenance.
The [final review](regional-performance-review.md) contains the later food-risk
correction, isolated profiling and matched control/restart measurements.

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

## Checks and authenticated measurements

Completed checks: original pin/source verification; stock and staged Engine
typechecks; rs2b0t typecheck; native Engine/Content build; private startup,
handshake and graceful shutdown smoke; 23 planner/navigation model tests;
20 parent profile/catalog/CLI/overlay tests; all seven native Woodcutting sites;
native banked axe dependency; 16 regional planner scenarios and 16 blocked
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
| PR #14 historical fresh 100 | 1,800.053 s | 78,687.9 | 10 | 31.53 / 53 / 72 / 127 | 0 |
| Regional 25 | 180.712 s | 2,179.2 | 7 | 55.36 / 160 / 263 / 469 | 0 |
| Same 25 after restart | 60.125 s | 2,775.5 | 13 | 121.96 / 297 / 709 / 1,066 | 2 |
| Interrupted fresh 100 | at least 1,193.055 s confirmed | 51,021.8 through drain | 16 | 48.19 / 75 / 194 / 4,430 including drain | 8 |
| Same 100 after restart | 1,800.496 s | 82,136.3 | 17 | 61.40 / 115 / 348 / 4,697 | 22 |
| Corrected goal planner, same 100 | 60.596 s | 5,054.5 | 12 | 130.09 / 174 / 4,150 / 4,808 | 6 |

The small run overlapped fixture/build work. It is gameplay evidence, not an
isolated performance comparison. All 25 native saves passed exact round trips;
failed saves, unreleased owners and controller errors were zero. Its source
commit field identifies the base checkout; the implementation was still
uncommitted. Exact frozen support hashes are retained in the evidence, and must
be used to identify the measured implementation.

The 25-character restart loaded exactly the acknowledged prior saves and kept
all 25 goals, preferences and session durations. Offline time was not added to
commitment. See [comparison](evidence/regional-activities/restart25-comparison.json).

The first 100-character attempt **failed** its observer's seven-second control
response deadline. The last confirmed sample was 1,193.055 seconds after full
admission. Native execution then drained gracefully: 100 acknowledged logouts,
zero controller errors, failed saves or unresolved sessions, and independent
100-save/100-intent audits. The full 2,147-tick sequence including drain had
eight overruns. The failure is retained in
[interrupted evidence](evidence/regional-activities/interrupted100.json).

The subsequent 30-minute run loaded those exact acknowledged saves. It used an
explicit 20-second **observer** response deadline; the native tick remained
600 ms, with unchanged route/discovery budgets. All 100 remained active through
the hold, and all 100 saves again passed exact round trips and released login
ownership. `PASS` means the requested observation and persistence audit
completed; it does **not** mean no tick overran or no character died.

The two 100-character phases are not a single uninterrupted fresh 30-minute
experiment. The restarted characters had already progressed, moved, consumed
supplies and banked in the first attempt. Configurations/profile seeds match
the PR #14 campaign, but its historical machine/workload and these starting
states differ. No XP, throughput or performance improvement is claimed from
those incomparable measurements. The small runs overlap verification work;
brief native goal regressions also ran during the restarted long observation.

## Thirty-minute native outcomes and limitations

The restarted long run produced native receipts at 17 sites across seven
registered regions. That includes all three new mines, both new net coasts,
goblins and both melee guard sites. Native counts include 249 copper, 205 tin,
306 iron, 32 silver, six gold and four coal; 1,049 shrimp and 255 anchovies;
192 chicken, 71 melee guard and 63 goblin kills. Mithril/adamantite and fly/bait
fish have native fixture proof; they are not claimed as population acquisitions.
No rods or bait were added to the population loadouts.

There were 210 native bank cycles, four food consumptions, four native resupply
withdrawal milestones, four combat retreats, 82 newly completed plans during
the hold, and 27 site changes confirmed by subsequent native progress. The
persisted completed-plan total was 112, including earlier sessions. The two
actual level-7 miners in [comparable miners](evidence/regional-activities/comparable-miners.json)
earned native products at Al Kharid and Rimmington with different stable
banking preferences and measured travel costs; snapshot physical location can
be on a bank journey rather than inside the training site.

Negative outcomes remain visible. Two native deaths and two respawns occurred;
their event histories record Swarm encounters after `EVENT_REFUGE_UNREACHABLE`.
Eight characters retained manual event intervention states, six plans were
blocked, 18 showed sustained inactivity and zero reached productivity-stalled
assignment state at the final snapshot. These categories overlap. Seventy-five
characters had native progress within the recent 300-tick window. No event,
death, missing tool or blocked prerequisite was force-cleared to improve counts.

The full observed tick distribution reconstructs overlapping bounded windows,
not merely the final rolling percentile. Across 3,106 ticks including admission,
mean/p95/p99/max was 61.40/115/348/4,697 ms, with 22 overruns. Timed controller
work totalled 48.11 seconds; maximum individual update was 1,568.50 ms. Sampled
world-process CPU peaked at 99.65%, sampled RSS at 968.84 MiB and ending RSS
was 889.64 MiB. These are sampled process measurements, not continuous whole-VM
peaks. The cgroup limit was two CPU cores; its counters advanced by 519 throttled
periods and 37.55 throttled seconds. That establishes throttling occurred, not
the cause of every latency spike. The first interrupted run also had overruns
without the later goal-regression workload. **Latency remains unresolved and
100-character performance is not certified.** Profiling CPU, scheduling and
storage latency on the deployment host remains necessary.

Full anonymous counters, resource deltas, per-character states and exact support
hashes are in [long-run evidence](evidence/regional-activities/regional100-restarted.json)
and [context/negative events](evidence/regional-activities/endurance-context.json).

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
The corrected source (`1d50fc5`, identical gameplay files in `fd701ec`) passed a
separate 100-character authenticated 60.596-second hold. All 100 initial native
states matched the prior acknowledged saves exactly; all 100 preferences and
97 goals/session durations were unchanged at the initial snapshot. Native
metadata explains all three transitions: one Woodcutter had reached its native
level-8 goal after the minimum commitment, and two miners owned no usable
pickaxe in inventory, equipment or bank. The latter safely chose another
supported activity rather than receiving replacement tools. The other session
elapsed deltas were bounded by observed native admission ticks, excluding
offline time. See [corrected restart comparison](evidence/regional-activities/corrected-restart-comparison.json).

All 100 corrected-source saves passed checksum/exact byte round trips, with
zero controller errors, failed saves, unresolved sessions or unreleased owners.
The account audit checked 100 accounts/ready bots/saves with no issues, and all
100 ActivityAssignments/private plans validated. Corrected staged typecheck,
startup/handshake/shutdown smoke, 23 models, 13 overlay/runtime tests and four
native regional regression fixtures passed. The short corrected-source run
still had six tick overruns; it does not resolve the long-run latency issue or
establish final-head 30-minute endurance at that earlier checkpoint. Later
measurements are documented in the final review. No saved native state was reset.
See [corrected run](evidence/regional-activities/corrected100.json) and
[final audit](evidence/regional-activities/final-native-audit.json).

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
  HALLUMINA_TEST_CONTROL_TIMEOUT_MS=20000 \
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

Profile and resolve the measured tick latency before claiming 100-character
capacity or long-duration stability. Add broader regional native escape proof
for Swarm encounters without bypassing collision or intervention boundaries.
Verify ordinary equipment/style actions, richer prepared-food bank policies and
native supply acquisition before adding harder enemies. Audit ship travel and
membership routes before lobster/harpoon sites. Prove dungeon entrances and
independent exits before underground mines or giants. Extend event/death
recovery without weakening persistent blocked intent. Run multi-hour endurance
on the deployment host before making a long-term capacity claim.
