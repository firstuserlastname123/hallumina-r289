# Optional Tutorial Island skip

After accepting character appearance, a new player can talk to the RuneScape
Guide and answer “Do you want to skip the tutorial?” with “Yes please.” or
“No, thank you.” This works with `node.production=true`, `node.debug=false`
and normal authenticated login. No fixture flag, staff permission or command is
needed. The runtime template now defaults to production mode; authenticated
account setup remains the separate documented `accounts.mjs init` step for a
**new** world.

The guide offers the choice only at
`^newbie_basics_instructor_designed_character` (`%tutorial=1`) on Tutorial Island,
before the first guide conversation is completed. Declining runs the original
welcome sequence, advances to stage 4 and allows the ordinary door interaction
to advance to stage 10. Later tutorial stages and completed characters are not
eligible. A player who closes the initial conversation before finishing it can
talk again while still at stage 1. The Yes branch rechecks both state and location
after the suspended dialogue, then tail-jumps to the original
`[label,tutorial_complete]`. It cannot fall through into the welcome dialogue.

The shared upstream completion contract closes tutorial/main interfaces, sets
the permanent tutorial variable to 1000, teleports to 3222,3222,0, clears the
inventory and worn items, grants 18 standard starter inventory entries, clears
the bank and puts 25 coins there. It restores current stats toward their base
levels (it does **not** reset earned XP), initializes normal tabs, updates player
interfaces and logs completion. These destructive inventory/bank effects are why
only the initial state is eligible. No completion code, account permissions,
authentication, save schema, quests or global skip command is changed.

## Overlay and playerbot contract

[`hallumina/tutorial-skip.mjs`](../hallumina/tutorial-skip.mjs) replaces exactly
the development-only skip block in the **staged**
`content/scripts/tutorial/scripts/guides/runescape_guide.rs2`. It checks the
entire original guide's SHA-256 against Content `a6080908`, accepts only the
exact original or exact overlaid file, and verifies the unchanged tutorial
completion file's hash. It refuses unexpected edits and symlink/hardlink aliases.
The post-choice guard is the only extra script logic. There are no new labels,
ID mappings or persistent variables.

`runtime.mjs prepare` applies the overlay after archiving the pinned sources.
`runtime.mjs build` applies it again before the normal build; an already-applied
overlay is a no-op. The three Git submodules, their pins, and source checkouts
remain unchanged. Unexpected upstream changes require a reviewed overlay update.
The optional runtime file `hallumina-content.json` contains
`{"tutorialSkip":false}` after an explicit disable; later builds respect it.
An absent file means enabled. Starting an older prepared world does not silently
patch or rebuild it; use the deployment command below.

Playerbot provisioning still invokes the **same unchanged native completion
label**, only when creating a new character. Generated saves already have
`tutorial=1000`, so the player-facing guide cannot complete them again. Resume,
audit, account authentication, provisioning digests and progressed saves keep
their existing meaning. No population activation or autonomous gameplay is added.

## Deploy to an existing Ubuntu VirtualBox world

Perform this during maintenance, on the VM's local filesystem as the world
owner. This procedure supports an existing Hallumina runtime at the same three
pins. Keep enough free space for a complete runtime copy. It does not run init,
migrations, key generation, account provisioning or a full cache clean.

1. Log players out normally, stop the service/launcher and wait for
   `Server shutdown complete` and exit 0. Stop any service manager that would
   restart it. Check processes and `ss -ltn` for all configured ports. Retain
   the old checkout/release as well as the backup. Never delete a stale lock
   without checking processes/listeners. Keep other filesystem writers stopped.
2. In a separate checkout, obtain the reviewed feature commit, initialize pinned
   submodules with `git submodule update --init --recursive`, then run
   `bash scripts/install.sh` and `node scripts/verify-upstreams.mjs`. Do dependency
   installation only while the world is stopped. For a runtime whose
   `engine/node_modules` link points to the older checkout, keep that checkout's
   matching frozen dependencies available; the pins and dependency locks match.
3. Set the **existing** external runtime path and run the following from the new
   parent checkout. Choose a new, private backup destination outside the world:

   ```sh
   export HALLUMINA_RUNTIME_DIR=/absolute/existing/hallumina-world
   node scripts/tutorial-skip.mjs enable /absolute/private-backups/world-before-skip
   node scripts/verify-deployment.mjs  # if rs2b0t was deployed
   ```

   The command verifies runtime pins, existing packed assets, stopped listeners,
   the operation lock and exact tutorial sources **before** applying the patch.
   It copies the complete stopped world first, including `engine/db.sqlite`
   and any journals, `engine/data/players`, playerbot registry/staging/credential
   key, RSA pair, world configuration, content and published client/cache assets.
   Only shared `engine/node_modules`, disposable `rs2b0t-build-*` staging and the
   operation lock are excluded. Backups contain secrets: keep 0700 directories,
   encrypt transfers and do not commit them. Existing backup paths are refused.
