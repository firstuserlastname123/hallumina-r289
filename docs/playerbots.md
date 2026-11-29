# Persistent playerbot foundation

This page describes the stopped-world provisioning foundation. The separate
[single autonomous pilot](autonomous-playerbots.md) now supplies the explicit,
default-off runtime lifecycle; provisioning commands and registry eligibility
alone still activate zero characters. The roadmap below records the foundation's
original proposal, not settings consumed by the pilot.

Hallumina provisions ordinary upstream accounts and native r289 characters,
without logging the population in. There is no gameplay controller, chat agent,
trading loop or scheduler in this change. All three upstream pins stay unchanged.

## Tutorial dependency

The original work plan calls the tutorial skip PR #3, this foundation PR #4 and
activation PR #5. GitHub assigns actual PR numbers; those planned sequence numbers
do not reserve repository PR numbers. Follow the change titles when reconciling
the dependency.

The [production Tutorial Island skip](tutorial-skip.md) delegates to the same
unchanged `[label,tutorial_complete]` used by native offline provisioning. Both
paths use production mode, normal authentication and staff level zero. The guide
requires initial post-design state 1 on Tutorial Island and rechecks it after the
choice. Generated characters already have permanent tutorial state 1000, so the
guide cannot grant them starter supplies again. Resume and audit never replay
completion against a ready character. See [the combined acceptance evidence](tutorial-skip-validation.md)
for player-facing and foundation regression results.

## Identity catalog

The complete [1,000-name catalog](../hallumina/playerbots/catalog.json) records the
chosen spelling, upstream display name, canonical username and archetype.
[The generator](../scripts/generate-playerbot-catalog.mjs) uses hundreds of
hand-curated stems, a fixed xorshift seed and at most one alternate per stem.
Alternates use familiar numerical suffixes and compact spellings, rather than a
single repeated NPC prefix. Ordinary personal names, fantasy names, misspellings,
bank chatter and skill/PK names are included. No real account names were scraped.

| Preference | Catalog count |
| --- | ---: |
| Combat | 180 |
| Skiller | 180 |
| Merchant | 100 |
| Adventurer | 130 |
| Ordinary | 160 |
| Casual | 120 |
| Social | 80 |
| Wilderness | 50 |

Validation imports the pinned `engine/src/util/JString.ts`, including `toBase37`,
`fromBase37`, `toSafeName` and `toDisplayName`. Names have 1–12 characters, only
ASCII letters/digits/internal single spaces, no leading/trailing separators,
and distinct base-37 values. Canonical names use lowercase and underscores;
the game uses upstream title casing. Random selection shuffles eligible names
using a seed. Once reserved, an identity's username never changes. Archetypes,
home regions, activity preferences and personality IDs are future preferences;
they grant neither skills nor restrictions. All initial positions are Lumbridge,
regardless of the preferred future home region.

```sh
node scripts/generate-playerbot-catalog.mjs --check
node --test scripts/playerbots.test.mjs
```

## Persistence and accounts

| Location, relative to the external runtime | Authority |
| --- | --- |
| `engine/db.sqlite` | Pinned upstream account/authentication schema |
| `engine/data/players/main/<canonical>.sav` | Native skills, XP, items, bank, quests, position and permanent variables |
| `playerbots/registry.sqlite` | Hallumina identities, preferences and provisioning journal |
| `playerbots/credentials.key` | Private 32-byte AES key; back up with the registry |
| `playerbots/staging/` | Private native saves awaiting exclusive publication |
| `playerbots/quarantine/` | Incomplete staging bytes retained during crash recovery |

[schema.sql](../hallumina/playerbots/schema.sql) is registry migration version 1.
It contains `batch`, `batch_item` and `playerbot`. The latter has a UUID, unique
upstream account ID and canonical name, display name, archetype, initial appearance
JSON, home, activity JSON, future personality ID, creation/activation timestamps,
enabled flag, dormant automation state, provisioning state, relative save
reference, initial-save digest and account ownership fingerprint. Initial
appearance and save digest are provenance, not a copy of mutable character state.
Future in-game appearance/progression changes belong in the native save.

