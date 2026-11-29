# PR6 validation — 2026-11-29

All checks use fresh, isolated external runtimes. No Ubuntu production world or
existing user's account, save or credential was accessed. Base is merged PR5 `4826e1d`; all three
upstream revisions, lockfiles and source checkouts remain unchanged. See the
[source-backed design](playerbot-population-design.md) and
[operation/deployment guide](playerbot-population.md).

Environment: Node 24.22.3, npm 11.19.1, Bun 1.4.5, pinned TypeScript 5.8.3/5.9.3,
Linux x86_64, native 600ms ticks, 8GiB cgroup memory limit, two CPU cores of quota
(`cpu.max=200000 100000`), no swap. Native startup loads 12,385 scripts and 8,141
static NPCs. Measurements include that native world and its worker threads.

The milestone campaign and original regression/probe results below are
**historical, before the final review corrections** (PR6 head `8e26d97`). They
remain intact, including the density-10 peak of 97 and the failed combined
MultiBox probes. The final-review section at the end records newly executed
checks; the historical 100-bot benchmark is not evidence for the corrected path.

## Measured population milestones

The harness uses 100 eligible generated identities with genuine native bcrypt,
WebSocket login service, SQLite ownership, native Player slots and native movement.
It does not infer active capacity from provisioned account counts. No human
clients were connected during the milestone performance holds; two ordinary
browser clients were tested separately with five active bots. These numbers
therefore do not measure the cost of many simultaneous human observers. Every completed
milestone holds its actual target for the stated minimum observation period, then
drains all its native saves before the next stage. No tick acceleration is used
during population measurements.

Benchmark policy differs explicitly from conservative defaults: batches 10/3s,
staggered, authentication concurrency 2, human reserve 50, global route budget
8/tick, local density 10 for 1–50 and 15 for the completed 100 run, drain 5/0.5s with at most 10 pending, retry cooldown 1s, two retries and
rotation off. Pressure uses default sustained 480ms/recovery 300ms thresholds,
10 samples, 30s recovery, 30s save-queue age and no RSS limit. The private evidence
includes the exact configuration and full bounded per-poll samples.

All completed stages had **100 eligible identities**, peak and mean actual population equal to the requested target, **zero failed authentications**, **zero failed saves** and **zero unresolved sessions after drain**.

| Target / peak / mean | Hold ≥ seconds | Time to target seconds | Tick mean / p95 / p99 / max ms | CPU mean / peak % | RSS peak MiB |
| --- | ---: | ---: | --- | --- | ---: |
| 1 / 1 / 1 | 35 | 1.22 | 23.64 / 44 / 86 / 86 | 8.25 / 46.80 | 907.3 |
| 5 / 5 / 5 | 40 | 3.66 | 22.60 / 34 / 110 / 110 | 5.80 / 27.29 | 900.8 |
| 10 / 10 / 10 | 45 | 6.66 | 24.04 / 47 / 76 / 76 | 8.01 / 57.39 | 906.8 |
| 25 / 25 / 25 | 60 | 22.36 | 22.52 / 39 / 55 / 68 | 6.98 / 60.31 | 739.8 |
| 50 / 50 / 50 | 60 | 41.01 | 22.51 / 32 / 53 / 54 | 6.45 / 31.32 | 750.6 |
| 100 / 100 / 100 | 90 | 69.44 | 26.32 / 36 / 86 / 316 | 7.19 / 44.88 | 979.2 |

| Target | Successful activations / acknowledged logouts | Activation refusals | Route calls / failures | Completed walks | Moving characters |
| ---: | --- | ---: | --- | ---: | ---: |
| 1 | 1 / 1 | 0 | 5 / 1 | 4 | 1 |
| 5 | 5 / 5 | 0 | 20 / 5 | 12 | 5 |
| 10 | 10 / 10 | 0 | 50 / 13 | 32 | 10 |
| 25 | 25 / 25 | 11 | 208 / 73 | 120 | 25 |
| 50 | 50 / 50 | 18 | 472 / 161 | 291 | 50 |
| 100 | 100 / 100 | 6 | 1418 / 431 | 926 | 100 |

