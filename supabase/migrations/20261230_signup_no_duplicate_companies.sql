-- Signup must never leave junk or duplicate company rows behind (Rabeea, 2026-12-30).
--
-- Before this change every auth user that was not a courier created a company,
-- even when it was created by an API call, a magic link or a retry with no
-- company_name in its metadata: that is where the "شركة شحن جديدة" rows came
-- from. There was also no uniqueness on companies.email, so the same address
-- could produce a second company.

-- 1. One company per email address.
CREATE UNIQUE INDEX IF NOT EXISTS companies_email_unique
  ON public.companies (lower(email))
  WHERE email IS NOT NULL;

-- 2. Reuse an existing company, and never invent one without a company name.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_role_val TEXT;
  existing_company_id UUID;
  user_full_name TEXT;
  user_phone TEXT;
  user_company_name TEXT;
  user_address TEXT;
  new_company_id UUID;
BEGIN
  user_role_val := COALESCE(new.raw_user_meta_data->>'role', 'admin');
  user_full_name := COALESCE(new.raw_user_meta_data->>'full_name', 'مستخدم جديد');
  user_phone := COALESCE(new.raw_user_meta_data->>'phone', '');

  -- Couriers never create a company; they attach to the one they were invited to.
  IF user_role_val = 'courier' THEN
    IF (new.raw_user_meta_data->>'company_id') IS NOT NULL THEN
      existing_company_id := (new.raw_user_meta_data->>'company_id')::uuid;
      INSERT INTO public.profiles (auth_user_id, company_id, full_name, phone, role)
      VALUES (new.id, existing_company_id, user_full_name, user_phone, 'courier')
      ON CONFLICT (auth_user_id) DO UPDATE
      SET full_name = EXCLUDED.full_name,
          phone = EXCLUDED.phone;
    END IF;
    RETURN new;
  END IF;

  user_company_name := NULLIF(BTRIM(COALESCE(new.raw_user_meta_data->>'company_name', '')), '');
  user_address := COALESCE(new.raw_user_meta_data->>'address', 'جمهورية مصر العربية');

  -- Same email already owns a company: attach to it instead of creating another.
  SELECT id INTO existing_company_id
  FROM public.companies
  WHERE lower(email) = lower(COALESCE(new.email, ''))
  LIMIT 1;

  IF existing_company_id IS NOT NULL THEN
    new_company_id := existing_company_id;
    IF user_company_name IS NOT NULL THEN
      UPDATE public.companies SET name = user_company_name WHERE id = existing_company_id;
    END IF;
  ELSIF user_company_name IS NOT NULL THEN
    INSERT INTO public.companies (name, phone, email, address, delivery_slots)
    VALUES (
      user_company_name,
      user_phone,
      COALESCE(new.email, user_phone || '@delixa.eg'),
      user_address,
      '[{"id":"slot-1","name":"الفترة الصباحية (Morning)","from_time":"10:00","to_time":"14:00","is_active":true},{"id":"slot-2","name":"الفترة المسائية (Evening)","from_time":"17:00","to_time":"21:00","is_active":true}]'::jsonb
    )
    RETURNING id INTO new_company_id;
  ELSE
    -- No company name and no existing company (an API-created user, a magic
    -- link, a retry): name the row after the email instead of inventing
    -- "شركة شحن جديدة". One company per email, always identifiable.
    INSERT INTO public.companies (name, phone, email, address, delivery_slots)
    VALUES (
      COALESCE(split_part(COALESCE(new.email, ''), '@', 1), 'حساب جديد'),
      user_phone,
      COALESCE(new.email, user_phone || '@delixa.eg'),
      user_address,
      '[{"id":"slot-1","name":"الفترة الصباحية (Morning)","from_time":"10:00","to_time":"14:00","is_active":true},{"id":"slot-2","name":"الفترة المسائية (Evening)","from_time":"17:00","to_time":"21:00","is_active":true}]'::jsonb
    )
    RETURNING id INTO new_company_id;
  END IF;

  INSERT INTO public.profiles (auth_user_id, company_id, full_name, phone, role)
  VALUES (new.id, new_company_id, user_full_name, user_phone, 'admin')
  ON CONFLICT (auth_user_id) DO UPDATE
  SET company_id = new_company_id,
      full_name = EXCLUDED.full_name,
      phone = EXCLUDED.phone;

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

NOTIFY pgrst, 'reload schema';
