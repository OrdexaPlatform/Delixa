-- New subscription plans must stay off the public pricing page until a super
-- admin publishes them. The API now sends is_public explicitly (false unless
-- requested), and the column default follows the same rule so any future insert
-- path cannot publish a plan by accident.
ALTER TABLE public.platform_subscription_plans
  ALTER COLUMN is_public SET DEFAULT false;

-- The two official plans stay published; the internal ones stay hidden.
UPDATE public.platform_subscription_plans SET is_public = true  WHERE code IN ('semi_annual', 'annual');
UPDATE public.platform_subscription_plans SET is_public = false WHERE code IN ('starter', 'growth', 'enterprise');

SELECT code, name, price, is_active, is_public
  FROM public.platform_subscription_plans
 ORDER BY price;
