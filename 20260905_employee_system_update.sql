-- Add new columns to profiles table for the employee system
ALTER TABLE public.profiles 
  ADD COLUMN IF NOT EXISTS username text,
  ADD COLUMN IF NOT EXISTS is_owner boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS permissions jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'active';

-- Create a unique constraint for username per company
-- A username must be unique within a single company, but can be null for old records
-- We use a unique index where username is not null
CREATE UNIQUE INDEX IF NOT EXISTS unique_company_username ON public.profiles (company_id, username) WHERE username IS NOT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text;
