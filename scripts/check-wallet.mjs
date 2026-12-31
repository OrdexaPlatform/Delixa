/**
 * Proves the wallet on the live API, using the QA company only.
 *
 *   DELIXA_SERVICE_KEY=... QA_COMPANY_ID=... QA_EMAIL=... QA_PASSWORD=... \
 *   node scripts/check-wallet.mjs
 *
 * 1. inside the free period a shipment is created and nothing is charged,
 * 2. once the free period is over and the balance is empty, create-order is
 *    refused with WALLET_EMPTY,
 * 3. after a top-up the shipment goes through and the ledger shows the pound
 *    with the balance before and after it.
 */
const API = 'https://delixa-app.pages.dev/api';
const SB = 'https://glnbfttcjzkcozurvzby.supabase.co';
const SERVICE = process.env.DELIXA_SERVICE_KEY;
const COMPANY = process.env.QA_COMPANY_ID;
const EMAIL = process.env.QA_EMAIL;
const PASSWORD = process.env.QA_PASSWORD;
if (!SERVICE || !COMPANY || !EMAIL || !PASSWORD) {
  console.error('DELIXA_SERVICE_KEY, QA_COMPANY_ID, QA_EMAIL and QA_PASSWORD are required');
  process.exit(2);
}

const rest = (path, init = {}) =>
  fetch(`${SB}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
const restJson = async (path, init) => (await rest(path, init)).json().catch(() => null);

const login = async () => {
  const r = await fetch(`${SB}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: SERVICE, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error(`login failed: ${JSON.stringify(j).slice(0, 200)}`);
  return j.access_token;
};

const createOrder = async (token, merchantId, note) => {
  const today = new Date().toISOString().slice(0, 10);
  const r = await fetch(`${API}/admin/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      merchant_id: merchantId,
      customer_name: 'عميل اختبار المحفظة',
      customer_phone: '01000000911',
      governorate: 'القاهرة (Cairo)',
      city_area: 'مدينة نصر',
      customer_address: 'عنوان اختبار المحفظة',
      cod_amount: 100,
      shipping_fee: 50,
      delivery_date: today,
      delivery_from: '10:00',
      delivery_to: '14:00',
      notes: note,
    }),
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};

const wallet = async (token) => {
  const r = await fetch(`${API}/company/wallet`, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json();
  if (!j.success) throw new Error(`wallet failed: ${JSON.stringify(j).slice(0, 200)}`);
  return j;
};

const main = async () => {
  const token = await login();
  const merchant = (await restJson(`merchants?select=id&company_id=eq.${COMPANY}&limit=1`))[0];
  if (!merchant) throw new Error('no QA merchant found');

  const start = await wallet(token);
  console.log(`wallet: balance=${start.wallet.balance} free=${start.wallet.inFreePeriod} fee=${start.wallet.fee} ledger=${start.ledger.length} rows`);
  console.log(`free period ends: ${start.wallet.freeUntil}`);

  // 1. inside the free period
  const free = await createOrder(token, merchant.id, 'اختبار المحفظة — داخل الفترة المجانية');
  const afterFree = await wallet(token);
  console.log(`inside the free period: HTTP ${free.status} order=${free.body?.order?.order_number || '-'} | balance ${start.wallet.balance} -> ${afterFree.wallet.balance}`);

  // 2. the free period is over and the wallet is empty
  await rest(`company_wallets?company_id=eq.${COMPANY}`, {
    method: 'PATCH',
    body: JSON.stringify({ free_until: new Date(Date.now() - 86400000).toISOString(), balance: 0 }),
  });
  const empty = await createOrder(token, merchant.id, 'اختبار المحفظة — رصيد صفر');
  console.log(`free period over, empty wallet: HTTP ${empty.status} code=${empty.body?.code || '-'}`);
  console.log(`  message: ${empty.body?.error || '-'}`);

  // 3. a top-up, then the shipment pays its pound
  await rest(`company_wallets?company_id=eq.${COMPANY}`, { method: 'PATCH', body: JSON.stringify({ balance: 1000 }) });
  await rest('wallet_transactions', {
    method: 'POST',
    body: JSON.stringify([{
      company_id: COMPANY,
      type: 'topup',
      amount: 1000,
      balance_before: 0,
      balance_after: 1000,
      description: 'شحن رصيد — اختبار',
      created_by: 'اختبار تلقائي',
    }]),
  });
  const paid = await createOrder(token, merchant.id, 'اختبار المحفظة — بعد الشحن');
  const after = await wallet(token);
  const feeRow = (after.ledger || []).find((r) => r.type === 'shipment_fee');
  console.log(`after the top-up: HTTP ${paid.status} order=${paid.body?.order?.order_number || '-'} balance=${after.wallet.balance}`);
  console.log(`  ledger: ${feeRow ? `${feeRow.amount} ج.م · ${feeRow.order_number} · ${feeRow.balance_before} -> ${feeRow.balance_after}` : 'NO FEE ROW'}`);
  console.log(`  ledger total ${after.ledger_total} vs balance ${after.wallet.balance} (match=${after.ledger_matches_balance})`);

  const pass =
    free.status === 200 &&
    afterFree.wallet.balance === start.wallet.balance &&
    empty.status === 402 &&
    empty.body?.code === 'WALLET_EMPTY' &&
    paid.status === 200 &&
    after.wallet.balance === 999 &&
    Boolean(feeRow) &&
    after.ledger_matches_balance;
  console.log(pass ? 'RESULT: the wallet charges once, blocks at zero, and the ledger matches' : 'RESULT: FAILED');
  process.exit(pass ? 0 : 1);
};

main().catch((e) => {
  console.error('ERROR', e.message);
  process.exit(1);
});
