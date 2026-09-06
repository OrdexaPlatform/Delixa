-- Add Employee Management Fields to profiles table
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_owner BOOLEAN DEFAULT true;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS permissions JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'active';

-- Default existing users to be owners.
UPDATE public.profiles SET is_owner = true WHERE is_owner IS NULL;

-- Allow company admin to update their own profiles (owners can edit employees).
DROP POLICY IF EXISTS "Admins or self can update profile" ON public.profiles;
CREATE POLICY "Admins or self can update profile"
  ON public.profiles FOR UPDATE
  USING (
    auth_user_id = auth.uid() 
    OR 
    (company_id = public.get_auth_company_id() AND public.is_company_admin())
  );

-- Helper function to check if the user is the owner or has a specific permission
CREATE OR REPLACE FUNCTION public.has_permission(required_permission TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid()
      AND (
        is_owner = true 
        OR 
        permissions ? required_permission
      )
  );
$$;

-- Note: We will keep `is_company_admin` as is, because it just checks `role = 'admin'`. 
-- To enforce permissions via RLS for future, we could update RLS policies, 
-- but since the app relies heavily on server/app.ts and frontend UI for specific actions,
-- we'll implement the strict checks in the backend APIs.

-- Helper to check permissions
CREATE OR REPLACE FUNCTION public.has_permission(required_permission TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid()
      AND (
        is_owner = true 
        OR 
        permissions ? required_permission
      )
  );
$$;

-- Update Orders Policies
DROP POLICY IF EXISTS "Admins can insert orders" ON public.orders;
CREATE POLICY "Admins can insert orders"
  ON public.orders FOR INSERT
  WITH CHECK (company_id = public.get_auth_company_id() AND public.has_permission('orders.create'));

DROP POLICY IF EXISTS "Admins can delete orders" ON public.orders;
CREATE POLICY "Admins can delete orders"
  ON public.orders FOR DELETE
  USING (company_id = public.get_auth_company_id() AND public.has_permission('orders.delete'));

-- Note: We won't restrict UPDATE on orders directly in RLS by permission, because status changes, notes, etc. have different permissions. 
-- We will rely on the backend API and frontend checks for detailed UPDATE permissions.

-- Update Couriers Policies
DROP POLICY IF EXISTS "Admins can insert couriers" ON public.couriers;
CREATE POLICY "Admins can insert couriers"
  ON public.couriers FOR INSERT
  WITH CHECK (company_id = public.get_auth_company_id() AND public.has_permission('couriers.create'));

DROP POLICY IF EXISTS "Admins can delete couriers" ON public.couriers;
CREATE POLICY "Admins can delete couriers"
  ON public.couriers FOR DELETE
  USING (company_id = public.get_auth_company_id() AND public.has_permission('couriers.delete'));

-- Merchants Policies
DROP POLICY IF EXISTS "Admins can insert merchants" ON public.merchants;
CREATE POLICY "Admins can insert merchants"
  ON public.merchants FOR INSERT
  WITH CHECK (company_id = public.get_auth_company_id() AND public.has_permission('merchants.create'));

DROP POLICY IF EXISTS "Admins can delete merchants" ON public.merchants;
CREATE POLICY "Admins can delete merchants"
  ON public.merchants FOR DELETE
  USING (company_id = public.get_auth_company_id() AND public.has_permission('merchants.delete'));

-- Settlements
DROP POLICY IF EXISTS "Merchant settlements insert policy" ON public.merchant_settlements;
CREATE POLICY "Merchant settlements insert policy"
  ON public.merchant_settlements FOR INSERT
  WITH CHECK (company_id = public.get_auth_company_id() AND public.has_permission('merchant_settlements.create'));

DROP POLICY IF EXISTS "Courier settlements insert policy" ON public.courier_settlements;
CREATE POLICY "Courier settlements insert policy"
  ON public.courier_settlements FOR INSERT
  WITH CHECK (company_id = public.get_auth_company_id() AND public.has_permission('courier_settlements.create'));


-- Strict UPDATE Policies

-- Orders Update Policy
DROP POLICY IF EXISTS "Orders update policy" ON public.orders;
CREATE POLICY "Orders update policy"
  ON public.orders FOR UPDATE
  USING (
    (company_id = public.get_auth_company_id() AND (
      public.has_permission('orders.edit') OR
      public.has_permission('orders.assign_courier') OR
      public.has_permission('orders.change_status') OR
      courier_id = public.get_auth_courier_id()
    )) OR
    confirmation_token IS NOT NULL
  );

-- Couriers Update Policy
DROP POLICY IF EXISTS "Admins can update couriers" ON public.couriers;
CREATE POLICY "Admins can update couriers"
  ON public.couriers FOR UPDATE
  USING (company_id = public.get_auth_company_id() AND (
    public.has_permission('couriers.edit') OR
    public.has_permission('couriers.disable')
  ));

-- Merchants Update Policy
DROP POLICY IF EXISTS "Admins can update merchants" ON public.merchants;
CREATE POLICY "Admins can update merchants"
  ON public.merchants FOR UPDATE
  USING (company_id = public.get_auth_company_id() AND (
    public.has_permission('merchants.edit') OR
    public.has_permission('merchants.disable')
  ));

-- Returns Update Policy
DROP POLICY IF EXISTS "Returns update policy" ON public.returns;
CREATE POLICY "Returns update policy"
  ON public.returns FOR UPDATE
  USING (company_id = public.get_auth_company_id() AND (
    public.has_permission('returns.edit') OR
    public.has_permission('returns.cancel')
  ));

-- Settings Update Policy
DROP POLICY IF EXISTS "Admins can update settings" ON public.settings;
CREATE POLICY "Admins can update settings"
  ON public.settings FOR UPDATE
  USING (company_id = public.get_auth_company_id() AND public.has_permission('company_settings.edit'));
