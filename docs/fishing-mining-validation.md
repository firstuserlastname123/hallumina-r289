# Fishing and Mining validation

Base: merged PR7 `b9858b3`. Engine `ddd01b3f32f0a04a18f05a468da962f57d0a1708`,
Content `a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe`, rs2b0t
`27e57fa331656df5a0d9b7b1cd1f4ec0c44519bb`. All upstream source and gitlinks remain
unchanged. Tests use newly created external disposable runtimes, generated RSA
keys, ordinary native starter supplies and encrypted test credentials. No existing
human account, production database or Ubuntu deployment is used.

## Evidence classes

The authenticated milestones and mixed campaign use the real native login
service, encrypted registry credentials, genuine socketless Players, real world
turns and tokened native persistence. They inject no resources, XP, coordinates or
clock changes. Offline account initialization uses native tutorial completion,
as in PRs 3–7; its existing net, bronze pickaxe and other supplies are retained.

The captured-transport fixtures load actual native maps, scripts, Players and
resource objects but intercept login/save messages. They explicitly advance
simulation ticks. They establish native controller behavior, not authentication,
wall-clock performance or ordinary-duration autosave.

The failure/progression fixture explicitly changes in-memory positions, XP,
levels and supplies. Its level-15 anchovy/iron evidence is synthetic setup followed
by native public interactions. It does not establish naturally earned level 15 in
the authenticated campaign. Ordinary browser observations use native authenticated
client menu/input actions and separate save acknowledgements.

## Completed checks

| Check | Actual result |
| --- | --- |
| First authenticated Fishing action | PASS: legal walking, public `[opnpc1,_saltfish]`, native op4 continuation, animation **621**, one shrimp, exactly **100 tenths / 10 XP**, acknowledged logout |
| First authenticated Mining action | PASS: legal walking, public `[oploc1,_mining_rock_normal]`, native op3/`get_ore_normal`, bronze animation **625**, one copper ore, exactly **175 tenths / 17.5 XP**, acknowledged logout |
| Captured native Fishing circuit | PASS at 930 simulated ticks: 11 shrimp, 1,100 tenths XP, ten banked, native level-up, return and another catch, net/unrelated inventory retained, native autosave dispatch and pause/resume |
| Captured native Mining circuit | PASS at 962 simulated ticks: 11 copper ore, 1,925 tenths XP, ten banked, eleven depletion observations, native level-ups, return and another ore, protected inventory, native autosave dispatch and pause/resume |
| Synthetic progression/failures | PASS: compiled pickaxe level gates; native iron at level 15 / 350 tenths XP; anchovies at level 15; hidden NPC ops 4/5 rejected; live relocation cancels target; missing net waits; unsupported position retained; native deposit protects one pre-existing sapphire while banking earned excess |
| Parent tests | PASS: 22, including exact released PR7 overlay upgrade, rollback/refusal protections and independent skill configuration |
| Fresh provisioning/crash recovery | PASS: 16 native integration tests, 84.986s |
| Unmodified rs2b0t tests | PASS: 12,450 tests, 355 upstream skips, zero failures, 64.83s |
| Upstream toolchain | PASS: Engine and rs2b0t typecheck/lint; 13 existing Engine lint warnings |
| Staged typecheck | PASS with new controllers and unchanged strict settings |
| Ownership and installation review harness | PASS: token cancellation, real SQLite ownership/save fault boundaries, three real WebSocket recovery scenarios and stopped-world overlay rollback/recovery |

The complete seven-phase Tutorial Island browser/deployment/restore campaign also
passes in 311.278s. The authenticated mixed-population, ordinary autosave, restart,
browser and remaining legacy gameplay campaigns are recorded below when completed. A fixture
pass is not substituted for any unfinished authenticated acceptance.

## Failed attempts retained

- The initial world survey imported native SQLite before account initialization;
  the fresh-account guard correctly refused an existing database. A different new
  runtime was created. No database was reset to make initialization pass.
