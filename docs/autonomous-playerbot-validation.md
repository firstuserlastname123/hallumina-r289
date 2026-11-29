# Autonomous runtime validation — 2026-11-28

All worlds below were new disposable local runtimes. The existing Ubuntu VM was
not accessed or deployed. Upstream source, gitlinks and lockfiles are unchanged.
No account database, credential material or native character save is committed
as evidence.

Base: main `84f051d`. Pins remain Engine
`ddd01b3f32f0a04a18f05a468da962f57d0a1708`, Content
`a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe`, rs2b0t
`27e57fa331656df5a0d9b7b1cd1f4ec0c44519bb`. Toolchain: Node 24.22.3,
npm 11.19.1, Bun 1.4.5, locked Engine TypeScript 5.8.3 and rs2b0t TypeScript
5.9.3. The [lifecycle design](autonomous-playerbot-design.md) was recorded before
implementation; [operations/rollback](autonomous-playerbots.md) describe the
supported deployment boundary.

## PR5 review corrections — executed evidence

The review preserves the single-player architecture, native Player mechanics,
registry, encrypted credentials, all three pins and default-off/private control.
It adds username-independent token cancellation with capped wall-clock backoff,
strict verified SQLite release, and automatic restoration of ordinary overlay
write failures. The prior evidence below is historical; these are the correction
results from new disposable runtimes. No existing Ubuntu world was accessed.

```sh
HALLUMINA_RUNTIME_DIR=/tmp/hallumina-pr5-review-final \
  node scripts/playerbot-review-acceptance.mjs
HALLUMINA_RUNTIME_DIR=/tmp/hallumina-pr5-review-autonomous \
  node scripts/autonomous-playerbot-acceptance.mjs
```

| Correction check | Actual result |
| --- | --- |
| Final fresh focused review harness, including staged typecheck | PASS, 47.363s, all five phases |
| Token/SQLite/save boundary assertions | PASS, 20 named checks, 3.331s including fixture setup |
| Real native World/login service with controlled WS transport | PASS, three end-to-end scenarios, 16.781s |
| Authenticated stopped-world install/rollback faults | PASS, 12 checks, 2.332s; full private backup retained |
| Parent unit suites, including overlay faults/v1 upgrade | PASS, 18 tests, zero failures/skips, 2.233s on final rerun |
| Complete unmodified rs2b0t unit suite | PASS, 12,450 pass, 355 upstream skips, 0 fail, 853 files, 64.07s |
| Expanded original autonomous pilot acceptance | PASS, all seven phases, 365.353s |
| Existing full tutorial-skip acceptance | PASS, all seven phases, 246.174s, new separate world |
| Existing native provisioning/crash-recovery integration | PASS, 16 tests, zero failures/skips, 79.497s |
| Engine/staged typechecks; Engine/staged/rs2b0t lint | PASS; native lint 13 warnings, staged lint 15 warnings, zero errors |
| New isolated native startup/TCP/shutdown smoke | PASS, graceful exit 0 |

The 20 checks include a worker that never answers, timeout/cancel retry spacing,
late login replies, obsolete acknowledgements, shutdown while unresolved,
cancellation before a request arrives, a gate during authentication, acquisition
just before cancellation and duplicate cancellation. They also cover missing
account/ownership rows, wrong world/profile/stamp, a replacement native token in
the same world, and idempotent completion that cannot rewrite a later session.
The authentication gate is a unit fault fixture; it is not labelled a network
partition. Native authentication and transport are exercised separately below.

SQLite tests use real native-schema SQLite, including a RAISE(IGNORE) trigger
returning **zero changed rows**, a RAISE(ABORT) write failure, a held writer lock
that refuses BEGIN IMMEDIATE, and a held reader transaction that makes the actual
**COMMIT fail**. Protection remained held and retry succeeded after each fault
was removed. Injected boundaries before/after save publication, before/after
ownership UPDATE, before COMMIT and before acknowledgement also passed. A save
already published before a failed DB step remained valid and was safely reused.
No successful release was inferred from a zero-row SQL result.

