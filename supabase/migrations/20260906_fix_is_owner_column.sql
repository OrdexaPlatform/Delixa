-- Add is_owner column to profiles if it doesn't exist
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_owner BOOLEAN NOT NULL DEFAULT FALSE;

-- Notify PostgREST to reload schema cache so the API can see the new column immediately
NOTIFY pgrst, 'reload schema';
