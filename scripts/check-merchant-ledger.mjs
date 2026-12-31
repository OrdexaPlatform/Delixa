/**
 * Every merchant's statement must add up to the balance the screen shows.
 *
 *   DELIXA_SERVICE_KEY=... node scripts/check-merchant-ledger.mjs
 *
 * For each merchant it compares two independent readings:
 *   ledger   — sum of merchant_transactions (credit − debit)
 *   orders   — delivered COD − shipping fees − return debits ± settlements
 * and prints any merchant where they disagree.
 */
const SB = 'https://glnbfttcjzkcozurvzby.supabase.co/rest/v1';
const K = process.env.DELIXA_SERVICE_KEY;
if (!K) {
  console.error('DELIXA_SERVICE_KEY is required');
  process.exit(2);
}
const H = { apikey: K, Authorization: `Bearer ${K}` };
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const round2 = (n) => Math.round(n * 100) / 100;
const isDebit = (t) => {
  const raw = String(t || '').toUpperCase();
  return raw.includes('RETURN') || raw.includes('DEBIT') || raw.includes('COST') || raw.includes('DEDUCT')
    || raw.includes('SETTLEMENT') || raw.includes('PAYOUT') || raw.includes('SHIPPING');
};
const get = async (path) => {
  const out = []; let from = 0;
  for (;;) {
    const r = await fetch(`${SB}/${path}&limit=1000&offset=${from}`, { headers: H });
    const j = await r.json();
    if (!Array.isArray(j)) throw new Error(`${path}: ${JSON.stringify(j).slice(0, 160)}`);
    out.push(...j);
    if (j.length < 1000) return out;
    from += 1000;
  }
};

const [merchants, orders, returns, txs, settlements] = await Promise.all([
  get('merchants?select=id,store_name,company_id'),
  get('orders?select=id,merchant_id,status,cod_amount,shipping_fee'),
  get('returns?select=id,merchant_id,order_id,return_amount,other_cost,return_shipping_cost'),
  get('merchant_transactions?select=merchant_id,type,amount,reference_order_id,reference_return_id'),
  get('merchant_settlements?select=merchant_id,type,amount,net_paid_amount'),
]);

const delivered = new Set(orders.filter((o) => o.status === 'delivered').map((o) => o.id));
let mismatches = 0;
for (const m of merchants) {
  const rows = txs.filter((t) => t.merchant_id === m.id);
  const ledger = round2(rows.reduce((s, t) => s + (isDebit(t.type) ? -num(t.amount) : num(t.amount)), 0));

  const own = orders.filter((o) => o.merchant_id === m.id && o.status === 'delivered');
  const cod = own.reduce((s, o) => s + num(o.cod_amount), 0);
  const ship = own.reduce((s, o) => s + num(o.shipping_fee), 0);
  let retDebit = 0;
  for (const r of returns.filter((r) => r.merchant_id === m.id)) {
    const costRows = rows.filter((t) => t.reference_return_id === r.id && String(t.type).toUpperCase().includes('RETURN_COST'));
    const cost = costRows.length ? costRows.reduce((s, t) => s + num(t.amount), 0) : num(r.return_shipping_cost);
    const goods = delivered.has(r.order_id) ? num(r.return_amount) + num(r.other_cost) : 0;
    retDebit += goods + cost;
  }
  let payouts = 0, collections = 0;
  for (const s of settlements.filter((x) => x.merchant_id === m.id)) {
    const kind = String(s.type || 'payout_to_merchant');
    const amt = Math.abs(num(s.amount ?? s.net_paid_amount));
    if (kind.includes('collection') || kind.includes('debt')) collections += amt; else payouts += amt;
  }
  const manual = rows.filter((t) => {
    const raw = String(t.type).toUpperCase();
    if (raw.includes('SETTLEMENT') || raw.includes('RETURN') || raw.includes('SHIPPING')) return false;
    return !(raw === 'CREDIT_TO_MERCHANT' && t.reference_order_id);
  }).reduce((s, t) => s + (isDebit(t.type) ? -num(t.amount) : num(t.amount)), 0);

  const ordersSide = round2(cod - ship - retDebit - payouts + collections + manual);
  const ok = Math.abs(ledger - ordersSide) < 0.01;
  if (!ok) mismatches += 1;
  console.log(`${ok ? 'ok  ' : 'DIFF'} ${m.store_name}: ledger ${ledger} | orders ${ordersSide}`);
}
console.log(mismatches === 0 ? 'RESULT: every merchant statement matches its balance' : `RESULT: ${mismatches} merchant(s) disagree`);
process.exit(mismatches === 0 ? 0 : 1);
