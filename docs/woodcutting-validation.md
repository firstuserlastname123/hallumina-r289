# PR7 validation — 2026-11-29

Base is merged PR6 `c5a587d`. Exact upstream revisions and unmodified source
checkouts are retained. Every runtime was created in an external disposable
directory on the Cloud computer. No existing Ubuntu world was accessed or deployed.
Credentials, RSA keys, databases and raw saves remain private outside the checkout.

See the [source analysis](woodcutting-design.md), [operation/rollback guide](woodcutting.md)
and committed evidence linked below. Native gameplay, synthetic fault fixtures,
captured worker transport, browser observations and persistence are distinguished.

## Acceptance campaign

The authenticated driver creates 25 disposable identities through the existing
native provisioning flow. It adds no production provisioning behavior. All
characters retain the actual tutorial-completion inventory, including the bronze
axe and 17 unrelated occupied slots. No XP, logs or destination is injected into
the authenticated scenario. All travel occurs through native movement. All
measured worlds use the normal 600ms tick interval, ordinary rights and XP rate 1.

The **complete fresh authenticated harness passed** in **724.496s**, using
production source `b6052598087f7df6bd32b06cc2d80139f29a486f` and harness revision
`97b51e5`. Later delivery changes contain documentation/evidence only. All sixteen
staged support files and six engine overlay files match the reviewed production
source; the three upstream pins remain unchanged. See
[the anonymous authenticated record](evidence/woodcutting-authenticated.json).

- The ordinary level-3 character followed the complete revised surface corridor
  with native NPC AI enabled, retained HP10, collected **11 logs / 275 XP**, reached
  level 3 Woodcutting, deposited ten logs and returned to collect another. Actual
  animation 879 and native tree/bank script entrypoints were observed.
- The ordinary human observer earned **25 XP / one log** through the native tree
  interaction. A native browser login to the drained saved character displayed
  its real carried log and ten banked logs, then deposited that log to make eleven.
  Native logout acknowledgement released ownership before the browser login.
- Restart restored the exact saved location/XP at entry. Autonomous training
  resumed from **275 to 300 XP**, reached level 4, and left eleven banked logs plus
  one newly collected inventory log. Equipment, bank, unrelated inventory, other
  skill XP/levels and permanent variables were preserved. Only the native logout
  clock changed as specified by the pinned logout trigger.
- The same fresh campaign then held **25 authenticated playerbots: five
  woodcutters and twenty Wander**, with no human observer in that measurement.
  All five progressed: **9 / 2 / 1 / 1 / 1 logs**, totaling **14 new logs / 350 XP**.
  One native bank trip deposited ten logs; the twenty wanderers completed 240
  movements. Every character acknowledged logout, all ownership was released,
  native audit passed, and script errors, failed interactions, native threats,
  failed saves and unresolved sessions were zero.
- A separate read-only native inspection round-tripped all 25 final saves. Every
  character's inventory-plus-bank resource total equaled its native Woodcutting XP
  divided by 25. Unrelated inventory/equipment/bank items and other skill XP were
  unchanged; no resources were duplicated or injected.

The full-population observation covered **150.6s** after all 25 had authenticated.
Its 251 steady ticks had mean/p95/p99/max **29.02 / 55 / 112 / 195ms**, with zero
600ms overruns. Sampled world-process CPU mean/peak were **7.62 / 75.14%**, RSS
peak **942.27MiB**. CPU 100% means one core; worker threads are included. Another
disposable observer world overlapped part of this shared-host measurement.

An additional authenticated mixed continuation held the same **25/5/20** workload
for **189.6s**, earning **23 new logs / 575 XP**. It completed two bank trips and
deposited twenty logs, including ten carried into that run. Six tree locations
were used by multiple characters, across 21 requested real tree locations.
All 25 native saves independently conserved resources and unrelated items, and
all 25 logout acknowledgements completed with zero ownership left. Mean/p95/p99/
max steady ticks were **35.65 / 81 / 160 / 413ms**, CPU mean/peak **8.52 / 72.29%**,
RSS peak **962.48MiB**. See [the additional conservation record](evidence/woodcutting-mixed.json).
These results establish the measured five-woodcutter workload, not capacity for
100 simultaneous woodcutters.

