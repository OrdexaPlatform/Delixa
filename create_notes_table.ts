import { supabase } from './src/lib/supabase.js';

async function createNotesTable() {
  const sql = `
    CREATE TABLE IF NOT EXISTS public.order_notes (
      id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
      order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
      author_id UUID,
      author_type VARCHAR(50) NOT NULL,
      author_name VARCHAR(255),
      text TEXT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
    );
  `;
  // We can't execute raw sql with supabase-js easily unless there is an rpc function.
  // Wait, let's check if there is an rpc function.
  const { data, error } = await supabase.rpc('exec_sql', { sql_string: sql });
  console.log("RPC:", data, error);
}

createNotesTable();
