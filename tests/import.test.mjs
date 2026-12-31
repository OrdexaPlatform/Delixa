import test from 'node:test';
import assert from 'node:assert/strict';
import { importOutcome } from '../src/lib/importOutcome.mjs';

test('a batch that created nothing is never a success', () => {
  const r = importOutcome({ created: 0, failed: 4, errors: ['null value in column "merchant_id"'] });
  assert.equal(r.ok, false);
  assert.match(r.reason, /merchant_id/);
});

test('a batch with no rows at all is a failure', () => {
  assert.equal(importOutcome({ created: 0, failed: 0 }).ok, false);
});

test('a batch that created shipments is a success and reports partial failures', () => {
  const full = importOutcome({ created: 4, failed: 0 });
  assert.deepEqual([full.ok, full.createdCount, full.reason], [true, 4, '']);
  const partial = importOutcome({ created: 3, failed: 1 });
  assert.equal(partial.ok, true);
  assert.match(partial.reason, /فشل 1/);
});
