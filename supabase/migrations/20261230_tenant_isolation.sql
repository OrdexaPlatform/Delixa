-- =============================================================================
-- DELIXA — tenant isolation hardening
--
-- Before this migration:
--   * platform_* tables had RLS disabled and were readable with the public
--     (publishable) key: super-admin password hashes, live session tokens,
--     payments, settings, activity log.
--   * companies / profiles / couriers / order_events carried an
--     "OR auth.uid() IS NULL" clause, so an anonymous browser could read every
--     company, every profile and every courier row (password hashes included).
--   * the orders SELECT/UPDATE policies carried
--     "OR confirmation_token IS NOT NULL", so ANY signed-in user of ANY company
--     could read and update every order on the platform.
--   * companies / profiles / order_events had INSERT policies with CHECK (true).
-- After it: every row is reachable only by the company that owns it, the public
-- tracking link goes through get_public_shipment_by_token(), and couriers get a
-- real Supabase session from /api/courier/login so their reads stay scoped.
-- =============================================================================

-- 1. Platform (super-admin) tables: service role only.
do $$
declare t text;
begin
  foreach t in array array['platform_admins','platform_sessions','platform_payments','platform_settings','platform_activity_logs','platform_subscriptions','platform_presence','platform_analytics_daily','company_courier_code_seq']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- 2. Public pricing page: published plans only.
revoke all on public.platform_subscription_plans from anon, authenticated;
grant select on public.platform_subscription_plans to anon, authenticated;
drop policy if exists "Public can view active plans" on public.platform_subscription_plans;
create policy "Public can view published plans" on public.platform_subscription_plans
  for select to anon, authenticated using (is_public = true and is_active = true);

-- 3. Company rows: no anonymous reads.
drop policy if exists "Admins can view their own company" on public.companies;
create policy "Admins can view their own company" on public.companies
  for select to authenticated using (id = public.get_auth_company_id());

drop policy if exists "Users can view company profiles" on public.profiles;
create policy "Users can view company profiles" on public.profiles
  for select to authenticated using (company_id = public.get_auth_company_id() or auth_user_id = auth.uid());

drop policy if exists "Couriers view policy" on public.couriers;
create policy "Couriers view policy" on public.couriers
  for select to authenticated
  using (company_id = public.get_auth_company_id() and (public.is_company_admin() or id = public.get_auth_courier_id()));

drop policy if exists "Events view policy" on public.order_events;
create policy "Events view policy" on public.order_events
  for select to authenticated
  using (company_id = public.get_auth_company_id() and (public.is_company_admin() or exists (select 1 from public.orders o where o.id = order_events.order_id and o.courier_id = public.get_auth_courier_id())));

-- 4. Orders: remove the confirmation_token escape hatch (read + write).
drop policy if exists "Orders view policy" on public.orders;
create policy "Orders view policy" on public.orders
  for select to authenticated
  using (company_id = public.get_auth_company_id() and (public.is_company_admin() or courier_id = public.get_auth_courier_id()));

drop policy if exists "Orders update policy" on public.orders;
create policy "Orders update policy" on public.orders
  for update to authenticated
  using (company_id = public.get_auth_company_id() and (public.is_company_admin() or courier_id = public.get_auth_courier_id()))
  with check (company_id = public.get_auth_company_id());

drop policy if exists "Admins can insert orders" on public.orders;
create policy "Admins can insert orders" on public.orders
  for insert to authenticated
  with check (company_id = public.get_auth_company_id() and public.is_company_admin());

-- 5. No anonymous inserts (the signup trigger provisions company + profile).
drop policy if exists "Public registration can insert company" on public.companies;
drop policy if exists "Users can insert their initial profile or admin inserts" on public.profiles;
drop policy if exists "Events insert policy" on public.order_events;
create policy "Events insert policy" on public.order_events
  for insert to authenticated with check (company_id = public.get_auth_company_id());

-- 6. Returns and money: admins own the data, a courier only their own rows.
drop policy if exists "Returns view policy" on public.returns;
create policy "Returns view policy" on public.returns
  for select to authenticated
  using (company_id = public.get_auth_company_id() and (public.is_company_admin() or courier_id = public.get_auth_courier_id()));

drop policy if exists "Returns update policy" on public.returns;
create policy "Returns update policy" on public.returns
  for update to authenticated
  using (company_id = public.get_auth_company_id() and (public.is_company_admin() or courier_id = public.get_auth_courier_id()))
  with check (company_id = public.get_auth_company_id());

drop policy if exists "Returns insert policy" on public.returns;
create policy "Returns insert policy" on public.returns
  for insert to authenticated
  with check (company_id = public.get_auth_company_id() and public.is_company_admin());

drop policy if exists "Courier settlements view policy" on public.courier_settlements;
create policy "Courier settlements view policy" on public.courier_settlements
  for select to authenticated
  using (company_id = public.get_auth_company_id() and (public.is_company_admin() or courier_id = public.get_auth_courier_id()));

drop policy if exists "Merchant transactions view policy" on public.merchant_transactions;
create policy "Merchant transactions view policy" on public.merchant_transactions
  for select to authenticated
  using (company_id = public.get_auth_company_id() and public.is_company_admin());

drop policy if exists "Merchant settlements view policy" on public.merchant_settlements;
create policy "Merchant settlements view policy" on public.merchant_settlements
  for select to authenticated
  using (company_id = public.get_auth_company_id() and public.is_company_admin());

-- 7. Remove the review helpers used to audit this.
drop view if exists public.qa_pol;
drop view if exists public.qa_rls;
drop view if exists public.qa_grant;
drop view if exists public.qa_audit;
