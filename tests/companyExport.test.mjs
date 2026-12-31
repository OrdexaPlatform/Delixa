import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCompanyExport, companyExportFilename } from '../src/lib/companyExport.mjs';

test('the export carries every section and counts what is inside', () => {
  const file = buildCompanyExport({
    company: { id: 'c1', name: 'شركة النيل', account_code: 'DX-BR9V' },
    orders: [{ id: 'o1' }, { id: 'o2' }],
    couriers: [{ id: 'k1' }],
    merchants: [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }],
    settlements: [{ id: 's1' }],
    ledger: [{ id: 'l1' }, { id: 'l2' }],
    returns: [{ id: 'r1' }],
    generatedAt: '2026-12-31T10:00:00Z',
  });
  assert.equal(file.format, 'delixa-company-export');
  assert.equal(file.company.name, 'شركة النيل');
  assert.deepEqual(file.counts, { orders: 2, couriers: 1, merchants: 3, settlements: 1, ledger: 2, returns: 1 });
  assert.equal(file.orders.length, 2);
  assert.equal(file.generated_at, '2026-12-31T10:00:00.000Z');
});

test('an empty company still produces a valid file', () => {
  const file = buildCompanyExport({ company: { name: 'x' } });
  assert.equal(file.counts.orders, 0);
  assert.deepEqual(file.orders, []);
  assert.deepEqual(file.ledger, []);
});

test('a missing section is an empty list, never a crash', () => {
  const file = buildCompanyExport({ orders: null, returns: undefined, ledger: 'nope' });
  assert.deepEqual(file.orders, []);
  assert.deepEqual(file.returns, []);
  assert.deepEqual(file.ledger, []);
});

test('the filename is recognizable and safe', () => {
  assert.equal(companyExportFilename({ name: 'شركة النيل للشحن' }, '2026-12-31T10:00:00Z'), 'delixa-شركة-النيل-للشحن-2026-12-31.json');
  assert.equal(companyExportFilename({ name: 'a/b:c*d' }, '2026-12-31T10:00:00Z'), 'delixa-a-b-c-d-2026-12-31.json');
  assert.equal(companyExportFilename({}, '2026-12-31T10:00:00Z'), 'delixa-delixa-2026-12-31.json');
});