Activation and movement counts span admission plus observation; tick/CPU/RSS
statistics describe the stable held population. All activation refusals in this table were density deferrals after verified account acquisition, followed by acknowledged cancellation; none were bad passwords or damaged accounts. Failed-save counts and unresolved counts were zero for every completed milestone. At 100, authentication-to-native-entry latency was mean **603.44ms**, p95 **611ms**, max **617ms**; native save submission-to-ack was mean **505.88ms**, p95 **530ms**, max **532ms**. The 100-session drain took about **12.55s**, reflecting its configured bounded rate.

The 1–50 stages used density limit **10** and shared one process. Its subsequent 100 target timed out at 180s with a peak of **97**, healthy ticks, no blocked identities and no failed authentication/save; all 97 active accounts then saved and logged out. Native local density, rather than CPU or memory pressure, prevented completing that target. This failed attempt is retained.

The completed 100 stage used an explicitly configured density limit **15**, a new process after graceful stop, and the same existing identities at their newly saved positions. All 100 moved during its 90.07s hold. This is not an isolated A/B comparison of density settings; the earlier ordinary walking also distributed their saved positions. The production default remains **10**. No positions were reset or teleported.

The final timeout/cancellation correction keeps unresolved cancellations within the authentication concurrency reservation. It was added after the 1–50 campaign and exercised in fault tests and the completed 100 run; the healthy 1–50 admission behavior is unchanged. Strict unknown-key validation was also tightened afterward and tested separately. Sequential warm-up and GC affect these comparisons. The 100 run had zero tick overruns; its 316ms maximum is retained.

No 250+ native population was attempted. **100 is the highest verified stable native population**, not an architectural maximum or a long-term capacity guarantee. There was no demonstrated hardware ceiling at 100; longer soaks and wider ordinary geographic travel should precede a larger benchmark.

Tick values are measured during the stable observation period, using chronological
full-cycle samples before native Uint16 telemetry conversion. Lifetime statistics
are also retained in raw evidence; no reset removes slow ticks. p95/p99 are sample
percentiles, not long-term capacity guarantees. CPU percentages are process CPU
per wall time (100% is one core); RSS is the whole world process including workers.
Minimum held duration excludes the subsequent drain. The completed 100 record separates
`durationSeconds` and `includingDrainSeconds`; older 1–50 records label the nominal
minimum as `sustainSeconds` and include drain overhead in `durationSeconds`. Movement failures count rejected route
candidates and stalled routes, not failed sessions or lost saves.

## Native map and lifecycle checks

`scripts/fixtures/playerbot-population.mjs` loads the actual packed maps/collision,
creates five native player slots with captured worker transport and exercises
independent walking for 100 ticks. It checks token/slot uniqueness, duplicate
refusal, global route budget, native autosave tokens, isolated controller errors,
wrong/failed save acknowledgements, 4-to-2 reduction, stagger/concurrency bounds,
human reserve, resolved cancellation before cooldown, pressure hysteresis,
bounded sampling, optional rotation and strict configuration. A separate 1000-controller synthetic
fairness check proves bounded turn allocation and no inactivity eviction while
waiting; it is **not** a 1000-player capacity test. These are native
simulation/state-machine tests; real authentication is the benchmark above.

| Region (level 0) | Bounds x / z | Validated anchor | Reachable / sampled destinations |
| --- | --- | --- | --- |
| Lumbridge | 3210–3250 / 3210–3250 | 3230,3212 | 231 / 441 |
| Draynor | 3080–3105 / 3235–3255 | 3082,3249 | 100 / 143 |
| Varrock | 3200–3235 / 3420–3440 | 3202,3434 | 146 / 198 |
| Falador | 2940–2965 / 3370–3390 | 2942,3372 | 114 / 143 |
| Al Kharid | 3290–3310 / 3180–3200 | 3292,3188 | 106 / 121 |

Each accepted sample's native route ends at the exact destination and all its
waypoints remain inside the region. This validates reachable operating space,
not every building, entrance or an inter-city journey. The actual population
benchmark uses authoritative saved Lumbridge positions. Fresh accounts spread
locally by normal walking and admission density controls. A separate native regional fixture loads synthetic incoming native saves at these
anchors, runs five simultaneous genuine Player entities for 160 simulation ticks,
and checks legal collision-limited walking and region bounds. Distinct tiles
visited were 62/46/77/66/52 respectively, and all original on-disk saves remained
byte-identical. Its captured transport is not evidence of authenticated distant-city
admission; real native authentication was exercised by the Lumbridge campaign. No runtime placement, teleport or progressed-save reset is implemented.