Required browser screenshots are retained privately with the campaign evidence:
`observer-chopping.png`, `human-native-woodcutting.png`, `observer-returned.png`,
`native-inventory-logs.png` and `native-bank-logs.png`. A separate ordinary observer
capture confirmed animation 879 at actor `(3095,3274)` beside observer `(3094,3272)`
and was visually inspected in an open area. Its original rs2b0t script runner was
idle. No rendering replacement or character-state edit was used. The observer's
`randomevents=0` query disables only optional client helpers; native world random
events remained enabled throughout.

Recovered safety validation also passes independently. The captured-transport
circuit runs all 8,141 native NPCs with normal AI and world cleanup: eleven logs,
ten banked, return, level 3, HP10, no native error/threat (518 simulated ticks).
Thirteen equipment/resource fixture scenarios cover level-15 oak and a level-30 willow
profile with the native combat-level hunting exemption. Five focused combat,
retreat/refusal, missing-tool, inventory-change and relocation/save cases pass,
including reactivation, with no unresolved sessions. Combat variables and fault
positions in that focused fixture are explicitly synthetic setup; retreat uses
native collision movement. Original raw fixture saves remain unchanged.

The historical `6fc1ed1102169137365e649e69782e47869606bd`
**authenticated native autosave endurance** run lasted 918.763s,
crossed native tick 1500 and observed the published save at tick 1502 while the
character remained active and its authenticated ownership was held. It earned
30 native logs and **750 XP**, reached level 7, completed three native deposits,
and retained all 30 logs in the persistent bank. All 15 staged support modules from that
runtime were verified byte-for-byte against that commit on resumption. This
evidence predates the safety revision. Autosave and subsequent graceful
logout both contained 7500 XP tenths. Failed saves, unresolved sessions and native
script errors were all zero. See the [curated native counters](evidence/woodcutting-autosave.json).

Across all 1502 chronological ticks, mean/p95/p99/max were
**57.38 / 197 / 342 / 601ms**, including one tick overrun. Sampled world-process
CPU mean/peak were **6.25 / 137.07%**, RSS peak **914.83MiB**. CPU 100% means one
core; RSS includes native worker threads. This shared host also ran other
disposable validation processes/builds. These are observed workload measurements,
not an isolated capacity comparison. Chronological windows were merged without
dropping slow ticks; displayed status p95/p99 otherwise use a rolling 512-tick
window. No claim about 100 simultaneous woodcutters follows from this test.

The **safety revision** also passed a new full native autosave run on
`b6052598087f7df6bd32b06cc2d80139f29a486f`: 937.833s wall time, autosave observed
at tick 1503, **47 genuine logs / 1,175 XP**, level 10, four completed bank trips,
40 banked logs plus seven inventory logs, original axe and HP10. Native threats,
failed interactions, script errors, failed saves and unresolved sessions were all
zero. Ownership remained held at autosave and was released after acknowledged
logout; both native saves contained 11750 XP tenths. All sixteen support files
and the six engine overlay files were verified against the reviewed source.
See [the safety-run counters](evidence/woodcutting-safety-autosave.json).

Its 1503 chronological world ticks had mean/p95/p99/max
**86.92 / 219 / 342 / 1277ms**, with six overruns. Sampled process CPU mean/peak
were **7.70 / 85.08%**, peak RSS **944.62MiB**. This was another shared-host
campaign with overlapping disposable worlds and build/test work, not a capacity
benchmark or an isolated performance comparison. No crash journal or per-action
save was added; an unexpected crash can still lose unsaved native progress.

## Executed source, simulation and fault checks

