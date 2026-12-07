# Regional planning validation

For the final reviewed-head blocked-plan restart correction, use the separate
[restart validation report](blocked-plan-restart-validation.md). It records the
reproduction, correction and checks against the corrected source. The 30-minute
measurements below were not rerun for that correction.

Tested against merged PR #13 (`4d7ace8`) and unchanged upstream pins from
`hallumina/compatibility.json`, using Node 24.22.3 and Bun 1.4.5. All gameplay
worlds were newly prepared external disposable directories. No existing
production account, inventory, quest, character save, runtime or upstream
submodule was modified.

## Completed checks

| Check | Actual result |
| --- | --- |
| Pin/source verification | All three original commits/origins/branches verified; clean submodules |
| Frozen dependency installation | `bash scripts/install.sh` passed; no manifest/lockfile changes |
| Stock and staged Engine TypeScript | Passed `tsc --noEmit` |
| Native Engine/content build | Passed; final 25-character pack 31.894 s, 100-character pack 25.363 s |
| rs2b0t typecheck | Passed |
| Unmodified rs2b0t suite | 12,450 passed, 355 upstream skips, zero failures, 853 files, 87.78 s |
| Parent profile/catalog/CLI/overlay tests | 19 passed |
| Planner + existing navigation unit tests | 20 passed (16 planning/cooperation, four graph) |
| Existing PR #13 recovery fixture | All ten scenarios passed |
| Fixed native SQLite provisioning/crash-recovery suite | 16 passed in 117.3 s, including default level-3 saves and account/save collision protection |
| Native site fixture | Seven sites earned native XP/products; graph/access and reciprocal bank paths measured |
| Native bank dependency fixture | Native Varrock withdrawal of one banked bronze axe, navigation and oak chopping, +375 XP tenths |
| Captured-transport native planner fixture | 14 scenarios passed; original native save bytes unchanged |
| Native startup/protocol smoke | Passed cache/scripts, World ready, web/assets, r289 config, TCP handshake, graceful exit 0 |
| Authenticated population/restart | Measured below; native login service, ordinary Player objects, native scripts and saves |

Native site fixtures start with explicit synthetic in-memory level/tool/position
prerequisites, and the bank fixture starts with one synthetic banked axe. They
exercise real pinned Players, locs, collision, handlers, scripts, inventory
operations and XP without writing account/character saves. Captured transport
fixtures test planner/controller boundaries and synthetic checkpoints, including
operator/event/script/inventory/ownership exclusions, preserving an unfinished
plan after revalidation, bank dependencies and PR #13's recovery limit. They are
not claims of authenticated real-time sessions or naturally completed goals.

The separate authenticated campaigns use only ordinary PR #13 disposable-profile
provisioning for initial characters. After provisioning, the observer has no
item/XP/quest/position setters. The native game owns every action and save.

## Authenticated measurements

The 25-character baseline and regional cohorts use seed `r289-regional-25`, the
same diverse disposable preset, native 600 ms tick, activity caps 25, route
budget eight, discovery budget four, density limit 35, five concurrent logins,
and 20 admissions per five seconds. UUIDs/credentials are independently created;
profile choices and native initial states come from the same seeded provisioner.
The 100-character preset uses `r289-regional-100` and the same controller/budget
configuration. No game tick acceleration is used.

| Run | Source | Real-time hold after admission | Native XP gained | Productive sites | Native tick mean / p95 / p99 / max (ms) | Overruns |
| --- | --- | ---: | ---: | ---: | --- | ---: |
| PR #13 baseline, 25 | `4d7ace8` | 180.960 s | 2,129.7 | 3 | 25.33 / 40 / 60 / 106 | 0 |
| Regional 25 | `39da239` | 180.482 s | 1,870.6 | 6 | 37.80 / 105 / 196 / 606 | 1 |
| Same regional 25 after restart | `39da239` | 60.546 s | 1,741.7 | 7 | 33.08 / 59 / 132 / 136 | 0 |
| Regional 100 | `6c5d2fd` | 1,800.053 s | 78,687.9 | 10 | 31.53 / 53 / 72 / 127 | 0 |

Tick distributions include admission. The evidence summarizer reconstructs the
observed full sequence from overlapping bounded tick windows; it does not call
the final rolling p95/p99 a full-run distribution. CPU/memory/controller timing,
resource/bank/withdrawal totals, actual regional populations, per-character state
and source hashes are in the anonymous JSON evidence.

