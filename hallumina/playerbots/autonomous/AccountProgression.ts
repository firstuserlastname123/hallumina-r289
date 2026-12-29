import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import type Player from '#/engine/entity/Player.js';
import { Banking } from './Banking.js';
import type { BehaviorController, BehaviorState } from './Behavior.js';
import { Combat, type CombatPolicy } from './Combat.js';
import { meleeEligible } from './CombatTargets.js';
import { foodCount } from './CombatSupplies.js';
import { axes, usableAxe } from './Resources.js';
import { pickaxes, usablePickaxe } from './MiningResources.js';
import { cancelAction } from './NativeActions.js';
import { planNavigation } from './NavigationPlanner.js';
import { NavigationExecutor } from './NavigationExecutor.js';
import { navigationAccess, navigationCondition } from './NavigationSafety.js';
import { reachableBank } from './NavigationSources.js';
import { eventItems, reconcileItemReceipts, type ItemChange, type Items } from './RandomEventRecovery.js';
import { nativeAttacker, safeTile } from './Safety.js';
import { trainingSite, type TrainingActivity } from './TrainingSites.js';
import { worldGraph, type BankDestination, type WorldTile } from './WorldGraph.js';
import type { PlanIntent } from './AutonomousPlans.js';
import { bob, coins, carried, stored, changeHand, listedPrice, NativeShop, param } from './NativeShop.js';
import { eligible, goods, meleeChoice, nextSource, type AcquisitionWork, type Good, type Objective } from './AcquisitionPolicy.js';

const owns = (p: Player, id: number) => carried(p, id) + stored(p, id) + p.invTotal(InvType.WORN, id) > 0;
export const wealth = (p: Player) => carried(p, coins()) + stored(p, coins());
export function assessment(p: Player, activity: TrainingActivity, plan: PlanIntent): Objective | undefined {
    if (activity === 'woodcutting') {
        const bronze = ObjType.getId('bronze_axe'),
            tool = usableAxe(p);
        if (tool === undefined) return axes().some(id => stored(p, id)) ? undefined : { need: 'missing_tool', item: 'bronze_axe' };
        if (
            tool !== bronze ||
            axes().some(
                id =>
                    id !== bronze &&
                    owns(p, id) &&
                    !(id === ObjType.getId('iron_axe') && stored(p, id) && !carried(p, id) && !p.invTotal(InvType.WORN, id))
            )
        )
            return;
        if (plan.training?.resource === 'stockpile' && wealth(p) < listedPrice(ObjType.getId('iron_axe')) && !stored(p, ObjType.getId('iron_axe')))
            return;
        return { need: 'better_tool', item: 'iron_axe' };
    }
    if (
        activity === 'mining' &&
        usablePickaxe(p) === undefined &&
        !pickaxes(p).some(id => stored(p, id)) &&
        pickaxes(p).includes(ObjType.getId('bronze_pickaxe'))
    )
        return { need: 'missing_tool', item: 'bronze_pickaxe' };
    if (activity !== 'combat' || !meleeEligible(p)) return;
    const hand = p.invGetSlot(InvType.WORN, 3)?.id;
    const offers = goods
        .filter(item => item !== 'bronze_pickaxe')
        .map(item => {
            const id = ObjType.getId(item),
                type = ObjType.get(id);
            return {
                item,
                price: listedPrice(id),
                owned: owns(p, id),
                attack: param(type, 'slashattack'),
                strength: param(type, 'strengthbonus'),
                speed: param(type, 'attackrate')
            };
        });
    // Never replace an unassessed weapon or pay for a sidegrade.
    const wielded = offers.find(o => ObjType.getId(o.item) === hand);
    if (hand !== undefined && !wielded) return;
    const best = meleeChoice(offers, p.baseLevels[0], wielded, wealth(p));
    if (!best) return;
    // A weapon outside the audited equip set can still veto a redundant buy.
    // This bounded container inspection runs only for a prospective upgrade.
    if (
        !best.owned &&
        [InvType.INV, InvType.getId('bank')].some(inv =>
            p.getInventory(inv)?.items.some(i => {
                if (!i) return false;
                const obj = ObjType.get(i.id);
                return obj.wearpos === 3 && param(obj, 'strengthbonus') >= best.strength && param(obj, 'attackrate') <= best.speed;
            })
        )
    )
        return;
    return { need: 'melee_upgrade', item: best.item };
}

