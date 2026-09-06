import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
let url = supabaseUrl;
if (!url.startsWith('http')) url = `https://${url}.supabase.co`;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

const supabase = createClient(url, supabaseKey, { auth: { persistSession: false } });

async function fixOwners() {
  // Get the oldest admin for each company and make them owner
  const { data: profiles } = await supabase.from('profiles').select('*').eq('role', 'admin').order('created_at', { ascending: true });
  
  if (!profiles) return;
  
  const companiesSeen = new Set();
  
  for (const p of profiles) {
    if (!companiesSeen.has(p.company_id)) {
      companiesSeen.add(p.company_id);
      console.log(`Setting owner for company ${p.company_id}: ${p.full_name}`);
      await supabase.from('profiles').update({ is_owner: true }).eq('id', p.id);
    }
  }
}
fixOwners();
