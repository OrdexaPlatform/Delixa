import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ORDER_LABELS, RETURN_LABELS, PAYMENT_LABELS, COURIER_LABELS, PAYMENT_METHOD_LABELS, REASON_LABELS,
  returnStatusLabelAr, returnReasonLabelAr, paymentMethodLabelAr, orderStatusLabelAr,
  EVENT_TYPE_LABELS, eventTypeLabelAr,
} from '../src/lib/labels.mjs';

const ARABIC = /[\u0600-\u06FF]/;
const maps = { ORDER_LABELS, RETURN_LABELS, PAYMENT_LABELS, COURIER_LABELS, PAYMENT_METHOD_LABELS, REASON_LABELS };

test('every stored code has an Arabic label', () => {
  for (const [name, map] of Object.entries(maps)) {
    for (const [code, label] of Object.entries(map)) {
      assert.ok(ARABIC.test(label), `${name}.${code} is not Arabic: ${label}`);
    }
  }
});

test('the codes the app actually stores are covered', () => {
  for (const s of ['created', 'with_courier', 'returned', 'cancelled']) {
    assert.ok(ARABIC.test(returnStatusLabelAr(s)), `return status ${s} leaks`);
  }
  assert.equal(returnReasonLabelAr('other'), 'أسباب أخرى');
  assert.equal(paymentMethodLabelAr('instapay'), 'إنستاباي');
  assert.equal(orderStatusLabelAr('delivered'), 'تم التسليم');
});

test('unknown codes are the only thing that can pass through', () => {
  assert.equal(orderStatusLabelAr('some_new_code'), 'some_new_code');
  assert.equal(orderStatusLabelAr(undefined), '—');
});

test('an activity row never shows the stored code', () => {
  assert.equal(eventTypeLabelAr('status_changed'), 'تغيير حالة');
  assert.equal(eventTypeLabelAr('created'), 'إنشاء شحنة');
  assert.equal(eventTypeLabelAr('some_new_code'), 'تحديث');
  assert.equal(eventTypeLabelAr(undefined), 'تحديث');
  for (const code of Object.keys(EVENT_TYPE_LABELS)) {
    assert.ok(ARABIC.test(EVENT_TYPE_LABELS[code]), `${code} is not Arabic`);
  }
});

test('the return event writes the reason in Arabic, not the code', () => {
  const server = readFileSync('server/app.ts', 'utf8');
  const line = server.split('\n').find((l) => l.includes('تم إنشاء طلب إرجاع رقم'));
  assert.ok(line, 'the return event exists');
  assert.ok(line.includes('returnReasonLabelAr(return_reason)'), 'the reason goes through the dictionary');
  assert.equal(line.includes('${return_reason}'), false, 'the raw code must not be printed');
});
