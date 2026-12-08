# PR #15 final review: latency, combat food and events

The final review starts at `df0bb6c57fdaa6e422ce2a3d3ed92e614e64999b`.
The gameplay correction is `5677d00`: use exact native **carried** prepared-food
healing in both planning and execution. No combat risk limit, native tick,
route/discovery budget, upstream pin or production persistence changes.

Both revisions reproduced severe tick tails in isolated full observations.
The traces demonstrate scheduler/CPU-availability interference; 100-character
deadline capacity remains uncertified. Native progression, all-save audits and
the final-source restart completed without controller or save errors.

## Confirmed food inconsistency

The reviewed planner passed `3 * (carried food + banked food)` to suitability;
execution passed healing from carried supported items and their native
`consume_table` rows. A captured-native fixture reproduces the mismatch with
Attack/Strength/Defence/Hitpoints of 30 and the balanced preference: a guard is
eligible with the old bank allowance but unsafe with zero carried healing.
The fixture is initial in-memory setup, not authenticated progression.

`CombatSupplies.foodHealing` now supplies the same authoritative calculation to
`PlanObservation` and `CombatTargets.carriedHealing`, which `Combat` uses both
for diagnostics and immediately before attack. Native shrimp heals three and
bread four. Banked items contribute zero immediate healing. They can satisfy a
separate `native_food_withdrawal` prerequisite only for an otherwise suitable
site; a banked-only character is never marked carried-ready. Native state is
rechecked after withdrawal. This conservatively rejects a site that would only
be safe with food still in the bank. It does not loosen any risk threshold.

The new fixture covers eight stat levels, all three risk preferences and five
supply combinations (120 cases): shrimp, bread, mixed food, banked-only and raw
fish. It verifies carried/planner/executor agreement, nine bank-dependency
cases, native bread withdrawal, and actual native eating (bread four; shrimp
three). The first test expectation incorrectly assumed bread healed five;
native metadata returned four, and the fixture expectation was corrected.
[Food evidence](evidence/regional-activities/native-food-final.json).

## Measurement design

PR #14 (`0a83b2e`) and reviewed PR #15 use independent private copies of the
same stopped disposable 100-character starting snapshot. Their exact native
save observations and world/population/activity/navigation/planning configuration
bytes match. Both have the same two-core cgroup quota (`200000 100000`) and
unchanged 600 ms native tick. Runs are sequential, with no builds or regression
suites alongside gameplay. Native random rolls remain unforced, and expanded
activity choices naturally produce different workloads. These are matched
configurations, not identical subsequent trajectories or an XP-rate experiment.

Opt-in `HALLUMINA_TEST_PROFILE=1` instruments only marked disposable runtime
copies. The normal launcher and production overlay retain their source checks;
profiling does not add a production control command. TypeScript AST insertion
wraps existing bodies in `try/finally` without replacing gameplay. Original and
instrumented SHA-256 hashes are retained in `bounded-profile-sources.json`.
The observer verifies source stability throughout each run. The full control
uses the same profiler version, exact initial 100 native saves, identical five
configuration files and identical pinned native pack as the corrected-source
run. Original support hashes verify PR #14 independently of the observer
checkout hash. V8 sampling windows were matched at approximately process
uptimes 489, 684 and 812 seconds, for 120, 90 and 245 seconds; the last also
matched the additional status-polling overhead. All 59 final
ordinary support hashes match the frozen gameplay source before instrumentation.
The instrumented staged Engine also passed typecheck.

Scopes include regional reviews and observations; bounded resource/NPC
neighborhood discovery and candidate selection; combat suitability; navigation
graph queries; banking; plan/assignment persistence; native save serialization
and file writes in login workers; random-event processing; and native world
phases. Timings are **inclusive**: nested totals must not be added together.
Counts, lifetime total/max and 1,024-entry percentile windows are bounded.
The slowest 48 calls retain wall/process CPU time and overlapping observed GC.
GC has lifetime counters and a bounded recent-event window. Separate worker
files prevent worker output from overwriting the world profile. World execution
and cycle-start spacing are distinct measurements.

A read-only one-second observer samples cgroup throttling/pressure, host CPU
counters and the six busiest visible process names/CPU/RSS/scheduler counters.
The CPU-pressure file was unavailable; scheduler-wait and steal counters were
available. It never records process arguments or credentials. CPU time includes native
workers and GC; it is not per-call exclusive CPU. Namespace-visible processes
and host counters do not expose all hypervisor scheduling or storage behavior.
Memory and CPU peaks are sampled rather than continuous maxima. Profiling and
observers have their own overhead; results are not an uninstrumented benchmark.

