import test from 'node:test';
import assert from 'node:assert/strict';
import {
  returnTotal, returnCostSplit, merchantNet, courierOutstanding, deliverySuccessRate,
  orderOutcomeSplit, codCollectionPct, platformRevenue, normalizeTxType, ledgerWithRunningBalance, returnsTotalValue,
} from '../src/lib/money.mjs';

test('return total = goods + shipping + other (RET-670241-844)', () => {
  assert.equal(returnTotal({ return_amount: 2150, return_shipping_cost: 45, other_cost: 0 }), 2195);
  assert.equal(returnTotal({ return_amount: 50, return_shipping_cost: 5 }), 55);
  assert.equal(returnTotal({}), 0);
  assert.equal(returnTotal({ return_amount: '10.005', return_shipping_cost: '0.005' }), 10.01);
});

test('return cost split: customer pays -> merchant charged nothing', () => {
  assert.deepEqual(returnCostSplit({ payer: 'customer', cost: 45, refundable: 780 }), { merchantCharge: 0, customerNetRefund: 735 });
  assert.deepEqual(returnCostSplit({ payer: 'merchant', cost: 45, refundable: 780 }), { merchantCharge: 45, customerNetRefund: 780 });
  assert.deepEqual(returnCostSplit({ payer: 'none', cost: 45, refundable: 780 }), { merchantCharge: 0, customerNetRefund: 780 });
  // never refund a negative amount
  assert.equal(returnCostSplit({ payer: 'customer', cost: 900, refundable: 780 }).customerNetRefund, 0);
});

test('merchant net: QA store with 123 COD and a 5 EGP return', () => {
  const net = merchantNet({ deliveredCod: 123, deliveredShipping: 0, returns: [{ return_amount: 50, return_shipping_cost: 5 }], payouts: 0 });
  assert.equal(net, 68);
});

test('merchant net: returned goods are debited, not just the shipping', () => {
  const withGoods = merchantNet({ deliveredCod: 2150, returns: [{ return_amount: 2150, return_shipping_cost: 45 }] });
  assert.equal(withGoods, -45);
});

test('merchant net: manual ledger rows move the balance', () => {
  const net = merchantNet({ deliveredCod: 100, manual: [{ direction: 'credit', amount: 10 }, { direction: 'debit', amount: 30 }] });
  assert.equal(net, 80);
});

test('courier outstanding can go negative when he overpaid', () => {
  assert.equal(courierOutstanding({ deliveredCod: 0, settled: 100 }), -100);
  assert.equal(courierOutstanding({ deliveredCod: 123, settled: 0 }), 123);
  assert.equal(courierOutstanding({ deliveredCod: 123, settled: 50 }), 73);
});

test('delivery success rate is null when there is nothing to measure', () => {
  assert.equal(deliverySuccessRate(0, 0), null);
  assert.equal(deliverySuccessRate(2, 0), 100);
  assert.equal(deliverySuccessRate(1, 3), 25);
});

test('order outcome split keeps returns out of the order count', () => {
  assert.deepEqual(orderOutcomeSplit({ totalOrders: 6, delivered: 2, failed: 0, cancelled: 0 }),
    { total: 6, delivered: 2, failed: 0, cancelled: 0, inProgress: 4 });
});

test('COD collection percentage uses collectable orders only', () => {
  assert.equal(codCollectionPct(246, 246), 100);
  assert.equal(codCollectionPct(246, 0), 0);
  assert.equal(codCollectionPct(50, 200), 25);
});

test('platform revenue counts paid rows only', () => {
  assert.equal(platformRevenue([{ amount: 899, status: 'paid' }, { amount: 999, status: 'pending' }]), 899);
  assert.equal(platformRevenue([]), 0);
});

test('transaction types normalise and running balance adds up', () => {
  assert.equal(normalizeTxType({ type: 'CREDIT_TO_MERCHANT' }), 'credit');
  assert.equal(normalizeTxType({ type: 'RETURN_COST' }), 'debit');
  assert.equal(normalizeTxType({ transaction_type: 'RETURN_COST', direction: 'debit' }), 'debit');
  const rows = ledgerWithRunningBalance([
    { id: 'a', type: 'CREDIT_TO_MERCHANT', amount: 2150, created_at: '2026-12-29T07:00:00Z' },
    { id: 'b', type: 'RETURN_COST', amount: 45, created_at: '2026-12-29T08:00:00Z' },
  ]);
  assert.equal(rows[0].id, 'b');
  assert.equal(rows[0].running_balance, 2105);
  assert.equal(rows[1].running_balance, 2150);
  assert.equal(rows[0].type, 'debit');
  assert.equal(rows[1].type, 'credit');
});

test('returns total value aggregates the full return, not the stored cost column', () => {
  const rows = [
    { return_amount: 2150, return_shipping_cost: 45, other_cost: 0, total_return_amount: 45 },
    { return_amount: 990, return_shipping_cost: 45, other_cost: 0, total_return_amount: 40 },
  ];
  assert.equal(returnsTotalValue(rows), 3230);
  // the old behaviour (summing the stored cost column) under-reported by 3,190
  assert.equal(rows.reduce((s, r) => s + Number(r.total_return_amount || 0), 0), 85);
  assert.equal(returnsTotalValue([]), 0);
});
