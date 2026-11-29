# PR6 validation — 2026-11-29

All checks use fresh, isolated external runtimes. No Ubuntu production world,
human save or credential was accessed. Base is merged PR5 `4826e1d`; all three
upstream revisions, lockfiles and source checkouts remain unchanged. See the
[source-backed design](playerbot-population-design.md) and
[operation/deployment guide](playerbot-population.md).

Environment: Node 24.22.3, npm 11.19.1, Bun 1.4.5, pinned TypeScript 5.8.3/5.9.3,
Linux x86_64, native 600ms ticks, 8GiB cgroup memory limit, two CPU cores of quota
(`cpu.max=200000 100000`), no swap. Native startup loads 12,385 scripts and 8,141
static NPCs. Measurements include that native world and its worker threads.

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
did not cure the timeout. The actual cause was accumulated native device/address
login attempts. Original tests and native rate limits were preserved. MultiBox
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
