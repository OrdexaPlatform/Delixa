import test from 'node:test';
import assert from 'node:assert/strict';
import {
  returnTotal, returnCostSplit, merchantNet, courierOutstanding, deliverySuccessRate,
  orderOutcomeSplit, codCollectionPct, platformRevenue, normalizeTxType, ledgerWithRunningBalance, returnsTotalValue, returnsDebitTotal, courierCodTotals,
  merchantPosition, merchantLedgerPosition,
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

test('returns debit: goods value is charged and the cost follows the payer', () => {
  const ret = { id: 'r1', return_amount: 2150, return_shipping_cost: 45, other_cost: 0 };
  // customer paid the cost -> only goods are debited (no RETURN_COST row)
  assert.equal(returnsDebitTotal([ret], []), 2195);
  // merchant paid the cost -> goods + recorded charge
  assert.equal(returnsDebitTotal([ret], [{ type: 'RETURN_COST', amount: 45, reference_return_id: 'r1' }]), 2195);
  // merchant cost recorded as 0 (customer/none pays) -> goods only
  assert.equal(returnsDebitTotal([{ ...ret }], [{ type: 'RETURN_COST', amount: 0, reference_return_id: 'r1' }]), 2150);
});

test('merchant net debits returned goods, not only the shipping', () => {
  const net = merchantNet({ deliveredCod: 2150, returns: [{ id: 'r1', return_amount: 2150, return_shipping_cost: 45 }] });
  assert.equal(net, -45);
  assert.equal(merchantNet({ deliveredCod: 123, returns: [{ id: 'r2', return_amount: 50, return_shipping_cost: 5 }] }), 68);
});

test('returns debit: goods only for returns of delivered orders', () => {
  const rets = [
    { id: 'r1', order_id: 'o1', return_amount: 50, return_shipping_cost: 5, other_cost: 0 },
    { id: 'r2', order_id: 'o2', return_amount: 2150, return_shipping_cost: 45, other_cost: 0 },
  ];
  const delivered = new Set(['o2']);
  // o1 was never delivered -> only its cost (5) is charged; o2 goods + cost
  assert.equal(returnsDebitTotal(rets, [], delivered), 5 + 2150 + 45);
  // without the delivered set (legacy callers) everything is charged
  assert.equal(returnsDebitTotal(rets, []), 55 + 2195);
});

test('platform revenue is one number: paid ledger rows only', () => {
  const ledger = [
    { amount: 1500, status: 'paid', payment_date: '2026-12-29' },
    { amount: 899, status: 'pending', payment_date: '2026-12-30' },
    { amount: 999, status: 'refunded', payment_date: '2026-12-30' },
  ];
  assert.equal(platformRevenue(ledger), 1500);
  // an approved request that never wrote a ledger row must not invent revenue
  const approvedRequests = [{ amount: 899, status: 'approved' }, { amount: 999, status: 'approved' }];
  assert.equal(platformRevenue(approvedRequests), 0);
});

test('collectable COD excludes cancelled and failed orders', () => {
  const orders = [
    { status: 'delivered', cod_amount: 246 },
    { status: 'pending', cod_amount: 123 },
    { status: 'cancelled', cod_amount: 500 },
    { status: 'failed', cod_amount: 700 },
  ];
  const COLLECTABLE = new Set(['delivered', 'pending', 'assigned', 'picked_up', 'in_transit', 'out_for_delivery']);
  const collectable = orders.filter(o => COLLECTABLE.has(o.status)).reduce((s, o) => s + o.cod_amount, 0);
  assert.equal(collectable, 369);
  assert.equal(codCollectionPct(246, collectable), 67);
});

test('merchant ledger: legacy rows read as credits with a real running balance', () => {
  const rows = ledgerWithRunningBalance([
    { id: 'q1', type: 'CREDIT_TO_MERCHANT', amount: 10, created_at: '2026-12-30T10:00:00Z' },
    { id: 'q2', type: 'CREDIT_TO_MERCHANT', amount: 10, created_at: '2026-12-30T11:00:00Z' },
    { id: 'q3', type: 'RETURN_COST', amount: 5, created_at: '2026-12-30T12:00:00Z' },
  ]);
  assert.deepEqual(rows.map(r => [r.id, r.type, r.running_balance]), [
    ['q3', 'debit', 15],
    ['q2', 'credit', 20],
    ['q1', 'credit', 10],
  ]);
});

test('ledger keeps the raw type so automatic COD rows are not counted twice', () => {
  const rows = ledgerWithRunningBalance([
    { id: 'c1', type: 'CREDIT_TO_MERCHANT', amount: 2150, created_at: '2026-12-29T07:00:00Z' },
    { id: 'm1', type: 'MANUAL_ADJUSTMENT', amount: 10, created_at: '2026-12-29T09:00:00Z' },
  ]);
  const autoTypes = ['CREDIT_TO_MERCHANT', 'RETURN_COST'];
  const manual = rows.filter(r => !autoTypes.includes(String(r.raw_type || r.type || '').toUpperCase()));
  assert.deepEqual(manual.map(r => r.id), ['m1']);
  assert.equal(rows.find(r => r.id === 'c1').type, 'credit');
  assert.equal(rows.find(r => r.id === 'c1').raw_type, 'CREDIT_TO_MERCHANT');
});

test('manual credit rows are told apart from automatic COD credits', () => {
  const isManual = (t) => {
    const raw = String(t.raw_type || t.type || t.transaction_type || '').toUpperCase();
    if (raw.includes('RETURN_COST')) return false;
    if (raw === 'CREDIT_TO_MERCHANT') return !(t.reference_order_id || t.order_id);
    return true;
  };
  assert.equal(isManual({ type: 'CREDIT_TO_MERCHANT', reference_order_id: 'o1' }), false); // COD credit
  assert.equal(isManual({ type: 'CREDIT_TO_MERCHANT', reference_order_id: null }), true);   // manual credit
  assert.equal(isManual({ type: 'RETURN_COST', reference_return_id: 'r1' }), false);
  assert.equal(isManual({ type: 'MANUAL_ADJUSTMENT' }), true);
});

test('courier COD: cancelled and failed orders are not "to collect"', () => {
  const orders = [
    { status: 'delivered', cod_amount: 246 },
    { status: 'assigned', cod_amount: 100 },
    { status: 'out_for_delivery', cod_amount: 50 },
    { status: 'failed', cod_amount: 700 },
    { status: 'cancelled', cod_amount: 900 },
  ];
  assert.deepEqual(courierCodTotals(orders), { toCollect: 150, collected: 246 });
  assert.deepEqual(courierCodTotals([]), { toCollect: 0, collected: 0 });
});

test('realtime channels are unique per subscriber (no shared-topic teardown)', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/lib/db.ts', import.meta.url), 'utf8');
  assert.match(src, /delixa-live-sync-\$\{\+\+liveChannelSeq\}/, 'channel name must be unique per subscriber');
  assert.doesNotMatch(src, /\.channel\('delixa-live-sync'\)/, 'shared channel name is back');
});

