import test from 'node:test';
import assert from 'node:assert/strict';
import { daysUntil, subscriptionWarning, WARNING_WINDOW_DAYS } from '../src/lib/subscriptionWarning.mjs';

const now = new Date('2026-12-31T10:00:00+02:00');
const companyEnding = (iso) => ({ subscription_end_date: iso });

test('days are counted to the last moment of the end day', () => {
  assert.equal(daysUntil('2026-12-31', now), 0);
  assert.equal(daysUntil('2027-01-01', now), 1);
  assert.equal(daysUntil('2027-01-07', now), 7);
  assert.equal(daysUntil('2026-12-30', now), -1);
  assert.equal(daysUntil(null, now), null);
  assert.equal(daysUntil('not-a-date', now), null);
});

test('no warning while there is more than a week left', () => {
  const w = subscriptionWarning(companyEnding('2027-01-20'), now);
  assert.equal(w.level, null);
  assert.equal(w.days, 20);
  assert.equal(subscriptionWarning({}, now).level, null);
});

test('a week out warns once with the number of days', () => {
  for (const [iso, days] of [['2027-01-07', 7], ['2027-01-04', 4], ['2027-01-02', 2]]) {
    const w = subscriptionWarning(companyEnding(iso), now);
    assert.equal(w.level, 'week');
    assert.equal(w.days, days);
    assert.match(w.messageAr, new RegExp(String(days)));
  }
});

test('the last day is its own louder warning', () => {
  const today = subscriptionWarning(companyEnding('2026-12-31'), now);
  assert.equal(today.level, 'last_day');
  assert.match(today.titleAr, /النهارده/);
  const tomorrow = subscriptionWarning(companyEnding('2027-01-01'), now);
  assert.equal(tomorrow.level, 'last_day');
  assert.match(tomorrow.titleAr, /بكرة/);
});

test('an ended subscription is reported as expired, not as a warning', () => {
  const w = subscriptionWarning(companyEnding('2026-12-20'), now);
  assert.equal(w.level, 'expired');
  assert.ok(w.days < 0);
});

test('the window is a week', () => {
  assert.equal(WARNING_WINDOW_DAYS, 7);
});
