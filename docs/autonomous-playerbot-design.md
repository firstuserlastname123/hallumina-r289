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
