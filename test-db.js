import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
let url = supabaseUrl;
if (!url.startsWith('http')) url = `https://${url}.supabase.co`;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

const supabase = createClient(url, supabaseKey, { auth: { persistSession: false } });

async function test() {
  const { data, error } = await supabase.from('profiles').select('*').limit(1);
  console.log('Data keys:', data ? Object.keys(data[0] || {}) : 'No data');
  console.log('Error:', error);
}
test();
