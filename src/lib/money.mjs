/**
 * DELIXA money math — single source of truth for every money formula.
 * Plain ESM with no dependencies so it can be unit-tested with `node --test`
 * and imported by the React app (Vite) and by the server bundle alike.
 * Every formula here is covered by tests/money.test.mjs.
 */

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Total value of a return: goods + return shipping + other costs. */
export function returnTotal(ret) {
  return round2(num(ret?.return_amount) + num(ret?.return_shipping_cost) + num(ret?.other_cost));
}

/** Sum of the full value of a list of returns (goods + shipping + other). */
export function returnsTotalValue(list = []) {
  return round2((list || []).reduce((sum, r) => sum + returnTotal(r), 0));
}

/** Who pays the return cost, and how much lands on the merchant. */
export function returnCostSplit({ payer, cost, refundable }) {
  const c = Math.max(0, num(cost));
  const r = Math.max(0, num(refundable));
  if (payer === 'customer') {
    return { merchantCharge: 0, customerNetRefund: round2(Math.max(0, r - c)) };
  }
  if (payer === 'merchant') {
    return { merchantCharge: round2(c), customerNetRefund: round2(r) };
  }
  return { merchantCharge: 0, customerNetRefund: round2(r) };
}

/**
 * What a merchant is debited for a set of returns:
 *   goods value (return_amount + other_cost)  ← the money the customer got back
 * + the return cost, but only when the merchant bears it.
 * The cost comes from the RETURN_COST ledger entry when one exists (that is
 * where the payer decision is recorded); legacy returns without such a row
 * fall back to return_shipping_cost, which is how they were always charged.
 */
export function returnsDebitTotal(returns = [], transactions = [], deliveredOrderIds = null) {
  const costRows = (transactions || []).filter((t) =>
    String(t?.type || t?.transaction_type || '').toUpperCase().includes('RETURN')
  );
  const costByReturn = new Map();
  for (const t of costRows) {
    const key = t.reference_return_id || t.return_id;
    if (key) costByReturn.set(key, (costByReturn.get(key) || 0) + num(t.amount));
  }
  return round2(
    (returns || []).reduce((sum, r) => {
      const recorded = costByReturn.has(r.id);
      const cost = recorded ? costByReturn.get(r.id) : num(r.return_shipping_cost);
      // Goods are only refunded to the merchant's account when the original
      // order had actually been delivered and collected. A return on an
      // undelivered order never paid the merchant, so there is nothing to take back.
      const goodsPaid = deliveredOrderIds === null
        ? true
        : (deliveredOrderIds instanceof Set ? deliveredOrderIds.has(r.order_id) : (deliveredOrderIds || []).includes(r.order_id));
      const goods = goodsPaid ? num(r.return_amount) + num(r.other_cost) : 0;
      return sum + goods + cost;
    }, 0)
  );
}

/**
 * Merchant net position.
 * credit = COD collected on delivered orders + manual credits
 * debit  = shipping fees on delivered orders + returns debit + payouts + manual debits
 */
export function merchantNet({ deliveredCod = 0, deliveredShipping = 0, returns = [], returnsDebit, payouts = 0, manual = [] }) {
  const debit = returnsDebit !== undefined ? num(returnsDebit) : returnsDebitTotal(returns);
  const manualDelta = (manual || []).reduce(
    (sum, t) => sum + (t.direction === 'debit' ? -num(t.amount) : num(t.amount)),
    0
  );
  return round2(num(deliveredCod) - num(deliveredShipping) - debit - num(payouts) + manualDelta);
}

/** Courier cash in hand. Negative means the courier paid more than he collected. */
export function courierOutstanding({ deliveredCod = 0, settled = 0 }) {
  return round2(num(deliveredCod) - num(settled));
}

/** Delivery success rate: null when nothing has been delivered or failed yet. */
export function deliverySuccessRate(delivered, failed) {
  const d = num(delivered);
  const f = num(failed);
  if (d + f <= 0) return null;
  return Math.round((d / (d + f)) * 100);
}

/** Order outcome split. Returns are NOT orders, so they never enter the order count. */
export function orderOutcomeSplit({ totalOrders = 0, delivered = 0, failed = 0, cancelled = 0 }) {
  const total = Math.max(0, num(totalOrders));
  const done = num(delivered) + num(failed) + num(cancelled);
  return {
    total,
    delivered: num(delivered),
    failed: num(failed),
    cancelled: num(cancelled),
    inProgress: Math.max(0, total - done),
  };
}

/** COD still in the courier's hands to collect vs what he already collected. */
export function courierCodTotals(orders = []) {
  const TO_COLLECT = new Set(['assigned', 'picked_up', 'in_transit', 'out_for_delivery']);
  let toCollect = 0;
  let collected = 0;
  for (const o of orders || []) {
    const amount = num(o?.cod_amount);
    if (o?.status === 'delivered') collected += amount;
    else if (TO_COLLECT.has(o?.status)) toCollect += amount;
  }
  return { toCollect: round2(toCollect), collected: round2(collected) };
}

/** Collected COD as a percentage of the collectable COD (delivered + in progress only). */
export function codCollectionPct(collected, collectable) {
  const c = num(collected);
  const t = num(collectable);
  if (t <= 0) return 0;
  return Math.min(100, Math.round((c / t) * 100));
}