The probe exposed PR5's incorrect destination-first route assumption. Actual
`findPath` returns travel order and native `queueWaypoints` reverses internally.
Checking the final waypoint now admits valid routes with turns while refusing
nearest-tile fallback. The first enclosed test anchor also produced too few
routes; collision-valid candidate anchors were measured before accepting regions.

The planned-shutdown hook also retains the normal tick interval while any managed
reservation remains; native acceleration resumes only after all are settled.
This avoids accelerated simulation and CPU churn during acknowledged draining.

The separate two-account SQLite fixture verifies tokened autosave isolation,
a failed save retaining one lease while another account completes, cross-account
refusal and duplicate completion, and save/cancel completion after the operation
history admission ceiling. All requests/password payloads are discarded after
completion. Unknown cancellation tombstones can exceed the policy ceiling;
no arbitrary expiry or claim of transport quiescence is introduced.

## Regression and acceptance results

| Check | Actual result |
| --- | --- |
| Frozen installs and all three exact pins/clean upstream source | PASS |
| Upstream Engine typecheck/lint | PASS; 13 existing warnings, zero errors |
| Staged Engine typecheck/lint | PASS; 15 warnings, zero errors |
| Parent guard/provisioning/tutorial/overlay tests | PASS; 19 tests, zero failures/skips |
| Recognized released PR5 v1 and reviewed PR5 overlay upgrades | PASS; exact historical hashes, rollback/reinstall preserved |
| Complete unmodified rs2b0t typecheck/lint/unit suite | PASS; 12,450 pass, 355 upstream skips, zero failures; 100.99s unit run |
| PR5 token, cancellation and real SQLite fault boundaries | PASS; 20 named checks |
| Two-account autosave/durable-save/token isolation | PASS; four grouped assertions, zero remaining leases |
| Native multi-player scheduler/pressure/rotation/fairness/map fixture | PASS; includes a separate synthetic 1000-controller fairness test |
| Five native regional players with legal ordinary movement | PASS; 160 simulation ticks; original files byte-identical |
| Real World/login-service WS withholding and disconnect/reconnect | PASS; three original transport scenarios, same authoritative service |
| Authenticated stopped-world install/rollback fault recovery | PASS; 12 checks, complete backup retained |
| Separate fresh bootstrap startup/TCP/assets/SIGTERM smoke | PASS; exit 0 |
| 100 native bots plus acknowledged complete drain | PASS; 90.07s at 100, all moving, zero unresolved |
| Two ordinary human observers with five active bots | PASS; mutual visibility, native appearance, walking, ordinary staff level zero |
| 50-to-20 target reduction | PASS; only the required population removed, acknowledged saves |
| Human native countdown and planned shutdown | PASS; rendered 0:05 native timer observed, no new admissions, all ownership cleared |
| Saved-position restart | PASS; 20 saves inspected, five identities reloaded at their exact persisted locations |
| Original `/rs2.cgi`, rs2b0t/incorrect password, actual MultiBox | PASS independently with five bots; MultiBox logout/reconnect isolation preserved |

| Original provisioning/native SQLite/crash-recovery integration | PASS; 16 tests, zero failures/skips, 99.463s |
| Complete original production tutorial-skip acceptance | PASS; all seven phases, 268.183s |
| Full unmodified original autonomous-pilot harness | **FAIL overall**, 403.557s: first five phases passed; combined client phase timed out in MultiBox |
| Original pilot rollback/reinstall phase, run separately after that timeout | PASS; all protected DB/save/registry/credential/RSA bytes identical |

The original pilot's successful phases cover default-off, two human observers,
native name/appearance/walking, >105 socketless ticks, exclusivity, forced
save-publication failure retaining ownership, native save retry, active/pending-save
shutdown, progression/position restart, missing/disabled/banned/privileged accounts,
missing/corrupt saves and account identity protection. The original native and bot-client
checks also passed in its combined client phase before MultiBox timed out.

