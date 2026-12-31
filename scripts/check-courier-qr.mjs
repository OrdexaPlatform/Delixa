#!/usr/bin/env node
/**
 * Courier QR regression guard.
 *
 * Logs in as a courier through the public API and resolves the confirmation
 * token of a shipment that is assigned to that courier. It fails when the
 * courier↔auth link breaks (couriers has no auth_user_id column; the link is
 * profiles.auth_user_id -> couriers.profile_id).
 *
 *   BASE=https://delixa-app.pages.dev \
 *   COURIER_ID=CR-108 COURIER_PW=123456 ORDER_TOKEN=tok_xxx \
 *   node scripts/check-courier-qr.mjs
 */
const BASE = process.env.BASE || 'https://delixa-app.pages.dev';
const { COURIER_ID, COURIER_PW, ORDER_TOKEN } = process.env;
if (!COURIER_ID || !COURIER_PW || !ORDER_TOKEN) {
  console.error('COURIER_ID, COURIER_PW and ORDER_TOKEN are required');
  process.exit(2);
}

const loginRes = await fetch(`${BASE}/api/courier/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ employee_id: COURIER_ID, password: COURIER_PW }),
});
const login = await loginRes.json();
const accessToken = login?.session?.access_token;
if (!login?.success || !accessToken) {
  console.error('✗ courier login failed:', login?.error || loginRes.status);
  process.exit(1);
}

const res = await fetch(`${BASE}/api/courier/resolve-token/${encodeURIComponent(ORDER_TOKEN)}`, {
  headers: { Authorization: `Bearer ${accessToken}` },
});
const body = await res.json().catch(() => ({}));
if (res.ok && body?.success && body?.order_id) {
  console.log(`✓ QR resolves to order ${body.order_id} for ${COURIER_ID}`);
  process.exit(0);
}
console.error(`✗ QR resolve failed (${res.status}):`, body?.error || 'unknown error');
process.exit(1);
