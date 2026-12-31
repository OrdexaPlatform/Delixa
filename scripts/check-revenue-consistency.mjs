#!/usr/bin/env node
/**
 * Revenue regression guard.
 *
 * Every approved payment request must exist as a paid row in platform_payments,
 * because that ledger is the only revenue source the dashboard and the payments
 * page read. Run after any change to payments/subscriptions:
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_KEY=... node scripts/check-revenue-consistency.mjs
 *
 * Exits 1 and lists the offending requests when the two sides disagree.
 */
const url = process.env.SUPABASE_URL || 'https://glnbfttcjzkcozurvzby.supabase.co';
const key = process.env.SUPABASE_SERVICE_KEY;
if (!key) {
  console.error('SUPABASE_SERVICE_KEY is required');
  process.exit(2);
}
const headers = { apikey: key, Authorization: `Bearer ${key}` };
const get = async (path) => {
  const res = await fetch(`${url}/rest/v1/${path}`, { headers });
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${await res.text()}`);
  return res.json();
};

const [approved, payments] = await Promise.all([
  get('payment_requests?select=id,amount,status&status=eq.approved&limit=5000'),
  get('platform_payments?select=payment_number,amount,status&status=eq.paid&limit=5000'),
]);

const paidNumbers = new Set(payments.map((p) => p.payment_number));
const missing = approved.filter((r) => !paidNumbers.has(`PR-${String(r.id).slice(0, 8).toUpperCase()}`));

const approvedTotal = approved.reduce((s, r) => s + Number(r.amount || 0), 0);
const paidTotal = payments.reduce((s, p) => s + Number(p.amount || 0), 0);

if (missing.length) {
  console.error(`✗ ${missing.length} approved request(s) have no paid ledger row:`);
  for (const m of missing) console.error(`  - PR-${String(m.id).slice(0, 8).toUpperCase()} ${m.amount}`);
  console.error(`  approved ${approvedTotal} vs paid ${paidTotal}`);
  process.exit(1);
}
console.log(`✓ revenue is one number: ${paidTotal} (${payments.length} paid rows, ${approved.length} approved requests)`);
