import test from 'node:test';
import assert from 'node:assert/strict';
import { cycleStart, effectiveLimit, limitState, limitMessageAr, addMonthsClamped, effectiveHeadcountLimit, headcountMessageAr } from '../src/lib/planLimits.mjs';

test('adding months keeps the day of month', () => {
  assert.equal(addMonthsClamped(new Date('2026-01-31T10:00:00Z'), 1).toISOString().slice(0, 10), '2026-02-28');
  assert.equal(addMonthsClamped(new Date('2026-03-15T10:00:00Z'), 1).toISOString().slice(0, 10), '2026-04-15');
});

test('the cycle starts at the subscription start and rolls with the billing cycle', () => {
  const start = '2026-01-10T00:00:00Z';
  assert.equal(cycleStart(start, 'monthly', new Date('2026-01-20T00:00:00Z')).toISOString().slice(0, 10), '2026-01-10');
  assert.equal(cycleStart(start, 'monthly', new Date('2026-03-01T00:00:00Z')).toISOString().slice(0, 10), '2026-02-10');
  assert.equal(cycleStart(start, 'annual', new Date('2026-06-01T00:00:00Z')).toISOString().slice(0, 10), '2026-01-10');
  assert.equal(cycleStart(start, 'annual', new Date('2027-02-01T00:00:00Z')).toISOString().slice(0, 10), '2027-01-10');
  assert.equal(cycleStart(null, 'monthly', new Date()), null);
});

test("the company's own max_orders wins over the plan", () => {
  assert.equal(effectiveLimit({ max_orders: 1000 }, { order_limit: 3000 }), 1000);
  assert.equal(effectiveLimit({ max_orders: 0 }, { order_limit: 3000 }), 3000);
  assert.equal(effectiveLimit({ max_orders: null }, { order_limit: 300 }), 300);
  assert.equal(effectiveLimit({}, {}), null);
});

test('a full plan blocks, an unfinished one does not', () => {
  assert.deepEqual(limitState({ used: 299, limit: 300 }), { used: 299, limit: 300, remaining: 1, blocked: false, percent: 100 });
  assert.equal(limitState({ used: 300, limit: 300 }).blocked, true);
  assert.equal(limitState({ used: 301, limit: 300 }).remaining, 0);
  assert.equal(limitState({ used: 5, limit: null }).blocked, false);
  assert.equal(limitState({ used: 5, limit: 0 }).limit, null);
});

test('the blocked message names the numbers in Arabic', () => {
  const msg = limitMessageAr({ used: 300, limit: 300, remaining: 0 });
  assert.match(msg, /300/);
  assert.match(msg, /باقتك/);
  assert.match(limitMessageAr({ used: 10, limit: 20, remaining: 10 }, 25), /25/);
});

test('courier and merchant caps follow the same precedence as orders', () => {
  assert.equal(effectiveHeadcountLimit({ max_couriers: 2 }, { courier_limit: 10 }, 'couriers'), 2);
  assert.equal(effectiveHeadcountLimit({ max_couriers: 0 }, { courier_limit: 10 }, 'couriers'), 10);
  assert.equal(effectiveHeadcountLimit({ max_merchants: 3 }, { merchant_limit: 50 }, 'merchants'), 3);
  assert.equal(effectiveHeadcountLimit({}, {}, 'merchants'), null);
});

test('a full head-count cap blocks with an Arabic message', () => {
  const state = limitState({ used: 2, limit: 2 });
  assert.equal(state.blocked, true);
  assert.match(headcountMessageAr('couriers', state), /المناديب/);
  assert.match(headcountMessageAr('merchants', { used: 5, limit: 5 }), /المتاجر/);
});