No upstream migration or account column is added. Existing schema version 1 is
validated; unknown/partial registry schemas fail closed. Native migrations are
the existing `accounts.mjs init` responsibility on **new** worlds. Existing
worlds must already have their reviewed upstream schema. This command never
initializes, resets or silently migrates an existing account database.

Accounts receive 20 independently random lowercase alphanumeric password
characters (about 103 bits of entropy), hashed with the pinned `bcrypt-ts`
lowercasing/cost-10 flow used by `LoginServer.ts`. Staff level is explicitly zero;
membership follows the configured world. Credentials are AES-256-GCM encrypted
in metadata, authenticated against the UUID and username. Only a private local
runner/acceptance API decrypts them; no administrator command prints passwords.
Directories are 0700; generated registry/key/staging/save files are 0600.
No generated secret, save or database belongs in Git.

Removing metadata does not remove or demote a character: its upstream account
and authoritative save remain usable through ordinary authentication. Losing the
AES key prevents future password retrieval; restore the matching backup rather
than generating a replacement key for existing identities.

## Administrator commands

Use Node 24 or newer after the normal frozen installation. Set the absolute
external runtime path in each shell. The runtime must be stopped, authenticated,
production=true, debug=false, profile=main, with SQLite, no verbose SQL logging,
and matching pinned source/cache. All commands acquire the existing operation
lock and check all configured listeners. Native online flags must be clear before
writes. A running launcher or occupied listener refuses provisioning, enable
and disable operations. Enable/disable require an existing registry and a UUID;
they do not initialize a new population database.

```sh
export HALLUMINA_RUNTIME_DIR=/srv/hallumina/world
node scripts/playerbots.mjs preview --count 25 --seed first-population
node scripts/playerbots.mjs preview --count 10 --archetype skiller
node scripts/playerbots.mjs create --batch first-population --count 25 --seed first-population
node scripts/playerbots.mjs resume --batch first-population
node scripts/playerbots.mjs list
node scripts/playerbots.mjs list --archetype skiller --status enabled
node scripts/playerbots.mjs list --status pending
node scripts/playerbots.mjs audit
node scripts/playerbots.mjs disable --id UUID_FROM_LIST
node scripts/playerbots.mjs enable --id UUID_FROM_LIST
```

`create` requires an explicit stable batch ID and count. A repeated batch resumes
its original selection; it never selects replacement names or adds another
batch's characters. Conflicting count/seed/archetype options are rejected.
`resume` needs only its batch ID. A new batch requests that many **additional**
available names; use a fresh world and count 1000 to test the entire catalog.
Preview excludes canonical account/save collisions, bot identities and pending
reservations. It creates no registry, account, save or permanent reservation.

Results distinguish newly successful identities, existing ready identities,
skipped late collisions and failed operations. Failed create/resume and unhealthy
audit return exit 1. Listing supports enabled/disabled/pending/ready filters.
Disable affects eligibility for future automation only; it neither logs in a bot
nor bans/deletes its genuine account. Enable verifies registry ownership, ordinary
account permissions, current ban status and the native save before changing only
`enabled`. Repeated enable is harmless; a corrupt/missing save, unfinished identity,
changed account or currently banned account refuses enable. It never clears a
ban, changes credentials/permissions, updates activation timestamps or starts a
session. An enabled identity remains dormant. There are no deletion/reset commands.

## Native character initialization

[native.mjs](../hallumina/playerbots/native.mjs) runs inside a prepared engine
directory using its original imports, packed definitions and RuneScript runtime:

1. `PlayerLoading.load(name, emptyPacket, null)` initializes a native new player,
   including level 10 Hitpoints/1,154 XP and level 1/zero XP in other skills.
