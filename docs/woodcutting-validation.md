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

Recovered safety validation on resumption: the captured-transport circuit runs
all 8,141 native NPCs with normal AI and world cleanup. It collected eleven logs,
banked ten, returned, reached level 3 and retained full health with no native
errors or detected threat (518 simulated ticks). Thirteen equipment/resource
failure scenarios pass, including level-15 oak and a level-30 willow profile with
native combat-level hunting exemption. Five focused combat/relocation/save cases
pass with zero unresolved sessions. Combat variables and fault positions in that
focused fixture are explicitly synthetic setup; the retreat itself uses native
collision movement. Original raw save files remain unchanged.

A fresh real authenticated run also reached Draynor at level 3, collected eleven
logs/275 XP, banked ten, and returned (tick 572, HP10, zero threats/script errors).
The combined harness subsequently failed because the stationary human observer
hit the pinned client's five-minute idle logout. Its full-loop result is retained,
its overall result remains FAIL. The driver now supplies ordinary mouse movement
during observation and records map/scene diagnostics on failure. It does not
modify the client's idle clock or relax the human Woodcutting/banking assertions.

The full driver, browser capture and endurance results are recorded after the
campaign completes. Do not infer a completed acceptance from the passing build
and fixture results below.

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

## Executed source, simulation and fault checks

| Check | Result and evidence category |
| --- | --- |
| Frozen Engine npm / rs2b0t Bun installs; exact pins and clean upstreams | PASS |
| Upstream Engine TypeScript and lint | PASS; 13 existing warnings, zero errors |
| Staged Engine TypeScript and lint | PASS; 15 existing warnings, zero errors |
| rs2b0t TypeScript/lint/full unchanged unit suite | PASS; 12,450 pass, 355 upstream skips, 0 failures; 135.46s |
| Parent guards/provisioning/tutorial/overlay unit suites | PASS; 20 tests, zero failures/skips |
| Original native provisioning/crash-recovery integration, fresh rerun | PASS; all 16 tests, zero failures/skips; 198.807s; earlier timeout retained below |
| Exact released PR5 v1, reviewed PR5 and merged PR6 overlay upgrade/rollback | PASS; historical bytes/hashes, unknown edits refused |
| First genuine native tree action | PASS; captured transport, real Player/map/scripts, one log, 250 XP tenths, native animation, changed position, rights 0 |
| Native full resource/bank/return simulation | PASS; captured transport, 10 native-collected logs banked, returned and earned another log; two level gains; no file edits |
| Native equipment/inventory/level/resource failure fixtures | PASS; 11 named scenarios, explicitly in-memory fixture setup, original save bytes unchanged |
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

## Reproduction

```sh
source /workspace/.hallumina-env/env.sh # Cloud only; otherwise use the documented Node/Bun toolchain
bash scripts/install.sh
node scripts/verify-upstreams.mjs
node --test scripts/guards.test.mjs scripts/playerbots.test.mjs scripts/tutorial-skip.test.mjs scripts/playerbot-runtime.test.mjs
(cd engine && node node_modules/typescript/bin/tsc --noEmit && npm run lint)
(cd rs2b0t && bun run typecheck && bun run lint && bun test)
HALLUMINA_RUNTIME_DIR=/tmp/NEW-pr7-woodcutting node scripts/woodcutting-acceptance.mjs
# On that stopped, marker-gated disposable campaign world:
HALLUMINA_RUNTIME_DIR=/tmp/NEW-pr7-woodcutting node scripts/woodcutting-observer-acceptance.mjs
HALLUMINA_RUNTIME_DIR=/tmp/NEW-pr7-woodcutting node scripts/woodcutting-autosave-acceptance.mjs
```

Native/captured/fault fixtures run from the staged Engine with `node --import tsx`
and the proper existing pilot/population opt-in. The marker and generated existing
identities are required. `playerbot-native-woodcut.mjs` proves a single input;
`playerbot-woodcutting.mjs` proves the native simulated circuit;
`playerbot-woodcutting-failures.mjs` explicitly prepares in-memory faults and
near-threshold progression. None of those fixtures authenticates against the
live login service. The separate authenticated harness does.

Private raw logs and snapshots live under `/tmp/hallumina-pr7-*`; these are
ephemeral evidence, not runtime dependencies. Do not publish those directories:
they contain test credentials and native persistence. Only selected screenshots,
script-event summaries and aggregate metrics belong in the repository.
