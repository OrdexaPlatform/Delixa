import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';

// A missing comma between two methods in src/lib/db.ts once shipped a build
// that Cloudflare Pages could not compile while every unit test still passed.
// Nothing imported the file, so nothing noticed. This walks the TypeScript
// sources and parses each one.
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (path.endsWith('.ts')) out.push(path);
  }
  return out;
}

test('every TypeScript source parses', () => {
  const files = [...walk('src'), ...walk('server')];
  assert.ok(files.length > 10, 'found the TypeScript sources');
  const broken = [];
  for (const file of files) {
    try {
      stripTypeScriptTypes(readFileSync(file, 'utf8'));
    } catch (err) {
      broken.push(`${file}: ${err.message.split('\n')[0]}`);
    }
  }
  assert.deepEqual(broken, []);
});
