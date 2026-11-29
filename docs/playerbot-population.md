# Autonomous population operations

PR6 extends [PR5's native lifecycle](autonomous-playerbot-design.md). Accounts,
registry UUIDs, encrypted credentials, native Players, gameplay and save formats
stay native. There is no account creation in activation, public HTTP control,
teleport walking, skilling or XP automation. Read the
[design](playerbot-population-design.md) and
[measured validation](playerbot-population-validation.md) before enabling a world.

## Opt-in and private controls

Ordinary starts activate **zero** bots and do not create a control socket.
`HALLUMINA_PLAYERBOT_PILOT=1` preserves the PR5 one-character pilot and its CLI.
Use `HALLUMINA_PLAYERBOT_POPULATION=1 node scripts/runtime.mjs start` for population
mode. Set `HALLUMINA_RUNTIME_DIR` to the existing private external runtime first.
Enabling population mode also starts at **zero** by default. Do not set both modes;
population mode takes precedence if both were explicitly set.

Optionally copy `hallumina/config/playerbot-population.example.json` to
`$HALLUMINA_RUNTIME_DIR/engine/data/config/playerbot-population.json` **while
stopped**. Unknown keys, invalid types and unsafe zero budgets fail startup.
Missing configuration uses the same defaults. A nonzero `initialTarget` is the
administrator's explicit choice to start that population after every restart.
Socket targets are memory-only; they are never silently persisted into this file.

All commands use the existing 0600 Unix socket in the 0700 runtime directory:

```sh
node scripts/playerbot-runtime.mjs status
node scripts/playerbot-runtime.mjs target 5
node scripts/playerbot-runtime.mjs pause
node scripts/playerbot-runtime.mjs resume
node scripts/playerbot-runtime.mjs activate REGISTRY_UUID
node scripts/playerbot-runtime.mjs deactivate REGISTRY_UUID
node scripts/playerbot-runtime.mjs target 2
node scripts/playerbot-runtime.mjs failures
node scripts/playerbot-runtime.mjs drain
node scripts/playerbot-runtime.mjs shutdown 300
```

`pause` stops admissions, leaving the target and current sessions intact.
`resume` allows admissions subject to health/capacity gates. `target 0` drains
through bounded acknowledged logout; `drain` also pauses admission. After `drain`,
set a target and `resume` to start again. Bare `deactivate` remains supported:
it drains population mode and immediately stops the one PR5 pilot in pilot mode.
A named deactivation decreases the target by one only while that identity is
still desired, and excludes it until a new target request. Repeating the command
while its native logout/save acknowledgement is pending returns the current state
without decreasing the target again, including during a failed-save retry. Once
the reservation is released, that UUID returns `identity_not_active` as before.
A named activation increases the desired population if
necessary; it still requires eligible inventory, capacity and authentication limits.
Duplicate identity/username admission is refused while ownership is reserved.

`shutdown SECONDS` invokes native `World.rebootTimer`. The normal client displays
its existing countdown through five minutes, one minute and thirty seconds; no
second set of chat warnings duplicates that countdown. A final native broadcast
is added when shutdown starts. Admissions and rotation stop as soon as a shutdown
is scheduled, and managed movement stops while the bounded drain proceeds.
Native signals are supported too, with the same persistence wait. The world keeps
its normal tick interval while managed sessions drain, avoiding accelerated
simulation/playtime and a CPU busy loop during a large or unresolved save queue. A successful
process exit requires all native buffers and all managed reservations resolved.

## Tuning and status

| Setting | Default | Meaning |
| --- | ---: | --- |
| `initialTarget` | 0 | Explicit population to request on each opt-in start |
| `activationBatchSize` / `activationIntervalSeconds` | 5 / 30 | At most five requests per thirty-second batch |
| `maxConcurrentActivations` | 2 | Reservations authenticating or waiting for native entry |
| `staggerWithinBatch` | true | Space requests across the batch interval |
| `humanSlotReserve` | 50 | Capacity unavailable to bots; includes pending human logins |
| `drainBatchSize` / `drainIntervalSeconds` | 2 / 1 | Controlled deactivation submissions |
| `maxPendingDeactivations` | 4 | Stop adding drain work while four outcomes remain pending |
| `routeBudgetPerTick` | 4 | Global native route calculations, with fair rotating priority |
| `maxRetries` / `retryCooldownSeconds` | 2 / 60 | Initial attempt plus two retries, after resolved ownership |
| `rotationMinutes` | 0 | Disabled; positive values rotate aged sessions toward unused identities |
| `tickPressureRatio` / `tickRecoveryRatio` | .8 / .5 | Pause above 480ms, recover below 300ms at the normal 600ms tick |
| `pressureSamples` / `recoverySeconds` | 10 / 30 | Sustained pressure and recovery hysteresis |
| `maxRssMiB` | 0 | Optional host-specific process RSS threshold, disabled by default |
| `maxSaveQueueAgeSeconds` | 30 | Aging native logout buffers also pause admissions |
| `maxOperationHistory` | 100000 | Conservative login-service operation admission ceiling |
| `regionCapacity` | 200 | Configurable ceiling per operating region, not a global bot cap |
| `localDensityLimit` / `localDensityRadius` | 10 / 4 | Admission density around the authoritative saved position, including active and authenticated pending humans/bots |

Thresholds are starting policy, not hardware capacity claims. The native world
has 2047 usable player slots; the runtime derives available slots from the native
table. There is no architectural limit of 100. Targets above eligible/native
capacity remain desired requests, with admissions waiting for capacity.

Status distinguishes stored, enabled, eligible, desired, queued, authenticating,
active human/bot, deactivating, ineligible, failed and unresolved identities.
Use `sessions` and the population counts in population mode; legacy top-level
`state`/`id`/`location` describe the first reservation for PR5 compatibility.
Status includes per-session phase/position/region, retry/cancellation state, native
queue lengths/age, auth and save-ack latency, completed/failed saves/logins,
route attempts/failures, completed moves, region occupancy, RSS/heap and process
CPU (100% represents one CPU core, including process threads).

Tick statistics sample full native cycle duration **before Uint16 telemetry
conversion**, with lifetime mean/max/overruns and rolling p95/p99 over at most
512 samples. `tickWindow` gives bounded chronological samples and sequence counts
for interval measurements without resetting or hiding earlier results. Latency
samples use the same bounds. CPU/RSS thresholds require host-specific review.
A sustained unhealthy interval pauses admissions and reduces pathfinding to one
route per tick. Healthy existing sessions continue; one slow tick does not eject
characters. Aging failed saves retain ownership and block further drain work at
the configured pending limit. Restore storage/connectivity and allow native
15-second save retries; never remove buffers or ownership rows to force success.

## Geography and saved progression

Built-in surface regions cover Lumbridge, Draynor, Varrock, Falador and Al Kharid.
The validation report lists exact bounds and native collision results. The region
containing the **saved position** is selected; saved tutorial state must already
be complete. Loading never invokes tutorial completion, resets a character or
places it at a region anchor. The anchors in test evidence are route probes,
not spawn points. Routes must reach their exact final waypoint and stay inside
the selected rectangle; native movement rechecks collision at each step.

New identities still have their provisioned native Lumbridge position. Density
controls and ordinary wider wandering spread those accounts locally before more
enter. They do **not** distribute fresh accounts across distant cities. No safe
native placement/travel policy has been established for those journeys, bridges
or closed doors. Characters whose progressed saves are already in another
validated region can operate there. Unsupported saved positions fail closed and
retain their save unchanged. This limitation is deliberate, and should guide
population increases and PR7's activity/travel policy.

An optional stopped-world `data/config/playerbot-regions.json` replaces the region
array. Entries contain `id`, `minX`, `maxX`, `minZ`, `maxZ`, `level`, `activities`:

```json
[{"id":"lumbridge","minX":3210,"maxX":3250,"minZ":3210,"maxZ":3250,"level":0,"activities":["wander"]}]
```

Validate custom regions against the actual packed map using the marker-gated
population fixture on a disposable runtime. Rectangles are permission boundaries,
not a claim that every tile/building is reachable. Failed routes back off, recent
destinations are avoided, budget priority resumes after the last served identity, and an unhealthy controller stops only its own native
session. Region activity tags provide an extension point; PR6 supports only wander.

## Session history and failure recovery

The PR5 authoritative account queue, cancellation fence, native session UUID,
strict SQLite transaction, durable file publication and verified COMMIT remain.
An obsolete/cross-account acknowledgement cannot clear another token's buffer.
Every session retains its reservation until authoritative cancellation or native
logout success, including shutdown. A failed save does not reauthenticate that
identity. A timed-out activation also retains its authentication-concurrency
reservation until authoritative cancellation completes. Character/authentication/controller failures use bounded retries and cooldown and then stay blocked
for that process. Temporary density/region-capacity refusals are admission backpressure:
cache the validated saved position, wait for available space and acknowledged
ownership release, and apply cooldown without permanently excluding that identity.
Fix the underlying issue and perform a planned restart to retry.

The transport does not prove quiescence of delayed/replayed requests. Completed
and canceled records therefore retain minimal context for the service lifetime;
requests/passwords/save payloads are discarded. A configurable history ceiling
refuses new acquisitions and status polling stops world admissions conservatively.
Already pending operations and cancellation tombstones can exceed that ceiling;
they are retained for safety. In normal supported local-world operation, admissions
stop after the bounded refresh/in-flight tail. Arbitrarily injected unknown
cancellations remain an unreclaimed edge case; no time/LRU eviction weakens the
fence. A **fully acknowledged drain and planned restart of both world and login
service** reclaims history. Independent login-service restart or process-crash
recovery remains unsupported, as in PR5.

Native autosaves remain every 1500 ticks (15 minutes at 600ms). Each managed
save carries its own session token. No interval was changed and no continuous save
was added. A future five-minute interval would roughly triple autosave publication,
fsync and SQLite transaction load, and could cluster writes; measure a long soak
before considering that separately. Unexpected crashes can lose work since the
last successful native save; there is no action/ground-item crash journal.

## Stopped-world Ubuntu deployment and rollback

Do not run acceptance/stress fixtures against an existing Ubuntu world. No automatic
deployment is performed by this PR. Keep the current runtime and persistent data.

1. On the old version, drain its pilot/bots, stop the world/login service normally,
   and verify process exit, free listeners and no unresolved ownership. Keep it
   stopped. Record the current parent commit, pins and protected-file inventory.
2. Make a complete private backup with the existing `scripts/persistence.mjs`
   backup procedure, including the runtime, native DB/saves, registry/encrypted
   credentials and RSA pair. Verify backup checksums and permissions. Never put
   these files into Git. See [PR5 deployment](autonomous-playerbots.md).
3. Install the reviewed parent commit, initialize submodules with
   `git submodule update --init --recursive` (never `--remote`), run
   `bash scripts/install.sh` and `node scripts/verify-upstreams.mjs`. Verify all
   three pins. Do not run `runtime.mjs prepare` over the existing runtime.
4. While stopped, use
   `node scripts/playerbot-overlay.mjs install /absolute/private/pre-pr6-backup`.
   This preflights exact pinned/recognized PR5 hashes, snapshots affected staged
   code, retains a complete backup, preserves protected persistence and automatically
   restores ordinary failed writes. Unknown edits or failed restoration block start.
   Typecheck staged Engine with `node engine/node_modules/typescript/bin/tsc --noEmit -p "$HALLUMINA_RUNTIME_DIR/engine"`.
5. Review optional population configuration; keep `initialTarget: 0` and rotation
   off. Start normally with both feature variables unset, verify no control socket
   and normal human gameplay. Stop normally. Start with population opt-in and
   confirm status shows target/active zero before requesting five existing eligible
   UUIDs through `target 5`.
6. Verify five admissions, human visibility/movement, independent ownership, native
   saves and a complete acknowledged drain. Increase in measured stages, checking
   tick p95/p99/max, CPU/RSS, density, queue ages, retries and human responsiveness.
   Benchmark settings in the report are **not** production defaults.
7. Before maintenance, `pause`, then `drain`; poll until sessions/native save queue
   and unresolved count are zero. Alternatively schedule `shutdown 300` and wait
   for the native successful shutdown message and process exit. Never kill a
   process merely because an unresolved save is taking longer than expected.
8. To roll back functionality, stop after acknowledged drain, retain a new full
   backup of **current progression**, unset population/pilot opt-in, and run the
   current installer's `rollback` into a new private backup destination. This
   restores pristine staged upstream integration without restoring old DB/saves.
   The server can start with features off. To restore PR5 functionality, use the
   retained matching PR5 **code** with its parent checkout; preserve current
   DB/saves/registry/credential/RSA data and verify exact staged versions before
   start. Do not restore stale character snapshots over newer progression.

Power-loss atomic overlay installation and total crash recovery are not claimed.
A `.hallumina-playerbot-install-failed.json` marker requires stopped repair from
the retained backup; never delete it just to bypass executable verification.