The transport harness runs the real pinned World, native LoginThread/LoginClient
and native LoginServer; its test-only WS proxy withholds a real login request or
success reply. Cancellation confirmed before the held request is delivered
prevents late acquisition. A genuinely acquired but unanswered operation is
canceled, then its delayed reply and repeated cancellation leave a newer real
walking character unchanged. Finally the proxy terminates/refuses actual WS
connections while retaining the same authoritative login-service thread. The
world reports unresolved ownership, refuses another activation and stays alive
after SIGTERM. Reconnection to that same service permits a verified abort and
graceful exit 0, with no save overwrite or stale ownership. This establishes the
tested WS disconnect/reconnect boundary, not physical network-partition or
independent-service-restart recovery.

Overlay faults occur before the first engine write, after one/several engine
writes, during support-module writes and before final verification, for both
install and rollback. Exact staged bytes/permissions, unrelated files, account
DB, every native save, registry, credential key and RSA pair were preserved.
An injected restoration failure raises an explicit aggregate error and blocks
startup with a failure marker; a subsequent stopped repair verifies all files
before clearing it. Repeating a correct installation leaves file mtimes intact.
A separate unit test reconstructs the recognized original PR5 v1 bytes, verifies
their recorded hashes, upgrades them and rolls back to the pinned pristine source.
These tests cover caught ordinary errors; they do not establish power-loss atomicity.

The corrected autonomous run again used Ratslayer88 and two ordinary non-registry
human browser clients. Native name menu/appearance/walking, human-to-human
visibility, walking around the bot, timeout survival, removal, client exclusivity,
failed-save retention and pending-save shutdown all passed. The progressed save
started at **3223,3222,0**, saved at **3225,3221,0**, and resumed at
**3225,3221,0** after full restart. XP, levels, inventory, equipment, bank and 214
permanent variables matched, except the expected native last_logout clock.
Original native browser, rs2b0t/incorrect password and actual MultiBox checks passed.
Full stopped-world rollback/reinstall also preserved persistence exactly.

![Corrected pilot observed by an authenticated human with native name menu](evidence/playerbot-review-visible.png)

![Human client after the corrected pilot logs out](evidence/playerbot-review-logged-out.png)

The final focused rerun also verifies that completed token records discard the
raw authentication request. This last memory-retention correction preserves the
gameplay/transport protocol and keeps plaintext passwords out of token history.
Final staged typecheck/lint and all 18 parent tests passed again after it.

Focused logs/results are under `/tmp/hallumina-pr5-review-final-evidence`,
with transport evidence in its disposable runtime. Original acceptance evidence
is under `/tmp/hallumina-pr5-review-autonomous-evidence`; tutorial evidence is at
`/tmp/hallumina-pr5-review-tutorial-evidence`. Provisioning and smoke logs are
`/tmp/hallumina-review-provisioning.log` and `/tmp/hallumina-review-smoke.log`.
The earlier 58.642s focused run also passed before the final retention assertion.
Native DBs, saves, keys,
credentials, token-bearing private IPC and full logs are not committed.

An early test-proxy attempt forwarded JSON as binary frames while its Node test
client expected text; its Blob decoding error is retained in
`/tmp/hallumina-review-network1.log`. The fixture now preserves JSON text frames
and rejects decoder errors through its normal cleanup. The owned world was
stopped gracefully with zero unresolved ownership. The final fresh focused run
above passed; this was a test-transport defect, not a native session failure.

## Toolchain and regression checks