That final legacy timeout had one frame still **Connecting to server**, scene 0,
while the other remained authenticated in scene 2; no critical browser JS errors
were captured. Unlike the two earlier failures with an explicit rate-limit message,
this diagnostic does not conclusively identify the cause. The full original
harness is therefore not reported as passing. Its final rollback phase was
executed separately on the same disposable world, using the unchanged phase body.
Fresh-process MultiBox with five bots passed; the combined-run failure remains a
reported test limitation rather than a changed or suppressed assertion.

## Reproduction and private evidence

```sh
source /workspace/.hallumina-env/env.sh # prepared Cloud only; ordinary hosts need Node/Bun on PATH
bash scripts/install.sh
node scripts/verify-upstreams.mjs
node --test scripts/guards.test.mjs scripts/playerbots.test.mjs scripts/tutorial-skip.test.mjs scripts/playerbot-runtime.test.mjs
(cd engine && node node_modules/typescript/bin/tsc --noEmit && npm run lint)
(cd rs2b0t && bun run typecheck && bun run lint && bun test)
HALLUMINA_RUNTIME_DIR=/tmp/NEW-pr6-population node scripts/playerbot-population-acceptance.mjs
HALLUMINA_RUNTIME_DIR=/tmp/NEW-pr6-review node scripts/playerbot-review-acceptance.mjs
HALLUMINA_RUNTIME_DIR=/tmp/NEW-pr6-pilot node scripts/autonomous-playerbot-acceptance.mjs
```

The population/native fixtures require the `fresh-playerbot-acceptance` marker and
at least five already provisioned disposable identities. Run them in the staged
Engine directory with `--import tsx` and the appropriate opt-in. They never attach
to a running production world. Keep their SQLite/native-save fault processes
separate from an active runtime.

Private account-bearing logs, screenshots, credentials, sample details and native
state stay outside the repository. Aggregate results above are suitable for Git.
Artifact directories are ephemeral reproduction evidence, not runtime dependencies.

Private milestone data is at `/tmp/hallumina-pr6-verified-evidence` (1–50 and
failed strict-density 100) and `/tmp/hallumina-pr6-verified-100-evidence` (completed
100, human observers, reduction, scheduled shutdown and restart). The latter
continuation used the same disposable identities after a clean stop and an
explicit stopped configuration change; no account/save reset was used. Its
temporary continuation runner is outside Git. The committed harness reproduces
all stages from a NEW runtime and records density 15 explicitly.

Native and rs2b0t regression logs are also in
`/tmp/hallumina-pr6-verified-browser-evidence`; fresh-process MultiBox evidence is
in `/tmp/hallumina-pr6-verified-multibox-evidence`. Focused fixture/transport/overlay
logs use `/tmp/hallumina-pr6-*.log` and the private regression runtime.

Failed probes are retained: the first benchmark setup lacked Bun on PATH; an
intermediate staged version correctly failed exact-source verification during
active implementation; a 12-second observation was too short to finish a longer
walk and was replaced by 35–90 second windows; the initial retry policy wrongly
blocked density refusals and was corrected before the reported revised campaign.
A strict-density target of 100 later reached 97 and timed out without any blocked
identity or storage/CPU pressure, as reported above.

Two combined client-regression attempts timed out in MultiBox. The diagnostic
frame explicitly reported **Login attempts exceeded**, with the other client
still in scene 2. The first temporary continuation also generated fresh tutorial
human accounts instead of reusing its seeded observers; switching observers alone
did not cure the timeout. Accumulated native login attempts were the initial
diagnosis; the controlled final-review comparison below narrows that attribution
and distinguishes rate rejection from subsequent scene readiness. Original tests
and native rate limits were preserved. MultiBox
passed in a fresh world process with five bots active; the new population harness
now restarts cleanly between original client regression modes.

A second disposable account initialization was also deferred while another test
world occupied the shared default ports; it was retried serially. No guard was
bypassed or live persistence modified.

The first smoke invocation correctly refused authenticated gameplay configuration
because that smoke requires support services disabled. It was rerun successfully
on a separate newly prepared bootstrap runtime, with a migrated empty native DB
and login service disabled; no smoke guard was weakened.

