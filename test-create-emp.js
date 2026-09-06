import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
let url = supabaseUrl;
if (!url.startsWith('http')) url = `https://${url}.supabase.co`;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
const adminAuthClient = createClient(url, supabaseKey, { auth: { autoRefreshToken: false, persistSession: false } });

async function test() {
  const company_id = '1eaa28c1-22ff-4052-a69a-63521526614e'; // Real company id
  
  const actualEmail = 'test_employee_' + Date.now() + '@delixa.eg';
  
  const { data: authData, error: authError } = await adminAuthClient.auth.admin.createUser({
    email: actualEmail,
    password: 'password123',
    email_confirm: true,
    user_metadata: { full_name: 'Test Emp', phone: '01012345678', company_id }
  });

  if (authError) {
    console.error('Auth Error:', authError);
    return;
  }
  
  console.log('Created User ID:', authData.user.id);
  
  const { data: triggerProfile } = await adminAuthClient.from('profiles').select('company_id').eq('auth_user_id', authData.user.id).single();
  const dummyCompanyId = triggerProfile?.company_id;
  console.log('Dummy Company ID from trigger:', dummyCompanyId);

  const { data: profile, error: profileError } = await adminAuthClient.from('profiles').update({
    company_id,
    username: 'test_emp_' + Date.now(),
    full_name: 'Test Emp',
    role: 'admin',
    is_owner: false,
    permissions: ['orders.view'],
    status: 'active'
  }).eq('auth_user_id', authData.user.id).select().single();

  if (profileError) {
    console.error('Profile Error:', profileError);
    return;
  }
  
  console.log('Updated Profile successfully:', profile.id);
  
  if (dummyCompanyId && dummyCompanyId !== company_id) {
    console.log('Deleting dummy company:', dummyCompanyId);
    const { error: delErr } = await adminAuthClient.from('companies').delete().eq('id', dummyCompanyId);
    if (delErr) console.error('Delete company error:', delErr);
  }
}
test();
