# Blocked-plan restart correction for PR #14

The reviewed head was `9fc2a379beeafddeeae1f5a83d4c087f38a610ca`.
The final corrected runtime source is `ffd1a6780b1d196fbd419b4dffd216c3bfb9439c` on the same
`feat/regional-goal-planning` branch. PR #14 remains a draft; no merge is requested.

## Observed reproduction and root cause

Before modifying production source, a fresh disposable world running the reviewed
head reproduced the finding. A valid Varrock Woodcutting plan first earned native
XP, then was deliberately blocked with a future cooldown. Its plan and native
character bytes were persisted, native logout was acknowledged, and a fresh
authenticated-session reply restored those bytes and intent. The site remained
eligible. Although the plan still said `blocked` and retained the future cooldown,
the reconstructed Woodcutting controller chopped again: the first run gained
187.5 XP during the cooldown. A second run against the unchanged reviewed staging
source, with handler-boundary instrumentation, observed one native interaction
request, 80 internal interaction entries and 225 XP. Native production timing is
random; internal engine interaction repeats are not counted as new input requests.
The anonymous [reviewed-head evidence](evidence/regional-planning/blocked-restart-reviewed-head.json)
records the second run. Existing registered save bytes were unchanged.

Login eligibility revalidation reconstructed an activity controller without
carrying `blocked` into its paused state. The planner respected `cooldownUntil`,
but controller dispatch continued independently. A login with missing supplies
also replaced the saved blocked reason. After expiration, the approach guard
could prevent a new decision, and restored recovery history without an in-memory
`stalled` flag could bypass the PR #13 two-attempt limit.

## Correction

Controller installation pauses a blocked plan, and native activity dispatch checks
the durable plan stage independently of controller pause state. Operator resume
schedules review instead of resuming a stale controller. Existing random-event
handling retains priority; native-threat escape in paused WorldNavigation remains
available, including completion after the original attacker disappears. Death, active native scripts, protection/delay, unexpected relocation,
inventory changes, operator pauses and ownership checks still gate recovery.

Login preserves blocked reasons, failure history, dependency state, recovery
budgets and cooldowns. Before expiry, review cannot spend a planning/recovery
attempt. After expiry, current native facts, supplies, destination failures,
interventions and the existing bounded recovery budget are revalidated. A new
eligible decision goes through `beginPlan` and the existing controller installation
path. Otherwise it remains explicitly blocked. The former controller/route/target
is never blindly resumed. No new manual-pause persistence mechanism is introduced.

The overlay upgrade recognizes the exact reviewed-head support-file hashes so an
existing PR #14 runtime can receive the correction. Unknown local edits remain
rejected, and protected private intent/save data remain outside the overlay.

## Captured-native regression matrix

`scripts/fixtures/regional-blocked-restart.mjs` runs 16 cases using real pinned
Players, World login admission/removal, native scripts/handlers, save serialization,
matching logout acknowledgement and a fresh runtime/session token. A stale logout
acknowledgement cannot release the replacement session. Each case first proves a
productive native regional plan before deliberately injecting its failure state.

The matrix covers Woodcutting, Fishing, Mining, Combat, navigation, native-threat
navigation safety, banking, missing supplies, failed destinations, exhausted
PR #13 recovery limits, an unresolved native Maze intervention, operator pause,
unexplained inventory change, death, unexpected relocation and planning disabled.
Every planned gathering/combat/navigation/banking input remains zero during the
cooldown. The safety case separately verifies that the existing threat-escape
path is still called. After a controlled clock expiry, recovery installs a newly
validated controller or reports a blocked outcome. Failed destinations and
recovery limits remain effective. Resume during cooldown and a deliberately
unpaused stale controller cannot bypass the dispatch gate. Original account save
bytes remain unchanged.

These tests capture authentication/save transport replies and use synthetic
in-memory prerequisites and failure injection. They are not real WebSocket/bcrypt
authentication or a naturally occurring failure campaign. The separate real-time
authenticated check below covers that boundary without modifying native saves.

## Verification on the corrected source

| Check | Result |
| --- | --- |
| Planner, graph/navigation and productivity unit tests | 22 passed |
| Parent persistence, profile, guard and overlay tests | 24 passed, including exact reviewed-head upgrade |
| Native regional integration and PR #13 recovery suites | Five fixture tests passed; includes all 16 restart cases and ten legacy recovery scenarios |
| Native productivity recovery/blocked/safety fixtures | All three modes passed |
| Stock and staged Engine typechecks; rs2b0t typecheck | Passed |
| Native Engine/Content build | Passed |
| New isolated startup/protocol smoke | Passed cache/scripts, ready World, web/assets, r289 TCP handshake and graceful exit 0 |
| Source-pin verification | Original Engine, Content and rs2b0t pins unchanged; clean submodules |

