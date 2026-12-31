import test from 'node:test';
import assert from 'node:assert/strict';
import { orderDeltaQuery, hasFreshRows } from '../src/lib/liveSync.mjs';

test('delta query is scoped to the company and to changes since the last sync', () => {
  const q = orderDeltaQuery('abc', '2026-12-31T08:00:00.000Z');
  assert.match(q, /company_id=eq\.abc/);
  assert.match(q, /updated_at=gt\.2026-12-31T08%3A00%3A00\.000Z/);
  assert.equal(orderDeltaQuery(null, '2026-12-31T08:00:00.000Z'), null);
});

test('only rows newer than the last sync count as fresh', () => {
  const since = '2026-12-31T08:00:00.000Z';
  assert.equal(hasFreshRows([], since), false);
  assert.equal(hasFreshRows([{ updated_at: '2026-12-31T07:59:00.000Z' }], since), false);
  assert.equal(hasFreshRows([{ updated_at: '2026-12-31T08:00:01.000Z' }], since), true);
});
