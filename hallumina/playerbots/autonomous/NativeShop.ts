import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import NpcType from '#/cache/config/NpcType.js';
import ParamType from '#/cache/config/ParamType.js';
import { ParamHelper } from '#/cache/config/ParamHelper.js';
import Component from '#/cache/config/Component.js';
import VarPlayerType from '#/cache/config/VarPlayerType.js';
import type Player from '#/engine/entity/Player.js';
import World from '#/engine/World.js';
import { inventoryAction, npcAction, cancelAction, heldAction } from './NativeActions.js';
import { eventItems, reconcileItemReceipts } from './RandomEventRecovery.js';
import { routePermitted, type TravelPolicy, distance } from './Travel.js';
import { shopPrice, settled, eligible, type Good } from './AcquisitionPolicy.js';

export const bob = { keeper: 'bob', shop: 'axeshop', stand: { x: 3233, z: 3203, level: 0 } };
export const general = { keeper: 'generalshopkeeper1', shop: 'generalshop1', stand: { x: 3209, z: 3246, level: 0 } };
export const coins = () => ObjType.getId('coins');
export const carried = (p: Player, id: number) => p.invTotal(InvType.INV, id);
export const stored = (p: Player, id: number) => p.invTotal(InvType.getId('bank'), id);
export const param = (type: NpcType | ObjType, key: string) => {
    const t = ParamType.getByName(key);
    if (!t) throw Error('unknown_native_parameter');
    return ParamHelper.getIntParam(t.id, type, t.defaultInt);
};
const variable = (p: Player, key: string) => p.vars[VarPlayerType.getId(key)];
const visible = (p: Player, name: string) => p.isComponentVisible(Component.getByName(name)!);

export function listedPrice(item: number) {
    const shop = InvType.getByName(bob.shop)!,
        keeper = NpcType.getByName(bob.keeper)!;
    if (!shop.stockobj?.includes(item)) throw Error('item_not_sold_here');
    return shopPrice(ObjType.get(item).cost, 0, 0, param(keeper, 'shop_sell_multiplier'), param(keeper, 'shop_delta'), true);
}

