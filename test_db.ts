import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
console.log('URL:', process.env.VITE_SUPABASE_URL);
