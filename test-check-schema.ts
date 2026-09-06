import * as dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
dotenv.config();

const url = process.env.SUPABASE_URL || '';
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '';

const supabase = createClient(url, key);

async function check() {
  console.log('Testing connection to Supabase...');
  const { data: comp, error: compErr } = await supabase.from('companies').select('*').limit(1);
  console.log('companies sample fields:', comp ? Object.keys(comp[0] || {}) : compErr);

  const { data: plans, error: plansErr } = await supabase.from('platform_subscription_plans').select('*');
  console.log('platform_subscription_plans:', plans || plansErr);

  const { data: subs, error: subsErr } = await supabase.from('platform_subscriptions').select('*').limit(1);
  console.log('platform_subscriptions sample fields:', subs ? Object.keys(subs[0] || {}) : subsErr);

  const { data: payments, error: payErr } = await supabase.from('platform_payments').select('*').limit(1);
  console.log('platform_payments sample fields:', payments ? Object.keys(payments[0] || {}) : payErr);

  const { data: logs, error: logsErr } = await supabase.from('platform_activity_logs').select('*').limit(1);
  console.log('platform_activity_logs sample fields:', logs ? Object.keys(logs[0] || {}) : logsErr);
}
check();
