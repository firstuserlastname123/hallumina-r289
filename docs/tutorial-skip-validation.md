# Universal Tutorial Island skip validation — 2026-11-28

Validated on the disposable Debian Cloud workspace using Node 24.22.3,
Bun 1.4.5, the frozen Engine/rs2b0t dependencies and system Chromium. The base
was `main` at `a65b89c` (merged playerbot foundation). No existing Ubuntu VM,
real account, production credential or real character save was accessed or
deployed to. All test worlds and evidence are outside the checkout.

All three upstream gitlinks and source trees remain unchanged:

| Component | Exact tested pin |
| --- | --- |
| Engine-TS r289 | `ddd01b3f32f0a04a18f05a468da962f57d0a1708` |
| Content r289 | `a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe` |
| rs2b0t | `27e57fa331656df5a0d9b7b1cd1f4ec0c44519bb` |

## Build and regression checks

| Check | Actual result |
| --- | --- |
| `bash scripts/install.sh` | PASS; frozen npm/Bun install; no Content install |
| `node scripts/verify-upstreams.mjs` | PASS; pins, origins, ancestry, gitlinks and clean upstream trees |
| Engine `tsc --noEmit -p engine` | PASS |
| Engine `npm run lint` | PASS; zero errors, 13 existing warnings |
| rs2b0t `bun run typecheck`, `bun run lint` | PASS |
| Full unmodified rs2b0t `bun test` | PASS; 12,450 pass, 355 upstream skips, zero failures; 853 files, 91.34s |
| `node --test scripts/tutorial-skip.test.mjs scripts/guards.test.mjs scripts/playerbots.test.mjs` | PASS; 11 tests, zero failures/skips; 3.246s |
| Fresh native full cache/content builds | PASS; overlaid RuneScript compiled in fresh tutorial and playerbot worlds |

The pinned Engine has no packaged unit-test command. No upstream test was
edited, skipped or narrowed for these results. The previous foundation evidence
recorded two module-state-dependent JiveDragons paint failures at the identical
rs2b0t pin; this complete run passed them. A compile/title screen is not counted
as gameplay acceptance.

## Production browser acceptance

```sh
source /workspace/.hallumina-env/env.sh  # prepared Cloud only
HALLUMINA_RUNTIME_DIR=/tmp/hallumina-tutorial-accept4 \
  node scripts/tutorial-acceptance.mjs
```

The harness keeps `production=true`, `debug=false`, authentication enabled and
the development fixture flag unset. It uses the original deployed rs2b0t browser
client as a native protocol driver; no new player's tutorial state or supplies
are injected. Private credentials are generated in the evidence directory.

**PASS**, exit 0, 234.044s. All seven phases passed:

| Phase | Duration | Observed result |
| --- | ---: | --- |
| Fresh prepare/build/schema/client deployment | 25.671s | Original clients, matching RSA and production configuration |
| A: accept | 23.491s | Lumbridge, exact 18 starter entries, 25 banked coins, staff 0, normal tabs/movement/logout |
| B: decline | 27.925s | All five original welcome messages, native door crossing, tutorial stage 10, no rewards |
| C: completed account and interpreter guards | 36.668s | Progressed inventory/bank/XP/quest state unchanged; ineligible and stale Yes calls rejected |
| Existing-world update | 34.148s | Full backups verified; disable/enable/repeat and persisted opt-out; bot metadata/key preserved |
| Full restart and relogin | 83.564s | Accepted, declined and progressed saves match, including all permanent variables except native last_logout |
| Full snapshot restore | 2.475s | New restored directory matches every backup file; SQLite integrity and deployed assets verified |

Evidence: `/tmp/hallumina-tutorial-accept4-evidence/result.json`, `runtime-mode.json`,
authoritative save snapshots, full private backups, per-stage logs and screenshots.


The completed-character test deliberately adds 200 Woodcutting XP, three logs,
12 banked coins (37 total) and Cook's Assistant state 1 through native APIs to
a disposable character that first completed the guide skip in the browser. It
places that character on Tutorial Island beside the guide. The guide returns
the ordinary “Welcome back” conversation, without a skip offer. The character
walks back to its fixture tile before exact save comparison, since talking to
the roaming NPC can move it. This fixture never runs in runtime preparation,
deployment, provisioning or an existing real world.

Separate native interpreter probes invoke the compiled welcome label at stages
0, 4 and 1000 on the island and stage 1 outside the island: each returns without
changing saved bytes. Two more probes open the actual question and choice,
then change either tutorial state to completed or location to Lumbridge before
resuming Yes. Both finish without changing the resulting saved bytes.

The stopped-world deployment test provisions an additional playerbot before
disable/enable. Every runtime file is hashed and compared with each full backup.
Disable and enable each change exactly the staged guide,
`engine/data/pack/server/script.dat`, `script.idx` and `hallumina-content.json`.
Repeat enable changes **zero bytes**. Account database, all human/bot saves,
registry, encrypted credential key, RSA keys, configuration, client assets and
the native completion source retain their hashes. The explicit disable survives
a normal `runtime.mjs build`. Native bot audits pass before and after deployment.
An independent active-world probe refuses deployment with “Runtime is locked”
before creating its backup directory.

### Original native client check