| Check | Result and evidence category |
| --- | --- |
| Frozen Engine npm / rs2b0t Bun installs; exact pins and clean upstreams | PASS |
| Upstream Engine TypeScript and lint | PASS; 13 existing warnings, zero errors |
| Staged Engine TypeScript and lint | PASS; 15 existing warnings, zero errors |
| rs2b0t TypeScript/lint/full unchanged unit suite | PASS; 12,450 pass, 355 upstream skips, 0 failures; latest quiet run 92.23s |
| Parent guards/provisioning/tutorial/overlay unit suites | PASS; 20 tests, zero failures/skips |
| Original native provisioning/crash-recovery integration, fresh rerun | PASS; all 16 tests, zero failures/skips; latest 224.777s; earlier timeout retained below |
| Exact released PR5 v1, reviewed PR5 and merged PR6 overlay upgrade/rollback | PASS; historical bytes/hashes, unknown edits refused |
| First genuine native tree action | PASS; captured transport, real Player/map/scripts, one log, 250 XP tenths, native animation, changed position, rights 0 |
| Native full resource/bank/return simulation | PASS; captured transport, 10 native-collected logs banked, returned and earned another log; two level gains; no file edits |
| Native equipment/inventory/level/resource failure fixtures | PASS; 13 named scenarios, explicitly in-memory fixture setup, original save bytes unchanged |
| PR5 token/cancellation/real SQLite save-ownership faults | PASS; 20 checks |
| Multi-account tokened autosave/save failure isolation | PASS; existing fixture |
| PR6 scheduler, native maps, pressure, rotation, budget fairness | PASS; existing fixture, including 1000 synthetic waiting controllers, no capacity claim |
| Five native regional players | PASS; 160 native simulation ticks, legal movement, unchanged original saves |
| Actual World/login-service WebSocket late request/reply and reconnect | PASS; three original scenarios, same authoritative login service |
| Stopped-world install/rollback ordinary-error and incomplete-rollback recovery | PASS; 12 checks, backup retained, all protected persistence preserved |
| Fresh bootstrap cache/assets/r289 TCP handshake/SIGTERM smoke | PASS; exit 0 |

Fault fixtures cover absent axe, inventory full of unrelated items, native bank
axe withdrawal, bank-capacity rejection without item loss, native insufficient
level rejection, real level thresholds 15/30 followed by oak/willow selection,
unsupported relocation, rejected bank identity, shared-tree removal/cooldown and
absence of any valid available tree. Their injected setup items/near-threshold XP
are **not** counted as autonomously earned resources or progression. The main
captured-transport and authenticated collection scenarios use unmodified starter
progression and run the native woodcutting scripts for every reward.

## Failed attempts retained

- An initial acceptance setup was stopped before world start while correcting a
  browser animation-field assumption. A subsequent fresh setup failed because
  its registry query omitted the encrypted-credential fields required by the
  existing credential helper. Neither established authenticated gameplay.
- The first authenticated browser route rejected a waypoint after the observer
  reached x3184. Both characters saved normally. Shorter measured path segments,
  exact destination waits and bounded scene-loading retries corrected the test
  driver; the autonomous server route was unaffected.
- The next authenticated attempt **completed a genuine full loop**: native
  `[oploc2,bankbooth]` at tick 570, `[inv_button4,bank_side:inv]` depositing ten
  logs at 571, bank close/return at 573, and a new native log at 606. The combined
  harness then failed its human-tree helper (`assert(humanTree)`). Its overall
  result remains FAIL. A fresh browser inspection found native scene locations;
  the helper now moves before rediscovery instead of relying on a stale stationary
  client resource snapshot. This does not change rs2b0t or native game content.
- A later authenticated attempt earned ten logs and 250 XP, then a native Mime
  random event moved it to `(2008,4764,0)` during bank travel. This destination
  matches pinned `macro events/scripts/general/macro_event_mime.rs2`. It stopped
  with `UNSUPPORTED_LOCATION`, retained ten logs/axe/XP, saved normally and was
  not teleported back or reset. Its full-loop attempt failed; this is genuine
  authenticated relocation-recovery evidence. Completing arbitrary random events
  is outside this activity's scope and may require manual native gameplay.
