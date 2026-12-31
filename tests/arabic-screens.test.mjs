import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// No English on any screen. Data is exempt (order numbers, company names,
// brand names like DELIXA and product names like PostgreSQL), but a label a
// person reads is Arabic. These are the strings the sweep found on the live
// site; the test keeps them from coming back.
const ARABIC = /[\u0600-\u06FF]/;
const files = {
  landing: 'src/pages/LandingPage.tsx',
  scene: 'src/components/landing/AnimatedLogisticsScene.tsx',
  stats: 'src/components/landing/StatsSection.tsx',
  hero: 'src/components/landing/HeroVisual.tsx',
  features: 'src/components/landing/FeaturesSection.tsx',
  logos: 'src/components/landing/LogosSection.tsx',
  couriers: 'src/pages/admin/CouriersPage.tsx',
  receipt: 'src/components/collections/CourierSettlementReceiptModal.tsx',
  health: 'src/pages/superAdmin/SuperAdminHealthPage.tsx',
};

const banned = [
  ['landing', 'SaaS Logistics Platform'],
  ['scene', 'DELIXA CONTROL CENTER'],
  ['scene', 'NEW SHIPMENT'],
  ['scene', 'Assigning Courier'],
  ['scene', 'COURIER ASSIGNED'],
  ['scene', 'OUT FOR DELIVERY'],
  ['scene', 'RETURN MANAGED'],
  ['scene', 'CUSTOMER UNAVAILABLE'],
  ['stats', 'Shipping Companies'],
  ['stats', 'Shipments Managed'],
  ['stats', 'Delivery Success'],
  ['hero', 'Success Rate'],
  ['hero', 'Orders Today'],
  ['hero', 'Active Couriers'],
  ['features', 'ACTIVE FLEET'],
  ['features', 'Out for Delivery'],
  ['logos', 'Illustrative platform metrics'],
  ['landing', 'Built for modern logistics'],
  ['scene', '>Delivered<'],
  ['features', '>Reschedule<'],
  ['features', '>Failed<'],
  ['features', '350 EGP'],
  ['couriers', 'Delixa Courier'],
  ['receipt', 'VERIFIED SYSTEM DOCUMENT'],
  ['health', 'PostgreSQL Database'],
  ['health', 'Express Backend'],
  ['health', 'Transactional Emails'],
];

const withoutComments = (src) =>
  src
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

test('the English strings the sweep found are gone', () => {
  for (const [key, text] of banned) {
    const src = withoutComments(readFileSync(files[key], 'utf8'));
    assert.equal(src.includes(text), false, `${files[key]} still shows "${text}"`);
  }
});

test('the replaced landing copy is Arabic', () => {
  const scene = readFileSync(files.scene, 'utf8');
  for (const label of ['شحنة جديدة', 'تم إسناد المندوب', 'خرجت للتوصيل', 'تمت إدارة المرتجع']) {
    assert.ok(ARABIC.test(label) && scene.includes(label), `missing ${label}`);
  }
  const stats = readFileSync(files.stats, 'utf8');
  assert.ok(stats.includes('شركات شحن') && stats.includes('شحنات تحت الإدارة'));
});

test('the logo image is ours, and has no English baked into the pixels', () => {
  const logo = readFileSync('src/components/common/DelixaLogo.tsx', 'utf8');
  assert.equal(/blogger\.googleusercontent/.test(logo), false, 'the remote logo still carries an English tagline');
  assert.match(logo, /DELIXA_LOGO_URL = '\/delixa-logo-mark\.png'/);
  assert.match(logo, /DELIXA_WORDMARK_URL = '\/delixa-logo-wordmark\.png'/);
  for (const file of ['public/delixa-logo-mark.png', 'public/delixa-logo-wordmark.png']) {
    assert.ok(readFileSync(file).length > 1000, `${file} is missing`);
  }
});

