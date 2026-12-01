# Random-event validation

This draft is incomplete. Source audit and deterministic native-engine fixtures
are distinct from authenticated gameplay, ordinary autosave and browser tests.
No full acceptance, endurance or complete event coverage is claimed yet.

## Milestone results

- Exact three upstream pins verified; all 39 macro-event files plus external
  callers/configurations inventoried (88 files), with entry points and SHA256.
- Frozen repository installation completed, including Content without a package
  install. The existing prepared Node/Bun toolchain was used.
- Shared detector and safe suspension: strict staged Engine typecheck and 11
  overlay/runtime tests passed before the first controller milestone was pushed.
- Native deterministic Strange Box and general NPC results passed and are recorded
  under `docs/evidence/random-events/`; each result states its transport.

Single box, seven boxes, incorrect-answer replication followed by resolution,
ordinary timer replication and unresolved seven-box serialization/load all passed
with native rewards and another real Woodcutting XP gain. Genie, Dwarf and Old
Man rewards and dialogue also passed. These used captured transport. The restart
fixture verifies serialization/load, **not** actual logout and a new authenticated
session. Current staged typecheck and all 12 focused overlay/config tests pass.

## Retained failed trials

The audit's initial expected file count was 38; the check reported 39 and was
corrected before the audit commit. GitHub rejected the first push under email
privacy protection; the commit identity was changed to the repository's existing
public no-reply address, then successfully pushed. No work was lost.

The first staged detector typecheck caught a target-union cast error, corrected
before the controller milestone. The first native box trial waited at the
ordinary delivery objbox because event-dialogue provenance matched a directory
instead of the compiled source filename. The corrected source check passed.

The first seven-box fixture attempted normal scripts while the delivery script
held protected access; native execution refused them and the fixture asserted
1 rather than 7. The revised fixture finishes the actual delivery dialogue before
invoking native replication. Initial NPC fixtures omitted the native scene-info
turn and attempted interaction before observer visibility; scene processing and
bounded input retries corrected that test/first-tick behavior. None of these
failures was converted into a successful event outcome.

## Pending acceptance

Authenticated event-bearing characters, actual logout/restart, unresolved-event
admission, human ownership/browser event interaction, every hostile/skilling
case, Mime/Maze, unexpected relocation, 25 mixed population, 100 Wander, ordinary
autosave endurance and all PR5–9 regressions remain separately required. The
coverage matrix will report PASS, SAFE WAIT, FAIL or NOT IMPLEMENTED per event;
a source-audited event is not automatically a tested event.

## Hostile, skilling, puzzle and restart preparation checkpoint

Native deterministic fixtures now exercise all 21 audited families. Swarm,
Dryad, Troll, Golem, Zombie, Shade and Watchman escaped through checked ordinary
movement and native despawn. Ent, Whirlpool and mining gas recovered after native
reversion. Lost axes/pickaxes used owned floor pickup and native Use-on-handle;
Big Fish used owned tool pickup where reachable. Mime copied actual animations,
performed native button actions and returned through the real mapzone lifecycle.
Maze remains SAFE WAIT. Unreachable private tool drops remain SAFE WAIT; an
unsafe drop trial is retained alongside successful recovery trials. Poisonous
chest gas used a controlled disposable native loc and the unmodified native
chest procedure/timer, took actual damage and escaped. This last fixture does
not claim authentic Thieving action eligibility or authenticated chest gameplay.

The native mapzone/zone output step was missing for headless Players. It now
queues the same native transition APIs at the client-output phase. A Mime trial
caught repeated false re-detection before this fix; a Plant trial caught lingering
completed NPCs. Completed private NPCs are now ignored until native despawn.
A fixed-seed Dwarf trial exposed premature completion after a pending native
login queue cleared its event ID; completion now requires a verified native
reward receipt, and fixtures finish normal login setup before event injection.
Native penalty/threat evidence from that failed run is retained privately.

