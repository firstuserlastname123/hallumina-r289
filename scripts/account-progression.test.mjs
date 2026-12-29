import assert from 'node:assert/strict';
import test from 'node:test';
import {
    eligible,
    meleeChoice,
    nextSource,
    shopPrice,
    settled,
    retryable,
    validateAcquisition
} from '../hallumina/playerbots/autonomous/AcquisitionPolicy.ts';

const bronze = { item: 'bronze_axe', price: 16, attack: 4, strength: 5, speed: 5, owned: true };
const iron = { item: 'iron_axe', price: 56, attack: 5, strength: 7, speed: 5, owned: false };
const steel = { item: 'steel_axe', price: 200, attack: 8, strength: 9, speed: 5, owned: false };
const work = {
    item: 'iron_axe',
    need: 'melee_upgrade',
    ticks: 42,
    attempts: 1,
    state: 'deferred',
    retryAt: 500,
    earned: 25,
    spent: 0,
    equipped: false,
    initialCoins: 0
};

test('tier scripts use base Attack and avoid sidegrades or slower equipment', () => {
    assert(!eligible('steel_axe', 4));
    assert(eligible('steel_axe', 5));
    assert.equal(meleeChoice([steel, iron, bronze], 4, bronze, 500), iron);
    assert.equal(meleeChoice([steel, iron, bronze], 5, bronze, 200), steel);
    assert.equal(meleeChoice([steel, iron], 5, bronze, 199), iron);
    assert.equal(meleeChoice([iron, { ...steel, speed: 6 }], 5, iron, 1000), undefined);
    assert.equal(meleeChoice([steel], 4, iron, 1000), undefined);
});
test('owned improvements, minimum step and no unbounded steel earning', () => {
    assert.equal(meleeChoice([steel, { ...iron, owned: true }], 10, bronze, 250).item, 'iron_axe');
    assert.equal(meleeChoice([steel, iron], 10, bronze, 0), iron);
    assert.equal(meleeChoice([steel], 10, iron, 199), undefined);
});
test('bank before purchase, earn to exact price and stop without safe prerequisites', () => {
    assert.equal(nextSource(true, true, 30, 0, 16, true), 'use');
    assert.equal(nextSource(false, true, 30, 0, 16, true), 'withdraw');
    assert.equal(nextSource(false, false, 0, 25, 16, true), 'withdraw_coins');
    assert.equal(nextSource(false, false, 15, 0, 16, false), 'defer');
    assert.equal(nextSource(false, false, 15, 0, 16, true), 'earn');
    assert.equal(nextSource(false, false, 16, 0, 16, true), 'buy');
});
test('actual marginal price and completed reciprocal settlement are required', () => {
    assert.equal(shopPrice(56, 5, 4, 1000, 20, true), 57);
    assert.equal(shopPrice(4, 0, 0, 400, 30, false), 1);
    assert.equal(shopPrice(4, 0, 10, 400, 30, false), 0);
    assert(settled(true, 57, -1, 1, -57, true));
    assert(settled(false, 1, 1, -1, 1, true));
    for (const [stock, item, coins, complete] of [
        [0, 0, 0, true],
        [-1, 1, -56, true],
        [0, 1, -57, true],
        [-1, 1, -57, false],
        [-1, 2, -57, true]
    ])
        assert(!settled(true, 57, stock, item, coins, complete));
});
test('durable request, intervention, timeout and retry limit prevent replay', () => {
    validateAcquisition(work);
    assert(!retryable(work, 499, 2));
    assert(retryable(work, 500, 2));
    for (const patch of [{ attempts: 2 }, { ticks: 2400 }, { state: 'held' }, { state: 'requested' }])
        assert(!retryable({ ...work, ...patch }, 9999, 2));
    for (const patch of [{ item: 'coins' }, { attempts: 4 }, { ticks: 2401 }, { state: 'replay' }, { extra: true }])
        assert.throws(() => validateAcquisition({ ...work, ...patch }));
});

import { acquisitionSummary } from './endurance-diagnostics.mjs';
test('anonymous summary separates requests, ownership, save retention and residuals', () => {
    const row = (coins, goods) => ({
        character: 1,
        exactNativeRoundTrip: true,
        inventories: { inventory: [{ item: 'coins', count: coins }], bank: [], equipment: [{ item: 'iron_axe', count: goods }] }
    });
    const e = {
        gameplay: { planning: { nativeAcquisition: true } },
        final: {
            sessions: [
                {
                    character: 1,
                    username: 'private-name',
                    plan: { acquisition: { state: 'held' } },
                    acquisitions: {
                        recent: [{ secret: 'private-name' }],
                        counts: {
                            purchase_requested: 2,
                            purchase_verified: 1,
                            earned: 35,
                            spent: 56,
                            earnedSpent: 31,
                            bought_iron_axe: 1,
                            productivePurchase: 1
                        },
                        failures: { UNCERTAIN_SHOP_RECEIPT: 1, 'private-name': 2 }
                    }
                }
            ]
        },
        before: [row(25, 0)],
        after: [row(4, 1)]
    };
    const summary = acquisitionSummary(e);
    assert(!JSON.stringify(summary).includes('private-name'));
    assert.equal(summary.purchaseRequests, 2);
    assert.equal(summary.verifiedPurchases, 1);
    assert.equal(summary.earnedSpenders, 1);
    assert.equal(summary.productiveBuyers, 1);
    assert.equal(summary.outstanding.held, 1);
    assert.deepEqual(summary.saveAudit, { checked: 1, retained: 1, coinResiduals: 0, unmatchedItems: 0, items: { iron_axe: 1 } });
    e.after = [row(5, 0)];
    assert.equal(acquisitionSummary(e).saveAudit.coinResiduals, 1);
    assert.equal(acquisitionSummary(e).saveAudit.unmatchedItems, 1);
    delete e.after;
    assert.equal(acquisitionSummary(e).saveAudit.checked, 0);
    assert.equal(acquisitionSummary({}), null);
});
