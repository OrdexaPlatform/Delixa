/**
 * Proves the plan cap is enforced on the live API, using the QA company only.
 *
 *   DELIXA_SERVICE_KEY=... QA_COMPANY_ID=... QA_EMAIL=... QA_PASSWORD=... \
 *   node scripts/check-plan-limits.mjs
 *
 * 1. reads the real usage,
 * 2. pins the company's max_orders to exactly what it has used,
 * 3. expects create-order to be refused with PLAN_LIMIT_REACHED,
 * 4. restores max_orders and expects a normal order to be accepted.
 */
const API = 'https://delixa-app.pages.dev/api';
const SB = 'https://glnbfttcjzkcozurvzby.supabase.co';
const SERVICE = process.env.DELIXA_SERVICE_KEY;
const QA = {
  companyId: process.env.QA_COMPANY_ID,
  email: process.env.QA_EMAIL,
  password: process.env.QA_PASSWORD,
};
if (!SERVICE || !QA.companyId || !QA.email || !QA.password) {
  console.error('DELIXA_SERVICE_KEY, QA_COMPANY_ID, QA_EMAIL and QA_PASSWORD are required');
  process.exit(2);
}
const ORIGINAL_MAX = 3000;

const rest = (path, init = {}) =>
  fetch(`${SB}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });

const login = async () => {
  const r = await fetch(`${SB}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: SERVICE, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: QA.email, password: QA.password }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error(`login failed: ${JSON.stringify(j).slice(0, 200)}`);
  return j.access_token;
};

const usage = async (token) => {
  const r = await fetch(`${API}/company/plan-usage`, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json();
  if (!j.success) throw new Error(`plan-usage failed: ${JSON.stringify(j).slice(0, 200)}`);
  return j.usage;
};

const createOrder = async (token, merchantId) => {
  const today = new Date().toISOString().slice(0, 10);
  const r = await fetch(`${API}/admin/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      merchant_id: merchantId,
      customer_name: 'عميل اختبار الحدود',
      customer_phone: '01000000999',
      governorate: 'القاهرة (Cairo)',
      city_area: 'مدينة نصر',
      customer_address: 'عنوان اختبار حدود الباقة',
      cod_amount: 100,
      shipping_fee: 50,
      delivery_date: today,
      delivery_from: '10:00',
      delivery_to: '14:00',
      notes: 'اختبار تلقائي لحد الباقة',
    }),
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};

const main = async () => {
  const token = await login();
  const before = await usage(token);
  console.log(`usage before: ${before.used} / ${before.limit} (blocked=${before.blocked})`);

  const merchant = (await (await rest(`merchants?select=id,store_name&company_id=eq.${QA.companyId}&limit=1`)).json())[0];
  if (!merchant) throw new Error('no QA merchant found');

  // Pin the cap to the current usage so the next order must be refused.
  await rest(`companies?id=eq.${QA.companyId}`, { method: 'PATCH', body: JSON.stringify({ max_orders: before.used }) });
  const pinned = await usage(token);
  console.log(`usage after pinning max_orders=${before.used}: ${pinned.used} / ${pinned.limit} (blocked=${pinned.blocked})`);

  const blocked = await createOrder(token, merchant.id);
  console.log(`create-order while at the cap: HTTP ${blocked.status} code=${blocked.body?.code || '-'}`);
  console.log(`  message: ${blocked.body?.error || '-'}`);

  await rest(`companies?id=eq.${QA.companyId}`, { method: 'PATCH', body: JSON.stringify({ max_orders: ORIGINAL_MAX }) });
  const restored = await usage(token);
  console.log(`usage after restore: ${restored.used} / ${restored.limit} (blocked=${restored.blocked})`);

  const ok = await createOrder(token, merchant.id);
  console.log(`create-order after restore: HTTP ${ok.status} order=${ok.body?.order?.order_number || '-'}`);

  const pass = blocked.status === 403 && blocked.body?.code === 'PLAN_LIMIT_REACHED' && ok.status === 200;
  console.log(pass ? 'RESULT: plan cap enforced, normal create still works' : 'RESULT: FAILED');
  process.exit(pass ? 0 : 1);
};

main().catch((e) => {
  console.error('ERROR', e.message);
  process.exit(1);
});