/** Platform revenue: paid rows of the single payments ledger. */
export function platformRevenue(payments = []) {
  return round2(
    payments
      .filter((p) => p && p.status === 'paid')
      .reduce((sum, p) => sum + num(p.amount), 0)
  );
}

/** The stored type of a ledger row, whatever the caller calls the column. */
export function txTypeOf(tx) {
  return String(tx?.raw_type || tx?.type || tx?.transaction_type || '').toUpperCase();
}

/**
 * Normalise a ledger row into credit/debit.
 *
 * The ledger table has no `direction` column: the meaning lives in the type.
 * A merchant settlement is money leaving the company to the merchant, so it is
 * a debit — reading it as a credit is what made settled balances stay due.
 */
export function normalizeTxType(tx) {
  const raw = txTypeOf(tx);
  if (raw.includes('RETURN') || raw.includes('DEBIT') || raw.includes('COST') || raw.includes('DEDUCT')) return 'debit';
  if (raw.includes('SETTLEMENT') || raw.includes('PAYOUT') || raw.includes('WITHDRAW')) return 'debit';
  if (raw.includes('SHIPPING') || raw.includes('FEE')) return 'debit';
  if (raw.includes('COLLECTION') || raw.includes('DEPOSIT')) return 'credit';
  return 'credit';
}

/** A settlement written to the ledger (already counted from merchant_settlements). */
export function isSettlementTx(tx) {
  const raw = txTypeOf(tx);
  return raw.includes('SETTLEMENT') || raw.includes('PAYOUT') || raw.includes('COLLECTION');
}

/** The automatic COD credit written when an order is delivered. */
export function isAutoCodCredit(tx) {
  return txTypeOf(tx) === 'CREDIT_TO_MERCHANT' && Boolean(tx?.reference_order_id || tx?.order_id);
}

/**
 * The automatic shipping-fee debit written next to that credit. It is already
 * subtracted as deliveredShipping, so counting the row again would charge the
 * merchant the fee twice.
 */
export function isAutoShippingFee(tx) {
  return txTypeOf(tx) === 'SHIPPING_FEE' && Boolean(tx?.reference_order_id || tx?.order_id);
}

/** Amount stored on a settlement row, whichever column this vintage uses. */
export function settlementAmount(s) {
  return num(s?.amount ?? s?.paid_amount ?? s?.net_paid_amount ?? s?.total_amount);
}

const PAYOUT_TYPES = new Set(['payout_to_merchant', 'payout', 'net_settlement']);
const COLLECTION_TYPES = new Set(['collection_from_merchant', 'debt_collection', 'collection']);

/** What a merchant settlement does to the balance: out to the merchant, or in from him. */
export function settlementEffect(settlement) {
  const kind = String(settlement?.type || settlement?.settlement_type || 'payout_to_merchant');
  const amount = Math.abs(settlementAmount(settlement));
  if (COLLECTION_TYPES.has(kind)) return { direction: 'credit', amount };
  if (PAYOUT_TYPES.has(kind)) return { direction: 'debit', amount };
  return { direction: 'debit', amount };
}

/**
 * The merchant's balance straight from the ledger.
 *
 * The ledger is complete: COD credit per delivered order, shipping fee debit
 * per delivered order, return goods and return cost debits, settlement rows
 * and manual entries. Every screen reads this, so the statement and the
 * balance can never disagree.
 */
export function merchantLedgerPosition(transactions = []) {
  return round2(
    (transactions || []).reduce(
      (sum, t) => sum + (normalizeTxType(t) === 'debit' ? -num(t?.amount) : num(t?.amount)),
      0
    )
  );
}

/**
 * The merchant's balance: what the company owes him, or he owes the company.
 *
 *   due = delivered COD − shipping fees − returns debit
 *         − settlements paid to the merchant + settlements collected from him
 *         ± manual ledger entries
 *
 * Settlements are read from merchant_settlements only. Their mirror rows in
 * merchant_transactions are skipped, so a settlement can never be counted
 * twice and can never cancel itself out.
 */
export function merchantPosition({
  deliveredCod = 0,
  deliveredShipping = 0,
  returnsDebit = 0,
  settlements = [],
  transactions = [],
} = {}) {
  let payouts = 0;
  let collections = 0;
  for (const s of settlements || []) {
    const effect = settlementEffect(s);
    if (effect.direction === 'debit') payouts += effect.amount;
    else collections += effect.amount;
  }

  const manualDelta = (transactions || [])
    .filter((t) => !isSettlementTx(t) && !isAutoCodCredit(t) && !isAutoShippingFee(t) && !txTypeOf(t).includes('RETURN_COST'))
    .reduce((sum, t) => {
      const amount = num(t?.amount);
      return sum + (normalizeTxType(t) === 'debit' ? -amount : amount);
    }, 0);

  return round2(
    num(deliveredCod) - num(deliveredShipping) - num(returnsDebit) - payouts + collections + manualDelta
  );
}

/** Running balance for a merchant ledger, oldest first. */
export function ledgerWithRunningBalance(transactions = []) {
  const asc = [...transactions].sort(
    (a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
  );
  let balance = 0;
  const rows = asc.map((t) => {
    const type = normalizeTxType(t);
    balance = round2(balance + (type === 'debit' ? -num(t.amount) : num(t.amount)));
    return { ...t, type, direction: type, raw_type: t.type || t.transaction_type, running_balance: balance };
  });
  return rows.reverse();
}