## Full observations and final-source restart

These runs are later than the historical interrupted/restarted results. Gameplay
source is `5677d00` for the correction and restart, and unmodified merged PR #14
`0a83b2e` for the control. Later reporting/diagnostic-helper changes do not change
the 59 measured gameplay support files. Every observed source hash is retained.
All 100 remained active throughout each requested hold. The native tick stayed
600 ms; the active population, risk thresholds and route/discovery budgets were
unchanged. No builds or regression suites ran alongside these observations.

| Run | Hold after full admission | Full tick mean / P95 / P99 / max (ms) | Overruns | Exact audited saves | Native XP |
| --- | ---: | --- | ---: | ---: | ---: |
| Corrected PR #15 | 1,800.462 s | 50.82 / 95 / 478 / 2,193 | 22 | 100 | 86,783.3 |
| Matched PR #14 control | 1,800.377 s | 38.61 / 66 / 128 / 4,144 | 3 | 100 | 85,955.2 |
| Same PR #15 saves after restart | 60.537 s | 76.15 / 123 / 956 / 3,256 | 4 | 100 | 5,162.4 |

Full tick distributions reconstruct every overlapping native observation window,
including admission and the active hold but excluding drain. They are not the
last rolling 512-tick percentile. Hold-only distributions were respectively
50.76/95/490/2,193 ms (2,999 ticks), 38.18/65/124/4,144 ms (2,999 ticks), and
112.60/371/1,041/3,256 ms (100 ticks). XP compares exact before-start and
acknowledged after-drain saves, including admission and pending native completion
during drain. `PASS` records completed observation/persistence; it does not
certify latency or survival.

| Measurement | PR #14 control | PR #15 correction | PR #15 restart |
| --- | ---: | ---: | ---: |
| Cgroup throttled periods | 162 | 241 | 81 |
| Throttled counter advance | 13.542 s | 18.384 s | 6.310 s |
| Host steal interval P95 / max | 4.93% / 66.83% | 10.63% / 65.16% | 31.23% / 69.66% |
| Sampled world CPU peak (100%=one core) | 129.83% | 106.62% | 31.77% |
| Sampled world RSS peak | 1,084.05 MiB | 1,085.88 MiB | 974.26 MiB |
| Runtime controller total / individual max | 29.268 s / 423.09 ms | 37.595 s / 579.06 ms | 5.395 s / 1,095.66 ms |
| Main-thread GC total / longest observed pause | 5.016 s / 520.57 ms | 6.128 s / 311.38 ms | 1.629 s / 355.93 ms |
| Native logout/save acknowledgement mean / max | 508.94 / 522 ms | 508.10 / 519 ms | 723.64 / 1,978 ms |

Cgroup deltas cover the whole observer lifetime, including drain/audit/shutdown;
they include companion observers and native workers. GC/component probes have
the same broader lifetime scope. CPU/RSS peaks are sampled process measurements.
Visible background activity included native Node workers, esbuild helpers,
observers and system services; no competing build/test job was present. Reported
steal time exposes unavailable VM CPU time beyond those visible process lists.
The counters overlap and cannot be summed as exclusive causes.

The PR #14 control also hit a 4.144-second tick late in its hold, outside V8
sampling windows, with a coincident host-steal/throttling burst. PR #15 had
overruns before its first V8 capture as well. These stalls are not exclusive to
the new planner or caused solely by the bounded V8 captures. The native activity
mix and host interference differ even with identical starting characters and
configuration. **No XP, throughput or performance improvement is claimed.**

![Bounded cycle probes and VM counters](evidence/regional-activities/review-performance-timeline.png)

