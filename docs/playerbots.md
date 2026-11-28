# Persistent playerbot foundation

Hallumina provisions ordinary upstream accounts and native r289 characters,
without logging the population in. There is no gameplay controller, chat agent,
trading loop or scheduler in this change. All three upstream pins stay unchanged.

## Tutorial dependency

The original work plan calls the tutorial skip PR #3, this foundation PR #4 and
activation PR #5. GitHub assigns actual PR numbers; those planned sequence numbers
do not reserve repository PR numbers. Follow the change titles when reconciling
the dependency.

The proposed PR #3 production Tutorial Island skip is **absent** from `main` at
`ef073dca06fb373a71ccf974fadf4d09170b0d71`; GitHub also returned 404 for PR #3
when implementation began. This PR does not add that player-facing feature.
Offline character provisioning executes the existing packed
`[label,tutorial_complete]` in pinned Content, with production enabled and staff
level zero. Before combining this work with PR #3, verify that its skip delegates
to that same label (or update this integration to its reviewed common initializer)
and rerun both acceptance commands. Compatibility with an absent PR is not claimed.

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
writes. A running launcher or occupied listener refuses provisioning.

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
nor bans/deletes its genuine account. There are no deletion/reset commands.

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

The small run provisions 25 bots, tests collisions/atomic rollback/interruption,
preserves non-bot fixtures, checks all saves and audit immutability, logs a
generated account into the ordinary client protocol, sends one manual native
step, logs out, restarts the whole server and compares authoritative state. It
also reruns native-client, incorrect-password and actual two-profile MultiBox
acceptance without changing the original client/library. It uses a private
disposable credential file solely for those existing browser regressions.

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

| Concern | A: server-managed entities | B: lightweight protocol clients |
| --- | --- | --- |
| Authentic mechanics | Native Player, RuneScript, queues, collision, skills and combat | Same server mechanics through ordinary packets |
| Compatibility | Requires a narrow lifecycle integration with this pin | Requires complete r289 handshake, RSA, ISAAC and state tracking |
| Memory/CPU | Avoids client scene/cache decoding, socket and packet work; normal server simulation remains | Adds per-session protocol/state work; can avoid browser rendering but cannot omit necessary state |
| Save integrity | Must use login-service ownership, native save/flush and normal logout; never a parallel game state | Existing account service/save flow already owns sessions |
| Concurrent bots | Shares 2,046 usable world slots with humans; scheduler must leave headroom | Same world limit plus sockets, buffers and client runners |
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
Start with 10–25 active players and measure tick duration, RSS, NPC load,
observer density and save latency. Neither 1000 stored characters nor an
engine slot limit establishes that 1000 concurrent simulated players will meet
the 600ms tick budget. Option B remains a useful independent protocol test tool
if a stable server lifecycle extension proves impractical.