- Initial milestone bootstrap attempts loaded the World test hook into inherited
  worker preloads or overlapped bootstrap listeners. They failed before gameplay.
  The final fixture isolates its hook to the main thread and starts the established
  native login worker before loading World. Failed private logs remain retained.
- The first proposed Fishing route used blocked/water tiles west of Draynor.
  Native collision rejected it. Its native saved position was preserved, and
  default Wander admission correctly refused that out-of-region position until
  skilling was explicitly enabled. The final route uses the measured eastern gap
  between wizard and jail-guard hunting ranges.
- An initial Fishing animation assertion sampled after native masks had cleared.
  A real shrimp and 10 XP were saved, but that attempt was not reported as a passed
  animation milestone. Observing the actual native script execution captured
  animation 621; the subsequent authenticated milestone passed every assertion.
- An unconfigured direct provisioning integration invocation failed its required
  external-runtime guard. The properly prepared fresh marker-gated campaign then
  passed all 16 tests.
- The first staged typecheck rejected a union constructor's configuration type.
  Explicit skill constructor branches corrected it without changing gameplay.
- Staged lint initially reported nine indentation errors in the runtime and
  resource snapshot helper. Indentation was corrected; final staged typecheck/lint pass with zero errors
  and the same 15 existing staged warnings.
- An early Woodcutting regression completed its live circuit and human action,
  then refused restart because development had changed the parent support-module
  bytes during that campaign. The exact-source guard remained intact. A separate
  fresh campaign runs against stable support sources; the failed attempt remains
  documented rather than counted as a complete pass.

- The first mixed run reached all 25 with the exact 3/3/3/16 split. All nine
  skillers earned XP, all three professions banked and returned, and a native
  sapphire was preserved and deposited. At tick 1030 a Wander controller reported
  an error (its internal cause was not logged), beginning an ordinary tokened save.
  The endurance assertion rejected the transient pending acknowledgement at tick
  1032. No failed save or skiller script error was reported. This is retained as
  a failed combined campaign, not an ordinary-duration autosave pass. The corrected
  campaign measures 25-player gathering/banking, then explicitly retires/saves all
  sixteen wanderers before the nine-skiller autosave soak.
- The original safety fixture exposed missing-tool admission falling back to
  Wander. Assignment now prefers tool-ready professions but retains an opted-in
  waiting profession when no supplied alternative fits. The unchanged original
  safety fixture passes all five scenarios after that correction. Fractional/NaN
  NPC operations are also refused before native dispatch.

Earlier PR5–7 failed attempts remain in their original validation documents.

## Reproduction

```sh
source /workspace/.hallumina-env/env.sh # prepared Cloud only
bash scripts/install.sh
node scripts/verify-upstreams.mjs
node --test scripts/guards.test.mjs scripts/playerbots.test.mjs scripts/tutorial-skip.test.mjs scripts/playerbot-runtime.test.mjs scripts/activity-config.test.mjs
HALLUMINA_RUNTIME_DIR=/tmp/NEW-gathering node scripts/fishing-mining-acceptance.mjs
HALLUMINA_RUNTIME_DIR=/tmp/NEW-gathering node scripts/gathering-browser-acceptance.mjs
node scripts/summarize-gathering-evidence.mjs /tmp/NEW-gathering-evidence
# Run marker-gated captured/synthetic fixtures from a fresh staged Engine:
# HALLUMINA_PLAYERBOT_POPULATION=1 HALLUMINA_FIXTURE_SKILL=fishing node --import tsx /absolute/repo/scripts/fixtures/playerbot-gathering.mjs
# HALLUMINA_FIXTURE_SKILL=mining selects Mining; gathering-failures is explicit synthetic setup.
# Legacy comprehensive regression can use isolated disposable ports:
HALLUMINA_RUNTIME_DIR=/tmp/NEW-wc HALLUMINA_ACCEPTANCE_PORT_OFFSET=12000 node scripts/woodcutting-acceptance.mjs
```

Private raw logs, credentials and native snapshots live under disposable
`/tmp/hallumina-pr8-*` directories. They are not runtime dependencies or artifacts
to publish. Only reviewed anonymous measurements belong in `docs/evidence/`.