| Check | Observed result |
| --- | --- |
| Frozen `bash scripts/install.sh` | PASS; exact pins preserved |
| `node scripts/verify-upstreams.mjs`, clean submodule checks | PASS |
| Upstream Engine typecheck and `npm run lint` | PASS; 0 errors, 13 existing warnings |
| Staged Engine including all new hooks/modules, `tsc --noEmit` and lint | PASS; staged lint 0 errors, 15 warnings (13 upstream, 2 at the existing untyped worker boundary) |
| Native Engine content/cache/RuneScript builds | PASS |
| rs2b0t `bun run typecheck`, `bun run lint` | PASS |
| Complete unmodified rs2b0t `bun test` | PASS: 12,450 pass, 355 upstream skips, 0 fail, 853 files, 57.89s |
| Parent guard/provisioning/tutorial/overlay unit suites | PASS: 15 tests, 0 failures/skips, 2.207s on the final run |
| Fresh isolated `runtime.mjs prepare/build/smoke` | PASS: cache/scripts, real TCP greeting, web/client assets and graceful SIGTERM/exit 0 |
| Existing native provisioning/crash-recovery integration | PASS: 16 tests, 0 failures/skips, 76.960s, separate new authenticated SQLite runtime |
| Existing full tutorial-skip acceptance | PASS on fresh rerun: all seven phases, 232.218s; first reachability failure retained below |

The historical two JiveDragons paint baseline failures did **not** reproduce in
this full run. No upstream test was edited, disabled, narrowed or isolated to
obtain that result. The Engine pin has no packaged unit-test script. Build and
typecheck outcomes are separate from the authenticated gameplay evidence below.

After the complete autonomous run, staged lint exposed indentation errors in the
generated serialized login callback. The overlay now indents the inserted
callback/object fields consistently. An explicit comparison with all four
accepted-run source files proved the changes are **line indentation only**.
The emitted JavaScript was also byte-for-byte identical for each of those four
files. The six staged support modules are unchanged. A new independent world at
`/tmp/hallumina-pr5-format-smoke2` then passed content build, full staged typecheck,
full staged lint and isolated startup/TCP/shutdown smoke. Overlay unit tests
passed again. The initial indentation lint failures were corrected, not ignored.

## First complete autonomous scenario

```sh
source /workspace/.hallumina-env/env.sh
HALLUMINA_RUNTIME_DIR=/tmp/hallumina-pr5-accept4 \
  node scripts/autonomous-playerbot-acceptance.mjs
```

**PASS**, 311.515s. It created three genuine registry-backed accounts while
stopped, then activated only one. Two ordinary non-registry human fixtures logged
in using real authenticated Chromium clients. The selected bot was Ratslayer88,
ordinary staff level zero. Before activation, a native fixture gave it 2,000 XP
tenths in woodcutting, logs in inventory, a worn bronze axe, bank coins and
Cook's Assistant state, so persistence assertions covered existing progression
and nonempty inventory/equipment/bank rather than a pristine starter template.

| Phase | Actual result |
| --- | --- |
| Prepare/build/schema/progressed fixtures/staged typecheck/native fault tests | PASS, 42.456s |
| Default-off start and provisioning operation lock | PASS, 5.128s; no socket or active bot by default |
| Admission, observers, movement, timeout survival, exclusivity, failed-save retry | PASS, 90.828s |
| Full restart, active shutdown, restart from shutdown save | PASS, 30.777s |
| Eligibility/missing save/checksum/structural corruption refusal | PASS, 52.917s |
| Original native browser client, rs2b0t/negative password, real two-profile MultiBox | PASS, 89.405s |

The saved location started at **3223,3222,0**, changed through ordinary movement
to **3221,3225,0**, then resumed at **3221,3225,0** after complete server restart.
The native compare tool matched location, XP, levels, tutorial, every inventory/
equipment/bank slot and **214 permanent variables**. The native last_logout
world-clock field changed as expected; playtime did not regress. Activation never
called the initializer or tutorial completion again.

Real browser readers observed the bot's display name and multiple moving tiles;
the native appearance decoder reported ready=true with body/equipment/color data.
Both ordinary humans appeared in each other's player-info updates. A human walked
to 3225,3222 normally. The bot remained active more than 105 ticks after admission,
past the native 100-tick/60-second response timeout, then disappeared from the
observer after native removal. Duplicate pilot admission, a browser login to the
active account and a same-world reconnect were rejected.

