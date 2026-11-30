# Fishing and Mining validation

Base: merged PR7 `b9858b3`. Engine `ddd01b3f32f0a04a18f05a468da962f57d0a1708`,
Content `a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe`, rs2b0t
`27e57fa331656df5a0d9b7b1cd1f4ec0c44519bb`. Upstream checkouts and gitlinks
remain unchanged. Tests use external disposable runtimes, generated RSA keys,
ordinary native starter supplies and encrypted test credentials. No production
human account, database or Ubuntu deployment was used.

## Evidence classes and source versions

Authenticated milestones/population campaigns use native login, genuine Players,
ordinary 600 ms world ticks and tokened persistence. No resources, XP, coordinates
or clock changes are injected. Offline initialization uses the existing native
tutorial-completion workflow and retains its starter net, bronze pickaxe and supplies.

Captured-transport fixtures load native maps, scripts, Players and resources but
intercept login/save messages and advance simulated ticks. Synthetic progression
and failure fixtures explicitly set in-memory levels, positions and supplies.
Their level-15 anchovy/iron checks prove native requirements/actions; authenticated
campaigns did not naturally reach level 15. Browser checks use authenticated
native clients with real menu/input actions.

Endurance ran gameplay source `ee7a7c3`. It exposed a resumed-bank route bug,
fixed in `c4f1337`. Restart, authenticated miner recovery and final browser checks
ran the correction. The 15-minute soak was not repeated after that route-only fix.
Published commit identities reflect a metadata-only author privacy correction;
tested gameplay bytes were unchanged by that rewrite.

Reviewed anonymous records:

- [Native milestones, captured fixtures and legacy regressions](evidence/fishing-mining-native.json).
- [Authenticated endurance and corrected restart](evidence/fishing-mining-authenticated.json).
- [Early mixed observations, explicitly partial](evidence/fishing-mining-early-mixed.json).
- [Ordinary browser observations](evidence/fishing-mining-browser.json).
- [Additional corrected-source mixed attempt, blocked](evidence/fishing-mining-extra-confirmation.json).
- [Final source `9062545`: fresh mixed-25 pass](evidence/fishing-mining-final-mixed-9062545.json).

Records separate cumulative campaign progression from gains during endurance.

## Final source `9062545`: fresh mixed-25 confirmation

On November 30, a separate fresh disposable runtime ran the exact source commit
`9062545fd6ca5dd87b93ddd8589323a2b702b835`, with the unchanged upstream pins.
All 25 eligible identities were explicitly provisioned through the existing CLI
and native tutorial-completion workflow. No previous account, save, database,
location or earned progression was copied or reset. The original runtime was never
started or admitted: SHA-256 comparisons before and after confirm all **26 native
saves** and **31 protected files** (including databases/keys) remained byte-for-byte
unchanged, including both random-event-affected characters.

**PASS:** 25 actual authenticated Players retained the exact **3 Woodcutting /
3 Fishing / 3 Mining / 16 Wander** assignment for **529.369 seconds** at full
population (ticks 31–913). Every skiller earned new native XP after all 25 had
entered, and every skiller completed at least one native bank deposit. At least
one character in each profession returned and collected another native reward.
All **25 save/logouts were acknowledged**, ownership was released, and there were
**zero failed saves, unresolved sessions or controller errors**. Human slot reserve
remained 50. There was no clock acceleration or operator activity-resume.

| Actor | New XP while all 25 active | Persisted XP | Resources earned in saved state | Banked | Completed bank trips |
| --- | ---: | ---: | --- | --- | ---: |
| Woodcutting 1 | 550 | 550 | 22 logs | 20 logs | 2 |
| Woodcutting 2 | 500 | 500 | 20 logs | 10 logs | 1 |
| Woodcutting 3 | 400 | 425 | 17 logs | 10 logs | 1 |
| Fishing 1 | 190 | 190 | 19 shrimp | 10 shrimp | 1 |
| Fishing 2 | 160 | 160 | 16 shrimp | 10 shrimp | 1 |
| Fishing 3 | 120 | 120 | 12 shrimp | 10 shrimp | 1 |
| Mining 1 | 192.5 | 192.5 | 11 copper | 10 copper | 1 |
| Mining 2 | 175 | 175 | 10 copper | 10 copper | 1 |
| Mining 3 | 175 | 175 | 10 copper | 10 copper | 1 |

