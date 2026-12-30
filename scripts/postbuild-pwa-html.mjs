/**
 * After `vite build`, the SPA ships one index.html for every route, and the
 * PWA plugin injects the platform manifest into it. Installing the app from
 * /super-admin therefore used to install the platform/courier app: wrong name,
 * wrong icon, wrong start_url.
 *
 * This script writes one HTML file per installable area, each pointing at its
 * own manifest, and public/_redirects sends the area's paths to that file so
 * the link is in the server HTML (not added later by JavaScript, which the
 * browser ignores for the install prompt).
 */
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const sourcePath = path.join(dist, 'index.html');
if (!fs.existsSync(sourcePath)) {
  console.error('[postbuild] dist/index.html not found — run vite build first');
  process.exit(1);
}
const source = fs.readFileSync(sourcePath, 'utf8');

const variants = [
  {
    outDir: 'super-admin',
    manifest: '/super-admin-manifest.webmanifest',
    title: 'DELIXA Admin — لوحة إدارة المنصة',
    appleTitle: 'DELIXA Admin',
    theme: '#ffffff',
    appleIcon: '/super-admin-192.png',
    icon: '/super-admin-192.png',
  },
  {
    outDir: 'courier',
    manifest: '/courier-manifest.webmanifest',
    title: 'DELIXA Courier — تطبيق المناديب',
    appleTitle: 'DELIXA Courier',
    theme: '#000000',
    appleIcon: '/courier-192.png',
    icon: '/courier-192.png',
  },
];

for (const variant of variants) {
  let html = source;

  html = html.replace(
    /<link[^>]+rel="manifest"[^>]*>/i,
    `<link rel="manifest" href="${variant.manifest}">`
  );
  if (!/rel="manifest"/i.test(html)) {
    html = html.replace('</head>', `  <link rel="manifest" href="${variant.manifest}">\n  </head>`);
  }

  html = html.replace(/<title>[^<]*<\/title>/i, `<title>${variant.title}</title>`);
  html = html.replace(
    /<meta name="apple-mobile-web-app-title" content="[^"]*"\s*\/?>/i,
    `<meta name="apple-mobile-web-app-title" content="${variant.appleTitle}" />`
  );
  html = html.replace(
    /<meta name="theme-color" content="[^"]*"\s*\/?>/i,
    `<meta name="theme-color" content="${variant.theme}" />`
  );
  html = html.replace(
    /<link rel="apple-touch-icon" href="[^"]*"\s*\/?>/i,
    `<link rel="apple-touch-icon" href="${variant.appleIcon}" />`
  );
  html = html.replace(
    /<link rel="icon" type="image\/png" href="[^"]*"\s*\/?>/i,
    `<link rel="icon" type="image/png" href="${variant.icon}" />`
  );

  const dir = path.join(dist, variant.outDir);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  console.log(`[postbuild] wrote dist/${variant.outDir}/index.html -> ${variant.manifest}`);
}