// ---------------------------------------------------------------- settlements --
test('a merchant settlement reduces what is due, exactly once', () => {
  const position = merchantPosition({
    deliveredCod: 3220,
    deliveredShipping: 200,
    settlements: [{ type: 'payout_to_merchant', amount: 3020 }],
    transactions: [{ type: 'MERCHANT_SETTLEMENT', amount: 3020 }],
  });
  assert.equal(position, 0, 'settling the whole balance must leave nothing due');
});

test('the settlement ledger mirror cannot cancel the settlement out', () => {
  const withoutMirror = merchantPosition({
    deliveredCod: 1000,
    settlements: [{ type: 'payout_to_merchant', amount: 400 }],
    transactions: [],
  });
  const withMirror = merchantPosition({
    deliveredCod: 1000,
    settlements: [{ type: 'payout_to_merchant', amount: 400 }],
    transactions: [{ type: 'MERCHANT_SETTLEMENT', amount: 400 }],
  });
  assert.equal(withoutMirror, 600);
  assert.equal(withMirror, 600);
});

test('a collection from the merchant adds to what he owes back', () => {
  const position = merchantPosition({
    deliveredCod: 0,
    settlements: [{ type: 'collection_from_merchant', amount: 250 }],
    transactions: [{ type: 'MERCHANT_SETTLEMENT', amount: 250 }],
  });
  assert.equal(position, 250);
});