Mining gas detection initially used an incorrect debug-name pattern; the actual
native category now identifies it. Loc reversion mutates the same object, so
recovery checks live hazard metadata rather than object identity alone. Tool-loss
trials initially stopped at native missing-tool dialogues; only the corresponding
Mining/Fishing pause dialogues may now be continued during tool recovery.
Ordinary movement during an active event initially overcounted teleports because
the previous position was not advanced each tick; that telemetry bug was fixed.

Durable private activity assignments preserve goals independently of native save
coordinates. They grant no travel permission. A disabled/full activity remains
paused, and an unsupported saved destination enters explicit waiting. The new
`event-retry UUID` command retries current observation without resetting inventory
signatures or editing native state.

The full pinned rs2b0t suite passed: **12,450 pass, 355 skip, 0 fail**, 853 files.
Both upstream typechecks passed. Current focused overlay/config tests: **12 pass**.
The native source pins remain unchanged. Authenticated unresolved-box save and
acknowledged drain passed; the following actual process restart is in progress.

## Authenticated restart and additional integrity checks

The real authenticated seven-box hold, acknowledged logout, stopped process and
new-process restart passed. Read-only native save inspection verified exactly
seven unresolved boxes, the saved position and the Woodcutting goal. The restarted
character solved all seven, earned a native reward, gained new Woodcutting XP,
then saved with zero boxes. Native serialization was byte-exact, original items
were conserved, and final SQL account owners and unresolved sessions were zero.
See `authenticated-*.json` in the evidence directory.

The population regression's scheduler-only 1,000-reservation model initially
failed because durable goals were initialized for its non-character placeholders.
Goal/event initialization now requires the authoritative native login response;
the unchanged model passes. A mixed admission exposed saved goals being admitted
after fresh assignments; known training goals are prioritized and in-flight goals
reserve their activity slot. The captured native-response test verifies both
response orders without modifying saves.

The mixed run also exposed old activity waypoints delaying event interaction.
The event controller now cancels ordinary pending movement at its first safe
unprotected takeover point. Genie-in-transit passes. Verified food consumption
is reconciled against Combat's existing protected-item policy; an injured Combat
character used native food and escaped. Box-with-Genie and box-with-Swarm tests
verify urgent-event preemption, remaining native boxes, two event encounters and
exactly one actual activity resumption. The full-item Wander integrity check
also refuses a reward that disappears after its receipt.

Earlier 100-Wander capacity phases and ordinary browser observation passed, but
the combined driver stopped on its later restart because source work had advanced
past its staged overlay. This is a source-version guard refusal, not a completed
full-suite result. The source is now frozen for the next complete regression.
Failed mixed sessions were drained with every save acknowledged and retained;
no character was reset or moved back to erase a native penalty.

## Native AFK parity and ordinary-human event acceptance

The native client's output turn also updates the player's AFK-zone tracker.
Headless output now invokes that same native tracker, alongside mapzone/zone
transitions. Native probabilities and eligibility remain unchanged. The model
checks stationary AFK detection and its ordinary movement reset. An initial
parallel check loaded the previous staged module during installation; the
sequential rerun passed after installation completed.

Two ordinary authenticated Chromium clients passed the rendered Strange Box
question and native button removal. A second human was denied another human's
Genie reward; the owner received the lamp normally. A nearby managed Wander
character recorded zero encounters with those human-owned events. Both clients
logged out through the native interface with acknowledgement. Anonymous evidence:
`human-native-ownership.json`.

The third mixed trial exposed an overly strict test assertion: a transient
`saved_location_density` deferral has a pending native cancellation acknowledgement.
The driver now permits that normal transition for at most 90 seconds, while
requiring zero unresolved sessions and SQL owners after final drain. The failed
trial remains preserved, with zero controller errors and zero failed saves.
Its earned characters are reused for the corrected endurance run; saves were
not restored or reset.