2. Valid enabled ID kits are selected per gender and body part from `IdkType`;
   colors come from `Player.DESIGN_BODY_COLORS`. The upstream
   `IdkSaveDesignHandler` validates and applies the design, including the female
   jaw exception.
3. The existing tutorial-completion label runs through `Player.runScript` with
   protected access. It teleports to 3222,3222,0, sets tutorial=1000, gives the
   pinned 18 starter inventory entries, clears worn equipment and creates the
   ordinary 25-coin starting bank. It grants no artificial XP or staff rights.
4. `Player.save()` serializes the character. `PlayerLoading.verify/load` and
   a full native state comparison validate the bytes before provisioning.

There are no handcrafted binary fields. No world tick loop, browser, client socket
or persistent player slot is started by the generator. Transient native Player
objects are serialized one at a time and cleaned up. Packed map data is loaded
once per batch so native teleport validation runs normally. Human-facing login
defaults still run in the native login RuneScript on the first real session.

## Transactions and interrupted operations

An exclusive batch reservation records selection before work begins. For each
identity the provisioner rechecks **all** canonical native usernames and save
filenames (including other profiles/case/space spellings). It uses plain INSERT,
never an account upsert. The native account and pending metadata are committed
together using SQLite ATTACH and `BEGIN IMMEDIATE`, FULL synchronization and
DELETE journals. WAL is refused rather than silently converted. Both databases
and the save staging/publication paths must share the runtime filesystem.

After the account/metadata transaction, the provisioner fsyncs a private staging
save, publishes it with an exclusive hard link, fsyncs the save directory and
marks the metadata ready. Existing target files are never replaced. Directory
creation is also synchronized. A ready character's save is never regenerated
or compared with its initial digest after gameplay.

Resume validates every ready identity's account and current save through the
original r289 checksum verification and loader in one batch. It checks complete
payload consumption, native fields and lossless native serialization for current
version-7 saves. A progressed save is compared only with its own native decode/
encode, never with its original provisioning hash. XP, inventory, equipment, bank,
quests and position may all change normally. Invalid ready saves count as failed,
not existing/healthy, and are never overwritten or regenerated. Enable and audit
use that same native validation path.

All state/save paths are checked from their entire directory ancestry using
`lstat` and `realpath`, including the requested runtime spelling before CLI
canonicalization. Parent traversal, existing/dangling/nested symlinks, non-directory parents,
paths outside the selected runtime, aliased databases and replaced directory
inodes are refused. Linux directory descriptors anchor file operations, directory
and file opens use `O_NOFOLLOW`, and checks repeat after asynchronous hooks/native
helpers and before transactions/publication. A checked save is read through its
descriptor and passed as bytes to the native validator. Existing save targets are
still protected by exclusive hard-link publication. Unsafe-path failures also
skip the database error journal rather than risk redirecting that write.

Use an administrator-owned local Linux runtime with no other filesystem writers
during the locked operation. Descriptor anchoring and replacement checks close
the observed symlink/replacement gaps; they do not sandbox a hostile process with
the same owner/root privileges. In particular, SQLite owns its journal filenames
and a privileged process can move open directories or change mount points. Do
not move, replace or externally edit runtime directories while a command holds
the operation lock. No unsafe path is automatically repaired.

| Interruption | Retry behavior |
| --- | --- |
| Before account transaction | Same reserved name remains eligible in that batch |
| Account or metadata insert fails | Both inserts roll back; retry same reservation |
| Pending account, no stage/save | Regenerate from stored appearance using pinned native APIs; require matching initial digest |
| Partial staging write | Preserve in quarantine, regenerate only the owned stage, require matching initial digest |
| Stage complete, target absent | Validate digest and publish exclusively |
| Target published, still pending | Require exact initial digest, then mark ready |
| Ready with retained valid stage | Remove only that owned stage; leave native save untouched |
| Ready save missing/corrupt, account hash/ID changed, pending target differs | Refuse repair/overwrite; audit and restore/review the matching stopped backup |