All nine started with zero XP in their assigned skill. Woodcutting 3 completed one
pending native log action during graceful drain, after the final full-population
snapshot; the extra 25 XP is included only in persisted progression. Native
inventory-plus-bank item/XP conservation passed per identity. Bank contents,
protected unrelated inventory and worn equipment were checked against initial
native saves. Total deposits were **40 logs, 30 shrimp and 30 copper**, across
**10 completed bank trips**.

The entire harness took **638.366 s**: preparation **52.765 s**, then gameplay,
admission/drain and saved-state verification **585.589 s**. During full population,
882 distinct measured tick bodies averaged **22.87 ms**, with p95 **33 ms**, p99
**53 ms**, maximum **132 ms**. Across 45 process samples, CPU averaged **5.84%**
(peak **23.12%**) and RSS averaged **811.82 MiB** (peak **986.68 MiB**). Startup
and the ordinary wait to each 600 ms world tick are excluded from tick-body timing.

The original conservative WC limitation remains: Woodcutting 2, after its first
successful deposit/return and another ten logs, entered `BANK_UNREACHABLE` on a
later trip. It kept those logs and its real location, stayed authenticated and
saved normally. Fishing had two bounded native interruptions per actor and
resumed. Mining observed native depletion/competition. These observations are
retained per identity in the new evidence JSON; no implementation change was made
to avoid or hide them. Earlier failed mixed attempts remain recorded below.
This run is a final-source mixed-population confirmation, not another 15-minute
autosave campaign.

## Native integration and circuits

| Check | Actual result |
| --- | --- |
| First authenticated Fishing action | PASS: one Player, legal walking, public `[opnpc1,_saltfish]`, native op4 continuation, animation **621**, one shrimp, exactly **100 tenths / 10 XP**, acknowledged logout; world start to shutdown **61 s** |
| First authenticated Mining action | PASS: one Player, legal walking, public `[oploc1,_mining_rock_normal]`, native op3/`get_ore_normal`, bronze animation **625**, one copper, exactly **175 tenths / 17.5 XP**, acknowledged logout; **139 s** |
| Captured native Fishing circuit | PASS: **720 simulated ticks**, 11 shrimp, 1,100 tenths XP, ten banked, native level-up, return/new catch, net/unrelated inventory retained, native autosave dispatch and pause/resume |
| Captured native Mining circuit | PASS: **881 simulated ticks**, 11 copper, 1,925 tenths XP, ten banked, eleven depletion observations, native level-ups, return/new ore, protected inventory, native autosave dispatch and pause/resume |
| Synthetic progression/failures | PASS: native pickaxe level gates; iron at level 15 / 350 tenths XP; anchovies at level 15; hidden/malformed NPC ops rejected; live relocation cancels target; missing net waits; unsupported location retained; pre-existing sapphire protected while earned excess is banked |
| Interrupted-bank regression | PASS: full miners at `(3022,3256)` and `(2992,3250)` choose the nearest measured return waypoint, bank ten copper, return and earn another 175 tenths XP each; synthetic setup, native actions |

Authenticated independent Fishing and Mining circuits also completed real
gather/bank/return/new-reward cycles, including relocation and depletion.
The early 25-player phase had the exact 3/3/3/16 split, fresh XP for all nine,
all professions banking/returning, and a naturally rewarded sapphire retained and
banked. Its later endurance attempt failed; that record is not an overall pass.

## Ordinary-duration autosave and mixed population

Nine genuine skillers stayed authenticated across the ordinary native autosave
interval. The phase lasted **925.463 s**, observing autosave by world tick **1520**.
Read-only inspection confirmed saved progression; SQLite ownership stayed held by
the same world. The clock was not accelerated.