Limits: these are short controlled observations, not a long soak. The native
15-minute autosave interval was not soaked; targeted tokened autosave behavior was
verified. No 250/1000 native capacity, production Ubuntu deployment, independent
login-service restart, power-loss overlay atomicity or crash-journal recovery is
claimed. Regional fixture transport is synthetic; ordinary native inter-city
travel and authenticated distant-region populations remain follow-up acceptance
work. PR7 should introduce activity controllers, native travel/region eligibility,
longer persistence soaks and subsequent measured scaling, without resetting
identity or progression.

## Final review corrections and fresh evidence — 2026-11-29

The production change is limited to `PlayerbotRuntime.ts`. Scheduler prechecks,
native authenticated-load validation and final native admission now use one
density/region-capacity gate. Density counts active plus authenticated pending
native entities, deduplicates by entity, excludes the incoming player and retains
the existing plane/radius/default-limit rules. Final refusal uses the existing
tokened abort; a reservation is not discarded before its cancellation is
acknowledged. Named deactivation lowers the target only for a still-desired
reservation. Duplicate requests during removal, failed save or delayed release
return current state; a released UUID still errors with `identity_not_active`.

### Deterministic admission and named-deactivation regression

`scripts/fixtures/playerbot-admission-review.mjs` uses ten newly provisioned
disposable identities, real native World/Player/map processing, real SQLite
ownership and the actual native cancellation/save handler. Acquisition is
synthetic and explicitly distinguished from the authenticated population run.
Five grouped checks passed:

- Two authentication completions before `playerLoop` allocation: a limit of one
  queues the first and refuses the second; the refused lease remains held until
  its exact native cancellation completes, then clears.
- A pending unmanaged native human fills the radius; both bots refuse and cancel
  without removing that human.
- A human present in both collections counts once; the incoming bot does not
  count itself. Different planes and a tile outside radius four remain eligible.
- A human arriving after authentication makes final `admit()` refuse safely;
  changed region capacity is also rechecked there.
- Ten co-located bots fit the unchanged default of ten. The first named removal
  lowers target ten to nine; duplicates before removal, during an actual failed
  native save, and after durable release while the World acknowledgement is held
  leave it at nine. The selected bot completes logout, all nine peers remain
  desired/active, and an offline UUID retains its error.

Final state: zero owned accounts, zero service leases, zero pending operations;
19 real native save/cancel operations completed, including five cancellations.
Private evidence: `/tmp/hallumina-pr6-review-focused.log`; the final fresh fixture
run is recorded at `/tmp/hallumina-pr6-review-focused-final-fresh.log` in a separate
newly provisioned runtime.

### Controlled original PR5 harness comparison

The complete original `autonomous-playerbot-acceptance.mjs` and nested
`browser-acceptance.mjs` are byte-identical to merged PR5 `4826e1d`, with SHA-256
`5ca112c95c2f44a4533baa15a6a9b9ab525a978a8c95d458980a04ebc325fe69` and
`8ddc3d205068da6ea95c14dd51392ee4db982a2857c638d79878651290f5c578` respectively.
No timeout, assertion, native authentication limit or client pin was changed.
Each run uses a new authenticated runtime, its own RSA/account/save data, the
same physical installed dependencies/toolchain, default ports and resource quota,
population mode off, and no other live test world. The baseline source checkout
is exactly merged PR5; all native pins are identical and clean.

The optional, marker-gated `playerbot-login-observer.mjs` preload was identical
for both branches. It observes native WebSocket reply bytes, login-service reply
codes and worker replies, hashes usernames/request IDs, and forwards original
calls unchanged. It does not log passwords, saves, keys or raw session tokens.
World/login-service logs, timings, browser snapshots/errors and failure frames
are retained privately with each run.

| Run | Full original harness | Duration | Combined client phase |
| --- | --- | ---: | --- |
| Corrected PR6, first clean run | FAIL | 378.759s | First five phases pass; MultiBox scene-ready wait exceeds original 30s |
| Merged PR5, equivalent fresh baseline | PASS, all seven phases | 405.010s | 98.789s; native, rs2b0t, negative password and actual MultiBox/logout/reconnect pass |
| Corrected PR6, second fresh run | PASS, all seven phases | 417.404s | 99.801s; the complete original combined client and final rollback/reinstall phases pass |

