import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config();

function normalizeUrl(rawUrl: string): string {
  let trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed.includes('.') && !trimmed.includes('/')) return `https://${trimmed}.supabase.co`;
  if (!/^https?:\/\//i.test(trimmed)) trimmed = `https://${trimmed}`;
  return trimmed;
}
const supabaseUrl = normalizeUrl(process.env.VITE_SUPABASE_URL || '');
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function check() {
  const res = await fetch(`${supabaseUrl}/rest/v1/?apikey=${supabaseServiceKey}`);
  const data = await res.json();
  const paths = Object.keys(data.paths || {});
  console.log(paths.filter(p => p.startsWith('/rpc/')));
}
check();
