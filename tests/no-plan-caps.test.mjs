import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The pricing model is a prepaid wallet: one pound per shipment after a free
// period, no ceilings on shipments, couriers or merchants. A plan cap creeping
// back into the API would quietly stop a paying company from working, so this
// fails if the old refusal ever returns.
const server = readFileSync('server/app.ts', 'utf8');

test('no endpoint refuses work because of a plan cap', () => {
  assert.equal(server.includes('PLAN_LIMIT_REACHED'), false);
  assert.equal(server.includes('getHeadcountLimitState'), false);
});

test('the usage endpoint reports shipments without a ceiling', () => {
  assert.match(server, /limit: null, blocked: false, remaining: null, percent: 0/);
});