test('the legal documents exist and are linked where people need them', () => {
  const legal = readFileSync('src/pages/public/LegalPage.tsx', 'utf8');
  for (const heading of ['شروط الاستخدام', 'سياسة الخصوصية', 'سياسة الاسترجاع والإلغاء']) {
    assert.ok(legal.includes(heading), `missing ${heading}`);
  }
  assert.ok(legal.includes('١٥ يومًا'), 'the free period must read 15 days');
  assert.equal(legal.includes('من أول شحنة'), false, 'the free period starts at signup');
  assert.ok(legal.includes('غير مستردة بعد الإنشاء'), 'the pound must not read as refundable');
  assert.equal(legal.includes('السادس عشر'), false, 'the package month starts when the free period ends');
  assert.equal(legal.includes('الكيان القانوني'), false, 'no placeholder may show on a live page');
  assert.equal(/\[[^\]]*اسم الشركة[^\]]*\]/.test(legal), false, 'no bracketed placeholder may show');
  const app = readFileSync('src/App.tsx', 'utf8');
  for (const path of ["'/terms'", "'/privacy'", "'/refund-policy'"]) {
    assert.ok(app.includes(path), `route ${path} is missing`);
  }
  const landing = readFileSync('src/pages/LandingPage.tsx', 'utf8');
  assert.ok(landing.includes("navigate('/terms')") && landing.includes("navigate('/privacy')") && landing.includes("navigate('/refund-policy')"));
  const register = readFileSync('src/pages/auth/RegisterCompanyPage.tsx', 'utf8');
  assert.ok(register.includes('agree-legal') && register.includes('agreeTerms'), 'registration must ask for consent');
  assert.ok(register.includes('يرجى الموافقة على شروط الاستخدام'), 'consent must be enforced');
});

test('creating a return never writes a column the table does not have', () => {
  const server = readFileSync('server/app.ts', 'utf8');
  const start = server.indexOf('const newReturnRecord');
  const record = server.slice(start, start + 900);
  assert.equal(record.includes('return_type'), false, 'returns has no return_type column');
  const client = readFileSync('src/lib/db.ts', 'utf8');
  assert.equal(client.includes("return_type: 'full_return'"), false);
});

test('a return record carries the customer fields the table requires', () => {
  const server = readFileSync('server/app.ts', 'utf8');
  const start = server.indexOf('const newReturnRecord');
  const record = server.slice(start, start + 1200);
  for (const field of ['customer_name', 'customer_phone', 'return_address']) {
    assert.ok(record.includes(field + ':'), `${field} is required by the table`);
  }
});

test('the collections screen never shows zeros before its data arrives', () => {
  const page = readFileSync('src/pages/admin/CollectionsPage.tsx', 'utf8');
  assert.match(page, /const \[loaded, setLoaded\] = useState\(false\)/);
  assert.match(page, /loaded \? totalOutstanding\.toLocaleString\(\) : '—'/);
  assert.match(page, /!loaded \?/, 'the empty state waits for the first load');
  assert.match(page, /await loadData\(\);/, 'a settlement refreshes before it reports');
});

test('the import summary does not show two different totals under one word', () => {
  const wizard = readFileSync('src/components/admin/import/ExcelImportWizard.tsx', 'utf8');
  assert.ok(wizard.includes('جاهزة للاستيراد'), 'the card counts everything that will be imported');
  assert.ok(wizard.includes('سليمة بدون تحذير'), 'the tab counts the rows with no warning');
  assert.equal(wizard.includes('شحنات سليمة'), false);
});

test('a delivered shipment cannot have its money changed', () => {
  const db = readFileSync('src/lib/db.ts', 'utf8');
  const update = db.slice(db.indexOf('async updateOrder('), db.indexOf('async updateOrder(') + 1400);
  assert.match(update, /existing\.status === 'delivered'/, 'the guard reads the current status');
  assert.match(update, /moneyChanged/, 'the guard compares the money fields');
  assert.match(update, /لا يمكن تعديل مبلغ التحصيل/, 'the refusal is in Arabic');
});
