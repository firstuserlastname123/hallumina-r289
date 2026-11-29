# Native autonomous Woodcutting

Base: merged PR6 `c5a587d`. Engine `ddd01b3f32f0a04a18f05a468da962f57d0a1708`,
Content `a60809082bc9f8fbdaa00c7b1a1d3fd6134c18fe`, rs2b0t
`27e57fa331656df5a0d9b7b1cd1f4ec0c44519bb`. No gitlink or upstream checkout
is changed. All engine integration is an exact-source-validated external overlay.

## Input, execution and suspension

The pinned Engine's `src/network/game/client/handler/OpLocHandler.ts` validates
delay, the local 104-tile view, actual `World.getLoc`, the player's multiloc state,
and a visible operation. It clears pending action and calls
`Player.setInteraction(Interaction.ENGINE, loc, APLOC1 + op - 1)`, recording the
target's type and interface subject. `Player.processInteraction`, in the ordinary
World player turn, validates the target again, moves under collision, tests
`inOperableDistance`, resolves the type/category OP/AP trigger and initializes
`ScriptRunner` with the actual Player and Loc. This constructs the active-loc
pointer, protected player access and legitimate script context.

`NativeActions.locationAction` calls this same handler with its decoded `OpLoc`
request model. It encodes no packets and invokes no script label. A narrow staged
type generalization accepts `Player`; the network-only `opcalled` field is set
only when present. Human input retains the existing handler and checks. Headless
players maintain a local scene origin for its visibility guard, using their own
current coordinates. The adapter rejects logout, protected/suspended actions and
non-public operations before dispatch. It never requests hidden operation 3.

The pinned world enables **client routefinding**. Ordinary clients supply an
op-click path; `Player.pathToTarget` in that mode uses naïve movement. The adapter
instead calls the native `GameMap.findPathToLoc` with the location's actual size,
shape, rotation and force-approach flags, queues its result, and leaves native
range validation in charge. Every such route consumes the PR6 global route
budget. Activity routes also validate every traversed tile against their corridor.

Pinned `content/scripts/skill_woodcutting/scripts/woodcut.rs2` dispatches
`[oploc1,_tree]` to `attempt_cut_tree`. Its native database lookup checks the
resource, membership, current skill, inventory space and axe. `%action_delay`
and `p_oploc(1)` establish the initial three-tick clock. The script animates and
switches to the private continuous `[oploc3,_tree]` action itself. Success uses
`stat_random`, the packed tree/axe chances, `stat_advance` and `inv_add`. Normal
logs grant **250 tenths of XP (25 XP)**. Normal trees deplete after a successful
log, with a 120–199-tick initial respawn duration subsequently scaled by native
player count. Other trees retain their native one-in-eight depletion behavior.
The controller does not implement those mechanics.

Native `World.processPlayers` resumes SUSPENDED scripts, queues and timers before
interaction/movement. `Player.executeScript` preserves protected access and puts
WORLD/NPC/player suspensions into their original schedulers. Controllers avoid
interference while these scripts are protected or suspended. Native stat advance
also queues the `advancestat` trigger and opens a PAUSEBUTTON level-up dialogue.
Only level-up scripts, including their active call frames, are acknowledged with
the original `ResumePauseButtonHandler`. Other dialogues are not blindly resumed.

The Player overlay records the entry name immediately before native execution
and observes the result through an independent lightweight module. No controller
code runs in the Player import graph. Managed woodcutters log each relevant
script name once and count ABORTED results. This is execution evidence, rather
than inference from a requested action. Human Players have no observer callback.

## Resources, tools and inventory

`Resources.ts` reads the loaded `DbTableType('woodcutting_trees')` and its actual
`DbRowType` rows. Columns are resolved by native names. Supported products are
normal, oak and willow logs; location IDs, skill requirements, XP and supported
axes come from compiled content. The cache holds immutable resource metadata,
not an imaginary tree population. A bounded 40-by-35-tile training-area search
uses zones' `getAllLocsSafe`, then dynamic identity is checked again by the native
handler and dispatcher. Depletion, another player's success and respawn therefore
affect every player through the same world objects.

Candidate scoring considers actual skill and membership, an inventory/right-hand
axe, distance, proximity to the bank and other Players targeting the resource.
Higher supported trees are preferred after their native requirements. Failed or
depleted resources receive bounded cooldowns. One discovery per tick by default
is shared across all woodcutters; the limit is configurable up to eight. A single
candidate route per decision is sufficient; no world-wide per-tick tree scan occurs.

