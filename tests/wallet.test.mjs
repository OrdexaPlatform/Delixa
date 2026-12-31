import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FREE_PERIOD_DAYS,
  SHIPMENT_FEE,
  MIN_TOPUP,
  freeUntil,
  walletState,
  shipmentFeeFor,
  applyCharge,
  applyTopUp,
  ledgerBalance,
} from '../src/lib/wallet.mjs';

const day = 86400000;
const first = new Date('2026-12-01T09:00:00Z');

test('the free period starts at the first shipment, not at sign-up', () => {
  const until = freeUntil(first);
  assert.equal(FREE_PERIOD_DAYS, 15);
  assert.equal(until.toISOString(), new Date(first.getTime() + 15 * day).toISOString());
  assert.equal(freeUntil(null), null);
});

test('inside the free period nothing is charged', () => {
  const wallet = { balance: 0, free_until: freeUntil(first).toISOString() };
  const state = walletState(wallet, new Date(first.getTime() + 3 * day));
  assert.equal(state.inFreePeriod, true);
  assert.equal(state.fee, 0);
  assert.equal(state.canShip, true, 'a company with no balance still ships during its free period');
  assert.equal(shipmentFeeFor(wallet, new Date(first.getTime() + 3 * day)), 0);
});

test('the last moment of the free period still counts as free', () => {
  const until = freeUntil(first);
  const wallet = { balance: 0, free_until: until.toISOString() };
  assert.equal(walletState(wallet, new Date(until.getTime() - 1000)).fee, 0);
});

test('after the free period a shipment costs one pound', () => {
  const wallet = { balance: 50, free_until: freeUntil(first).toISOString() };
  const later = new Date(first.getTime() + 16 * day);
  const state = walletState(wallet, later);
  assert.equal(state.inFreePeriod, false);
  assert.equal(state.fee, SHIPMENT_FEE);
  assert.equal(state.canShip, true);
  assert.equal(shipmentFeeFor(wallet, later), 1);
});

test('an empty wallet stops new shipments but never blocks reading', () => {
  const wallet = { balance: 0, free_until: freeUntil(first).toISOString() };
  const later = new Date(first.getTime() + 30 * day);
  const state = walletState(wallet, later);
  assert.equal(state.canShip, false);
  assert.equal(state.needsTopUp, true);
  assert.equal(state.balance, 0);
});

test('the balance never goes negative', () => {
  assert.deepEqual(applyCharge(5, 1), { balance: 4, charged: 1, short: 0 });
  assert.deepEqual(applyCharge(0, 1), { balance: 0, charged: 0, short: 1 });
  assert.deepEqual(applyCharge(-3, 1), { balance: 0, charged: 0, short: 1 });
  assert.deepEqual(applyCharge(0.5, 1), { balance: 0.5, charged: 0, short: 0.5 });
});

test("a top-up adds to the balance and the minimum is five hundred", () => {
  assert.equal(MIN_TOPUP, 500);
  assert.equal(applyTopUp(0, 500), 500);
  assert.equal(applyTopUp(250, 500), 750);
  assert.equal(applyTopUp(0, -50), 0);
});

test('the ledger total is the balance', () => {
  const ledger = [
    { type: 'topup', amount: 1000 },
    { type: 'shipment_fee', amount: -1 },
    { type: 'shipment_fee', amount: -1 },
  ];
  assert.equal(ledgerBalance(ledger), 998);
  assert.equal(applyCharge(applyTopUp(0, 1000), 1).balance, 999);
  assert.equal(ledgerBalance([]), 0);
});

test('the free period is anchored to the first shipment, not to signup', () => {
  const server = readFileSync('server/app.ts', 'utf8');
  const ensure = server.slice(server.indexOf('async function ensureWallet'), server.indexOf('async function walletGate'));
  assert.match(ensure, /count: 'exact', head: true/, 'the wallet must count shipments before trusting free_from');
  assert.match(ensure, /reanchored/, 'an empty wallet is re-anchored to the first shipment');
});