These boundaries avoid duplicate accounts on retries. Filesystem publication is
not part of SQLite's transaction; a pending identity is intentionally visible to
audit during recovery. Keep the world stopped until the batch finishes and audit
passes: a user logging into an unfinished character would make safe automatic
recovery impossible. Do not bypass/remove a live operation lock.

Audit opens both databases read-only, does not migrate or repair, runs integrity
and foreign-key checks, checks native account ownership/ordinary permissions,
save references, encrypted credential validity, pending/orphan reservations,
missing/invalid saves and staging leftovers. Every available bot save is checked
through the original checksum and native loader plus valid design, coordinate,
XP and item checks. Quarantine count is informational. Accounts without metadata
are reported as unregistered, not presumed to be bots; after manual metadata
loss there is no reliable way to distinguish such a character from a human.

## Safe Ubuntu deployment, backup and rollback

1. Take a reviewed clean checkout on `main` plus this feature, initialize exact
   submodule pins, and run `bash scripts/install.sh`. Do not copy a disposable
   test runtime over the existing Ubuntu world.
2. Stop the normal world launcher, wait for its native saved-state shutdown and
   verify all configured listeners and account online flags are clear. Preserve
   existing accounts, RSA keys and saves. Investigate stale locks/online flags;
   these tools deliberately do not clear them.
3. With the existing runtime selected, use
   `node scripts/persistence.mjs backup /absolute/new/private-backup`.
   The complete snapshot includes the registry, key, databases and saves. Keep
   both backup and parent directory private; the snapshot contains credentials.
4. Preview, create a small batch under an explicit ID, audit, then start the
   normal launcher. This PR activates zero accounts. Provision more batches only
   after validation, while stopped again.
5. On an interruption, keep the world stopped, inspect the error, then resume
   the original batch. For rollback, stop the world and restore the **complete
   matching** backup into a new external runtime using `scripts/restore.mjs`;
   verify it and switch the service to that directory. See [gameplay persistence
   procedures](gameplay.md). Never restore only metadata or only the native DB,
   and never overwrite a world containing newer human progression. Retain the
   failed runtime for comparison rather than deleting accounts to undo a batch.

```sh
HALLUMINA_RUNTIME_DIR=/srv/hallumina/restored-world \
  node scripts/restore.mjs /absolute/private-backup
HALLUMINA_RUNTIME_DIR=/srv/hallumina/restored-world \
  node scripts/playerbots.mjs audit
```

There is no production deployment in this PR. Existing non-SQLite backends,
profiles other than main, multiple login servers sharing an account database,
WAL databases and distributed filesystems require separate integration work.

## Reproducible acceptance

Both commands require a **new** external path. They refuse existing runtimes
before changing keys, DBs or saves. Ports must be free; run the worlds sequentially.

```sh
node --test scripts/guards.test.mjs scripts/playerbots.test.mjs
HALLUMINA_RUNTIME_DIR=/tmp/hallumina-playerbot-small \
  node scripts/playerbot-acceptance.mjs
HALLUMINA_RUNTIME_DIR=/tmp/hallumina-playerbot-bulk \
  node scripts/playerbot-acceptance.mjs --bulk
```

For a standalone integration run before the full scenarios, choose another
unused external path, prepare/build/migrate it, then add the test-only marker
and invoke the suite. The suite refuses existing accounts, saves or a registry
before running any mutating subtest:

```sh
export HALLUMINA_RUNTIME_DIR=/tmp/hallumina-review-integration
node scripts/runtime.mjs prepare
node scripts/runtime.mjs build
node scripts/accounts.mjs init --offline-sql
node --input-type=module -e 'import fs from "node:fs"; fs.writeFileSync(process.env.HALLUMINA_RUNTIME_DIR + "/playerbot-acceptance-marker.json", JSON.stringify({purpose:"fresh-playerbot-acceptance"}), {flag:"wx",mode:0o600});'
node --test scripts/playerbots.integration.test.mjs
```

