import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Rabeea's rule: no English on any screen. Brand names (DELIXA), numbers and
// codes are fine; user-facing labels are Arabic. These strings were live in the
// header, the sidebar and the auth screens, so this fails if they come back.
const header = readFileSync('src/components/common/Header.tsx', 'utf8');
const sidebar = readFileSync('src/components/common/Sidebar.tsx', 'utf8');
const translations = readFileSync('src/locales/translations.ts', 'utf8');

test('the header says متصل, not Live', () => {
  assert.equal(/\bLive\b/.test(header.replace(/\/\/.*$/gm, '')), false);
  assert.match(header, /t\.liveBadge/);
});

test('the country badge comes from the dictionary, so it reads مصر', () => {
  assert.equal(header.includes('badgeText="EG"'), false);
  assert.equal(sidebar.includes('badgeText="EG"'), false);
  assert.match(header, /badgeText=\{t\.egypt\}/);
  assert.match(sidebar, /badgeText=\{t\.egypt\}/);
});

test('the sidebar footer is an Arabic sentence', () => {
  assert.equal(sidebar.includes('Multi-Tenant Platform'), false);
  assert.match(sidebar, /t\.sidebarFooter/);
});

test('both dictionaries carry the new keys', () => {
  assert.match(translations, /liveBadge: 'متصل'/);
  assert.match(translations, /liveBadge: 'Live'/);
  assert.match(translations, /sidebarFooter: 'منصة ديليكسا/);
  assert.match(translations, /egypt: 'مصر'/);
});