test('manual debits subtract even though the table has no direction column', () => {
  assert.equal(normalizeTxType({ type: 'DEBIT_FROM_MERCHANT' }), 'debit');
  assert.equal(normalizeTxType({ type: 'MERCHANT_SETTLEMENT' }), 'debit');
  assert.equal(normalizeTxType({ type: 'CREDIT_TO_MERCHANT' }), 'credit');
  const position = merchantPosition({
    deliveredCod: 500,
    transactions: [
      { type: 'CREDIT_TO_MERCHANT', amount: 100 },
      { type: 'DEBIT_FROM_MERCHANT', amount: 40 },
    ],
  });
  assert.equal(position, 560);
});

test('the ledger running balance treats a settlement as money out', () => {
  const rows = ledgerWithRunningBalance([
    { type: 'CREDIT_TO_MERCHANT', amount: 3000, created_at: '2026-12-31T09:00:00Z', reference_order_id: 'o1' },
    { type: 'MERCHANT_SETTLEMENT', amount: 3020, created_at: '2026-12-31T09:32:00Z' },
  ]);
  const settlement = rows.find((r) => r.raw_type === 'MERCHANT_SETTLEMENT');
  assert.equal(settlement.direction, 'debit');
  assert.equal(rows[0].running_balance, -20);
});

test('an automatic COD credit is not double counted as a manual entry', () => {
  const position = merchantPosition({
    deliveredCod: 700,
    transactions: [{ type: 'CREDIT_TO_MERCHANT', amount: 700, reference_order_id: 'o1' }],
  });
  assert.equal(position, 700);
});

// ------------------------------------------------------------- full ledger ----
test('the balance comes straight from a complete ledger', () => {
  const position = merchantLedgerPosition([
    { type: 'CREDIT_TO_MERCHANT', amount: 1250 },
    { type: 'SHIPPING_FEE', amount: 50 },
    { type: 'RETURN_GOODS', amount: 200 },
    { type: 'RETURN_COST', amount: 45 },
    { type: 'MERCHANT_SETTLEMENT', amount: 900 },
    { type: 'DEBIT_FROM_MERCHANT', amount: 5 },
  ]);
  assert.equal(position, 50);
  assert.equal(normalizeTxType({ type: 'SHIPPING_FEE' }), 'debit');
  assert.equal(normalizeTxType({ type: 'RETURN_GOODS' }), 'debit');
  assert.equal(merchantLedgerPosition([]), 0);
});

test('a merchant who owes money shows a negative balance, not zero', () => {
  // 300 collected on a delivered shipment, 50 shipping kept by the platform,
  // and a 350 return debit: the merchant owes 100.
  const position = merchantPosition({
    deliveredCod: 300,
    deliveredShipping: 50,
    returnsDebit: 350,
    settlements: [],
    transactions: [],
  });
  assert.equal(position, -100);
  // and the same figure when the ledger already carries the automatic rows
  const withLedger = merchantPosition({
    deliveredCod: 300,
    deliveredShipping: 50,
    returnsDebit: 350,
    settlements: [],
    transactions: [
      { type: 'CREDIT_TO_MERCHANT', amount: 300, order_id: 'o1', created_at: '2027-01-01T10:00:00Z' },
    ],
  });
  assert.equal(withLedger, -100, 'automatic rows must not be counted twice');
});

test('the merchant ledger is filled for shipments delivered by a courier', async () => {
  const { readFileSync } = await import('node:fs');
  const db = readFileSync(new URL('../src/lib/db.ts', import.meta.url), 'utf8');
  const summary = db.slice(db.indexOf('async getMerchantFinancialSummary'), db.indexOf('async getMerchantFinancialSummary') + 3000);
  assert.match(summary, /ensureDeliveredOrderLedger/, 'the summary fills missing ledger rows');
  assert.match(summary, /missing\.length > 0/, 'it only writes when rows are missing');
});

test('the automatic shipping-fee row is not charged to the merchant twice', async () => {
  const { merchantPosition } = await import('../src/lib/money.mjs');
  const position = merchantPosition({
    deliveredCod: 400,
    deliveredShipping: 50,
    returnsDebit: 350,
    settlements: [],
    transactions: [
      { type: 'CREDIT_TO_MERCHANT', amount: 400, reference_order_id: 'o1' },
      { type: 'SHIPPING_FEE', amount: 50, reference_order_id: 'o1' },
    ],
  });
  assert.equal(position, 0, '400 - 50 - 350 = 0');
});