The small run provisions 25 bots, tests collisions/atomic rollback/interruption,
preserves non-bot fixtures, checks all saves and audit immutability, logs a
generated account into the ordinary client protocol, sends one manual native
step, logs out, restarts the whole server and compares authoritative state. It
also reruns native-client, incorrect-password and actual two-profile MultiBox
acceptance without changing the original client/library. It uses a private
disposable credential file solely for those existing browser regressions.
The review regressions also replace directories with symlinks before open and
immediately before publication, accept a natively serialized progressed bot,
refuse checksum/structural corruption during resume and enable without rewriting
the save, and exercise enable through both its API and CLI (including repeats,
unknown IDs, the operation lock, bans and staff permissions). Only newly created
disposable bot fixtures are modified to simulate progression or corruption;
ordinary non-bot account/save fixtures remain unchanged.

The separate bulk run provisions all 1000, validates every save and metadata row,
retries without duplication, restarts the server twice with **zero** population
sessions, compares identity/save hashes and checks an ordinary non-bot account
and native save. Private logs, result JSON and screenshots live next to each
runtime under `<runtime>-evidence`. These ephemeral files are not required to
reproduce the tests. Actual results and limitations are in
[playerbot validation](playerbot-validation.md).

## Future runtime recommendation

Recommend **Option A: server-managed Player entities**, as a separately reviewed
PR #5 integration. This pin already separates simulation from client transport.
The foundation supplies stable accounts, native saves and dormant metadata for
that work. This is a source-backed feasibility recommendation, not a working
activation or concurrency claim.

### Stored, enabled and active populations

These states are separate:

| State | Meaning in this foundation |
| --- | --- |
| Stored | Up to 1,000 persistent identities, genuine accounts and native saves; offline progression survives restarts and hours/days without a session |
| Enabled | The administrator permits future scheduling; account bans, permissions, save validity and session ownership still gate eligibility |
| Active | A future lifecycle has successfully registered the character in the normal world and allocated a player slot; no foundation command does this |

This PR stores the population and manages eligibility. It implements no scheduler,
activation/deactivation lifecycle, slot management, movement or autonomous world
simulation. All identities remain dormant here, even after `enable`.

### Proposed scheduler configuration for the next PR

The following is a design contract, not configuration consumed by this PR:

```json
{
  "storedIdentities": 1000,
  "automaticActivation": false,
  "initialTarget": 50,
  "activationBatchSize": 10,
  "activationIntervalMinutes": 10,
  "maxActive": 100
}
```

The **100 simultaneously active bots** in this example are an initial operating
target and the limit for that starting configuration, not an architectural
ceiling. The future scheduler must support configurable population targets
potentially reaching **1,000 active bots**, subject to measured capacity, available
identities, native player slots and reserved human headroom. Raising the target
requires staged validation; neither 100 nor 1,000 is established safe capacity.
Running all 1,000 is not the default, and changing a target must not immediately
activate the additional population.
With automatic activation disabled, server initialization activates **zero**
bots. Only after an administrator explicitly enables future automatic activation
and the pilot/health gates pass should startup admit up to the configured 50
eligible characters. After ten minutes of stable operation, admit at most ten
more, repeating 50 → 60 → 70 → 80 → 90 → 100 for the initial profile. Higher
configured targets must use the same gradual admission policy. Reset the stable
interval after each admission batch; delays and failures must not accumulate a burst of overdue
activations. Stop below the target when too few eligible accounts or slots exist.

Fifty is a proposed operating target, **not tested safe capacity**. First validate
one server-resident player and its normal save/logout path, then use an explicitly
small pilot configuration such as initialTarget=1, activationBatchSize=1 and
maxActive=5. Measure those controlled batches before permitting the larger
50/10/100 profile. This foundation's browser sessions and 1,000 stored-character
test do not validate 50, 100 or 1,000 autonomous players.

