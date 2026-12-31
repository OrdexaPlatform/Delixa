import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PACKAGES,
  packageByCode,
  packageCycleStart,
  effectiveMode,
  pricingState,
  pricingBlockMessageAr,
  nextMonthStart,
  FREE_PERIOD_DAYS,
  SHIPMENT_FEE,
  MIN_TOPUP,
} from '../src/lib/pricing.mjs';
import { freeUntil } from '../src/lib/wallet.mjs';

const day = 86400000;
const firstShipment = new Date('2026-12-01T09:00:00Z');
const freeEnds = freeUntil(firstShipment);
const insideFree = new Date(firstShipment.getTime() + 5 * day);
const afterFree = new Date(freeEnds.getTime() + 2 * day);

test('there are four ways to pay and the wallet is the default', () => {
  assert.equal(MIN_TOPUP, 500);
  assert.equal(SHIPMENT_FEE, 1);
  assert.equal(FREE_PERIOD_DAYS, 15);
  assert.deepEqual(PACKAGES.map((p) => [p.code, p.price, p.shipments]), [
    ['package_5000', 3000, 5000],
    ['package_15000', 7500, 15000],
    ['package_40000', 16000, 40000],
  ]);
  assert.equal(packageByCode('package_15000').price, 7500);
  assert.equal(packageByCode('nope'), null);
});

test('the free period starts at the first shipment and charges nothing', () => {
  for (const mode of ['wallet', 'package_5000']) {
    const state = pricingState({
      company: { pricing_mode: mode },
      wallet: { balance: 0, free_until: freeEnds.toISOString() },
      shipmentsThisCycle: 40000,
      now: insideFree,
    });
    assert.equal(state.inFreePeriod, true);
    assert.equal(state.charge, 0, `${mode}: nothing is charged inside the free period`);
    assert.equal(state.blocked, false, `${mode}: no ceiling inside the free period either`);
    assert.equal(state.cap, null);
  }
});

test('after the free period the wallet takes a pound a shipment', () => {
  const state = pricingState({
    company: { pricing_mode: 'wallet' },
    wallet: { balance: 10, free_until: freeEnds.toISOString() },
    now: afterFree,
  });
  assert.equal(state.inFreePeriod, false);
  assert.equal(state.charge, 1);
  assert.equal(state.blocked, false);
});

test('an empty wallet blocks the next shipment', () => {
  const state = pricingState({
    company: { pricing_mode: 'wallet' },
    wallet: { balance: 0, free_until: freeEnds.toISOString() },
    now: afterFree,
  });
  assert.equal(state.blocked, true);
  assert.equal(state.needsTopUp, true);
  assert.match(pricingBlockMessageAr(state), /اشحن رصيدك/);
  assert.match(pricingBlockMessageAr(state), /500/);
});

test('a package covers its shipments and charges the overage by the pound', () => {
  const company = { pricing_mode: 'package_5000' };
  const wallet = { balance: 5, free_until: freeEnds.toISOString() };

  const under = pricingState({ company, wallet, shipmentsThisCycle: 4999, now: afterFree });
  assert.equal(under.cap, 5000);
  assert.equal(under.charge, 0);
  assert.equal(under.blocked, false);

  const over = pricingState({ company, wallet, shipmentsThisCycle: 5000, now: afterFree });
  assert.equal(over.charge, 1, 'the shipment above the cap costs a pound');

  const emptyOver = pricingState({ company, wallet: { ...wallet, balance: 0 }, shipmentsThisCycle: 5000, now: afterFree });
  assert.equal(emptyOver.blocked, true);
});

test('the package month starts the day the free period ends', () => {
  assert.equal(packageCycleStart(null, afterFree), null);
  assert.equal(packageCycleStart(freeEnds.toISOString(), insideFree), null, 'not before the free period ends');
  assert.equal(packageCycleStart(freeEnds.toISOString(), afterFree).toISOString(), freeEnds.toISOString());
  const secondMonth = new Date(freeEnds.getTime() + 40 * day);
  const cycle = packageCycleStart(freeEnds.toISOString(), secondMonth);
  assert.ok(cycle.getTime() > freeEnds.getTime(), 'a later month rolls forward');
  assert.ok(cycle.getTime() <= secondMonth.getTime());
});

test('switching systems only takes effect when its date arrives', () => {
  const company = {
    pricing_mode: 'package_5000',
    pending_pricing_mode: 'wallet',
    pending_pricing_from: new Date(firstShipment.getTime() + 60 * day).toISOString(),
  };
  assert.equal(effectiveMode(company, firstShipment), 'package_5000', 'the current month keeps its package');
  assert.equal(effectiveMode(company, new Date(firstShipment.getTime() + 61 * day)), 'wallet');
  assert.equal(effectiveMode({}, firstShipment), 'wallet', 'the wallet is the default');
});

test('a switch lands on the same day next month, at midnight', () => {
  // A package month starts the day the free period ended, so the next cycle
  // starts on that same day of the month, not on the first of the calendar
  // month. Read the local date parts: toISOString would shift them by the
  // server's offset and make this test pass or fail depending on the timezone.
  const next = nextMonthStart(new Date('2026-12-18T10:00:00'));
  assert.equal(next.getFullYear(), 2027);
  assert.equal(next.getMonth(), 0);
  assert.equal(next.getDate(), 18);
  assert.equal(next.getHours(), 0);
  assert.equal(next.getMinutes(), 0);
  assert.equal(nextMonthStart('nonsense'), null);
});

test('nothing on the public pages promises 30 days', () => {
  const files = ['src/pages/LandingPage.tsx', 'src/pages/public/PricingPage.tsx', 'src/lib/db.ts'];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    for (const bad of ['30 يوم', '٣٠ يوم']) {
      assert.equal(src.includes(bad), false, `${file} still promises ${bad}`);
    }
  }
  const landing = readFileSync('src/pages/LandingPage.tsx', 'utf8');
  assert.match(landing, /١٥ يوم تجربة مجانية من تاريخ إنشاء الحساب/);
});