[PR #15 evidence](evidence/regional-activities/review-final100.json) ·
[PR #14 control](evidence/regional-activities/review-pr14-control100.json) ·
[Restart](evidence/regional-activities/review-final100-restart.json) ·
[Component/host counters](evidence/regional-activities/review-profiling.json).

## Native progression and retained negatives

PR #15 produced native receipts at 17 sites across seven regions; the control
produced receipts at nine sites across six regions. These are observed productive
sites, not merely enabled registry entries. The corrected run banked through 138
native cycles and recorded 78 melee guard, 100 goblin and 192 chicken kills;
207 copper, 214 tin, 371 iron, 34 silver, six gold, 26 coal and six mithril ores;
750 shrimp, 248 anchovies and two legitimate gems. Four mithril ores and both
gems were banked natively. No rods, bait or other supplies were added to these
populations, so fly/bait methods retain their separate native fixture proof.

Forty plans completed and ten site changes were confirmed by later native
progress. Two prepared foods were consumed and five combat retreats recorded.
At the final snapshot, 76 characters had recent native progress, 14 had sustained
inactivity, seven plans were blocked and zero assignments were productivity
stalled. These categories overlap; all 100 remained active.

The corrected run had **two native event deaths and respawns**, one Swarm-related
and one during a repeated Dwarf interaction. Four characters retained manual or
reasoned event states, including those deaths. The control had one native event
death. The short restart had no death. Item losses, interventions, route failures
and missing tools were retained. No event/death state was force-cleared to
improve counts. These newer negatives join the two historical Swarm deaths;
they do not replace them. [Negative events](evidence/regional-activities/review-negative-events.json).

## Persistent-state proof

All 100 restart-before native observations exactly match the preceding
acknowledged after-saves, including their full save SHA-256 values. All 100
activity/training preferences survived. Ninety-five goals and their session
durations were unchanged. Of the other five, three sessions were already expired
in saved native play time, one miner had reached its native level-10 goal after
the minimum commitment, and another miner no longer owned a pickaxe in inventory,
equipment or bank after native death. The latter safely selected another supported
activity with a real supply dependency rather than receiving replacement gear.

Unchanged-goal elapsed deltas were 0–59,400 ms, bounded by the 106 observed native
admission ticks (63,600 ms), despite the intervening full control run offline.
Offline wall time was excluded. All transitions are explained by native state.
Every drain acknowledged all 100 logouts and released all ownership, with zero
controller errors, failed saves or unresolved sessions. Independent account and
private-intent audits passed for all 100 after each full run and restart.
[Restart comparison](evidence/regional-activities/review-restart-comparison.json) ·
[Independent audits](evidence/regional-activities/review-native-audits.json).

## Short preliminary isolated observations

| Source | Full-population hold | Tick mean / P95 / P99 / max (ms), including admission | Overruns | Audited saves |
| --- | ---: | --- | ---: | ---: |
| PR #14 | 180.823 s | 36.52 / 59 / 142 / 321 | 0 | 100 |
| Reviewed PR #15 | 180.635 s | 34.75 / 56 / 76 / 149 | 0 | 100 |

The first profiler prototype used a shared worker output filename; its detailed
component file is not used for attribution. Its independent native tick/save
measurements above remain valid. Worker output is separated for subsequent
profiling. An initial disposable clone lacked its dependency symlink and failed
before server startup; that is not gameplay or performance evidence.

The historical 22-overrun / 4,697 ms observation and six-overrun / 4,808 ms smoke
remain in the original validation report. They lack the component/GC/scheduler
instrumentation needed to assign their worst stalls to a subsystem. Short clean
runs neither prove the original cause nor establish a general capacity limit.
No performance-improvement claim follows from the table.

## Separated diagnostic scopes

Entries below are **count / inclusive total ms / maximum ms**, over the full
world-process lifetime including admission, drain and shutdown. Nested work
appears in its caller: do not add rows. Review-gate counts include cheap early
returns, rather than that many full decisions. These diagnostic upper bounds
are distinct from the exact active-observation tick distributions above.
Synchronous file writes mix native saves and private intent files; no separate
async-write sample was observed, so that is not a zero-latency claim. Native
acknowledgements above measure actual save completion.

| Scope | PR #14 | PR #15 |
| --- | ---: | ---: |
| Regional review gate | 299,016 / 8,306.47 / 418.63 | 300,240 / 9,423.61 / 544.04 |
| Character facts | 10,968 / 1,555.17 / 413.58 | 7,412 / 2,420.45 / 158.07 |
| Site observation | 319 / 2,163.37 / 99.61 | 301 / 1,893.55 / 366.30 |
| Loc neighborhood discovery | 2,599 / 114.66 / 3.86 | 1,789 / 87.64 / 4.51 |
| Fishing candidates | 200 / 5.05 / 0.53 | 150 / 16.60 / 3.20 |
| Mining candidates | 1,286 / 238.74 / 18.80 | 914 / 213.86 / 14.27 |
| Combat NPC candidates | 1,682 / 27.17 / 2.96 | 1,198 / 242.45 / 184.61 |
| Combat suitability | not present | 116,284 / 870.23 / 172.77 |
| Navigation graph queries | 2,015 / 2,610.87 / 56.66 | 3,070 / 2,721.58 / 111.22 |
| Banking controller | 10,478 / 376.98 / 42.81 | 6,164 / 251.59 / 7.41 |
| Plan persistence | 2,870 / 2,617.66 / 57.41 | 2,871 / 2,532.23 / 17.17 |
| Assignment persistence | 191 / 142.91 / 11.49 | 256 / 268.47 / 83.44 |
| Native save serialization | 600 / 52.71 / 3.08 | 600 / 49.76 / 2.20 |
| Synchronous file writes | 3,361 / 714.30 / 54.46 | 3,427 / 647.11 / 79.78 |
| Random-event controller | 305,849 / 5,196.85 / 122.82 | 305,750 / 8,080.67 / 323.74 |
| Native NPC processing | 3,130 / 53,083.37 / 2,492.51 | 3,129 / 66,971.37 / 1,789.10 |
| Native player processing | 3,130 / 4,934.35 / 25.06 | 3,129 / 7,622.24 / 265.56 |
| Native info/update processing | 3,130 / 13,505.52 / 168.96 | 3,129 / 19,131.29 / 540.50 |
| Native world queues/hunts | 3,130 / 8,120.59 / 178.05 | 3,129 / 11,478.05 / 349.34 |
| Native logout processing | 3,130 / 248.82 / 21.78 | 3,129 / 260.96 / 17.67 |

Discovery and suitability remained bounded. Graph-query totals were about
2.6–2.7 seconds over each complete run, while native NPC processing accumulated
53–67 seconds. Large individual wall times occurred in several unrelated scopes
during scheduler interference. These observations identify where time appeared;
they do not justify changing native NPC behavior, weakening eligibility, or
caching away live safety revalidation to claim a latency fix.

## Historical Swarm deaths

The retained long-run records identify two miners, both interrupted during a
bank journey. Anonymous character 56 was returning to Al Kharid mine: detection
tick 1,062, refuge failure 1,076, native death 1,413. Character 65 was travelling
to bank from Varrock west mine: detection 2,071, refuge failure 2,085, native
death 2,338. Each carried ten shrimp at detection; native death receipts retain
the actual item losses and respawn. None of those records was removed/reset.

`RandomEvents`, `RandomEventRecovery`/`EventEscape` and `Travel` are byte-identical
to merged PR #14. The existing escape tries a bounded radial candidate list,
requires native reachable endpoints and validates every traversed tile. After
four failures or timeout it preserves manual intervention. Regional Mining
supplies PR #12 graph/hazard/membership movement permission; it does not bypass
native collision or authorize an escape teleport. Expanded training exposes
more geography to that existing bounded escape policy.

Later periodic snapshots locate the stationary failed escapes at 3272,3320
(character 56) and 3170,3387 (character 65). Both are inside the older surface
coverage. Across each 129-by-129 tile neighborhood, the old and new graph
membership/hazard permissions agree for the recorded combat level.
[Local policy comparison](evidence/regional-activities/review-swarm-context.json).
The logs still lack the exact encounter/NPC position, dynamic collision
snapshot, attempted candidates or rejection reasons. They cannot establish the
specific obstruction or prove that a previously safe escape route regressed.
No directly related route regression has been demonstrated, so PR #15 does not
change event/death recovery. The dedicated recovery PR should retain bounded
candidate/route rejection telemetry, verify regional detours/refuges, and assess
continued survival assistance during an intervention without clearing its block.

Separate captured-native regressions verify ordinary Swarm escape/food handling
and a real native Swarm death with protected inactivity, unchanged goal and exact
save round trip. Their explicit initial prerequisites differ from the historical
events; they are **not replays**. Earlier harness attempts lacked a legacy
`skiller` registry entry; the wrapper now selects a ready disposable identity and
sets initial in-memory context before admission. A death fixture with only three
items lost none under native retention, so a fourth initial item was supplied to
exercise the unchanged loss assertion. No registered save was modified.
[Swarm fixture](evidence/regional-activities/native-swarm-v2.json) ·
[Death/intervention fixture](evidence/regional-activities/native-event-death-v3.json).

## Verification before final observation

Stock and staged Engine typechecks, rs2b0t typecheck, native Engine/Content build,
startup/handshake/graceful-shutdown smoke, 36 planner/navigation/runtime/overlay
models, all seven native Woodcutting sites, native banked axe dependency,
16 blocked-restart cases, 16 planner scenarios, all eleven added sites and their
bank/return loops, bait withdrawal/exhaustion/resupply, low-level goblins and
medium-level guards passed. The full unchanged upstream suite passed 12,450
tests with 355 skips and zero failures (84.95 s). No assertion was removed.
A model invocation initially omitted the required TS loader; the corrected
loader invocation passed. These checks finished before the final population
observation started.

## Reproduction

Follow [regional validation](regional-activities-validation.md#reproduce) to
prepare/provision a NEW private disposable 100-character world. Preserve an
immutable stopped snapshot before either source executes; make separate private
copies for the two sources and run only one server at a time. Stage each exact
parent support revision and retain the unchanged pinned native build and Engine
integration. Do not copy or reset production data. Then run, from the checkout:

```sh
mkdir -m 700 /absolute/new/evidence
python3 scripts/fixtures/regional-host-profile.py /absolute/new/evidence
# In another shell; only declared observation/profiling companions run:
HALLUMINA_RUNTIME_DIR=/absolute/disposable-copy \
HALLUMINA_TEST_PROFILE=1 HALLUMINA_TEST_COUNT=100 \
HALLUMINA_TEST_SECONDS=1800 HALLUMINA_TEST_CONTROL_TIMEOUT_MS=20000 \
HALLUMINA_EVIDENCE_DIR=/absolute/new/evidence \
node scripts/regional-population-campaign.mjs
# Stop only the sampler by creating /absolute/new/evidence/stop-monitor.
# Restart the observer from the SAME acknowledged world saves with a NEW
# evidence directory and a short hold; never reprovision between these runs.
```

The 20-second observer response deadline is inherited from the earlier explicit
observer configuration, not a new latency correction. Native 600 ms execution
and route/discovery budgets remain unchanged; all actual overruns are reported.

## Captured scheduling interference

The later final-source run reproduced a 2,193.16 ms cycle at tick 1,711. A
bounded V8 capture includes that burst. In an approximately overlapping
2.12-second host-sampling interval, the world main thread's scheduler counters
advanced by about 0.812 seconds running and **1.262 seconds runnable but waiting**.
The three exposed virtual CPUs reported 419 steal ticks out of 643 aggregate
CPU ticks (`SC_CLK_TCK=100`), approximately **65.2% reported steal time**. The
cgroup throttling counter advanced by 1.581 seconds and 12 throttled periods.
Those counters overlap and must not be added to apportion the tick.

The same V8 capture has an 801.5 ms sampling gap ending in ordinary movement
validation and another large gap at a native variable-name lookup. Large
sample weights at those frames do not prove the functions used that much CPU;
the observations are missing during the gaps. No overlapping main-thread GC
entry was recorded for the 2.19-second cycle. GC did contribute to other ticks,
including a 311 ms observed pause. Native processing and controller/planner
scopes both acquired large wall times during the broader slow periods.
[Bounded V8 summaries](evidence/regional-activities/review-cpu-sampling.json)
retain sample counts and gaps without treating their weights as CPU attribution.

This demonstrates material scheduling/CPU-availability interference in this
VM allocation, independently of builds or regression suites. It does not prove
the exact cause of the earlier historical 4.7/4.8-second maxima, or that every
current overrun is solely environmental. No verified Hallumina algorithmic
bottleneck explains the captured missing execution time, so no speculative
controller/routing change is presented as a performance fix. This environment
has not certified 100-character deadline capacity. Repeat the frozen workload
on a host with dependable CPU availability before making that claim.

For bounded V8 sampling, the optional helper validates a marked runtime, the
world PID/cwd and process identity, then uses loopback inspector profiling only:

```sh
node scripts/fixtures/regional-cpu-profile.mjs \
  /absolute/disposable-copy /absolute/evidence cpu-window 120 489
```

The capture is limited to 300 seconds; the optional uptime argument schedules
its start. Raw traces and account-bearing logs stay private; public evidence
retains anonymous counters, source hashes, negative outcomes and the critical
scheduler interval. Profiling and native audits do not issue game-state setters.
The final source's original and instrumented hashes are independently checked.
All PR #13 planning-disabled productivity/recovery/blocked/safety cases passed
again after the main observation had stopped. The initial intent-audit command
used the checkout loader context; the runtime-Engine invocation passed.