### Admission, health and pressure handling

Before every startup admission and later batch, the scheduler must evaluate a
recent measurement window with configurable thresholds and human-player headroom:

- Average **and p95** world-tick duration, plus frequency/severity of overruns
  against the approximately 600 ms tick interval. An acceptable mean cannot
  hide long tail stalls.
- CPU utilization and process RSS/memory consumption, including host/container
  memory limits and remaining capacity.
- Native player-slot availability, reserved capacity for humans and in-flight
  activations. Active bots plus pending admission reservations must never exceed
  the configured maxActive, even when activation requests overlap. Validate that
  target against the engine's usable slots and required human headroom.
- Local player density, including configurable bot limits per zone/region,
  human-player concentrations and observer/update costs. A healthy global count
  does not justify crowding a single bank, training area or spawn region.
- Pending saves and login/logout operations, account-session exclusivity and
  readiness of the world/login service.
- Unhandled bot errors and recent failed activations; repeated failure must
  back off that identity rather than repeatedly retry it every tick.

Missing/stale metrics or a failed gate delay additional activation. Thresholds
must be calibrated with the pilot measurements; this PR assigns no untested
safe CPU/RSS/p95 values. Keep errors/failed sessions separate from target shortfall
so the scheduler cannot compensate for an error storm by rapidly admitting more.

Admission throttling must separately limit batch size, login rate and concurrent
in-flight activations. Reaching a higher configured target, including a potential
1,000, must not bypass those limits or replay missed batches in a burst. Pause
admissions whenever performance, save/session backlogs or density gates fail;
resume gradually only after the recovery window passes. Density controls should
defer admissions to crowded regions or choose eligible offline characters in
less crowded saved locations, while retaining each character's native progress.

For sustained pressure, the next lifecycle should select bots for graceful
deactivation through normal logout, native serialization/save flushing and login-
service acknowledgement. Respect gameplay logout restrictions; do not discard
state or replace a save to free a slot. Count a bot's capacity reservation until
deactivation/save completion, and stop admissions while saves/logouts back up.
Use different overload/recovery thresholds (hysteresis), a stable recovery window,
per-identity retry backoff and minimum session/cooldown periods to avoid login/
logout churn when performance fluctuates. The administrator must be able to stop
further automatic admissions independently of an identity's enabled flag.

### A changing population over time

The scheduler should eventually vary session lengths and activity by time of day,
let bots log off after completing activities, and select eligible offline
characters as others leave. Fair/weighted selection can account for recent
sessions, cooldowns, archetype preferences and home regions instead of keeping
a permanently fixed online cohort. Previously progressed characters are reused;
rotation does not create accounts, rename identities, reset XP/items/quests or
reinitialize saves. Offline periods of hours or days are normal.

Choose characters whose saved locations/preferences produce varied starting
regions; a preferred home is not permission to teleport/reset a progressed
character at login. Use normal future gameplay for travel. Bans, disabled flags,
corrupt saves and accounts already controlled by a human client remain ineligible.
The configured active-population limit, admission throttles and density gates
apply during rotation, startup, recovery and manual future activation requests.
Implementation of these policies belongs to the next PR.

| Concern | A: server-managed entities | B: lightweight protocol clients |
| --- | --- | --- |
| Authentic mechanics | Native Player, RuneScript, queues, collision, skills and combat | Same server mechanics through ordinary packets |
| Compatibility | Requires a narrow lifecycle integration with this pin | Requires complete r289 handshake, RSA, ISAAC and state tracking |
| Memory/CPU | Avoids client scene/cache decoding, socket and packet work; normal server simulation remains | Adds per-session protocol/state work; can avoid browser rendering but cannot omit necessary state |
| Save integrity | Must use login-service ownership, native save/flush and normal logout; never a parallel game state | Existing account service/save flow already owns sessions |
| Concurrent bots | Shares 2,046 engine slots with humans; initial operating target 100, configurable potentially toward 1,000 with gradual/throttled admission, density controls and human headroom | Same configured population, density and world limits plus sockets, buffers and client runners |
| Chat/trading | Must invoke normal protected interaction/scripts and social/session services | Can issue ordinary chat/trade packets once the relevant state model is implemented |
| Troubleshooting | Direct entity/script inspection, but lifecycle/timeout mistakes affect the server | Packet traces and isolated client processes, but protocol/state bugs add another layer |

