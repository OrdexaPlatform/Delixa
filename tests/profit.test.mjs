import test from 'node:test';
import assert from 'node:assert/strict';
import { companyProfit, courierDeliveryCost, returnLegCost } from '../src/lib/profit.mjs';

const company = { delivery_cost_per_order: 0 };
const delivered = (id, fee, courierId = 'c1') => ({ id, status: 'delivered', shipping_fee: fee, courier_id: courierId });

test('with no costs entered the profit is the revenue, not a guess', () => {
  const p = companyProfit({ orders: [delivered('1', 30), delivered('2', 45)], company });
  assert.equal(p.revenue, 75);
  assert.equal(p.deliveryCost, 0);
  assert.equal(p.profitBeforeReturns, 75);
  assert.equal(p.profitAfterReturns, 75);
});

test('every delivered order costs the company default', () => {
  const p = companyProfit({
    orders: [delivered('1', 30), delivered('2', 30), delivered('3', 30)],
    company: { delivery_cost_per_order: 12 },
  });
  assert.equal(p.deliveryCost, 36);
  assert.equal(p.profitBeforeReturns, 54);
  assert.equal(p.profitAfterReturns, 54, 'no returns, so the two profits agree');
});

test("a courier's own rate beats the company default", () => {
  const couriers = [{ id: 'c1', delivery_cost_per_order: 20 }, { id: 'c2', delivery_cost_per_order: null }];
  const p = companyProfit({
    orders: [delivered('1', 40, 'c1'), delivered('2', 40, 'c2')],
    couriers,
    company: { delivery_cost_per_order: 10 },
  });
  assert.equal(p.deliveryCost, 30, '20 for the overridden courier + 10 for the one on the default');
  assert.equal(p.profitBeforeReturns, 50);
});

test('a return costs the trip out and the trip back, and the two profits split', () => {
  const p = companyProfit({
    orders: [delivered('1', 100), delivered('2', 100)],
    returns: [{ id: 'r1', courier_id: 'c1' }],
    company: { delivery_cost_per_order: 86 },
  });
  assert.equal(p.revenue, 200);
  assert.equal(p.deliveryCost, 172);
  assert.equal(p.profitBeforeReturns, 28);
  assert.equal(p.returnsCost, 172, '86 out + 86 back');
  assert.equal(p.profitAfterReturns, -144);
  assert.equal(p.profit, -144);
});

test('a company can set its own return rate', () => {
  const p = companyProfit({
    orders: [delivered('1', 100)],
    returns: [{ id: 'r1' }],
    company: { delivery_cost_per_order: 86, return_cost_per_order: 40 },
  });
  assert.equal(p.returnLegCostRate, 40);
  assert.equal(p.returnsCost, 126, '86 out + 40 back');
  assert.equal(p.profitAfterReturns, 100 - 86 - 126);
});

test('a failed shipment earns nothing and still costs both trips', () => {
  const p = companyProfit({
    orders: [delivered('1', 100), { id: '2', status: 'failed', shipping_fee: 40, courier_id: 'c1' }],
    company: { delivery_cost_per_order: 10 },
  });
  assert.equal(p.revenue, 100, 'a failed shipment earns nothing');
  assert.equal(p.failedCost, 20);
  assert.equal(p.profitBeforeReturns, 90);
  assert.equal(p.profitAfterReturns, 70);
});

test('missing or negative numbers never move the profit', () => {
  const p = companyProfit({
    orders: [{ id: '1', status: 'delivered', shipping_fee: null }, { id: '2', status: 'delivered' }],
    couriers: [{ id: 'c1', delivery_cost_per_order: '' }],
    company: { delivery_cost_per_order: -5 },
  });
  assert.equal(p.revenue, 0);
  assert.equal(p.deliveryCost, 0);
  assert.equal(p.profitAfterReturns, 0);
  assert.equal(courierDeliveryCost({ id: 'c1', delivery_cost_per_order: 7 }, { delivery_cost_per_order: 3 }), 7);
  assert.equal(returnLegCost({ delivery_cost_per_order: 9 }), 9);
  assert.equal(returnLegCost({ delivery_cost_per_order: 9, return_cost_per_order: 4 }), 4);
});

test('a delivered shipment with no fee is counted so the screen can explain a loss', () => {
  const p = companyProfit({
    orders: [
      { id: '1', status: 'delivered', shipping_fee: 0, courier_id: 'c1' },
      { id: '2', status: 'delivered', shipping_fee: 50, courier_id: 'c1' },
      { id: '3', status: 'pending', courier_id: 'c1' },
    ],
    company: { delivery_cost_per_order: 15 },
  });
  assert.equal(p.deliveredOrders, 2);
  assert.equal(p.missingShippingFee, 1);
  assert.equal(p.revenue, 50);
  assert.equal(p.profitBeforeReturns, 20);
});