The short 25-character measurements overlap build or regression processes on
the same computer. They are gameplay/safety comparisons under equivalent game
configurations, not controlled capacity benchmarks. The regional run gained
less XP during the short window while spreading productive activity across more
sites. No performance or XP improvement is claimed. The initial regional run
before the final inventory/hold safeguards also passed a 180.038-second hold
with 1,415.4 XP; that exploratory result is not substituted for the final run.

The final 25-character run produced native activity at Draynor trees, Lumbridge
trees/melee, both Varrock tree sites and Falador trees: four distinct productive
physical regions. Edgeville also has native XP/product fixture proof but was
still in approach/event or unproductive state for that short campaign. There
were zero controller errors, failed saves or unresolved owners. All 25 native
saves passed checksum and exact save/load byte round trips after acknowledged
logout. There were no completed bank cycles during that short run.

After restart, all 25 identities retained exactly the same long-term goals,
preferences and intended session durations. The restarted native saves passed
exact round trips both before and after the run; both phases had 25 acknowledged
logouts and zero unreleased login owners. Commitment advanced only for observed
native ticks after the prior ending snapshot, including drain/admission; offline
time was excluded. The restart-comparison artifact records those deltas.

The later `4362866` change preserves an unfinished goal when a previously
blocked plan becomes eligible; its native regression passed. `6c5d2fd` adds clay
to the catalog of resources already supported by the unchanged Mining controller.
The long 100-character run freezes those final gameplay sources. Per-run support
hashes identify the exact modules measured.

## Thirty-minute 100-character result

All 100 characters remained active through the requested real-time hold. Native
resource/kill receipts confirmed productive activity at all ten enabled sites in
six geographic regions: Draynor, Lumbridge, Varrock, Falador, Edgeville and
Rimmington. Edgeville yews produced 20 net yew logs. Two actual level-6
Woodcutters trained at different productive sites: Draynor (19 logs, +475 XP)
and Falador (18 logs, +450 XP), captured at native tick 898.

The run ended with 75 characters showing native progress in the recent
300-tick window, 42 completed plans, 16 activity changes after sessions, 17
selected site changes and 13 site changes confirmed by subsequent native
progress. It completed 160 native bank cycles and deposited 2,830 items through
native bank interfaces. Net saved material gains included 1,172 logs across
normal/oak/willow/yew products, 838 mining materials including clay, and 842 raw
fish. These are net container changes across inventory, bank and equipment;
native deaths, consumption and random-event rewards can also change holdings.
XP totals include legitimate native activity and random-event progress. No
supply withdrawals occurred in this cohort; native tool withdrawal is separately
proved by the Varrock dependency fixture.

Negative observations are retained. Five plans recorded `UNPRODUCTIVE_SITE`:
four melee plans and one Fishing plan. Four characters ended at PR #13's
stalled recovery limit; one failed melee plan had retried its same goal. Nine
plans were blocked at the ending snapshot. Ten characters retained manual
random-event intervention states (Maze, Shade, Big Fish, Swarm or Plant).
Three native deaths and three respawns occurred. Twenty characters met the
sustained-inactivity observation threshold, which can include long native bank
journeys and event holds. These categories overlap; they must not be summed.
No intervention, death state or missing supply was force-cleared to improve
productivity. Higher-level melee destinations and additional native supply
acquisition remain important follow-up work.

All 100 logouts were acknowledged, with zero failed saves, unresolved sessions,
unreleased login owners or controller errors. Native save checksum and exact
save/load byte round trips passed for all 100. The independent account/save audit
reported 100 accounts, 100 ready bots, 100 checked saves, zero quarantined files,
zero unregistered accounts and no issues. Read-only private metadata checks
validated all 100 ActivityAssignments and all 100 autonomous plan records. Server
shutdown exited 0. No native script-error/save-corruption patterns were found in
the authenticated server log.

Performance covers 3,105 native ticks including admission. The full observed
sequence measured mean 31.53 ms, p95 53 ms, p99 72 ms and max 127 ms, with zero
overruns against 600 ms. Timed controller processing totalled 20.94 seconds;
maximum individual update was 57.63 ms. Sampled world-process CPU peaked at
30.36%; the ending sample was 5.79%. Sampled RSS peaked at 1,034.4 MiB and ended
at 929.7 MiB. These are sampled CPU/memory extrema, not continuous profiler
peaks or a claim about other worker processes.

The unchanged navigation graph had 4,054 nodes and 10,954 edges. Graph planning
made 2,217 queries over the process (1.19 queries/s), totalling 2.88 seconds;
mean query time was 1.30 ms, rolling p95 4.72 ms, p99 7.24 ms and max 49.47 ms.
The index artifact was 2.92 MB and loaded in 73.8 ms. Existing native route and
discovery budgets stayed eight and four per tick. No competing Engine build or
upstream suite ran during this long observation.