A tokened .pending-directory fixture made the durable save fail. The bot had
already left world simulation, but the service retained ownership and the pilot
retained its deactivation reservation. Reconnect and reactivation were rejected.
After removing only that disposable fault, the original 15-second retry saved
and acknowledged logout. There were zero stale online rows after clean shutdown.

For this one run, status recorded 27 route attempts, 14 unreachable candidates,
13 completed moves, one completed logout, one expected failed save, zero
controller errors, 12.85ms total controller time and 4.76ms maximum controller
call. Maximum observed native cycle was 98ms. These are one-character samples,
not measured capacity or future population admission thresholds.

Private evidence remains outside Git under `/tmp/hallumina-pr5-accept4-evidence`
and its disposable runtime: per-stage/server logs, before/saved/restarted native
snapshots, appearance data, screenshots and original browser acceptance JSON.

## Expanded final scenario

```sh
HALLUMINA_RUNTIME_DIR=/tmp/hallumina-pr5-accept6 \
  node scripts/autonomous-playerbot-acceptance.mjs
```

**PASS**, 361.004s, on a new independent world with the final implementation.
It additionally checks a native right-click menu displaying the real bot name,
invalid tokened-save refusal without replacing the save or clearing ownership,
missing native account references, stale acknowledgement rejection, shutdown
during an in-flight failed save, and stopped-world rollback/reinstall with exact
persistence preservation.

| Final phase | Actual result |
| --- | --- |
| Fresh build, native progressed fixtures, staged typecheck and native fault checks | PASS, 43.142s |
| Default-off start and provisioning lock | PASS, 4.708s |
| Real observers/name menu/walking/exclusivity/timeout/write-failure retry | PASS, 90.852s |
| Restart, active shutdown and shutdown during a pending failed save | PASS, 56.057s |
| Eight eligibility/corruption refusal scenarios | PASS, 60.481s |
| Native browser, rs2b0t, incorrect-password and actual MultiBox regressions | PASS, 89.513s |
| Full backup, rollback, default-off start, reinstall and unchanged persistence | PASS, 16.245s |

The final bot started at **3223,3222,0**, saved at **3220,3226,0** and resumed at
**3220,3226,0**. Native comparison again preserved all progression described
above. Native menu entries included Walk here, Follow and Trade with
**Ratslayer88 (level-3)**; these are the ordinary client menu options, not newly
implemented trading behavior. Browser position samples changed independently of
the human character. The two ordinary human accounts were not in the registry.

The first final session completed twelve moves with nineteen route attempts,
seven unreachable candidates, one expected failed save and zero controller
errors. Total controller time was 8.64ms, maximum call 1.45ms, maximum observed
world cycle 114ms. After the 15-second save retry, the native ownership row was
zero. A separate pending-save shutdown also waited for acknowledgement and exited
0. Subsequent starts resumed from the shutdown save, with no stale online rows.

Rollback/reinstall compared exact bytes of the native account DB, registry,
credential key, RSA pair and every native save before/after. It restored the four
pristine staged engine sources, refused pilot opt-in with the overlay removed,
started normally with activation off, reinstalled the recognized overlay and
started with zero active bots. This was a disposable stopped-world deployment
test, not deployment to the existing Ubuntu VM.

The following two public review images contain only disposable gameplay. Full
logs, credentials, native state and fault fixtures remain private outside Git
under `/tmp/hallumina-pr5-accept6-evidence` and its disposable world. Full stopped
backups are at the adjacent `-rollback-backup` and `-install-backup` paths.

![Authenticated human viewing the native playerbot and its real name](evidence/playerbot-visible.png)

![Human client after native playerbot removal and acknowledged logout](evidence/playerbot-logged-out.png)

## Existing acceptance harnesses

