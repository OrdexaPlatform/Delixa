ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS permissions jsonb DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS status text DEFAULT 'active';

-- Add unique constraint for username per company
-- First, make sure existing ones without username don't clash, handled by partial index or WHERE
DROP INDEX IF EXISTS unique_company_username;
CREATE UNIQUE INDEX unique_company_username ON public.profiles (company_id, username) WHERE username IS NOT NULL;

NOTIFY pgrst, 'reload schema';
