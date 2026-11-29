# Autonomous playerbot lifecycle at the pinned r289 source

Design recorded before implementation, against Engine
`ddd01b3f32f0a04a18f05a468da962f57d0a1708`. All paths below are in that
unchanged submodule. This is a design, not acceptance evidence.

## Native simulation and observers

`src/engine/entity/PlayerLoading.ts:30` selects `NetworkPlayer` only when a
client exists; otherwise it decodes the same native save into `Player`.
`Player.ts:488` runs the native LOGIN trigger and marks the entity active.
`World.ts:809` allocates a slot, inserts into the player loop and rsbuf, enters
the saved zone, then calls onLogin. The disconnected-player branch already
supports this registration. `World.ts:1000` computes appearance and movement
for **every** player; only the receiving observer requires a connection
(`World.ts:1101`, `NetworkPlayer.updatePlayers`). No alternate renderer is needed.

`World.ts:606` increments playtime for every player. `World.ts:687` runs queues,
timers, RuneScript interactions, native movement and energy. `PathingEntity.ts:192`
checks each step against collision and refreshes zone/collision presence.
`GameMap.ts:416` exposes the ordinary rsmod routefinder. The pilot will queue
verified routes and let these existing movement methods take the steps.

## Ownership and hazards requiring explicit integration

`LoginThread.ts` already delegates authentication and persistence to LoginClient.
`LoginServer.ts:198` looks up the account, then bcrypt-verifies the password,
checks bans, membership and ownership, reads the save and updates account_login.
Normal login can create missing accounts: headless login must forbid that branch.
Successful replies currently precede the ownership write: move replies behind
that write. Reconnection can bypass exclusivity on the same world; an acquired
headless lease must reject both normal login and reconnect until save/abort ack.

`World.processLogins` rejects flushing, duplicate, shutdown and full-world
admissions but only releases some network sessions. A managed admission hook
must abort an unentered lease explicitly, with its unique session token and an
acknowledgement; it must never save a partially decoded or unentered character.

`World.ts:739` applies 50/100-tick socket timeouts to every player. A managed
entity needs an explicit controller lease instead; human conditions remain.
Controller exceptions request native logout. A controller lease expires if the
controller stops running. Admission and behavior are separate state machines.

`World.ts:1602` removes rsbuf/zone/slot/hash/collision, cleans up and queues a
native save; `processLogouts` retries every 15 seconds. `onLoginMessage` clears
the queue only after ack. Shutdown (`World.ts:1209`) waits for players and
logoutRequests, but must also wait for in-flight headless admission/abort.

`LoginServer` currently logs an invalid logout save yet clears ownership and
acknowledges success. Its writes are not atomic/durable. For the pilot, tokened
headless logout/autosave must validate the native save and monotonic playtime,
write/fsync a temporary file, rename and fsync the directory, then clear the
native ownership row and acknowledge. Failed saves retain ownership and the
world's retry buffer. Serialize per-account login/save/abort operations; make
tokened retries idempotent so an old retry cannot overwrite a new session.

## Selected implementation boundary

Parent-owned modules are staged under engine/src/hallumina by an exact-source
overlay of World, LoginThread, LoginClient and LoginServer. No fake socket, NPC,
prototype replacement or gitlink update. Full original-file hashes and unique
anchors gate application; preflight all files before writing; support restoration
of pristine staged source. Default-off hooks remain inert without explicit pilot
opt-in. Validate the installed overlay before start.

The runtime keeps one pilot capacity reservation through ACTIVATING, IDLE,
WANDERING and DEACTIVATING until acknowledged OFFLINE. A private 0600 Unix socket
accepts local status/activate/deactivate requests; selection is an existing enabled
registry UUID. Credentials are unsealed only in the native login worker and
checked by ordinary bcrypt authentication. Registry/account fingerprints, bans,
staff level zero, an existing losslessly decodable save and a Lumbridge pilot
area gate activation. Never initialize a character or reset its saved location.

Idle/Wander makes bounded route attempts at spaced intervals in a small safe
Lumbridge area, checks the route ends at the requested destination and stays in
the area, walks at ordinary speed and backs off on blocked/stalled routes.
Native logout and shutdown keep the save buffer until login-service ack. A login
service outage blocks completion; it must not be reported as a successful stop.

