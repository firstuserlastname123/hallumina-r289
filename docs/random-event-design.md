# Shared random-event controller

Each authenticated runtime session owns one `RandomEvents` controller beside its
unchanged activity controller. Event decisions run first. The original activity
object, policy, XP counters and assignment remain alive while it is suspended.
Human players never receive a controller. NPC identity and native event ownership
must match before an interaction; Mime's public stage NPC is a separate case.

The detector checks mapzones, native IDs, private UID/ownership, the current
resource target, inventory boxes and damaged/lost tools. Local NPC discovery uses
the existing global discovery budget and a 50-tick per-character cooldown;
current native event and aggressive UIDs are checked every tick. This preserves
activity discovery capacity at mixed-population sizes. No world-wide per-player
scan is added. Interface/held/NPC requests use the ordinary decoded handlers.

The Player overlay observes native text/object output before the headless
transport drops it. Humans continue through the original writer. The box solver
accepts only a question, three answer labels and three rendered object IDs.
Those IDs map to publicly rendered shape models and recolors in `antimacro.obj`.
It has no Player, varp, script-local or hidden-answer argument. Unknown or
ambiguous content is refused. A counterfactual test changes the native answer
varp after gameplay and verifies unchanged solver output for all values.

A before/after native-script observer records inventory receipts. Box receipts
check exact one-box removal and the pinned final-reward quantities, or one-box
replication. Initial delivery requires its actual native message. Owned NPC
interactions allow only their exact pinned reward changes. Receipts never edit
inventories. An activity accepts only signature differences exactly covered by
these receipts. Added gem rewards become retained protected items for Mining.
Unexplained additions/losses remain integrity failures, including unexplained
items arriving alongside a legitimate reward. The existing administrator resume
command retains its explicit signature-reset semantics.

Protected scripts and native delays run to completion. Event-specific pause
buttons advance only when the script/frame provenance belongs to native event
content. Normal gathering and combat planning remain suspended. Unknown events
enter `MANUAL_INTERVENTION_REQUIRED`; a safe wait is never recorded as success.
Native timers, attacks, penalties and death continue. Waiting is not immunity.

Attempts, wall-clock-independent native-tick deadlines, receipt cardinality and
history are bounded. Event transitions log once; there is no per-tick puzzle log.
Telemetry excludes credentials, raw saves and account names in the event payload;
the pre-existing private runtime envelope still identifies its managed session.
The native Player remains the only authority for position, inventory, XP and HP.

The headless client-output turn mirrors native mapzone/zone transitions and
calls `Player.updateAfkZones()`, the same tracker used by ordinary client output.
This permits native Mime entry/return and preserves ordinary AFK eligibility;
it changes no event selection probability or native Content script.

Activity goals live in private UUID metadata separate from native character
saves. A known training goal reserves its configured slot while login is in
flight, and saved training goals are admitted before newly assigned identities.
An unavailable slot or disabled activity pauses that goal. Unsupported native
coordinates are retained, with no expansion of the activity's permitted routes.

Urgent owned NPC/threat events may preempt pending boxes. Inventory receipts are
retained across that interruption; the activity resumes only after all pending
boxes have been resolved. Completed owned NPC object identities are ignored
until native despawn, while reused NPC slots remain eligible for detection.
Ordinary pending movement is cancelled once at safe event takeover, after native
script protection and delay checks. Native event scripts are never cancelled.

An initial login with global skilling disabled does not permanently assign
Wander. That preserves the established workflow of enabling skilling later.
Once the population's activity configuration is enabled, selected training and
Wander roles are durable. Existing training goals remain paused when disabled;
this exception never reassigns them.

During a genuine recent lethal hit, exact native `death.rs2` player-death frames
may record inventory/worn-item loss and movement of kept equipment into inventory.
The receipt refuses an increase in the total quantity of any item or a change to
another inventory. It reports native loss; `NATIVE_EVENT_DEATH` remains waiting
and does not resume the activity or restore any dropped item.
