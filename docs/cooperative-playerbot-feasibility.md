# Cooperative essence running feasibility

PR #14 provides planning types for resource demand, observed supply, participant
capabilities, rendezvous destination, provider candidates and contract cancellation
in `Cooperation.ts`. All execution capabilities are explicitly false. Even a
caller claiming all participant capabilities, or omitting the required capability
list, receives a blocked contract. The module has no native inventory, account,
trade, script-dispatch or persistence-write API. This is preparation for future
work, not an end-to-end demonstration.

| Required operation | Source evidence | Missing acceptance / implementation |
| --- | --- | --- |
| Obtain rune essence | `skill_runecraft/scripts/essence_mine.rs2` requires completed Rune Mysteries for the native teleport; native mining definitions contain essence | Authorized native NPC dialogue, legitimate quest progression, mine/portal navigation, mining action and save round trip |
| Use law ruins/altar | Native Runecrafting DB row: members, 54 Runecrafting, law talisman; script accepts `blankrune` | Eligible character with legitimate historical access, OP-use/altar controller, exact ruins/altar/exit routes and XP/item conservation evidence |
| Acquire talisman | Troll Stronghold completion queue awards `law_talisman` | No autonomous quest progression; never initialize/complete the quest to make an existing bot eligible |
| Reach Entrana | Port Sarim monk dialogue, membership and full inventory/worn weapon/armour category search before native `set_sail` | Ship dialogue, equipment bank/store/withdraw plan, approved native sailing receipt and reciprocal journey; graph currently excludes island/altar |
| Request/offer trade | Native `interface_trade/scripts/trade.rs2`, OPPLAYER4, reciprocal player UID and `tradepartner` state | Shared authenticated player interaction adapter, ownership/visibility/range checks and isolation from human trades |
| Accept / confirm / cancel | Native offer and confirmation interfaces, inventory space checks and cancellation scripts | Two-character acceptance/cancellation tests at each phase, insufficient space, stale UID, logout/death/disconnect and restart evidence |
| Receive and persist items | Native trade script owns the transfer | Exact conserved before/after inventory multisets and acknowledged native saves for all participants; no database transfer shortcut |
| Coordinate and recover | Bounded proposal/cancel abstractions only | Durable reservations/contracts, participant leases, idempotent reconciliation from native receipts and operator intervention on uncertainty |

The law crafting script does not explicitly test Troll Stronghold at its altar.
Its historically relevant talisman comes from the quest. A future autonomous
eligibility policy must require legitimate historical access without adding a
custom RuneScript rule. The accepted essence is `blankrune`; no pure essence,
tiara, later banking convenience or later revision skill mechanic is introduced.

A coordinator may match observed existing stock to a demand and propose a
rendezvous. It must not claim that a trade completed from a planner state change.
Only the native participants may offer, accept and receive items. A cancelled
contract is orchestration metadata and cannot reverse a native trade by editing
containers. Recovery must distinguish an unaccepted offer from an already
committed transfer using native receipts and authoritative saves.

Recommended follow-up order:

1. Prove standalone Cooking and banked prepared-food dependencies; then extend
   verified sites/ores/fishing methods within the existing graph. Keep blocked
   supplies explicit until those controllers exist.
2. Add authenticated two-character native trade tests and a private interaction
   adapter with strict participant ownership, acceptance and cancellation. Prove
   item conservation and restart/disconnect behavior before autonomous matching.
3. Add Rune Mysteries/essence acquisition and native altar interaction as separate
   scoped controllers. Use eligible existing test characters or legitimate quest
   progression; do not grant production prerequisites.
4. Verify Port Sarim/Entrana sailing and island equipment restrictions in both
   directions, then law altar access with the pinned essence and level rules.
5. Activate a small cooperative contract only when every required native capability
   passes acceptance. Start with one crafter/runner, conserve all items across
   disconnect/restart, then evaluate contention and larger groups.

Gnome, Catherby, Seers and Ardougne regional navigation should be separate PR #12
index/transition extensions with their own map and native journey evidence.
Full autonomous questing, shops, smithing, Magic and Ranged remain later work.
Cooperative law running is not required for PR #14's regional-planning merge.
