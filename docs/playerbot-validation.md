# Playerbot foundation validation — 2026-11-28

For the subsequent production guide skip and combined foundation regression,
see [tutorial-skip validation](tutorial-skip-validation.md). Statements below
about an absent tutorial-skip PR describe the historical foundation baseline.

The original implementation evidence is retained below. Current PR #3 review
correction runs and the population-design update are recorded in
[Review corrections](#review-corrections).

Executed in external disposable Cloud runtimes using Node 24.22.3, Bun 1.4.5,
locked Engine TypeScript 5.8.3 and rs2b0t TypeScript 5.9.3. No existing Ubuntu
world, production account, production key or real human save was accessed.
All Engine/Content/rs2b0t gitlinks and source trees remain unchanged:

| Component | Exact pin |
| --- | --- |
| Engine-TS r289 | `ddd01b3f32f0a04a18f05a468da962f57d0a1708` |
| Content r289 | `a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe` |
| rs2b0t | `27e57fa331656df5a0d9b7b1cd1f4ec0c44519bb` |

## Executed checks

| Command/check | Actual result |
| --- | --- |
| `bash scripts/install.sh` | PASS; frozen npm/Bun installs, no Content dependency installation |
| `node scripts/verify-upstreams.mjs` | PASS; exact pins, origins, ancestry, index gitlinks and clean submodules |
| `node engine/node_modules/typescript/bin/tsc --noEmit -p engine` | PASS |
| Engine `npm run lint` | PASS; 0 errors, 13 existing warnings |
| rs2b0t `bun run typecheck`, `bun run lint` | PASS |
| Full unmodified rs2b0t `bun test` | **FAIL**; 12,448 pass, 355 upstream skips, 2 known baseline failures, 853 files, 105.10s |
| `node --test scripts/guards.test.mjs scripts/playerbots.test.mjs` | PASS; 8 tests, zero failures/skips; 3.431s |
| Catalog generator `--check` | PASS; reproducible exact 1000 names, requested distribution, upstream base-37 validation |
| Engine native content/cache builds | PASS in each acceptance runtime |
| `runtime.mjs smoke` | PASS; cache/scripts, web/native assets, r289 config, real TCP greeting and graceful saved-state shutdown |
| Original rs2b0t deployment and artifact verification | PASS; native client preserved, matching runtime RSA and deployed asset hashes |

The two full-suite failures are unchanged `JiveDragons paint > every rail label
fits the eight-character rail` and `JiveDragons paint, mid-clue > the Clue section
with a trail running and a park reason stays inside the panel`. The existing
[controlled main/feature baseline comparison](pr2-validation.md#final-pre-merge-jivedragons-baseline-comparison--2026-11-26)
documents their shared module-state cause at the identical pin. This run again
failed those two tests; no upstream test was edited, isolated, skipped or narrowed
to claim an all-green suite. The pin has no packaged Engine unit-test command.

## Initial full 25-account acceptance

```sh
HALLUMINA_RUNTIME_DIR=/tmp/hallumina-pr4-browser1 \
  node scripts/playerbot-acceptance.mjs
```

**PASS**, exit 0, 320.726s. The generator remained in production mode, with debug
disabled, ordinary staff level zero, normal authentication, XP rate 1 and main
profile throughout. No development tutorial fixture or account privilege was
used. Only two generated identities were temporarily used by normal browser
clients; the rest remained offline.

| Phase | Duration | Observed result |
| --- | ---: | --- |
| Fresh prepare/build/exact pinned SQLite SQL | 32.366s | New key pair, pristine DB and native cache |
| Real 25-account integration | 77.692s | 11 Node tests pass; canonical collisions, private credentials, native initialization, batches, retry, three interruption boundaries, atomic rollback, late human collision, filters/disable, audit immutability and human preservation |
| Original client deployment | 16.145s | Published original rs2b0t plus verified native client |
| Login, manual native step, logout | 41.031s | Scene 2, staff level 0, no character-design modal, 3222,3222,0 → 3223,3222,0; client screenshot visually inspected |
| Full restart/relogin/logout | 22.743s | Exact authoritative location, XP/levels, tutorial=1000, every inventory/equipment/bank slot and 214 permanent variables retained except expected native `last_logout` clock |
| Existing browser regressions | 130.698s | Native browser login/logout, bot-client ordinary login/logout and incorrect-password rejection, actual two-profile MultiBox with distinct slots and independent logout/reconnect |

Final read-only audit found 25 ready bot accounts, 25 valid native saves,
2 preserved unregistered account fixtures, zero pending identities/staging files
and zero integrity issues. The synthetic pre-existing save collision fixture
remained byte-for-byte unchanged. Neither a successful cache build nor a title
screen was counted as authenticated gameplay.

Private evidence: `/tmp/hallumina-pr4-browser1-evidence/result.json`,
`saved.json`, `restarted.json`, `compare-result.json`, `generated-player.png`,
per-stage logs and runtime `acceptance-native.json`, `acceptance-bot.json`,
`acceptance-multibox.json` plus screenshots. Those files contain disposable
runtime/character details and remain outside Git. The existing optional hosted
telemetry `/__rs2b0t/resources` route returned 404 as in PR #2; required assets
and critical browser JavaScript checks passed.

## Separate 1000-account acceptance

```sh
HALLUMINA_RUNTIME_DIR=/tmp/hallumina-pr4-bulk1 \
  node scripts/playerbot-acceptance.mjs --bulk
```

**PASS**, exit 0, 176.108s including fresh build, fixture setup, provisioning,
audits, retries and two complete starts/stops. No population account was logged
in, no browser was started for the bulk population, and no permanent population
player entities were registered.

| Phase | Duration | Observed result |
| --- | ---: | --- |
| Fresh prepare/build/native schema | 25.072s | Independent new disposable runtime |
| Non-bot account/native save fixture | 7.753s | Ordinary `human_guard`, outside the catalog |
| Provisioning all 1000 | 114.630s | 1000 successful; 0 skipped/failed; about 8.7 accounts/second including bcrypt-10 and durable save publication |
| Full save audit/distribution/retry | 5.888s | All 1000 native saves valid; 180 combat, 180 skiller, 100 merchant, 130 adventurer, 160 ordinary, 120 casual, 80 social, 50 wilderness; retry: 1000 existing, 0 new |
| Two server starts/stops | 18.364s | Native world ready and graceful saved-state shutdown each time; population stayed offline |
| Post-restart full audit/comparison | 4.396s | All metadata rows and 1000 save hashes identical; account IDs/save references consistent; non-bot row and native save unchanged |

The final native database contains exactly 1001 accounts: 1000 bots and one
ordinary non-bot fixture. All bot metadata is ready/dormant. Both full audits
returned zero issues. No duplicate account was created by the retry.

| Stored component | Bytes |
| --- | ---: |
| 1000 native saves | 932,000 (932 each) |
| Hallumina registry, including durable batch selection | 770,048 |
| Native SQLite DB, including schema and one human fixture | 249,856 |
| Private AES credential key | 32 |
| Total | 1,951,936, about 1.86 MiB |

This excludes fixed cache/client assets, directory/block overhead and ephemeral
build/log/test files. It measures stored characters, not concurrent simulation.
Performance depends on CPU, bcrypt cost, SQLite/fsync latency and filesystem;
no concurrent-player CPU/RSS capacity claim follows from this result.

Private evidence: `/tmp/hallumina-pr4-bulk1-evidence/result.json`, per-command
logs and two native server logs. The small and bulk worlds were independent.

## Final expanded small-world rerun

```sh
HALLUMINA_RUNTIME_DIR=/tmp/hallumina-pr4-final-small \
  node scripts/playerbot-acceptance.mjs
```

**PASS**, exit 0, 299.394s, on another new world. The harness now invokes
integration explicitly with `node --test`: **13 pass, zero failures/skips**,
69.420s for that suite (69.486s including its process). This also proves the
test-protocol inheritance correction with the larger native audit output.

Additional executed recovery checks preserve a foreign target file on a pending
publication conflict, quarantine a partial staging write and regenerate only the
owned stage, remove a retained valid stage for an already-ready identity without
changing its save, and reject stale online flags and playerbot-state symlinks.
The final audit reported 25 ready accounts/saves, 2 preserved unregistered
fixtures, one informational quarantined partial stage and zero issues.

Fresh build/schema (23.593s), original deployment verification (16.363s), ordinary
login/manual step/logout (28.120s), full restart and authoritative comparison
(27.257s), and all three original browser acceptance modes (134.553s) passed
again. No script runner was started for gameplay. Private evidence is at
`/tmp/hallumina-pr4-final-small-evidence/result.json` and its per-stage logs.

After adding a top-level fresh-world refusal before integration subtests, both
the standalone integration suite and full acceptance harness were deliberately
rerun against the already-used `browser1` world. Each returned the expected
refusal/exit 1 before writes; hashes of the account DB, registry, RSA/key files,
configuration and every save were identical. A failed freshness subtest cannot
permit subsequent mutating subtests to continue. These were passing negative
safety probes, not passing account-provisioning runs.

## Failed probes and corrections

- An initial offline initializer probe reached protected inventory operations
  without `Player.runScript(..., true)`. The native interpreter rejected it;
  no account/save was committed. The final initializer uses the original
  protected runner and verifies the complete native save round trip.
- The first explicit `node --test` integration attempt inherited
  `NODE_TEST_CONTEXT=child-v8` into native subprocesses. Large JSON writes stalled
  under that binary test protocol; the attempt was terminated and retained at
  `/tmp/hallumina-pr4-integration1`. A separate probe with the variable removed
  completed the same 21-save native audit in 4.034s. Native subprocesses now
  explicitly remove only that test-runner variable. The initial full browser
  acceptance used the plain Node test entry and passed as recorded above.
- A startup-smoke build attempted while the disposable browser world occupied
  port 8888 was correctly refused by the stopped-world guard. After the browser
  world stopped, the same prepared smoke runtime built and passed startup,
  protocol and shutdown. No lock/listener protection was bypassed.

## Limits and next stage

The separate tutorial-skip change described as PR #3 was absent from base/main
when work began. This implementation invokes the pinned native completion label
only for offline provisioning. See [the dependency and initializer contract](playerbots.md#tutorial-dependency)
before combining it with that separate change. No player-facing tutorial skip
was added here, and compatibility with an absent implementation is unverified.

The implementation supports one stopped, authenticated SQLite main-profile
runtime using DELETE journals on a local filesystem. No production Ubuntu
deployment, MySQL/shared login service, WAL conversion, active population,
autonomous walking/combat/chat/trading, AccountLeveler/Fisher change or 1000-user
concurrency test was performed. The recommendation for server-managed entities
and its source evidence are in [the architecture documentation](playerbots.md#future-runtime-recommendation).
It identifies required slot, session ownership, timeout, observer and save/logout
integration work rather than claiming activation already works. No PR merge or
automatic merge is authorized by these results.

## Review corrections

The review keeps the account schema, registry schema, catalog, native character
initializer and all three upstream pins. It adds full directory-ancestry checks,
Linux directory-descriptor anchoring and replacement checks at file-operation
boundaries; ready-character native validation on resume; and the administrator
`enable --id UUID` command. Enable validates the registered account/save and
refuses current bans/staff privileges, then changes only eligibility metadata.
It does not activate a character or change normal authentication.

The expanded tests replace save/state directories with outside symlinks using
stale runtime information, and replace the save directory immediately after
staging, before publication. They verify no outside files are created/changed,
and preserve ordinary non-bot fixtures. A native API fixture changes a newly
created bot's XP/levels, inventory, equipment, bank, quest state and position;
resume and enable accept that save despite its changed provisioning hash.
Checksum corruption and checksum-valid structural corruption both fail without
rewriting the ready save. API and CLI tests also cover invalid IDs, repeated
enable, operation locking, bans and staff permissions. No production-style
Ubuntu runtime or pre-existing real player data was used.

### Executed correction checks

| Command/check | Actual result |
| --- | --- |
| `node --test scripts/guards.test.mjs scripts/playerbots.test.mjs` | PASS; 9 tests, 0 failures/skips; 2.951s on the final unit run, including parent-traversal refusal |
| Fresh standalone integration, `/tmp/hallumina-review-integration2` | PASS; 16 tests, 0 failures/skips; 130.314s; prepared/built/migrated with the documented fresh-runtime procedure |
| Full small acceptance, `/tmp/hallumina-review-small` | PASS; 25 characters, all 16 integration tests, native login/movement/logout/restart comparison, original native/rs2b0t/negative-auth/MultiBox checks; 363.659s |
| Full bulk acceptance, `/tmp/hallumina-review-bulk` | PASS; 1,000 characters, complete native audits, validated ready resume with 1,000 existing/0 new/0 failed, two starts/stops, exact metadata/save preservation and unchanged non-bot account/save; 194.127s total |
| Engine `tsc --noEmit -p engine`, `npm run lint` | PASS; lint retains 13 existing warnings and zero errors |
| rs2b0t `bun run typecheck`, `bun run lint` | PASS |
| Complete unmodified rs2b0t `bun test` | **FAIL, known baseline**; 12,448 pass, 355 upstream skips, 2 JiveDragons paint failures; 853 files, 133.38s |
| Fresh isolated `runtime.mjs prepare/build/smoke`, `/tmp/hallumina-review-smoke` | PASS; content build 22.732s, native web/assets/config/TCP greeting and graceful saved-state shutdown/exit 0 |
| Exact pin/source verification and whitespace checks | PASS; no gitlink or upstream source changes |

The first standalone correction run at `/tmp/hallumina-review-integration`
reported 13 passes and 2 failures (one failing subtest plus its parent suite).
The new metadata comparison expected a plain object while `node:sqlite` returned
a row with a null prototype; all field values matched. The assertion now compares
the same field-object representation on both sides. The separate fresh corrected
run above includes the full corruption/enable/CLI tests and passes. The failed
runtime and log were retained; it was neither reset nor reused for acceptance.

The two upstream full-suite failures have the same names and cause described in
the historical baseline section. No upstream test or original rs2b0t script was
modified, disabled or narrowed to produce a passing result.

The fresh small-world phases passed: build/schema 26.993s; expanded integration
142.960s; unchanged client deployment 15.328s; login/manual movement/logout
27.797s; full restart and authoritative save comparison 24.426s; and original
browser regressions 126.098s. The final audit found 25 ready characters, 25 valid
saves, two preserved non-bot fixtures, one informational quarantined partial
stage and zero integrity issues. The generated character, native browser scene
and two-profile MultiBox screenshots were visually inspected. Evidence is at
`/tmp/hallumina-review-small-evidence/result.json`, its stage logs and the
runtime's existing acceptance JSON/screenshots; it remains private and untracked.

Both requested full scenarios ran from new, separate paths:

```sh
HALLUMINA_RUNTIME_DIR=/tmp/hallumina-review-small \
  node scripts/playerbot-acceptance.mjs
HALLUMINA_RUNTIME_DIR=/tmp/hallumina-review-bulk \
  node scripts/playerbot-acceptance.mjs --bulk
```

The bulk run created 1,000 native accounts/saves in approximately 127.1s (about
7.9 accounts/second including bcrypt and durable publication). Full audit,
distribution and validated retry took 12.390s; two server starts/stops took
18.935s; final audit/comparison took 6.660s. Both audits checked all 1,000 native
saves with zero issues. The exact archetype distribution and all account IDs/save
references remained consistent. Final storage is unchanged from the initial bulk
test: 932,000 save bytes, 770,048 registry bytes, 249,856 native database bytes
(including one non-bot fixture), and a 32-byte key; total 1,951,936 bytes, about
1.86 MiB. No population account was activated. Evidence is at
`/tmp/hallumina-review-bulk-evidence/result.json` and its per-stage logs.

### Population design and limits

[The future design](playerbots.md#proposed-scheduler-configuration-for-the-next-pr)
now separates 1,000 **stored** identities from **enabled** eligibility and native
**active** sessions. Proposed configurable defaults are automatic activation off,
initial target 50, additional batches of 10 every 10 stable minutes, and a maximum
of 100 active bots. A one-bot pilot and small controlled batches must precede that
larger operating profile. Health gates cover average/p95 tick duration and 600ms
overruns, CPU, memory, human slot headroom, pending saves/session operations,
errors and failed activations. The design includes graceful saved-state
deactivation, hysteresis/cooldowns and rotating progressed characters over varied
sessions/time-of-day preferences. No scheduler or autonomous behavior is added.

Path checks require an administrator-owned local Linux runtime and no external
filesystem writers during the existing operation lock. They do not claim to
sandbox a hostile same-owner/root process that can move open directories, alter
mounts or race SQLite's own journal paths. Ready saves are verified against the
pinned native format and their own lossless decode/encode for version 7, never
their original provisioning digest. That original digest remains an unfinished-
provisioning recovery check. Existing non-SQLite/shared-login/WAL limitations
remain. Nothing in these tests establishes 50/100-bot concurrent capacity.