| During endurance | Collected | XP earned | Banked | Completed bank trips |
| --- | ---: | ---: | ---: | ---: |
| Three Woodcutting assignments | 109 logs | 2,725 | 100 logs | 10 |
| Three Fishing assignments | 109 shrimp | 1,090 | 110 shrimp | 11 |
| Three Mining assignments | 30 copper | 525 | 30 copper | 3 |

Banking can include resources carried at window start. These totals do not imply
all nine trained continuously. One woodcutter waited with the existing conservative
`BANK_UNREACHABLE` behavior; two miners waited at saved intermediate bank-route
positions with `ROUTE_UNREACHABLE`. One explicit operator `activity-resume` was
attempted for each at tick 764, without changing items/positions; it did not resolve
the routes. The progressing miner and all three fishermen crossed autosave with
new XP, banking and subsequent progression. Per-identity state ticks, input
successes/failures, collections, costs and saved XP are retained in JSON.

The following exact **3 WC / 3 Fishing / 3 Mining / 16 Wander** phase held 25 actual
Players for at least **120 s** (sample span **120.137 s**, phase including admission
and drain **145.018 s**). All nine had genuine fresh-account progression in the
preserved campaign; waiting assignments were not replaced with Wander. All **25
logout saves were acknowledged**, with **zero failed saves, unresolved sessions or
controller errors**. Human slot reserve remained configured. This separate phase
is not a 25-player 15-minute soak and makes no claim about 100 simultaneous skillers.

| Observed processing time | Samples | Mean / p95 / p99 / maximum |
| --- | ---: | --- |
| Nine-skiller and mixed-25 body | 1,752 distinct ticks | 33.66 / 91 / 192 / 474 ms |
| Mixed-25 steady window | 201 distinct ticks | 25.64 / 52 / 98 / 141 ms |
| Nine-skiller endurance | 1,534 distinct ticks | 34.65 / 94 / 210 / 474 ms |
| Process CPU | 87 observations | mean 7.03%, peak 40.67% |
| Process RSS | 87 observations | mean 778.31 MiB, peak 923.32 MiB |

Tick values exclude the ordinary wait to the 600 ms cadence and exclude startup.
Phase windows overlap at their boundary and are not additive. No measured steady
body exceeded 600 ms.

## Corrected routing and persistence

The resumed-bank heuristic chose a Lumbridge entry leg for miners already halfway
between the mine and Draynor bank. The fix selects the nearest measured waypoint
on either the resource-return path or entry path, preserving actual saved location,
native collision and safety checks.

A stopped-world overlay upgrade made a full private backup and verified protected
persistence bytes unchanged. Three corrected-source native restarts passed in
**548.278 s**: exact loaded position/XP, complete native save roundtrip,
inventory/bank preservation, unchanged worn equipment and permanent variables
except native `last_logout`, further rewards/XP, and acknowledged logout.
XP tenths: Woodcutting **21,500 → 21,750**, Fishing **5,600 → 5,700**, Mining
**8,750 → 8,925**. The full miner saved at `(3030,3255)` banked ten ore, returned
and earned another copper. Both formerly waiting miners also authenticated on the
fix, each banked ten copper, returned and earned 175 more tenths XP during the
first browser campaign. That server evidence is retained independently of its
later human-client walk failure.

The published endurance/restart duration **1,745.528 s** sums harness work across
continuations, including the failed restart interval before the corrected phase.
It is not one uninterrupted run.

## Ordinary human browser compatibility

| Human action | Displayed XP before → after | New bank deposit | Animation | Autonomous peers |
| --- | --- | ---: | ---: | ---: |
| Fishing | 570 → 580 | 8 shrimp | 621 | 2 |
| Mining | 910 → 927 | 3 copper | 625 | 2 |
| Woodcutting | 250 → 275 | 1 log | 879 | 1 observed |