An additional browser trial used `/rs2.cgi` directly on the disposable
`/tmp/hallumina-tutorial-accept2` world in production. Canvas mouse/keyboard
actions performed first-login provisioning, appearance Accept, guide Talk-to,
Continue, Yes and the normal Logout button. Screenshots were visually inspected:
the production skip question and Lumbridge's ordinary interfaces/starter items
were rendered. After graceful shutdown, the original read-only save loader
confirmed `tutorial=1000`, position 3222,3222,0, 18 starter inventory entries and
25 banked coins. Evidence: `/tmp/hallumina-native-skip-prompt.png`,
`/tmp/hallumina-native-skip-lumbridge.png`,
`/tmp/hallumina-native-skip-save.json`. The reusable automated gameplay/restart
checks above use supported rs2b0t actions; this additional native-canvas trial
used coordinates selected from its rendered screenshots.

## Playerbot foundation and authentication regression

```sh
HALLUMINA_RUNTIME_DIR=/tmp/hallumina-tutorial-playerbots \
  node scripts/playerbot-acceptance.mjs
```

**PASS**, exit 0, 280.860s. Fresh build/schema, all **16** existing integration
tests (103.747s), 25 native account/save provisions, collision handling, retries,
interrupted publication recovery, progressed-save validation and audits passed.
Generated accounts authenticated through the ordinary browser protocol with
staff level zero. The manual native step, logout, full server restart, relogin
and authoritative save comparison passed without duplicate starter grants.

All three existing browser modes passed: native `/rs2.cgi` authentication/logout,
original rs2b0t scene/login/logout plus incorrect-password rejection, and actual
two-profile MultiBox with distinct player slots and independent logout/reconnect.
The final audit found 25 ready characters and valid saves, two preserved non-bot
fixtures, one informational quarantined partial stage and **zero issues**.
No bot population, autonomous gameplay or automatic login was activated.

Private evidence is at
`/tmp/hallumina-tutorial-playerbots-evidence/result.json`, stage logs,
`saved.json`, `restarted.json`, compare output, `generated-player.png` and the
runtime's `acceptance-native/bot/multibox.json` and screenshots. Credentials and
secrets remain private and untracked. The absent optional hosted telemetry route
`/__rs2b0t/resources` returned the known 404; required assets and critical browser
JavaScript checks passed.

## Startup, rollback and original-script regression

Fresh `/tmp/hallumina-tutorial-final-smoke` prepare/build/smoke **passed**.
The full content build took 14.028s. The native world loaded scripts/cache,
served the original client, returned the revision 289 configuration and native
TCP login greeting, then acknowledged graceful SIGTERM shutdown/exit 0.
Evidence: `/tmp/tutorial-final-smoke.log` and the runtime's `startup-smoke.log`.

An intentional malformed RuneScript fixture in the stopped disposable tutorial
world made the deployment compiler fail after backup. The command restored the
old guide, compiled pair and feature setting; after removing that test-only
malformed file, **every runtime file hash matched** its pre-probe value. The full
private backup and `/tmp/tutorial-failed-compile.log` were retained. Rerunning
the tutorial acceptance harness against its already-used world also returned
the expected freshness refusal without changing the account DB, saves, config,
playerbot registry or credential key.

```sh
HALLUMINA_RUNTIME_DIR=/tmp/hallumina-tutorial-script-regression \
  node scripts/script-acceptance.mjs --offline-sql
```

**PASS**, exit 0, 290.253s, using production mode throughout (the historical
development-mode fixture switch was removed from this harness). The unchanged
Woodcutter earned **two logs and 50 XP**, traveled to Varrock East and banked
both logs. All item quantities were conserved and the axe retained. Native
logout, restart, reauthentication and authoritative save equality passed. The
existing native client, negative-password, rs2b0t and actual MultiBox checks
passed again. Fisher was not requested or run. Private evidence is at
`/tmp/hallumina-tutorial-script-regression-acceptance/result.json`, its snapshots,
script samples, screenshots and per-stage logs.

## Failed probes and limits

The first tutorial harness run timed out on an incorrect expected door exit
rectangle despite the browser showing the normal “Moving around” stage. The
second returned as soon as the character started walking toward the door and
logged out at stage 4, before the native crossing finished; the final check waits
for 3098,3107 and the suspended door action before inspecting stage 10. The third
compared the progressed fixture's original position with its position after
walking to the roaming guide; XP, inventory, bank and quest state were already
identical. The corrected test returns via normal movement before comparison.
Those failed runtimes/evidence were retained, not reset or reused.

A deployment refusal probe initially exposed an argument-count error in the new
CLI: the documented invocation was rejected at usage validation before any
backup or world write. It was corrected and covered by the CLI regression test.
An early startup-smoke attempt while the independent playerbot browser world
held port 8888 was correctly refused by the stopped-world guard.

No existing Ubuntu deployment, whole-Tutorial-Island playthrough, MySQL/shared
login service, malicious concurrent filesystem writer, population scheduler,
autonomous bot gameplay, AccountLeveler/Fisher fix or new upstream version was
tested. The unchanged tutorial content beyond the guide and the browser's native
door progression preserve the normal decline path; no claim of a full manual
tutorial playthrough follows. The 1,000-account bulk scenario is historical
foundation evidence and was not rerun for this guide-only change. No PR merge or
automatic merge was performed.

Follow the [stopped Ubuntu deployment and rollback procedure](tutorial-skip.md)
after review. Content-only disable preserves post-deployment progress; restoring
an old full snapshot returns state to its backup time and must be done before
reopening the world if later progression is to be retained.