- A separate historical authenticated attempt died through native gameplay and
  returned to Lumbridge `(3220,3218,0)`, losing its axe/logs while retaining
  1000 XP tenths. The controller reported `MISSING_TOOL` and granted nothing.
  The attacker was not captured, so an exact killer is not established. Review
  found the old east-side corridor crossed jail-guard hunting space; the revised
  northern corridor and conservative native hunting filters address that risk.
- The first resumed NPC-AI circuit reached the full loop but emitted a native
  zone-animation buffer error because the fixture omitted World cleanup. That
  attempt is retained as an unclean run. The corrected fixture follows NPC,
  player, zone and cleanup ordering and fails on logged native errors; it passed.
- Early focused safety-test attempts correctly refused an unsafe retreat setup;
  a separate save comparison incorrectly expected native logout-clock/antifire
  fields not to change. The corrected test verifies all fields at the native
  save boundary and unchanged progression during logout, and covers reactivation
  from both successful and refused retreat states.
- An original 16-test provisioning integration run had 14 passing checks and a
  native 20-save inspection subprocess timeout (180s), causing its nested test
  and parent group to fail. A direct ready-batch recheck subsequently validated
  all 20 existing saves without rewriting them. The failed run is retained; the
  unchanged complete suite is rerun in a separate fresh runtime.
- Early native simulation probes exposed naïve headless pathfinding and the
  native level-up pause. These were fixed using the native location routefinder
  and original resume handler. The final simulation and level-15/30 fixtures pass.
  A script-observer import cycle was also caught by the original login fixture;
  the independent observation module removed the cycle, and all 20 checks passed.


## Resumption regression record

Production safety source at `b6052598087f7df6bd32b06cc2d80139f29a486f`
passed staged TypeScript/lint (15 warnings, no errors), upstream Engine
TypeScript/lint (13 warnings, no errors), the 20 parent tests, and the 16-test
fresh native provisioning suite (224.777s). All upstream pins remain exact.
The original lifecycle/SQLite suite again passed 20 checks; independent-account
save ownership, population scheduling, fair global route budgets, native regional
movement, three actual WebSocket cancellation/reconnect scenarios and twelve
overlay rollback/recovery checks also passed.

Original native browser login/logout passed on a stopped disposable campaign
world, as did rs2b0t scene/script-library reads and negative authentication.
MultiBox initially timed out with both client loops at zero: its slot API becomes
available before native cache loading finishes. Adding the same 60-second client
boot check used in single-client mode preserved all existing two-session,
independent logout/reconnect and asset assertions; the rerun passed. No upstream
source or library test was changed. The native screenshot was visually inspected.

The bootstrap smoke initially refused an authenticated configuration before world
start, as its existing precondition requires support services off. With the
bootstrap-only configuration, cache/assets, r289 TCP handshake and graceful
SIGTERM all passed; the disposable world's authenticated configuration was then
restored exactly.

A concurrent unchanged rs2b0t suite run had 12,448 passes, 355 skips and two timing
failures (PhaseTimer yielded-time assertion and deeply scrambled puzzle's original
5-second timeout). Separate timing-file reruns under concurrent work also failed.
Those failures are retained. A subsequent quiet full rerun passed **12,450 tests,
355 upstream skips, zero failures in 92.23s**, with the same 1,143,874 assertions.
No timeout or assertion was relaxed.

A second fresh authenticated circuit again completed native collection, banking
and return. The scene diagnostic then established that its human observer had
logged out (`ingame: false`, scene 2, idle 325.265s). The first keepalive coordinates
were above the vertically centered canvas. The driver now hovers **relative to
the actual canvas**, retains fresh-scene discovery diagnostics and the human
Woodcutting/banking assertions, and uses a northern open-area observer vantage.
The next run kept its human observer online, completed the native circuit, and
found valid visible tree metadata (scene 2, base `(3048,3216)`, 2240 scene locations).
Its ordinary human op-click made no XP progress within 120s; native logout saved
that healthy character at the shop wall `(3104,3253)`, before the selected tree.
That combined attempt remains FAIL. A focused continuation used ordinary walking
to the outdoor vantage `(3094,3272)`, then the same native location/inventory
handlers: one real human log / 25 XP and a native bank deposit both passed.
The comprehensive driver then passed fresh in 724.496s with that measured
outdoor approach, retaining every human assertion and bounded scene diagnostic.

