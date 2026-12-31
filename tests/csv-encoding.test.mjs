import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// An Arabic CSV used to arrive as mojibake ("Ø±ÙØ Ø§ÙØ´ØÙØ©"), the column
// mapping found nothing, and the whole import failed. The parser must decode
// CSV bytes as UTF-8 (with a windows-1256 fallback for old Excel exports).
const engine = readFileSync('src/lib/excelEngine.ts', 'utf8');

test('a CSV is decoded as UTF-8 before parsing', () => {
  assert.match(engine, /new TextDecoder\('utf-8', \{ fatal: true \}\)/);
  assert.match(engine, /windows-1256/);
  assert.match(engine, /XLSX\.read\(text, \{ type: 'string'/);
});

test('an xlsx is still read as a binary array', () => {
  assert.match(engine, /XLSX\.read\(bytes, \{ type: 'array'/);
  assert.match(engine, /bytes\[0\] === 0x50 && bytes\[1\] === 0x4b/);
});

test('the everyday Arabic header for a phone number maps to the phone field', () => {
  const phoneField = engine.slice(engine.indexOf("key: 'customer_phone'"), engine.indexOf("key: 'alternative_phone'"));
  for (const word of ['تليفون', 'تلفون', 'موبايل', 'جوال']) {
    assert.ok(phoneField.includes(`'${word}'`), `${word} is not recognised as a phone header`);
  }
});