The client's whole-XP display rounds Mining; native server evidence establishes
17.5 XP exactly. Human movement, actions, peer visibility/animations, banking and
acknowledged saves passed. The previously waiting woodcutter was recovered by
ordinary human walking/chopping/banking; no position was rewritten. Fishing
passed in **332.818 s** in the retained first attempt. The corrected continuation
passed Mining in **212.915 s** and WC in **130.759 s**, not one uninterrupted run.

Direct native-canvas screenshots are clipped above chat/identity text:

![Native Fishing with an autonomous peer](evidence/fishing-human-native-action.png)
![Native fish banking](evidence/fishing-human-bank.png)
![Native Mining with autonomous peers](evidence/mining-human-native-action.png)
![Native ore banking](evidence/mining-human-bank.png)
![Native human Woodcutting](evidence/woodcutting-human-native-action.png)

## Regression and toolchain results

| Check | Actual result |
| --- | --- |
| Parent tests | PASS: 23, including exact released PR7 and initial PR8 upgrades, rollback/refusal protections and independent skill configuration |
| Provisioning/crash recovery | PASS: 16 native integration tests, 84.986 s |
| Unmodified rs2b0t tests | PASS: 12,450, 355 upstream skips, zero failures, 64.83 s |
| Original PR5 autonomous harness | PASS: seven phases, 419.502 s; ownership, human observers, restart, corrupt saves, client/rs2b0t/negative authentication/MultiBox and rollback |
| Original population harness | PASS: 943.330 s; 1/5/10/25/50/100 **Wander**, human observers, 50→20 scheduled shutdown, client/rs2b0t/MultiBox |
| Original Woodcutting harness | PASS: 738.660 s; native circuit, human gameplay, restart, 25 Players with five WC and twenty Wander |
| Original safety/failure fixtures | PASS: five safety scenarios and thirteen WC failure scenarios |
| Tutorial Island | PASS: seven browser/deployment/backup/restore phases, 311.278 s |
| Ownership/installation review | PASS: 52.619 s; token cancellation, SQLite ownership/save faults, three WebSocket recovery scenarios, twelve overlay rollback/recovery fault points |
| Upstream toolchain | PASS: Engine and rs2b0t typecheck/lint; 13 existing Engine warnings |
| Corrected staged source | PASS: strict typecheck/lint, zero errors and 15 existing staged warnings |
| Corrected isolated startup smoke | PASS: compiled cache/assets/config, TCP/native handshake, graceful SIGTERM |

## Failed attempts retained

- Initial survey SQLite import preceded account initialization; the fresh-world
  guard refused it. A different new runtime was used without resetting a database.
  Early milestone worker-preload recursion/listener overlap failed before gameplay;
  the final hook is main-thread-only with native login readiness.
- A western Fishing route hit blocked/water tiles. Collision refused it and saved
  location was preserved. The final eastern passage avoids wizard/jail-guard
  envelopes. An early animation assertion sampled after masks cleared: real fish/XP
  saved, assertion failed. Later execution observation proved animation 621.
- Direct provisioning lacked required external-runtime setup; the prepared 16-test
  campaign passed. A constructor union type error and nine indentation errors
  were corrected before final staged checks.
- Early WC restart attempts correctly refused support-module bytes changed during
  development. The later complete stable-source harness passed.
- Missing-tool assignment initially fell back to Wander. It now retains a reported
  waiting profession when no tool-ready alternative fits; all original safety
  scenarios pass. Malformed NPC operations are refused before dispatch.
- Two early mixed campaigns encountered a Wander native random-event failure
  teleport to `(2434,3346,0)` near Ardougne, outside supported regions. Content's
  macro-event failure destination explains it; it was not identified as a Mime
  event. The first campaign rejected a transient pending-save assertion after a
  Wander controller error. The relocated native save remains preserved. Only that
  disposable registry identity was explicitly disabled while stopped; one spare
  was provisioned through the existing CLI. No automatic account creation,
  teleport or event solver was added. Final registry: 26 stored identities, 25
  enabled, unsupported identity offline for legitimate manual recovery.
