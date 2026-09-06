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
  const { data: admins, error: err1 } = await supabase.from('platform_admins').select('*');
  console.log('platform_admins:', admins ? admins.length : err1);
  const { data: sessions, error: err2 } = await supabase.from('platform_sessions').select('*');
  console.log('platform_sessions:', sessions ? sessions.length : err2);
}
check();
