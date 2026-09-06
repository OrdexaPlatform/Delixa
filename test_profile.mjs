import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

async function run() {
  let url = process.env.VITE_SUPABASE_URL;
  if (!url.startsWith('http')) {
    url = `https://${url}.supabase.co`;
  }
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  const client = createClient(url, key);
  
  const { error } = await client.from('profiles').insert([{
    auth_user_id: '11111111-1111-1111-1111-111111111111',
    company_id: '11111111-1111-1111-1111-111111111111',
    full_name: 'test',
    role: 'admin',
    is_owner: true,
    permissions: ['test'],
    status: 'active'
  }]);
  console.log('Insert error:', error?.message);
}
run();