4. The command applies the source overlay and calls the pinned
   `tools/pack/Compiler.ts::runServerCompiler` with existing packed type
   definitions and ID maps. Its JAG writer rewrites exactly
   `engine/data/pack/server/script.dat` and `script.idx`. It also records the
   `hallumina-content.json` setting. It does **not** rebuild the client cache,
   maps, configuration types, pack ID maps, public bundles or CRCs. No native
   database, player save, bot database/key, RSA key or world configuration is
   written. Do not run `clean`, `accounts.mjs init`, database reset or runtime
   preparation against this world. On compilation failure the command restores
   the previous guide, both script files and setting; it leaves the full backup.
5. Restart using the new checkout's `node scripts/runtime.mjs start` (or update
   the service's launcher path). Check normal readiness and existing account
   login, then verify the optional dialogue with a deliberately new account.
   Keep production true, debug false and authentication enabled. Existing saves
   load normally; there is no character conversion or replay of completion.

The executable checks cover a disposable Linux world. No connection or deployment
to the existing Ubuntu VM has been made. For an interrupted/killed deployment,
keep the world stopped and either rerun enable after inspecting sources or use
the rollback below; do not start with an uncertain pair of compiled files.

## Disable and rollback

To remove the choice while retaining **current** progression, stop normally and
run:

```sh
node scripts/tutorial-skip.mjs disable /absolute/private-backups/world-before-disable
node scripts/runtime.mjs start
```

This restores the exact upstream guide, recompiles server scripts and persists
the opt-out so future normal builds keep it disabled. In production the guide
then offers the original tutorial. Characters already completed remain completed,
with their current belongings and progression; no completion action is undone.
Enable/disable can be repeated, each time using a new backup destination.

For a full pre-deployment rollback **before reopening the world to players**,
restore the complete backup into a different new external directory:

```sh
export HALLUMINA_RUNTIME_DIR=/absolute/NEW/restored-world
node scripts/restore.mjs /absolute/private-backups/world-before-skip
node scripts/verify-deployment.mjs  # if included in the snapshot
node scripts/runtime.mjs start
```

Keep the old world stopped, preserve its directory and point the service at the
restored directory. Restore refuses overwrite, reconnects dependencies and checks
SQLite integrity. Full snapshot rollback returns **all** state to backup time;
after players resume, use the content-only disable command to preserve their
new progress. Never mix old account databases, saves, keys and bot registries or
copy a snapshot over an active world.

Use the retained old release for a full feature rollback. If continuing with the
new release after restoring an older snapshot without `hallumina-content.json`,
run disable before a later build to persist the opt-out; absent settings default
to enabled in the new build workflow.

## Acceptance

After the locked install, with other worlds stopped:

```sh
node --test scripts/tutorial-skip.test.mjs scripts/guards.test.mjs scripts/playerbots.test.mjs
HALLUMINA_RUNTIME_DIR=/tmp/NEW-tutorial-world node scripts/tutorial-acceptance.mjs
HALLUMINA_RUNTIME_DIR=/tmp/NEW-playerbot-world node scripts/playerbot-acceptance.mjs
```

The tutorial harness uses original rs2b0t browser clients as native protocol
drivers, real first-login provisioning and supported appearance/NPC/dialogue/
movement/logout packets. It never injects completion state into new Yes/No
characters. The completed-character test explicitly uses a disposable native API
fixture to add XP/items/bank/quest state and put a completed character beside the
guide. Interpreter probes change state/location **while the choice is suspended**
to test the recheck. These probes are test-only and inaccessible to the launcher.
All credentials, authoritative save snapshots, screenshots and stage logs remain
private outside Git. It verifies full backup contents, allowed write paths,
repeated deployment, opt-out across builds, restore and restart comparisons.
The existing playerbot harness separately exercises provisioning, audits,
generated account authentication, restart, native client and actual MultiBox.
See [executed results](tutorial-skip-validation.md) for outcomes and limits.

The old `HALLUMINA_UPSTREAM_TUTORIAL_FIXTURE=1` launcher flag remains only for
historical development-mode regression work on disposable accounts. Upstream
development mode grants developer privileges; ordinary players never need it.
Current script acceptance uses the production guide choice throughout.