// Each caller has one outstanding interaction. No global watcher, polling of
// remote stock or inference from someone else's transaction.
export class NativeShop {
    private deadline = 0;
    private completed = false;
    private expecting = '';
    constructor(readonly vendor: typeof bob) {}
    observe(name: string, source: string | undefined, finished: boolean) {
        if (finished && name === this.expecting && source === 'shop.rs2') this.completed = true;
    }
    open(p: Player, tick: number, permitted: TravelPolicy, budget: () => boolean, discover: () => boolean) {
        if (visible(p, 'shop_template:inv') || visible(p, 'shop_template_side:inv')) {
            return this.deadline && this.ready(p) ? 'ready' : 'WRONG_INTERFACE';
        }
        if (this.deadline) return tick >= this.deadline || (!p.target && !p.hasWaypoints()) ? 'SHOP_INTERRUPTED' : 'waiting';
        if (!p.canAccess() || p.activeScript || p.protect || p.delayed || !discover()) return 'waiting';
        const { stand, keeper, shop } = this.vendor;
        for (let x = (stand.x - 3) & ~7; x <= stand.x + 3; x += 8)
            for (let z = (stand.z - 3) & ~7; z <= stand.z + 3; z += 8) {
                for (const n of World.gameMap.getZone(x, z, 0).getAllNpcsSafe()) {
                    if (!n.isActive || n.type !== NpcType.getId(keeper) || distance(n, stand) > 3 || !permitted(n)) continue;
                    const type = NpcType.get(n.type);
                    if (type.op?.[2] !== 'Trade' || param(type, 'owned_shop') !== InvType.getId(shop)) continue;
                    if (!budget()) return 'waiting';
                    if (!npcAction(p, n, 3)) return 'SHOP_INTERRUPTED';
                    if (!routePermitted(p, p.waypoints.slice(0, p.waypointIndex + 1).reverse(), false, permitted)) {
                        cancelAction(p);
                        return 'UNSAFE_SHOP_APPROACH';
                    }
                    this.deadline = tick + 30;
                    return 'waiting';
                }
            }
        return 'SHOP_UNAVAILABLE';
    }
    private ready(p: Player) {
        const key = InvType.getId(this.vendor.shop);
        return (
            visible(p, 'shop_template:inv') &&
            visible(p, 'shop_template_side:inv') &&
            variable(p, 'shop') === key &&
            p.getInventoryFromListener(p.invListeners.find(l => l.com === Component.getId('shop_template:inv'))) === p.getInventory(key) &&
            p.getInventoryFromListener(p.invListeners.find(l => l.com === Component.getId('shop_template_side:inv'))) === p.getInventory(InvType.INV)
        );
    }
    trade(p: Player, item: number, buy: boolean, request: (price: number, stock: number) => void) {
        if (!this.deadline || !this.ready(p)) return { reason: 'WRONG_INTERFACE' };
        const id = InvType.getId(this.vendor.shop),
            config = InvType.get(id),
            obj = ObjType.get(item);
        const index = config.stockobj?.indexOf(item) ?? -1;
        if (buy ? index < 0 : !config.allstock || item !== ObjType.getId('logs')) return { reason: 'UNSUPPORTED_GOODS' };
        const stock = p.invTotal(id, item),
            before = carried(p, item),
            cash = carried(p, coins());
        const base = index < 0 ? 0 : config.stockcount![index];
        const price = shopPrice(obj.cost, base, stock, variable(p, buy ? 'shop_sell' : 'shop_buy'), variable(p, 'shop_haggle'), buy);
        if ((obj.members && !p.members) || price < 1) return { reason: 'INELIGIBLE_ITEM' };
        if (buy && stock === 0) return { reason: 'EMPTY_STOCK' };
        if (buy && cash < price) return { reason: 'INSUFFICIENT_FUNDS', price };
        if (p.invFreeSpace(InvType.INV) < 1) return { reason: 'INVENTORY_FULL' };
        if (buy && (before || stored(p, item) || p.invTotal(InvType.WORN, item))) return { reason: 'ALREADY_OWNED' };
        const slot = p.getInventory(buy ? id : InvType.INV)!.items.findIndex(i => i?.id === item);
        if (slot < 0) return { reason: 'ITEM_UNAVAILABLE' };
        const component = buy ? 'shop_template:inv' : 'shop_template_side:inv';
        const holdings = eventItems(p);
        request(price, stock);
        this.completed = false;
        this.expecting = '[inv_button2,' + component + ']';
        // This pin executes shop_request synchronously in InvButtonHandler.
        // Read the shared delta in this same turn before another actor can buy.
        const accepted = inventoryAction(p, component, slot, item, 2);
        this.expecting = '';
        const stockDelta = p.invTotal(id, item) - stock,
            itemDelta = carried(p, item) - before,
            coinDelta = carried(p, coins()) - cash;
        if (
            !settled(buy, price, stockDelta, itemDelta, coinDelta, accepted && this.completed) ||
            !reconcileItemReceipts(holdings, eventItems(p), [
                { inventory: InvType.INV, id: item, count: itemDelta },
                { inventory: InvType.INV, id: coins(), count: coinDelta }
            ])
        )
            return { reason: 'UNCERTAIN_SHOP_RECEIPT' };
        return { receipt: { price, stock, stockDelta, itemDelta, coinDelta, cash, remaining: cash + coinDelta } };
    }
}

export function changeHand(p: Player, item: Good, equip: boolean) {
    const id = ObjType.getId(item),
        old = p.invGetSlot(InvType.WORN, 3)?.id;
    const slot = p.getInventory(InvType.INV)!.items.findIndex(i => i?.id === id);
    if (
        equip
            ? slot < 0 || old === id || !eligible(item, p.baseLevels[0]) || ObjType.get(id).wearpos !== 3
            : old !== id || p.invFreeSpace(InvType.INV) < 1
    )
        return false;
    const before = eventItems(p);
    const accepted = equip ? heldAction(p, slot, id, 2) : inventoryAction(p, 'wornitems:wear', 3, id, 1);
    const move = (id: number, n: number) => [
        { inventory: InvType.INV, id, count: -n },
        { inventory: InvType.WORN, id, count: n }
    ];
    return (
        accepted &&
        p.invGetSlot(InvType.WORN, 3)?.id === (equip ? id : undefined) &&
        reconcileItemReceipts(before, eventItems(p), [...move(id, equip ? 1 : -1), ...(equip && old !== undefined ? move(old, -1) : [])])
    );
}