Specific pinned evidence:

- [`PlayerLoading.ts:24`](https://github.com/LostCityRS/Engine-TS/blob/ddd01b3f32f0a04a18f05a468da962f57d0a1708/src/engine/entity/PlayerLoading.ts#L24)
  explicitly constructs a base `Player` when the socket is null and a
  `NetworkPlayer` otherwise. Both load the identical save representation.
- [`Player.ts:2254`](https://github.com/LostCityRS/Engine-TS/blob/ddd01b3f32f0a04a18f05a468da962f57d0a1708/src/engine/entity/Player.ts#L2254)
  drops outgoing messages for a player without a connected client; `NetworkPlayer`
  contains packet decoding/encoding. Simulation methods remain on base Player.
- [`World.ts:690`](https://github.com/LostCityRS/Engine-TS/blob/ddd01b3f32f0a04a18f05a468da962f57d0a1708/src/engine/World.ts#L690)
  processes every registered player's scripts, queues, timers, interactions,
  movement and energy; output encoding at line 1102 is connection-gated.
- [`World.ts:811`](https://github.com/LostCityRS/Engine-TS/blob/ddd01b3f32f0a04a18f05a468da962f57d0a1708/src/engine/World.ts#L811)
  consumes `newPlayers`, rejects duplicates, allocates slots, registers rsbuf,
  the processing bucket and zone, and invokes `onLogin`. The table has 2048
  entries; `getNextPlayerSlot` allocates 1 through 2046. Observer player-info generation uses
  registered entities, not a requirement for each observed entity to own a socket.
- [`World.ts:743`](https://github.com/LostCityRS/Engine-TS/blob/ddd01b3f32f0a04a18f05a468da962f57d0a1708/src/engine/World.ts#L743)
  still times out **all** players by `lastResponse`/`lastConnected`.
  Headless activation needs an explicit lifecycle/heartbeat policy, along with
  safe removal on script errors; simply loading a null-socket Player is insufficient.
- [`World.ts:1602`](https://github.com/LostCityRS/Engine-TS/blob/ddd01b3f32f0a04a18f05a468da962f57d0a1708/src/engine/World.ts#L1602)
  removes slot/zone/collision state and queues native save flushing at line 2365.
  Headless sessions must use the same login-service exclusivity and logout
  acknowledgement, including shutdown, before another normal client can connect.
- [`LoginThread.ts:48`](https://github.com/LostCityRS/Engine-TS/blob/ddd01b3f32f0a04a18f05a468da962f57d0a1708/src/server/login/LoginThread.ts#L48)
  grants development rights when production is false. Future activation must
  stay in normal production mode; null sockets or an existing `NullClientSocket`
  are not permission to bypass authentication/account session ownership.

PR #5 should first activate one ordinary account, register it through that
lifecycle, prove visibility to a human client, one normal interaction and
save/logout/restart, then add bounded scheduling and load measurements.
Start with one active player, then small measured batches before permitting the
proposed 50/10/100 operating profile. Measure tick duration/p95/overruns, CPU, RSS,
NPC load, observer density and save/session latency. Neither 1,000 stored
characters nor the engine slot limit establishes that 50, 100 or 1,000 concurrent
simulated players will meet the 600ms tick budget. Option B remains a useful independent protocol test tool
if a stable server lifecycle extension proves impractical.