The pin's axe checker explicitly has **no Woodcutting-level axe requirements**:
those checks are commented out as a later-game change. The controller matches
this inventory/right-hand rule, while native scripts still decide the action.
It never equips, grants, purchases or duplicates a tool. Missing tools wait;
an axe already in the bank may be retrieved by a native Deposit/Withdraw interface
interaction. No space and no bankable wood means a reported safe stop.

Native tutorial completion already supplies an ordinary bronze axe and unrelated
starting items. Authenticated acceptance uses those generated disposable saves
without injecting XP, logs or a destination. Separate fault/progression fixtures
explicitly inject in-memory setup and leave original saves unchanged.

## Banking and travel

Supported circuit: **Lumbridge surface → Draynor east-side trees → Draynor bank
booth → training**. Approach waypoints are `(3223,3237)`, `(3201,3237)`,
`(3184,3236)`, `(3163,3238)`, `(3140,3238)`, `(3121,3238)`, `(3100,3240)`,
`(3100,3250)`, all level 0. Native collision determines the route between each.
Some intermediate routes contain turns; endpoints must match exactly. Stairs,
gates, arbitrary city-to-city travel and Lumbridge's upper-floor bank are not
supported. No obstacle is removed, bypassed or automatically teleported through.
An obstructed segment fails with cooldown and eventually a reported waiting state.

The training area is x 3080–3119, z 3226–3260, floor 0. Its approach permission
also covers x 3110–3250, z 3210–3252, floor 0, including the measured surface
paths. This permission belongs to assigned woodcutters; Wander's original region
checks and configuration stay intact. A saved character in this corridor can
rejoin the activity after restart. Saved positions are never rewritten on login.
Other starting regions retain Wander; no unsupported route is promised.

Real Draynor `bankbooth` locations (type 2213) at x3091/z3242,3243,3245 are found
from live zones. Public op 2 dispatches `[oploc2,bankbooth]` and native `openbank`.
That script reorganizes the bank, transmits the inventory listeners and opens
`bank_main`/`bank_side`. `Banking.ts` waits for the actual visible interface and
then invokes `InvButtonHandler` with `bank_side:inv` operation 4 (Deposit-All).
The handler validates visibility, iop, listener ownership, slot and object before
dispatching `[inv_button4,bank_side:inv]` with native last-item/slot context.

`bank_deposit.rs2` and `bank.rs2` retain all restrictions, F2P/member capacity,
overflow and transaction handling. The controller verifies the exact loss from
inventory equals the gain in native bank storage. Partial or rejected transfers
preserve remaining items and stop safely. Only the three supported wood products
are deposited; inventory and equipment snapshots protect unrelated items. Tool
withdrawal uses `bank_main:inv` operation 1, once, with exact native count checks.
Closing uses ordinary `clearPendingAction`/`closeModal`, executing the native
IF_CLOSE and bank-reorganization queue. Inventory containers are never moved by
the controller itself.

## Population, metrics and shutdown

Activity assignment happens once after an eligible native character loads, under
the configured cap. Both activity switches default false. Optional archetype
filters use PR3's existing registry column, transmitted with eligible identities;
no migration or account creation is part of activity operation. Unassigned players
retain Idle/Wander. Per-character pause/resume leaves sessions and native progress
intact; deactivation uses the original population lifecycle.

State machines separate finding, travel, native-action waiting, bank travel,
deposit, return and reported recovery. Decisions are staggered by identity.
Resource failures do not force logout. Missing tools, unavailable resources and
interrupted actions use cooldowns. Bank failures, unsupported locations and unsafe
inventory management stop until an administrator resumes/reconfigures. Exceptions
still isolate the affected session through PR6's acknowledged save path.

Status exposes per-character actual XP/level/free slots/logs/banked resources,
resource requests accepted by the native handler, failed requests/timeouts,
collections, deposits/trips, level gains, interruptions, script errors, state ticks
and controller timings. `successfulInteractions` counts accepted location
requests; collected logs/XP are separate measurements of actual results. World
tick distributions, CPU/RSS, failed saves and unresolved sessions remain PR6
measurements. Up to 128 completed activity snapshots survive in the process's
status history; durable character progression is exclusively the native save.

Scheduled maintenance stops new decisions immediately, clears pending actions
using native cancellation and drains through PR6's bounded logout scheduler.
Player scripts continue in the normal world scheduler until safe logout. No new
tree interaction or bank trip begins while shutdown is set. Native per-player
15-minute autosave and tokened durable logout are retained. The controller does
not serialize substitute stats, inventories or banks and does not restore an old
save to reset an activity.
