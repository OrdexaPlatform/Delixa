-- 1. Ensure is_owner exists
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_owner BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Add missing columns for the employee system
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS permissions jsonb DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS status text DEFAULT 'active';

-- 3. Ensure existing admins are marked as owners so they don't lose permissions
-- (Anyone who was an admin before this migration is considered an owner)
UPDATE public.profiles 
SET is_owner = true 
WHERE role = 'admin' AND (permissions IS NULL OR permissions = '[]'::jsonb);

-- 4. Create unique constraint for username per company
-- Drop if exists to avoid errors on multiple runs
DROP INDEX IF EXISTS unique_company_username;
CREATE UNIQUE INDEX unique_company_username ON public.profiles (company_id, username) WHERE username IS NOT NULL;

-- 5. Reload Schema Cache
NOTIFY pgrst, 'reload schema';
