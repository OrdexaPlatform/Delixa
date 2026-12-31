import test from 'node:test';
import assert from 'node:assert/strict';
import { companyProfit, courierDeliveryCost } from '../src/lib/profit.mjs';

const company = { delivery_cost_per_order: 0, failed_order_cost: 0 };
const delivered = (id, fee, courierId = 'c1') => ({ id, status: 'delivered', shipping_fee: fee, courier_id: courierId });

test('with no costs entered the profit is the revenue, not a guess', () => {
  const p = companyProfit({ orders: [delivered('1', 30), delivered('2', 45)], company });
  assert.equal(p.revenue, 75);
  assert.equal(p.deliveryCost, 0);
  assert.equal(p.profit, 75);
});

test('every delivered order costs the company default', () => {
  const p = companyProfit({
    orders: [delivered('1', 30), delivered('2', 30), delivered('3', 30)],
    company: { delivery_cost_per_order: 12 },
  });
  assert.equal(p.deliveryCost, 36);
  assert.equal(p.profit, 54);
});

test("a courier's own rate beats the company default", () => {
  const couriers = [{ id: 'c1', delivery_cost_per_order: 20 }, { id: 'c2', delivery_cost_per_order: null }];
  const p = companyProfit({
    orders: [delivered('1', 40, 'c1'), delivered('2', 40, 'c2')],
    couriers,
    company: { delivery_cost_per_order: 10 },
  });
  assert.equal(p.deliveryCost, 30, '20 for the overridden courier + 10 for the one on the default');
  assert.equal(p.profit, 50);
});

test('failed shipments and returns cost the failed/returned rate', () => {
  const p = companyProfit({
    orders: [delivered('1', 100), { id: '2', status: 'failed', shipping_fee: 40, courier_id: 'c1' }],
    returns: [{ id: 'r1' }],
    company: { delivery_cost_per_order: 10, failed_order_cost: 15 },
  });
  assert.equal(p.revenue, 100, 'a failed shipment earns nothing');
  assert.equal(p.returnCost, 30, 'one failed order + one return');
  assert.equal(p.deliveryCost, 10);
  assert.equal(p.profit, 60);
});

test('missing or negative numbers never move the profit', () => {
  const p = companyProfit({
    orders: [{ id: '1', status: 'delivered', shipping_fee: null }, { id: '2', status: 'delivered' }],
    couriers: [{ id: 'c1', delivery_cost_per_order: '' }],
    company: { delivery_cost_per_order: -5, failed_order_cost: 'x' },
  });
  assert.equal(p.revenue, 0);
  assert.equal(p.deliveryCost, 0);
  assert.equal(p.profit, 0);
  assert.equal(courierDeliveryCost({ id: 'c1', delivery_cost_per_order: 7 }, { delivery_cost_per_order: 3 }), 7);
});
