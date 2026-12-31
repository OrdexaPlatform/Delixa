-- What the company pays for a delivery, so the profit card can show real
-- profit instead of gross shipping revenue. Additive and defaulted to 0:
-- existing companies keep their numbers and simply show cost 0 until they
-- enter their rates.
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS delivery_cost_per_order NUMERIC(12, 2) NOT NULL DEFAULT 0.00;

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS failed_order_cost NUMERIC(12, 2) NOT NULL DEFAULT 0.00;

-- A courier can cost more or less than the company default; NULL means
-- "use the company default".
ALTER TABLE public.couriers
  ADD COLUMN IF NOT EXISTS delivery_cost_per_order NUMERIC(12, 2);

-- The trip back. NULL means "same as the delivery rate", which is how
-- Egyptian carriers bill a return.
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS return_cost_per_order NUMERIC(12, 2);

-- The bell entry that goes with the expiry banner.
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'subscription_warning';