The unchanged `scripts/tutorial-acceptance.mjs` passed on the separate new world
`/tmp/hallumina-pr5-tutorial-retry`: **232.218s**, all seven phases. It verified
production Yes/starter supplies/ordinary rights and movement, production No and
native door progression, completed-character/stale-choice interpreter guards,
stopped-world disable/enable/repeat and exact write scope, full restart of all
three account states, and full backup restore into another new directory.
The first reachability timeout is retained below; the fresh successful run made
no tutorial, client, gameplay or harness change to get a pass.

The unchanged `node --test scripts/playerbots.integration.test.mjs` also passed
all **16 tests**, zero failures/skips, 76.960s, in the separately prepared/built/
migrated `/tmp/hallumina-pr5-provisioning-integration` with its required fresh
acceptance marker. It covered collisions, account/save publication, retry and
interruption recovery, progressed-save reuse, permission/bans, enable/disable,
stale online flags, symlink/replaced-directory guards, CLI locking, read-only
audit/corruption diagnostics and preservation of ordinary account fixtures.
The log remains at `/tmp/hallumina-pr5-provisioning-integration.log`.

## Fault-test boundaries

The separate marker-gated native fixture captures worker traffic in its own
process; it does not connect that fault process to a live world's login service.
It fills the real native slot table for one admission call without running a
large population, confirms refusal/reservation/abort acknowledgement, registers
a genuine loaded Player through processLogins, throws from its controller and
drains native queues through processPlayers/processLogouts. It verifies slot
release, a valid native save buffer, retained reservation on failed ack, ignored
stale token ack, controller-lease expiry and bounded inactivity shutdown.

The strengthened collision fixture runs the real native player loop and
Wander controller, computes permitted neighboring steps before each movement
using the native collision strategy, and verifies ordinary one-tile walking
inside the pilot bounds. Its deterministic run took **eight legal steps**. It
does not claim a crowded-world or full-population capacity test.

Overlay unit tests validate pinned hashes/unique anchors, reproducible/idempotent
installation, preflight of all source files before writes, support-module drift
refusal, symlink/checkout refusal and restoration of pristine staged source.
Listener tests retain TCP/HTTP/WS loopback confinement and allow only the opted-in
private pilot Unix socket. Default-off and malformed-control cases fail closed.

## Failed probes retained accurately

- accept1: the start guard correctly refused a staged support module after its
  parent source changed during implementation. The runtime was retained; a new
  world was used for subsequent acceptance.
- accept2: the existing loopback preload rejected Unix socket listeners. The
  final guard permits only the explicitly opted-in private pilot socket; other
  paths remain rejected. No account had activated in that failed start.
- accept3: the new fault test expected immediate logout before the native login
  queues/protected turn had drained. The corrected fixture processes the native
  turns before asserting removal; the production queue/logout policy was kept.
- accept5: an added visual name test used `canvas`, which matched both the game
  canvas and overlay. Playwright rejected the ambiguous selector. The test now
  selects canvas#canvas. The bot was saved by graceful shutdown of that failed
  test run. This was a harness failure, not an observer or engine failure.
- The first separate existing tutorial harness run timed out approaching the
  roaming RuneScape Guide. Its screenshot shows the native "I can't reach that!"
  message. The world shut down cleanly and its failed evidence was retained at
  `/tmp/hallumina-pr5-tutorial-evidence`. This is not being labelled an upstream
  baseline failure without a controlled baseline comparison. The unchanged full
  harness passed in a fresh independent world as recorded above.

## Scope and limits

One pilot, one local Linux/SQLite main-profile world/login service, native v7
generated saves and the small ground-floor Lumbridge area are supported. No
shared login-service restart, other backend/profile, hostile filesystem writer,
crash journal, hiscore-index publication, scheduler, large population, AI chat/combat/skilling/trading,
Ubuntu deployment or simultaneous capacity claim is made. Native process-crash
recovery remains distinct from the verified graceful save/shutdown protocol.
All activation defaults off; installing or restarting activates zero bots until
an explicit local request. No automatic merge or production deployment is used.
