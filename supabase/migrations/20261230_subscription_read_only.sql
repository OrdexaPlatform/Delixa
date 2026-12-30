-- Read-only lock for a company whose paid period ended (Rabeea, 2026-12-30).
-- Reads and exports keep working; every write from a signed-in user of that
-- company is refused at the database, so it cannot be bypassed from the
-- browser. The service role (super-admin API) has no auth.uid() and passes.
CREATE OR REPLACE FUNCTION public.delixa_block_expired_writes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_company uuid;
  v_end timestamptz;
  v_status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  BEGIN
    v_company := COALESCE(
      (CASE WHEN TG_OP = 'DELETE' THEN (to_jsonb(OLD) ->> 'company_id') ELSE (to_jsonb(NEW) ->> 'company_id') END)::uuid,
      NULL);
  EXCEPTION WHEN others THEN
    v_company := NULL;
  END;

  IF v_company IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT subscription_end_date, status INTO v_end, v_status
  FROM public.companies WHERE id = v_company;

  IF v_status IN ('suspended', 'disabled') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF v_end IS NOT NULL AND v_end::date < current_date THEN
    RAISE EXCEPTION 'SUBSCRIPTION_LOCKED: الحساب للعرض فقط لحد تجديد الاشتراك'
      USING ERRCODE = 'check_violation',
            HINT = 'الحساب للعرض فقط لحد تجديد الاشتراك — مش هينفع تعمل عمليات تشغيل دلوقتي.';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$fn$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'orders','order_events','returns','merchants','merchant_transactions',
    'merchant_settlements','couriers','courier_settlements',
    'shipment_import_batches','shipment_import_rows','merchant_import_mappings',
    'notifications','push_subscriptions'
  ] LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name=t) THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_delixa_subscription_lock ON public.%I', t);
      EXECUTE format('CREATE TRIGGER trg_delixa_subscription_lock BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.delixa_block_expired_writes()', t);
    END IF;
  END LOOP;
END $$;
