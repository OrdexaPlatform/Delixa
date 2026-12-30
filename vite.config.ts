import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rawUrl = process.env.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || env.SUPABASE_URL || '';
  const rawKey = process.env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || '';

  // Format URL if project ID only
  let formattedUrl = rawUrl.trim().replace(/\/+$/, '');
  if (formattedUrl && !formattedUrl.includes('.') && !formattedUrl.includes('/')) {
    formattedUrl = `https://${formattedUrl}.supabase.co`;
  } else if (formattedUrl && !/^https?:\/\//i.test(formattedUrl)) {
    formattedUrl = `https://${formattedUrl}`;
  }

  return {
    plugins: [
      react(), 
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['apple-touch-icon.png'],
        manifest: {
          // The default app manifest is the platform itself. The courier app and
          // the super-admin app each get their own manifest served from their own
          // path (see scripts/postbuild-pwa-html.mjs) so an install from
          // /super-admin never picks up the courier name, icon or start_url.
          id: '/',
          name: 'DELIXA — إدارة عمليات الشحن والتوصيل',
          short_name: 'DELIXA',
          description: 'منصة DELIXA لإدارة عمليات الشحن والتوصيل',
          theme_color: '#f8fafc',
          background_color: '#f8fafc',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          dir: 'rtl',
          lang: 'ar',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
          importScripts: ['/custom-sw.js'],
        },
      })
    ],
    envPrefix: ['VITE_', 'SUPABASE_'],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(formattedUrl),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(rawKey.trim()),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
