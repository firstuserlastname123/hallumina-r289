# PR6 population design (recorded before implementation)

Baseline: merged PR5 `4826e1d`; all three upstream pins remain unchanged.
Read PR5's lifecycle design, operational guide and validation report first.

## Source constraints and selected changes

`PlayerbotRuntime.ts` holds one `session`; its controller, timeout, cancellation,
admission, save acknowledgements and `settled()` all refer to that holder. Replace
it with identity/token/player indexes. Never release an identity reservation until
its exact native logout or cancellation acknowledgement. Keep a compatibility
single-session view for the explicitly selected PR5 pilot mode and its fixtures.
Population mode uses independent sessions, with no arbitrary 100-character cap.

`LoginSessions.ts` already serializes by account and verifies native ownership,
session UUID and SQLite COMMIT before acknowledging durable save/release. Reuse
this protocol unchanged. `LoginWorker.ts` already accepts concurrent asynchronous
requests; add registry inventory retrieval there so world ticks do not synchronously
open databases or decrypt credentials. Only the selected identity's existing
credential is unsealed for ordinary native authentication.

The world has native slots, `newPlayers`, username-keyed `logoutRequests`, periodic
save retries, autosaves and a shutdown loop. Keep those queues authoritative.
Use token-indexed acknowledgement matching and wait for every reservation. Bound
admissions and native logout submission separately; human slots take precedence.
Inspect the pin's shutdown countdown and reuse its ordinary client update packet.

## Population policy

Feature opt-in is separate from desired population. Ordinary starts remain off;
opting in starts at zero unless an administrator explicitly configures a nonzero
initial target. Socket commands change only process-local desired population.
Use configurable batches, spacing, concurrent authentication, human reserve,
retry/cooldown, drain rate and optional rotation (off initially). Queue only a
bounded working set. Failed identities retain bounded attempt state and become
blocked after their retry allowance. Unresolved ownership is never retried as a
new activation. Inventory refresh does not modify registry/account/save files.

Measure native configured tick duration using bounded samples. Sustained pressure,
memory limits and aging save queues pause admission with hysteresis and recovery
cooldown, while movement gets a reduced global route budget. A single slow tick
must not disconnect the population. Report active humans, bots, queues, failures,
latencies, region occupancy, CPU, RSS and route work through the private socket.

## Movement and geography

PR5's `inPilotArea` and one controller become configurable safe rectangles with
per-session seeded decision timing, bounded candidate attempts, recent-destination
avoidance and stuck backoff. A shared route budget and rotating iteration start
prevent a population-wide route spike or starvation. Routes use `GameMap.findPath`,
must reach their exact destination and stay inside the permitted region.

Saved positions remain authoritative. No initial-placement teleports or changed
saves. Validate rectangles against the actual packed native collision map. Admit
only characters in supported regions; use density limits at admission for new
characters concentrated at Lumbridge. Region affinity is an extensible activity
interface for PR7. Distant-region distribution can only be claimed for characters
already there, or after a validated ordinary travel policy; do not invent travel
across doors, bridges or unavailable maps.

## Token history

PR5 cancellation tombstones fence late requests over reconnecting WebSockets.
There is no proven transport quiescence handshake, so time expiry or LRU eviction
would weaken safety. Retain minimal completed/canceled context, discard requests,
passwords and save payloads, and add a configurable operation-history admission
ceiling plus metrics. Once reached, refuse new acquisitions while continuing all
save/cancel retries. This bounds normal sustained growth without evicting safety
records. A fully drained planned service restart reclaims the process-local
history; independent login-service restart remains unsupported.

## Validation plan

Final review clarification: scheduler prechecks, authenticated native loads and
the final native `admit()` decision share the same density/region-capacity gate.
Density counts the union of `playerLoop` and authenticated `newPlayers`, by entity,
on the same plane and within the configured radius; the incoming entity is
excluded. A changed capacity at final admission uses the existing tokened abort
and retains its reservation until cancellation acknowledgement. Named deactivation
decrements the target only for a still-desired reservation; retries while native
save/release is pending leave the target unchanged. Neither change alters the
scheduler or native ownership protocol.

Use new external disposable authenticated worlds only. Preserve existing PR5
pilot and fault tests, add multi-session isolation/scheduler/pressure/budget tests,
then measure native populations progressively (1, 5, 10, 25, 50, 100 if supported).
Record actual wall time, full tick statistics, CPU/RSS, movement, activations,
acknowledged logouts and unresolved state. Exercise reduction, saved restart,
scheduled shutdown and two ordinary human browser observers. Run required pin,
build, typecheck, application, overlay rollback and client regressions; explicitly
record any unavailable acceptance step. Never deploy or merge automatically.