Future scheduling can reuse per-character lifecycle objects and the session token
protocol. The one-pilot admission gate is temporary. Population targets, batches
of 50–100 after validation, spacing, concurrent admission bounds, human slot
reservations, density/health gates and rotation belong to later work. Neither 100
nor 1,000 is an established concurrent capacity.

## Review correction: cancellation before a username exists

The world now cancels an activation by its UUID token and registry ID, including
when its worker has not answered and no Player/username exists. A 30-second
timeout requests cancellation; it is never evidence of failed acquisition.
The reservation remains DEACTIVATING and `settled()` remains false until an
authoritative acknowledgement. Retries use wall-clock delays of 1, 2, 4, 8, 16
then at most 30 seconds, including during the native accelerated shutdown loop.

`HeadlessSessions.serial` records a login token synchronously before awaiting its
account queue/authentication. Cancellation also records its intent synchronously.
For an unknown token, it creates a cancellation tombstone; a later request using
that token cannot pass login admission. For a known pending request, cancellation
waits behind that account's original operation before acknowledging. A final
pre-acquisition check refuses canceled work. If acquisition already happened,
abort verifies/releases that exact lease without publishing an unentered save.
Thus an acknowledgement proves no pending request can acquire afterward.

Completed/canceled token records remain for this service process's lifetime.
They are not a crash journal and are not evicted after an arbitrary token count.
The raw native authentication message is discarded when its operation finishes;
token history retains no plaintext password or save payload.
The world ignores obsolete-token and duplicate login replies, never admits a
late success while cancellation is pending, and only accepts logout ack for the
exact inactive player's buffered token. Tokenless old human acknowledgements
cannot delete a newer headless save buffer. An unentered cancellation may finish
while an unrelated older human logout buffer for that username remains pending.

## Review correction: strict SQLite release

The pin's `src/db/dialect/NodeSqliteDriver.ts:102` catches SQLite errors and returns
an empty, zero-affected-row result (`:117`), including for transaction commands.
`executeTakeFirstOrThrow()` is therefore insufficient proof of UPDATE or COMMIT.
The supported headless handler uses a short-lived strict `node:sqlite` connection
**inside the same authoritative login service**, against the same protected
native db.sqlite. No sidecar or account-schema migration is introduced.

The native authentication path records the account ID, username, profile, node
and exact login_time before its ownership write, protects uncertain SQL outcomes,
and verifies the resulting row before sending success. Release takes SQLite's
`BEGIN IMMEDIATE` write lock, then verifies all of those fields and the latest
native session UUID for that account/profile. The UUID check detects another
session on the same world and within the same second, which login_time alone
cannot distinguish. Native `session` rows are history; account_login is ownership.

Under the lock, the handler publishes/fsyncs the validated native save, updates
the exact account/profile/world/stamp row, requires **one changed row**, reads
back logged_in=0/login_time=NULL, and successfully commits. Only then does it
record token completion, remove the in-memory lease and acknowledge. A failed
BEGIN, write, zero-row UPDATE, verification or COMMIT retains protection. If the
file already published, rollback leaves a newer valid file and the original DB
ownership; the identical save can be retried safely. A lost acknowledgement is
idempotent only with the same token's recorded completion and matching context.

## Review correction: overlay transaction

The stopped installer preflights pins, full source/module hashes, boundaries,
types and backup destination; retains a complete private backup; and snapshots
every affected file before writing. Ordinary failures automatically restore the
previous bytes/permissions (and removed files), remove only newly created managed
files, preserve unrelated files, and verify restoration. Failure of restoration
raises an aggregate error and leaves `.hallumina-playerbot-install-failed.json`,
which blocks startup until a stopped repair succeeds. CLI verification also
compares protected account/save/registry/credential/RSA state before and after.

Recognized hashes for the original PR5 v1 installation permit a validated update;
unknown edits still fail closed. Crash/power-loss atomicity is not claimed.
Startup rejects mixed or incomplete executable versions; operators retain the
backup and repair only staged code, preserving newer character progression.
