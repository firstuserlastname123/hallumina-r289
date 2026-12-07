# Regional activity planning

Opt-in extension of merged PR #13. The existing controllers, native saves,
PR #12 navigation, PR #13 productivity windows and two-attempt recovery limit
remain responsible for gameplay and safety. The planner chooses intent; it has
no item, XP, quest or position mutation API.

Read [the pinned capability audit](regional-capability-audit.md) and
[validation evidence](regional-planning-validation.md) before enabling it.

## Operating model

`TrainingSites.ts` is the bounded site registry. It describes coordinates,
products/NPC types, native skill/tool gates, membership/quest gates, density,
hazards, approach points, banking policy and navigation mode. It contains seven
Woodcutting sites in Draynor, Lumbridge, Varrock west/east, Falador and Edgeville
(including a separate yew site), plus the existing Draynor net Fishing,
Rimmington Mining and Lumbridge melee circuits. Native map discovery happens
inside each site's bounds. Bounds never authorize traversing a tile.

`PlanObservation.ts` reads native levels, XP, current combat style, carried and
banked usable tools, prepared supported food, native resources and quest state.
It checks live loc/NPC availability, graph membership, current hazards, outward
navigation and a usable bank's independent return path. Circuit activities
retain their original Draynor bank rather than inheriting an untested bank.
Woodcutting's graph bank is selected through the existing `reachableBank` helper.
The original Mining, Fishing and melee controllers are otherwise unchanged.

The existing Woodcutting controller accepts a selected site, discovers its
native tree types from the packed table and runs the same OP1 interaction
preflight, exact reachable approach, contention penalty and per-tree cooldowns.
Its bank trips and return journeys use the existing NavigationExecutor and
Banking controllers. Yew/magic metadata comes from the native DB rows, not a
new success formula; only verified sites are selectable. Magic trees outside
the graph remain unavailable despite having native metadata.

`AutonomousPlans.ts` implements deterministic bounded utility selection and
private persistence. Preferences combine the character's registry preferences
with a stable seeded archetype: skiller, melee adventurer, resource collector,
explorer or balanced adventurer. They influence activity, site affinity,
familiarity, congestion and travel tradeoffs. Skills and owned supplies always
gate those preferences. Idle/no-supply characters hold position safely.

A goal targets a skill increase or a quantity of gathered resources. Combat
progress uses the melee skill selected by the existing native damage style;
the planner does not change combat style or equip unsupported weapons. Resource
collector quantities currently aggregate the supported products of the chosen
activity; existing explicit item-specific ResourceGoals retain precedence.

Sessions use seeded short (10–25), normal (25–60) and long (60–120 minute) windows.
The default minimum commitment is ten minutes. A bank cycle during that window
continues the same goal. At a safe settled checkpoint after a goal/window ends,
the planner considers another eligible activity. It can extend a productive
session by five minutes when alternatives lack a verified route. Window metadata
stays bounded to four hours even if productive native play continues beyond it. Elapsed time
is accumulated from native game ticks while the intent is active; offline,
operator-paused, blocked and active random-event time is excluded. Pending
native actions, loot, bank operations and event receipts are not discarded to
meet a session deadline.

Failures cool down the specific site for ten minutes. Sustained inactivity
uses PR #13's real XP/transfer observations and recovery-attempt budget. It
first considers another verified site for the same long-term activity, then
another available activity, and finally a blocked hold. Walking, target
selection and connection time do not count as productivity. Failed routes do
not become retry loops through a different activity name. Inherited PR #13
shared-entry cooldowns also remain active for that same destination.

Dependencies specify the native action, completion condition, attempts, failure
and fallback. A banked usable tool or prepared food can be requested through
existing Banking. Attempts carry across alternate sites for the same goal and
are bounded; a blocked dependency prevents another attempt until actual supplies
resolve it or another legitimate activity is chosen. Cycles and missing providers
are rejected, with at most 16 dependency nodes. Cooking, shops, trade, essence
mining, autonomous quests, Magic and Ranged are unavailable acquisition/execution
mechanisms. Raw fish never satisfies a prepared-food dependency.

Explicit NavigationGoals and enabled ResourceGoals keep precedence. Native
script errors, inventory discrepancies, unapproved relocation, death/event
interventions, ownership uncertainty and operator pauses keep their recovery
requirements. Before changing controllers, the planner checks their protected
inventory signatures and waits for a safe native checkpoint. It rebinds the
same RandomEvents instance instead of discarding its receipts.

## Enable in a private runtime

Use the existing stopped-world overlay installation/backup procedure in
[playerbot population operations](playerbot-population.md). Merged PR #13 support
hashes are recognized for upgrades; unknown staged source edits remain refused.
No production account or save is rewritten by installing the overlay.

Copy `hallumina/config/playerbot-planning.example.json` to the stopped runtime's
`engine/data/config/playerbot-planning.json`, mode 0600, and set `enabled: true`.
Enable the existing population, native activities and navigation configurations.
Set the simulation seed before the first plan is created. Changing it does not
replace already saved preferences or active goals. Native gameplay randomness
remains native. Default-off planning leaves the fixed level-3 and PR #13 diverse
assignment paths intact.

The configuration bounds reviews to at least 100 ticks, dependency retries to
at most three, and session windows to at most four hours. A decision evaluates
at most two sites under the existing global discovery budget. Each graph query
has its existing bounded expansion limit; native walking/resource preflight
still consumes the existing route budget. No per-tick worldwide scans or remote
API/LLM calls are introduced. Per-tick session accounting is constant work.

## Persistence and status

Private `playerbots/autonomous-plans/<UUID>.json` records are separate from both
native saves and ActivityAssignments. They contain goal, site/stage, preferences,
session commitment, dependency attempts, failed-site deadlines, recent choices,
last milestone and bounded recovery history. Writes use private temporary files
and atomic rename, with ancestry, identity, ownership, mode, link, size and schema
checks. At native logout/periodic review, intent is checkpointed. Restart loads
the authoritative character first and revalidates tools, supplies, eligibility,
operator activity policy and current navigation. Intermediate routes are rebuilt.
An invalid plan file refuses that character rather than silently resetting intent.
A native save or acknowledgment is never replaced by a plan checkpoint.

The existing private Unix-socket `status` reports per-character plan, archetype,
preferences, target, site, dependency, elapsed/remaining session, selected native
resource/NPC, native XP/resource state and recovery. Aggregate `planning` reports
observations, blocked selections, completed/failed plans, session activity changes,
selected/confirmed productive site changes and contention. A successful site
change requires a native resource-gain/kill receipt at the new site.
`simulation.population.physicalRegions` covers real training geography, separately
from tiny admission/Wander operating boxes and assigned sites. Cross-region
journeys count completed planner approaches whose origin/destination geographic
regions differ; physical-region transitions count actual boundary crossings.
PR #13 productivity, banking, withdrawal, navigation and performance counters
remain available, including mean, p95, p99, max, CPU and memory. Site contention
is estimated from assigned bots and observed humans, not a claim of an exact
resource throughput model. Counters are process-local unless stored in the plan.
