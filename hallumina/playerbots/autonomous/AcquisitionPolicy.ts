import assert from 'node:assert/strict';

// Apply the pinned AccountLeveler owned-first and prerequisite policies to a
// small set of audited transactions. Prices and combat values come from r289.
export const goods = ['bronze_axe', 'iron_axe', 'steel_axe', 'bronze_pickaxe'] as const;
export type Good = (typeof goods)[number];
export type Need = 'missing_tool' | 'better_tool' | 'melee_upgrade';
export type Objective = { item: Good; need: Need };
export type AcquisitionWork = Objective & {
    state: 'active' | 'requested' | 'held' | 'deferred' | 'resumed' | 'productive';
    ticks: number;
    attempts: number;
    retryAt: number;
    reason?: string;
    earned: number;
    spent: number;
    equipped: boolean;
    initialCoins: number;
    paused?: true;
};
export function validateAcquisition(w: AcquisitionWork) {
    assert(
        w &&
            Object.keys(w).every(k =>
                ['item', 'need', 'state', 'ticks', 'attempts', 'retryAt', 'reason', 'earned', 'spent', 'equipped', 'initialCoins', 'paused'].includes(
                    k
                )
            )
    );
    assert(goods.includes(w.item) && ['missing_tool', 'better_tool', 'melee_upgrade'].includes(w.need));
    assert(['active', 'requested', 'held', 'deferred', 'resumed', 'productive'].includes(w.state));
    assert([w.ticks, w.attempts, w.retryAt, w.earned, w.spent, w.initialCoins].every(v => Number.isSafeInteger(v) && v >= 0));
    assert(w.ticks <= 2400 && w.attempts <= 3 && typeof w.equipped === 'boolean' && (w.paused === undefined || w.paused === true));
    assert(w.reason === undefined || (typeof w.reason === 'string' && /^[A-Z_0-9]{1,96}$/.test(w.reason)));
}
export type Offer = { item: Good; price: number; owned: boolean; attack: number; strength: number; speed: number };
export function eligible(item: Good, baseAttack: number) {
    // Content levelrequire/scripts/tier{1,5}.rs2 checks stat_base.
    return item !== 'bronze_pickaxe' && baseAttack >= (item === 'steel_axe' ? 5 : 1);
}
export function meleeChoice(offers: Offer[], baseAttack: number, hand: Offer | undefined, wealth: number) {
    const improvements = offers.filter(
        o =>
            eligible(o.item, baseAttack) && o.speed > 0 && (!hand || (o.attack >= hand.attack && o.strength > hand.strength && o.speed <= hand.speed))
    );
    const ranked = improvements.sort(
        (a, b) => Number(b.owned) - Number(a.owned) || b.strength - a.strength || b.attack - a.attack || a.speed - b.speed
    );
    // A single low-cost step when earning is required. Never grind for steel.
    return ranked.find(o => o.owned || o.price <= wealth) ?? ranked.find(o => o.item === 'iron_axe');
}
export function nextSource(owned: boolean, banked: boolean, cash: number, stored: number, price: number, canEarn: boolean) {
    if (owned) return 'use';
    if (banked) return 'withdraw';
    if (cash >= price) return 'buy';
    if (stored > 0) return 'withdraw_coins';
    return canEarn ? 'earn' : 'defer';
}
export function shopPrice(cost: number, base: number, stock: number, multiplier: number, delta: number, buy: boolean) {
    const swing = Math.min(1000, Math.max(-5000, (stock - base) * delta));
    return Math.max(buy ? 1 : 0, Math.floor((cost * Math.max(100, multiplier - swing)) / 1000));
}
export function settled(buy: boolean, price: number, stockDelta: number, itemDelta: number, coinDelta: number, completed: boolean) {
    const amount = buy ? 1 : -1;
    return completed && price > 0 && stockDelta === -amount && itemDelta === amount && coinDelta === -price * amount;
}
export function retryable(w: AcquisitionWork, now: number, limit: number) {
    return w.state === 'deferred' && w.retryAt <= now && w.attempts < limit && w.ticks < 2400;
}