Published commit metadata uses the account's GitHub noreply address after GitHub
rejected the original unpublished email metadata. The original and published
commits have identical trees; [commit provenance](evidence/regional-planning/commit-provenance.json)
maps the exact measured SHAs. In particular `6c5d2fd` maps to `e9b1f06` and
`39da239` to `1c60e5b`. Original evidence was retained rather than relabelled.

Final commit `4f421e2` adds two narrow guards after the frozen long-run sources:
productive session extensions remain valid beyond the four-hour metadata-window
limit, and inherited PR #13 shared-entry cooldowns gate the same destination
across activities. The fresh 30-minute cohort exercises neither condition.
The final 20 planner/navigation unit checks, all 14 captured-native planner
scenarios, seven productive native sites, native banked-tool dependency, all ten
legacy recovery scenarios and staged typecheck passed after these changes.
The four-hour case is a deterministic metadata regression, not a four-hour
real-time endurance claim.

## Reproduce

Prepare a NEW external path; do not reuse production data or reset a database.
Use the installation environment/toolchain documented in `docs/validation.md`.

```sh
node scripts/verify-upstreams.mjs
bash scripts/install.sh
node --import ./engine/node_modules/tsx/dist/loader.mjs --test \
  scripts/regional-planning.test.mjs scripts/world-navigation.test.mjs
node --test scripts/playerbot-profiles.test.mjs scripts/playerbots.test.mjs \
  scripts/playerbot-runtime.test.mjs
export HALLUMINA_RUNTIME_DIR=/absolute/new/disposable-regional-world
node scripts/runtime.mjs prepare --disposable-playerbots
node scripts/runtime.mjs build
node scripts/accounts.mjs init --offline-sql
node scripts/regional-test-setup.mjs
node scripts/playerbots.mjs create --batch regional100 --count 100 \
  --seed r289-regional-100 \
  --profiles hallumina/config/playerbot-diverse-disposable.example.json
node --test scripts/regional-planning.integration.test.mjs
HALLUMINA_TEST_COUNT=100 HALLUMINA_TEST_SECONDS=1800 \
  HALLUMINA_EVIDENCE_DIR=/absolute/new/evidence \
  node scripts/regional-population-campaign.mjs
node scripts/summarize-regional-evidence.mjs /absolute/new/evidence/campaign.json
node scripts/playerbots.mjs audit
```

Use count 25, seed `r289-regional-25` and hold 180 seconds for the small test.
The observer can run again against the same acknowledged native saves with a
NEW evidence directory to measure restart. Tests/campaigns require marked
private disposable worlds and refuse existing evidence paths. They do not
attach to an arbitrary running server. Start smoke before initializing accounts
only in its own bootstrap world: smoke opens SQLite and intentionally prevents
subsequent `accounts init` from overwriting that database. Do not reset it.

## Evidence and limits

See [baseline25](evidence/regional-planning/pr13-baseline25.json),
[regional25](evidence/regional-planning/regional25.json),
[restart25](evidence/regional-planning/restart25.json),
[restart comparison](evidence/regional-planning/restart-comparison.json),
[native sites](evidence/regional-planning/native-sites.json),
[native bank dependency](evidence/regional-planning/native-bank-dependency.json),
[native plan scenarios](evidence/regional-planning/native-plan-scenarios.json),
[regional100](evidence/regional-planning/regional100.json),
[comparable characters](evidence/regional-planning/comparable-characters.json),
[private intent integrity](evidence/regional-planning/intent-integrity.json) and
[native save audit](evidence/regional-planning/native-save-audit.json).
Raw private world data, credentials, databases, RSA keys and native saves are
excluded from Git. Anonymous evidence reports actual observations, not planner
mock outcomes.

The existing graph still rejects unsupported/conditional routes and caps
expansion. Remote alternatives may be unavailable within that budget; productive
sessions may continue instead. Cooking, smithing, shops, autonomous quests,
Magic/Ranged, essence acquisition, Entrana/altar transitions and authenticated
trade remain unsupported autonomous mechanics. See the
[cooperation feasibility/follow-up plan](cooperative-playerbot-feasibility.md).
No law-running or magic-tree autonomous end-to-end claim is made.

A multi-hour endurance run on the user's VirtualBox host remains recommended,
with the same native tick, budgets, disposable profiles, monitored memory/tick
windows and acknowledged drain/restart. A 30-minute Cloud observation cannot
establish multi-hour liveness, every random event or every map transition.