The native integration/recovery suites ran sequentially against a stopped
disposable runtime. Legacy fixtures used their planning-disabled PR #13
configuration; the regional fixtures explicitly enabled planning. Tests were not
disabled or narrowed to obtain a pass.

The anonymous [restart results](evidence/regional-planning/blocked-restart-regressions.json)
record each case's cooldown inputs and post-expiry outcome. Relevant commands:

```sh
node --import ./engine/node_modules/tsx/dist/loader.mjs --test \
  scripts/regional-planning.test.mjs scripts/world-navigation.test.mjs scripts/productivity.test.mjs
node --test scripts/playerbot-runtime.test.mjs scripts/playerbots.test.mjs \
  scripts/playerbot-profiles.test.mjs scripts/guards.test.mjs
# HALLUMINA_RUNTIME_DIR selects the stopped, built disposable fixture world.
node --test --test-concurrency=1 scripts/regional-planning.integration.test.mjs \
  scripts/playerbot-activity-recovery.test.mjs
node scripts/verify-upstreams.mjs
```

For the combined native command, temporarily set only that disposable world's
private `playerbot-planning.json` to `enabled: false` for the legacy fixture and
restore its original bytes afterward. The restart fixture constructs its own
explicitly enabled planning configuration and private intent directories.

## Short authenticated population restart smoke

The final runtime source `ffd1a67` ran five ordinary provisioned disposable
characters through two separate real WebSocket/bcrypt login-service processes,
each followed by graceful drain and acknowledged native saves. One character's
private orchestration plan was deliberately set to `blocked`, with a future
15-minute cooldown and retained failure metadata. This injection changed no native
character save, inventory, XP, equipment, quest or position. The same five native
saves were reused for both phases. The cohort had already completed two exploratory
60-second cycles before the final escape-continuation guard; only the repeated
cycles against the final source are reported here.

| Final-source phase | Real-time hold after all five admissions | Native cohort XP gained | Acknowledged logouts | Exact native saves audited after drain |
| --- | ---: | ---: | ---: | ---: |
| First process | 60.322 s | 222.1 | 5 | 5/5 |
| Restarted process | 60.253 s | 479.1 | 5 | 5/5 |

The blocked character stayed `blocked` with its complete plan exactly unchanged,
including cooldown, failed-site records, history, dependencies and commitment.
Its native XP and inventories were unchanged in both phases. It had zero planned
activity receipts and zero native route attempts. After the second drain,
read-only inspection revalidated the native save, supplies, selected Draynor site,
live resources and reciprocal bank/travel eligibility; the cooldown was still
future. Controller telemetry and event receipts cover the authenticated smoke;
the captured-native fixture separately instruments the native handler boundary.
Real-time cooldown expiry was not awaited in this short smoke; the controlled
fixture verifies that boundary and its negative outcomes.

Each process exited gracefully with code 0, zero controller errors, failed saves,
unresolved sessions, queued native saves or unreleased account-login owners. The
independent account/native-save audit passed for all five identities; the private
intent audit validated all five plans and assignments. All 56 runtime support
source hashes matched the final committed source before and after both phases.
The anonymous [authenticated evidence](evidence/regional-planning/blocked-restart-authenticated.json)
records those checks. No capacity or XP-rate comparison is inferred.

The observer command for each fresh evidence directory was:

```sh
HALLUMINA_RUNTIME_DIR=/absolute/private/disposable-world \
HALLUMINA_TEST_COUNT=5 HALLUMINA_TEST_SECONDS=60 \
HALLUMINA_EVIDENCE_DIR=/absolute/private/new-evidence-directory \
node scripts/regional-population-campaign.mjs
```

## Limits

The full 100-character, 30-minute observation was **not rerun** for this correction.
Its results in [the earlier validation report](regional-planning-validation.md)
remain historical measurements against their recorded older frozen sources.
This correction does not establish long-duration stability or capacity. The
unmodified full rs2b0t suite and native provisioning suite were not rerun for this
focused runtime correction; their prior results remain historical too. No new
skills, trade, quest shortcuts or geographic scope were added, and no upstream
pin or production persistence was changed.