In the PR6 failure, native/rs2b0t login and negative-password checks passed.
One MultiBox client received service/worker code 0 and native
code 2 at 18:21:12 UTC. The other connection received handshake 0 then native
code 16 at 18:21:13.887, before any backend authentication request. Its retry
received service/worker 0 and native 2 at 18:21:34.729, but the captured frame
remained `ingame=true`, scene 1, tile 0/0 at the original deadline. Its peer was
scene 2 at 3222/3222. There were no browser JavaScript errors or required-asset
failures; the sole HTTP 404 was the existing optional telemetry route.

The baseline also received handshake 0 then code 16 (18:31:15.486 UTC), retried
about 20s later, authenticated successfully and completed the original scene,
independent logout/reconnect and rollback assertions. The native source emits
code 16 after handshake 0 at the **device** attempt gate: five attempts, with a
15s TTL refreshed on each attempt. The separate address gate is 30/60s and occurs
before handshake 0. Pinned rs2b0t sends device UID `1337` for every client, so
combined client modes share that native counter. The rate rejection is therefore
demonstrated on both branches. The subsequent scene-1 stall in the failed run
is observed, but its internal client cause is not proven by the response trace.

The second corrected PR6 execution likewise received native code 16 at
18:41:02.580 UTC, retried successfully at 18:41:23.608, and passed the unchanged
MultiBox scene, distinct-slot, independent logout/reconnect and normal logout
assertions. All seven original phases then completed, including protected-byte
rollback/reinstall. This meets **Outcome A**: a complete clean execution passes.
The retained failure is intermittent, with shared native device throttling
consuming much of the original scene deadline. No reproducible PR6-only failure
was established; the internal reason for the one late-authenticated scene stall
remains unproven. This is not a claim that the original harness is free of flakes.

Reproduction (use a NEW external runtime for every run):

```sh
HALLUMINA_PLAYERBOT_POPULATION=0 \
HALLUMINA_RUNTIME_DIR=/tmp/NEW-pr6-original \
HALLUMINA_ACCEPTANCE_LOGIN_TRACE=1 \
NODE_OPTIONS="--import /absolute/checkout/scripts/fixtures/playerbot-login-observer.mjs" \
node scripts/autonomous-playerbot-acceptance.mjs
```

Private comparison evidence: `/tmp/hallumina-pr6-review-legacy-evidence` and
`/tmp/hallumina-pr5-review-baseline-evidence`, plus the passing repeat at
`/tmp/hallumina-pr6-review-legacy-repeat-evidence`; each has its exact phase timings,
combined browser output and server logs. The original failed runtime also has
`acceptance-multibox-failure.json`. These account-bearing artifacts remain
outside Git.

### Existing regression fixtures repeated on the corrected source

All ran in the stopped, newly prepared authenticated review runtime, separately
from its live world. Its staged source includes the final corrections.

| Check | Fresh result |
| --- | --- |
| New deterministic admission/deactivation fixture | PASS; five grouped checks, ten actual native slots, zero remaining ownership/leases |
| Original population fixture | PASS; 13 grouped checks covering independent tokens/slots, duplicate activation, movement/route budget, controller faults, reduction, stagger/concurrency, human reserve, retry, pressure, rotation, 1000 synthetic-controller fairness and collision-map validation |
| Original regional movement fixture | PASS; five native players, 160 simulation ticks, 62/54/65/47/56 distinct tiles, source saves byte-identical |
| Original two-account native SQLite fixture | PASS; four grouped isolation/autosave/failed-save/history-ceiling checks, zero leases |
| Original PR5 cancellation/ownership/save-boundary fixture | PASS; all 20 checks |
| Parent guard/provisioning/tutorial/overlay unit tests | PASS; 19 tests, zero failures/skips |
| Exact upstream pins and clean native source | PASS; all three original gitlinks/origins/branch ancestry preserved |
| Upstream Engine typecheck/lint | PASS; zero errors, 13 existing lint warnings |
| Corrected staged Engine typecheck/lint | PASS; zero errors, 15 lint warnings |
| Authenticated stopped-world overlay fault recovery | PASS; 12 checks, full backup retained, protected data unchanged |
| Separate NEW bootstrap build/startup/TCP/assets/SIGTERM smoke | PASS; migrated empty native DB, support services disabled, exit 0 |
| Original real World/login-service WebSocket fault scenarios | PASS; all three withholding, obsolete-reply and same-service disconnect/reconnect cases |
| Full unmodified pinned rs2b0t typecheck/lint/unit suite | PASS; 12,450 tests, 355 upstream skips, zero failures, 76.41s unit run |

