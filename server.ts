import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { createExpressApp } from './server/app';
import { initPushService } from './server/push';

dotenv.config();

async function startServer() {
  const app = createExpressApp();
  const PORT = 3000;

  // Init push service
  let rawSupabaseUrl = process.env.VITE_SUPABASE_URL || '';
  let supabaseUrl = rawSupabaseUrl;
  if (rawSupabaseUrl && !rawSupabaseUrl.startsWith('http')) {
    supabaseUrl = `https://${rawSupabaseUrl}.supabase.co`;
  }
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  initPushService(supabaseUrl, supabaseServiceKey);

  // Vite middleware for development vs static build in production

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Delixa server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
