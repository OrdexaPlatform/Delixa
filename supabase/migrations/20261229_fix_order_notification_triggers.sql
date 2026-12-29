-- Notification trigger functions referenced columns that do not exist on
-- public.orders (tracking_number / scheduled_date). Every UPDATE on orders
-- failed with: record "new" has no field "tracking_number", which silently
-- broke courier assignment, status changes and delivery.
-- This rewrites any affected public.handle_* function to the real columns.

DO $fix$
DECLARE r record; v_def text; v_new text;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig, pg_get_functiondef(p.oid) AS def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND p.proname LIKE 'handle_%'
      AND (pg_get_functiondef(p.oid) LIKE '%tracking_number%' OR pg_get_functiondef(p.oid) LIKE '%scheduled_date%')
  LOOP
    v_def := r.def;
    v_new := replace(v_def, 'tracking_number', 'order_number');
    v_new := replace(v_new, 'scheduled_date', 'delivery_date');
    IF v_new <> v_def THEN
      EXECUTE v_new;
      RAISE NOTICE 'patched function %', r.sig;
    END IF;
  END LOOP;
END $fix$;