- An endurance driver invoked a stopped-only inspection CLI while active. It was
  stopped safely and changed to native read-only inspection. Earlier records remain.
- Endurance/mixed phases passed, then the first Mining restart failed at the full
  intermediate bank-route position. The protected upgrade/fix above retains all
  progression and that failed record. Original conservative WC waiting remains a
  limitation requiring manual recovery.
- First browser Mining/peer recovery passed, then the human bank walk targeted a
  tile outside its loaded client scene. Shorter native walk legs/scene readiness
  fixed the driver; the continuation passed. Redundant client redeployment was
  correctly refused on one rerun; the driver now verifies existing assets.
- The extra corrected-source mixed confirmation initially tried a nonexistent
  overlay `verify` CLI verb. It failed before startup or persistence mutation;
  the corrected driver uses startup's existing exact-source verifier. Its next
  attempt refused a woodcutter saved at `(2898,3423,1)`, matching native members
  random-event failure destination 14 near Sanfew, Taverley. Four Players had
  entered and all four received logout acknowledgements on graceful shutdown.
  The location remains intact. This extra attempt did not reach 25 and does not
  replace the earlier measured 25-player pass. Human WC recovery addressed the
  original bank-waiting character; this newly relocated character is a different
  identity and still needs legitimate manual recovery.

Earlier PR5–7 failures remain in their original validation documents.

## Reproduction

```sh
source /workspace/.hallumina-env/env.sh # prepared Cloud toolchain only
bash scripts/install.sh
node scripts/verify-upstreams.mjs
HALLUMINA_RUNTIME_DIR=/tmp/NEW-final-mixed node scripts/gathering-final-mixed-acceptance.mjs
node --test scripts/guards.test.mjs scripts/playerbots.test.mjs scripts/tutorial-skip.test.mjs scripts/playerbot-runtime.test.mjs scripts/activity-config.test.mjs
HALLUMINA_RUNTIME_DIR=/tmp/NEW-gathering node scripts/fishing-mining-acceptance.mjs
HALLUMINA_RUNTIME_DIR=/tmp/NEW-gathering node scripts/gathering-browser-acceptance.mjs
node scripts/summarize-gathering-evidence.mjs /tmp/NEW-gathering-evidence
# Continuations require the existing stopped, disposable marker-gated campaign:
HALLUMINA_RUNTIME_DIR=/tmp/EXISTING-gathering node scripts/gathering-endurance-acceptance.mjs
HALLUMINA_RUNTIME_DIR=/tmp/EXISTING-gathering HALLUMINA_VALIDATED_GAMEPLAY_COMMIT=c4f1337 node scripts/gathering-restart-acceptance.mjs
HALLUMINA_RUNTIME_DIR=/tmp/EXISTING-gathering HALLUMINA_GATHERING_EVIDENCE_DIR=/tmp/EXISTING-gathering-validated-evidence node scripts/gathering-browser-acceptance.mjs
HALLUMINA_RUNTIME_DIR=/tmp/EXISTING-gathering node scripts/gathering-mixed-acceptance.mjs
# Original WC harness can isolate its disposable listeners:
HALLUMINA_RUNTIME_DIR=/tmp/NEW-wc HALLUMINA_ACCEPTANCE_PORT_OFFSET=12000 node scripts/woodcutting-acceptance.mjs
```

Continuations refuse existing evidence directories and do not reprovision or reset
accounts. Preserve unsupported random-event identities and explicitly supply the
required eligible population, without rewriting their saves. The restart
continuation carries forward only passed endurance/mixed phases and retains the
failed earlier restart. Captured/synthetic commands and explicit gates are in
`scripts/fixtures/playerbot-gathering*.mjs`.

Private logs, credentials and native snapshots remain in disposable
`/tmp/hallumina-pr8-*` directories. They are not runtime dependencies or publishable
artifacts. Only reviewed anonymous measurements and clipped images are tracked.
