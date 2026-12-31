import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Screens must never print a stored code as-is. Labels live in src/lib/labels.mjs
// and every status that reaches a screen goes through one of its helpers.
const ROOT = new URL('../src/', import.meta.url).pathname;
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const full = join(dir, name);
  return statSync(full).isDirectory() ? walk(full) : (full.endsWith('.tsx') ? [full] : []);
});

const files = walk(ROOT);

test('no screen renders a raw status value', () => {
  const offenders = [];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    const lines = src.split('\n');
    lines.forEach((line, i) => {
      // {order.status}, {ret.status}, {order?.status || '—'} … but not comparisons or value={}
      if (/\{\s*[A-Za-z_][\w.?]*\??\.status\s*(\|\||\})/.test(line) && !/value=|===|==|!==|\.length/.test(line)) {
        offenders.push(`${file.replace(ROOT, 'src/')}:${i + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(offenders, [], `raw status codes reach a screen:\n${offenders.join('\n')}`);
});

test('the return invoice prints the Arabic order status', () => {
  const src = readFileSync(join(ROOT, 'components/returns/ReturnInvoiceModal.tsx'), 'utf8');
  assert.match(src, /orderStatusLabelAr\(order\?\.status\)/);
});

// A label may be Arabic only: no English translation in parentheses next to it.
const ARABIC_CHAR = /[\u0600-\u06FF]/;
const LATIN_PAREN = /(?<=[\u0600-\u06FF])\s*\(([A-Za-z][A-Za-z0-9 .&/'’,:/+-]*)\)/g;
// Codes the user actually types or reads stay Latin: CR-101, SET-0001, DLX-…
const IDENTIFIER = /^(CR|SET|RET|ISO|DX|PR|INV)\b/;

test('no screen shows an English translation in parentheses next to Arabic', () => {
  const offenders = [];
  for (const file of files) {
    const lines = readFileSync(file, 'utf8').split('\n');
    let inGovernorates = false;
    lines.forEach((line, i) => {
      if (line.includes('EGYPT_GOVERNORATES = [')) inGovernorates = true;
      if (inGovernorates) {
        if (line.trim() === '];') inGovernorates = false;
        return;
      }
      if (!ARABIC_CHAR.test(line)) return;
      for (const m of line.matchAll(LATIN_PAREN)) {
        if (IDENTIFIER.test(m[1])) continue;
        offenders.push(`${file.replace(ROOT, 'src/')}:${i + 1}: (${m[1]})`);
      }
    });
  }
  assert.deepEqual(offenders, [], `English labels on an Arabic screen:\n${offenders.join('\n')}`);
});