export function usingItem(p: Player, item: Good, activity: TrainingActivity) {
    const id = ObjType.getId(item);
    if (activity === 'combat') return p.invGetSlot(InvType.WORN, 3)?.id === id;
    if (activity === 'mining') return usablePickaxe(p) === id;
    // The native axe checker gives iron precedence over bronze.
    return (
        activity === 'woodcutting' &&
        axes()
            .filter(i => carried(p, i) || p.invTotal(InvType.WORN, i))
            .every(i => i === id || (item === 'iron_axe' && i === ObjType.getId('bronze_axe'))) &&
        Boolean(carried(p, id) || p.invTotal(InvType.WORN, id))
    );
}

type Event = (name: string, extra?: Record<string, unknown>) => void;
export class AccountProgression implements BehaviorController {
    readonly activity = 'acquisition';
    state: BehaviorState = 'IDLE';
    paused = false;
    done = false;
    reason?: string;
    private work: AcquisitionWork;
    private items: Items;
    private journey?: NavigationExecutor;
    private combat?: Combat;
    private bank?: Banking;
    private destination?: BankDestination;
    private shop?: NativeShop;
    private reopenAt = 0;
    private opens = 0;
    private price: number;
    private id: number;
    private interrupted = false;
    private routeChecked = false;
    private permitted = (t: WorldTile) => safeTile(t, this.player) && navigationAccess(worldGraph(), this.player).tile(t);
    constructor(
        private player: Player,
        private plan: PlanIntent,
        private policy: CombatPolicy,
        private canEarn: () => boolean,
        private budget: () => boolean,
        private discover: () => boolean,
        private emit: Event,
        private random: () => number,
        private persist: () => void
    ) {
        this.work = plan.acquisition!;
        this.id = ObjType.getId(this.work.item);
        this.price = listedPrice(this.id);
        this.items = eventItems(player);
        this.paused = !!this.work.paused;
    }
    get earning() {
        return !!this.combat;
    }
    snapshot() {
        return {
            activity: this.activity,
            state: this.state,
            reason: this.reason ?? this.work.reason,
            stage: this.combat ? 'earn' : this.bank ? 'bank' : this.shop ? 'shop' : 'assess',
            item: this.work.item
        };
    }
    nativeScript(name: string, aborted: boolean, source?: string, completed = false) {
        this.shop?.observe(name, source, completed && !aborted);
        this.journey?.nativeScript(name, aborted, source);
        this.combat?.nativeScript(name, aborted, source, completed);
        if (aborted) this.reason = 'NATIVE_SCRIPT_ERROR';
    }
    nativeDamage(p: Player, damage: number) {
        this.combat?.nativeDamage(p, damage);
    }
    locationSupported(t: WorldTile) {
        return navigationAccess(worldGraph(), this.player).tile(t);
    }
    approvedNavigationTransition(from: WorldTile, to: WorldTile, tick: number) {
        return this.combat?.approvedNavigationTransition(from, to, tick) ?? this.journey?.approvedNavigationTransition(from, to, tick) ?? false;
    }
    stop(p: Player) {
        this.journey?.suspend(p);
        this.combat?.stop(p);
        cancelAction(p);
        this.journey = this.shop = this.destination = this.bank = this.combat = undefined;
    }
    suspendNavigation(p: Player) {
        if (this.interrupted) return;
        this.interrupted = true;
        this.routeChecked = false;
        this.journey?.suspend(p);
        this.combat?.suspendNavigation(p);
        this.journey = this.shop = this.destination = this.bank = undefined;
    }
    resume(tick: number, p?: Player) {
        this.paused = false;
        if (this.combat) {
            if (p && !this.combat.planningSafe(p)) {
                this.reason = 'INVENTORY_CHANGED';
                return;
            }
            this.combat.resume(tick, p);
        } else if (p) this.stop(p);
    }
    reconcileEvent(p: Player, tick: number, changes: readonly ItemChange[]) {
        if (this.combat ? !this.combat.reconcileEvent(p, tick, changes) : !reconcileItemReceipts(this.items, eventItems(p), changes)) return false;
        this.items = eventItems(p);
        this.interrupted = false;
        return true;
    }
    private travel(p: Player, tick: number, to: WorldTile) {
        this.journey ??= new NavigationExecutor(to, worldGraph(), this.budget, this.discover, this.emit);
        this.state = this.journey.tick(p, tick);
        if (this.state === 'MANUAL_INTERVENTION_REQUIRED') this.reason = 'UNSAFE_ACQUISITION_ROUTE';
        if (this.state === 'ROUTE_BLOCKED') this.reason = 'ACQUISITION_ROUTE_BLOCKED';
        if (this.state !== 'ARRIVED') return false;
        this.journey = undefined;
        return true;
    }
    private event = (name: string, extra?: Record<string, unknown>) => {
        if (name === 'native_pickup') {
            if (extra?.item !== 'coins' || !extra.ownedCoinReceipt) {
                this.reason = 'INVENTORY_CHANGED';
                return;
            }
            this.work.earned += Number(extra.count);
            this.emit('currency_earned', { count: extra.count, ticks: this.work.ticks });
        }
        this.emit(name, extra);
    };
    tick(p: Player, tick: number) {
        const w = this.work;
        if (this.done || this.reason) return;
        if (this.paused) {
            if (this.combat) {
                this.combat.paused = true;
                this.combat.tick(p, tick);
                this.state = this.combat.state;
            } else this.state = 'ACTIVITY_WAITING';
            return;
        }
        if (w.ticks >= 2400) {
            // Yield to the established retreat path if the earning deadline
            // lands during retaliation. Do not start another encounter.
            if (this.combat && !this.combat.canReassign(p) && this.combat.state !== 'ACTIVITY_WAITING') {
                this.combat.paused = true;
                this.combat.tick(p, tick);
                this.state = this.combat.state;
                return;
            }
            this.reason = 'ACQUISITION_TIMEOUT';
            return;
        }
        w.ticks++;
        if (this.combat) {
            if (carried(p, coins()) >= this.price && this.combat.canReassign(p) && this.combat.planningSafe(p) && !nativeAttacker(p)) {
                this.combat.stop(p);
                this.combat = undefined;
                this.items = eventItems(p);
                this.persist();
            } else {
                this.combat.tick(p, tick);
                this.state = this.combat.state;
                if (this.state === 'ACTIVITY_WAITING') this.reason = this.combat.reason ?? 'EARNING_UNAVAILABLE';
                return;
            }
        }
        if (navigationCondition(p) || nativeAttacker(p)) {
            this.reason = 'UNSAFE_ACQUISITION_ROUTE';
            return;
        }
        if (p.delayed || p.protect || p.activeScript) return;
        if (!reconcileItemReceipts(this.items, eventItems(p), [])) {
            this.reason = 'INVENTORY_CHANGED';
            return;
        }
        if (w.state === 'requested' || (w.spent && !owns(p, this.id))) {
            this.reason = 'UNCERTAIN_SHOP_RECEIPT';
            return;
        }
        if (w.need === 'melee_upgrade' && (!eligible(w.item, p.baseLevels[0]) || !meleeEligible(p))) {
            this.reason = 'INELIGIBLE_ITEM';
            return;
        }
        if (this.bank) {
            this.state = 'DEPOSIT_ITEMS';
            const result = this.bank.tick(p, tick, false);
            this.items = eventItems(p);
            if (result === 'complete') {
                this.bank = this.destination = undefined;
                this.routeChecked = false;
                return;
            }
            if (result !== 'working') this.reason = result;
            return;
        }
        const cash = carried(p, coins()),
            bank = stored(p, coins());
        const source = nextSource(
            Boolean(carried(p, this.id) || p.invTotal(InvType.WORN, this.id)),
            !!stored(p, this.id),
            cash,
            bank,
            this.price,
            true
        );
        if (source === 'use') {
            if (!usingItem(p, w.item, this.plan.goal!.activity)) {
                if (w.need !== 'melee_upgrade') {
                    this.reason = 'INELIGIBLE_ITEM';
                    return;
                }
                if (!this.budget()) return;
                if (!changeHand(p, w.item, true)) {
                    this.reason = 'UNCERTAIN_EQUIPMENT_RECEIPT';
                    return;
                }
                w.equipped = true;
                this.emit('equipment_verified', { item: w.item, ticks: w.ticks });
            }
            this.done = true;
            return;
        }
        if (p.invFreeSpace(InvType.INV) < (cash || source === 'withdraw' ? 1 : 2)) {
            this.reason = 'INVENTORY_FULL';
            return;
        }
        if (!this.routeChecked && source !== 'withdraw') {
            if (!this.discover()) return;
            const graph = worldGraph(),
                access = navigationAccess(graph, p),
                site = trainingSite(this.plan.site)!;
            const from = source === 'earn' ? trainingSite('lumbridge-goblins')!.anchor : p;
            if (
                !this.permitted(bob.stand) ||
                !planNavigation(graph, from, bob.stand, access, new Set(), 2048).plan ||
                !planNavigation(graph, bob.stand, site.anchor, access, new Set(), 2048).plan
            ) {
                this.reason = 'ACQUISITION_ROUTE_BLOCKED';
                return;
            }
            this.routeChecked = true;
            return;
        }
        if (source === 'withdraw' || source === 'withdraw_coins') {
            if (!this.destination) {
                if (!this.discover()) return;
                this.destination = reachableBank(p, p, source === 'withdraw' ? trainingSite(this.plan.site)!.anchor : bob.stand)?.bank;
                if (!this.destination) {
                    this.reason = 'BANK_UNREACHABLE';
                    return;
                }
            }
            if (!this.travel(p, tick, this.destination.anchor)) return;
            const target = source === 'withdraw' ? 1 : Math.min(cash + bank, this.price);
            this.bank = new Banking(this.budget, this.discover, this.event, {
                resources: [],
                tools: () => [],
                area: this.destination.area,
                permitted: this.permitted,
                stock: { items: [source === 'withdraw' ? this.id : coins()], target, minimum: target, kind: 'acquisition' }
            });
            return;
        }
        if (source === 'earn') {
            this.emit('insufficient_funds', { cash, price: this.price });
            if (!this.canEarn() || foodCount(p) < this.policy.minimumFoodToFight || !meleeEligible(p)) {
                this.reason = 'NO_SAFE_EARNING_METHOD';
                return;
            }
            this.combat = new Combat(
                p,
                { ...this.policy, publicLoot: false, buryBones: false },
                this.budget,
                this.discover,
                this.event,
                this.random,
                tick,
                undefined,
                trainingSite('lumbridge-goblins'),
                this.plan.training?.risk,
                true,
                true
            );
            return;
        }
        if (tick < this.reopenAt) return;
        if (!this.shop) {
            if (!this.travel(p, tick, bob.stand)) return;
            this.shop = new NativeShop(bob);
            this.emit('shop_reached', { ticks: w.ticks });
        }
        this.state = 'WAITING_FOR_NATIVE_ACTION';
        const opened = this.shop.open(p, tick, this.permitted, this.budget, this.discover);
        if (opened === 'waiting') return;
        // An NPC can enter the native observer list a turn after login.
        // Only retry opening. A sent transaction is never retried here.
        if (opened === 'SHOP_INTERRUPTED' && ++this.opens < 3) {
            cancelAction(p);
            this.shop = undefined;
            this.reopenAt = tick + this.opens * 4;
            this.emit('shop_reobserve', { reason: opened, ticks: w.ticks });
            return;
        }
        if (opened !== 'ready') {
            this.reason = opened;
            return;
        }
        if (!this.budget()) return;
        const result = this.shop.trade(p, this.id, true, (price, stock) => {
            w.state = 'requested';
            this.persist();
            this.emit('purchase_requested', { item: w.item, price, stock, ticks: w.ticks });
        });
        cancelAction(p);
        this.shop = undefined;
        if (result.receipt) {
            w.spent = result.receipt.price;
            w.state = 'active';
            this.items = eventItems(p);
            this.persist();
            this.emit('purchase_verified', { item: w.item, ...result.receipt, ticks: w.ticks, earned: w.earned, initialCoins: w.initialCoins });
        } else if (result.reason === 'INSUFFICIENT_FUNDS' && result.price) {
            this.price = result.price;
            this.routeChecked = false;
        } else this.reason = result.reason;
    }
}