The complete Tutorial Island browser/deployment/restore acceptance passed all
seven phases in 447.149s. Its private invocation changed only generated runtime
ports (14888/14898/49594/49500); all original gameplay, permissions, starter
supplies, native door, stale-choice, complete persistence, backup write scope and
restore assertions were retained.

An optional clear-image probe first accessed a pending session's null location.
That test-only instrumentation failure was retained. Guarding pending activation
allowed the native actor to enter normally; the subsequent capture and graceful
save/drain passed. Production source did not change.

## Delivery scope since the last pushed pre-safety revision

Relative to `6fc1ed1`, 21 files contain the recovered safety work, test corrections
and final evidence. No submodule source or gitlink changed.

| Area | Changed files |
| --- | --- |
| Overlay | `hallumina/playerbot-overlay.mjs` |
| `hallumina/playerbots/autonomous/` | `Safety.ts`, `Travel.ts`, `Woodcutting.ts`, `Banking.ts`, `Resources.ts`, `Behavior.ts`, `PlayerbotRuntime.ts` |
| `scripts/` | `browser-acceptance.mjs`, `woodcutting-acceptance.mjs` |
| `scripts/fixtures/` | `playerbot-safety.mjs`, `playerbot-woodcutting.mjs`, `playerbot-woodcutting-failures.mjs` |
| `docs/` | `woodcutting-design.md`, `woodcutting-validation.md`, `woodcutting.md` |
| `docs/evidence/` | `woodcutting-autosave.json`, `woodcutting-mime-recovery.json`, `woodcutting-safety-autosave.json`, `woodcutting-authenticated.json`, `woodcutting-mixed.json` |

## Reproduction

```sh
source /workspace/.hallumina-env/env.sh # Cloud only; otherwise use the documented Node/Bun toolchain
bash scripts/install.sh
node scripts/verify-upstreams.mjs
node --test scripts/guards.test.mjs scripts/playerbots.test.mjs scripts/tutorial-skip.test.mjs scripts/playerbot-runtime.test.mjs
(cd engine && node node_modules/typescript/bin/tsc --noEmit && npm run lint)
(cd rs2b0t && bun run typecheck && bun run lint && bun test)
HALLUMINA_RUNTIME_DIR=/tmp/NEW-pr7-woodcutting node scripts/woodcutting-acceptance.mjs
# Optional camera utility on the stopped marker-gated campaign world:
# The comprehensive harness above already captures required browser evidence.
HALLUMINA_RUNTIME_DIR=/tmp/NEW-pr7-woodcutting node scripts/woodcutting-observer-acceptance.mjs
# Native unaccelerated endurance, reusing the existing disposable identities:
HALLUMINA_RUNTIME_DIR=/tmp/NEW-pr7-woodcutting node scripts/woodcutting-autosave-acceptance.mjs
```

Native/captured/fault fixtures run from the staged Engine with `node --import tsx`
and the proper existing pilot/population opt-in. The marker and generated existing
identities are required. `playerbot-native-woodcut.mjs` proves a single input;
`playerbot-woodcutting.mjs` proves the native simulated circuit;
`playerbot-woodcutting-failures.mjs` explicitly prepares in-memory faults and
near-threshold progression. `playerbot-safety.mjs` adds captured-transport native
retreat/refusal and complete save/reactivation checks with explicit fault setup.
None of those fixtures authenticates against the
live login service. The separate authenticated harness does.

Private raw logs and snapshots live under `/tmp/hallumina-pr7-*`; these are
ephemeral evidence, not runtime dependencies. Do not publish those directories:
they contain test credentials and native persistence. Only selected screenshots,
script-event summaries and aggregate metrics belong in the repository.