These fixture acquisitions use captured/synthetic transport as documented in
their headers. They complement the actual authenticated browser/population
scenarios, rather than substituting for native authentication evidence.

A final fixture rerun on identities already moved by the transport test failed
its hard-coded outside-radius probe. That test assumption was corrected to
derive offsets from the incoming saved position; failure cleanup now also drains
its native reservations. The final run uses ten newly provisioned identities as
documented, without resetting any saved location. The abandoned probe's ownership
row was reclaimed through normal whole-world native startup followed by graceful
stop; all native save hashes remained unchanged. Its failure log is retained at
`/tmp/hallumina-pr6-review-focused-final.log` and recovery at
`/tmp/hallumina-pr6-review-focused-cleanup.log`.

### Fresh authenticated population after the corrections

`scripts/playerbot-review-population-acceptance.mjs` passed all four phases in
**195.701s** using a new runtime and 25 newly generated identities. It uses real
native bcrypt/WebSocket authentication, native account/session ownership, Player
slots, ordinary collision/pathfinding and two unmanaged browser human clients.
Default-off and opt-in target-zero startup both passed. The test explicitly uses
batches of two every second, concurrency two, no intra-batch staggering and a
one-second retry cooldown; density remains **10**, radius **4**, human reserve
**50** and route budget **4/tick**. Staggering itself is covered by the unchanged
existing fixture. No character position is reset or teleported.

| Observation | Actual fresh result |
| --- | --- |
| Eligible / requested / actual peak | 25 / 25 / 25, with two humans continuously connected |
| Time to all 25 native entries | 28.217s |
| Concurrent authentication / authenticated pending peak | 2 / 2 |
| Density deferrals / failed authentication | 12 / 0; refusals complete native token cancellation before retry |
| Hold / moving characters | 31.787s / all 25; 76 completed walks through admission and hold |
| Native ownership and slots | 27 owned accounts while connected; 25 unique bot names and native slots |
| Human checks | Human/human and human/bot visibility, native walking |
| Named removal under actual save failure | 25→24 once; six duplicates leave target 24 and the other 24 active; one induced save failure retains ownership until retry succeeds |
| Reduction and final drain | 24→10→0, all 25 native logouts acknowledged, zero unresolved sessions or native save queue |
| Final stopped audit | PASS; all 25 native saves checked, zero account ownership remaining after both humans log out |

The save fault creates a directory at the selected disposable session's native
pending-save filename, then removes only that test directory after observing the
failure. The real native retry and acknowledgement complete afterward. The
focused fixture separately holds a successful acknowledgement after durable
release, so both failed and delayed acknowledgements have explicit coverage.

Private evidence is at `/tmp/hallumina-pr6-review-population-evidence`, including
configuration, bounded status samples, the human-observer screenshot, full native
logs, final audit and phase results. The 100-bot benchmark was **not repeated**;
the fresh 25-bot result exercises the corrected concurrent admission path but
does not establish updated 100-bot performance or long-soak reliability.

```sh
HALLUMINA_RUNTIME_DIR=/tmp/NEW-pr6-review-population \
node scripts/playerbot-review-population-acceptance.mjs
```

For the focused regression, prepare/build a separate NEW runtime, initialize
native accounts, provision ten disposable identities and create the same
`fresh-playerbot-acceptance` marker used by the existing fixtures. While stopped:

```sh
cd "$HALLUMINA_RUNTIME_DIR/engine"
HALLUMINA_PLAYERBOT_POPULATION=1 node --import tsx \
  /absolute/checkout/scripts/fixtures/playerbot-admission-review.mjs
```
