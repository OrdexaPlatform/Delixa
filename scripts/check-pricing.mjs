/**
 * Proves the four pricing systems on the live API, on the QA company only.
 *
 *   DELIXA_SERVICE_KEY=... QA_COMPANY_ID=... QA_EMAIL=... QA_PASSWORD=... \
 *   node scripts/check-pricing.mjs
 *
 * 1. inside the free period a shipment costs nothing in any system,
 * 2. a package month with room left costs nothing after the free period,
 * 3. the wallet with an empty balance refuses the shipment,
 * 4. after a 500 top-up the shipment pays its pound and the ledger says so.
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
      customer_name: 'عميل اختبار التسعير',
      customer_phone: '01000000912',
      governorate: 'القاهرة (Cairo)',
      city_area: 'مدينة نصر',
      customer_address: 'عنوان اختبار التسعير',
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

const setWallet = (patch) => rest(`company_wallets?company_id=eq.${COMPANY}`, { method: 'PATCH', body: JSON.stringify(patch) });
const setCompany = (patch) => rest(`companies?id=eq.${COMPANY}`, { method: 'PATCH', body: JSON.stringify(patch) });

const main = async () => {
  const token = await login();
  const merchant = (await restJson(`merchants?select=id&company_id=eq.${COMPANY}&limit=1`))[0];
  if (!merchant) throw new Error('no QA merchant found');

  // A clean wallet: the free period is derived from the company's first
  // shipment, and no earlier test row can move the balance.
  await rest(`wallet_transactions?company_id=eq.${COMPANY}`, { method: 'DELETE' });
  await rest(`company_wallets?company_id=eq.${COMPANY}`, { method: 'DELETE' });
  await setCompany({ pricing_mode: 'wallet', package_code: null, pending_pricing_mode: null, pending_pricing_from: null });

  const start = await wallet(token);
  console.log(`start: mode=${start.wallet.mode} free=${start.wallet.inFreePeriod} freeUntil=${start.wallet.freeUntil} balance=${start.wallet.balance}`);
  if (!start.wallet.inFreePeriod) throw new Error('QA is not inside its free period; the first shipment should have opened one');

  // 1. free period
  const free = await createOrder(token, merchant.id, 'اختبار التسعير — الفترة المجانية');
  const afterFree = await wallet(token);
  const freeCharged = afterFree.wallet.balance !== start.wallet.balance;
  console.log(`1 free period: HTTP ${free.status} order=${free.body?.order?.order_number || '-'} balance ${start.wallet.balance} -> ${afterFree.wallet.balance}`);

  // 2. a package month with room left, free period over
  await setCompany({ pricing_mode: 'package_5000' });
  await setWallet({ free_until: new Date(Date.now() - 86400000).toISOString(), balance: 0 });
  const inPackage = await createOrder(token, merchant.id, 'اختبار التسعير — داخل الباقة');
  const afterPackage = await wallet(token);
  console.log(`2 package with room: HTTP ${inPackage.status} cap=${afterPackage.wallet.cap} used=${afterPackage.wallet.shipmentsThisCycle} charge=${afterPackage.wallet.charge} balance=${afterPackage.wallet.balance}`);

  // 3. the wallet with nothing in it
  await setCompany({ pricing_mode: 'wallet' });
  const blocked = await createOrder(token, merchant.id, 'اختبار التسعير — محفظة فاضية');
  console.log(`3 empty wallet: HTTP ${blocked.status} code=${blocked.body?.code || '-'}`);
  console.log(`  message: ${blocked.body?.error || '-'}`);

  // 4. a 500 top-up (the new minimum), then the pound comes out
  await setWallet({ balance: 500 });
  await rest('wallet_transactions', {
    method: 'POST',
    body: JSON.stringify([{ company_id: COMPANY, type: 'topup', amount: 500, balance_before: 0, balance_after: 500, description: 'شحن رصيد — اختبار', created_by: 'اختبار تلقائي' }]),
  });
  await rest(`wallet_transactions?company_id=eq.${COMPANY}&type=eq.shipment_fee`, { method: 'DELETE' });
  const paid = await createOrder(token, merchant.id, 'اختبار التسعير — بعد الشحن');
  const after = await wallet(token);
  const fee = (after.ledger || []).find((r) => r.type === 'shipment_fee');
  console.log(`4 after the top-up: HTTP ${paid.status} order=${paid.body?.order?.order_number || '-'} balance=${after.wallet.balance}`);
  console.log(`  ledger: ${fee ? `${fee.amount} ج.م · ${fee.order_number} · ${fee.balance_before} -> ${fee.balance_after}` : 'NO FEE ROW'}`);
  console.log(`  ledger total ${after.ledger_total} = balance ${after.wallet.balance} (${after.ledger_matches_balance})`);

  // put QA back the way it was
  await setCompany({ pricing_mode: 'wallet', package_code: null, pending_pricing_mode: null, pending_pricing_from: null });
  await rest(`wallet_transactions?company_id=eq.${COMPANY}`, { method: 'DELETE' });
  await rest(`company_wallets?company_id=eq.${COMPANY}`, { method: 'DELETE' });
  console.log('QA restored: wallet rows removed, mode back to wallet');

  const pass =
    free.status === 200 &&
    !freeCharged &&
    inPackage.status === 200 &&
    afterPackage.wallet.charge === 0 &&
    blocked.status === 402 &&
    blocked.body?.code === 'WALLET_EMPTY' &&
    paid.status === 200 &&
    after.wallet.balance === 499 &&
    Boolean(fee) &&
    after.ledger_matches_balance;
  console.log(pass ? 'RESULT: all four systems behave' : 'RESULT: FAILED');
  process.exit(pass ? 0 : 1);
};

main().catch((e) => {
  console.error('ERROR', e.message);
  process.exit(1);
});
