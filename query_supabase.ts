import { supabase } from './src/lib/supabase.js';

async function check() {
  const { data, error } = await supabase.from('platform_settings').select('*').limit(1);
  console.log({ data, error });
}

check();
