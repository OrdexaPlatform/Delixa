-- Public pricing shows only plans flagged is_public; the rest stay available
-- in the super admin console.
alter table public.platform_subscription_plans
  add column if not exists is_public boolean not null default true;

update public.platform_subscription_plans set is_public = false
 where code in ('starter','growth','enterprise');
update public.platform_subscription_plans set is_public = true
 where code in ('semi_annual','annual');

-- free trial is 30 days everywhere
update public.platform_subscription_plans set trial_days = 30;

-- existing trial companies keep a full 30 days from their start date
update public.companies
   set subscription_end_date = (subscription_start_date::date + interval '30 days')::date
 where is_trial = true
   and subscription_end_date < (subscription_start_date::date + interval '30 days')::date;

update public.companies set plan_name = 'فترة تجريبية (30 يوم)'
 where is_trial = true and plan_name like '%7%';
