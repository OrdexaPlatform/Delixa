-- ============================================================================
-- Manual payment requests (Rabeea, 2026-12-30)
--   * every company gets a short, unique account code at signup (DX-7K4Q)
--   * choosing a plan opens a payment request: code (read-only), plan, amount,
--     InstaPay / Vodafone Cash, the receiving number, and a transfer screenshot
--   * nothing unlocks before the super admin approves the request: there is no
--     grace period any more
-- ============================================================================

-- 1. Account code ------------------------------------------------------------
alter table public.companies add column if not exists account_code text;

create or replace function public.generate_account_code() returns text
language plpgsql as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
  i int;
  attempt int;
begin
  for attempt in 1..25 loop
    candidate := 'DX-';
    for i in 1..4 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    if not exists (select 1 from public.companies where upper(account_code) = candidate) then
      return candidate;
    end if;
  end loop;
  return 'DX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
end $$;

update public.companies set account_code = public.generate_account_code()
where account_code is null or length(trim(account_code)) = 0;

create or replace function public.companies_set_account_code() returns trigger
language plpgsql as $$
begin
  if new.account_code is null or length(trim(new.account_code)) = 0 then
    new.account_code := public.generate_account_code();
  end if;
  return new;
end $$;

drop trigger if exists companies_account_code on public.companies;
create trigger companies_account_code before insert on public.companies
for each row execute function public.companies_set_account_code();

create unique index if not exists companies_account_code_key
  on public.companies (upper(account_code));

-- 2. Payment requests --------------------------------------------------------
create table if not exists public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  account_code text not null,
  plan_id uuid,
  plan_code text not null,
  plan_name text,
  amount numeric not null,
  currency text not null default 'EGP',
  billing_cycle text,
  payment_method text not null check (payment_method in ('instapay', 'vodafone_cash')),
  receiving_number text,
  transfer_image_path text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  requested_by uuid,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payment_requests_company_idx
  on public.payment_requests (company_id, created_at desc);
create index if not exists payment_requests_status_idx
  on public.payment_requests (status, created_at desc);

alter table public.payment_requests enable row level security;

-- A company only ever reads its own requests. Writes go through the API with
-- the service role, so nobody can approve their own payment.
drop policy if exists payment_requests_company_read on public.payment_requests;
create policy payment_requests_company_read on public.payment_requests
  for select to authenticated
  using (
    company_id in (
      select p.company_id from public.profiles p
      where p.auth_user_id = auth.uid() and p.company_id is not null
    )
  );

-- 3. Private bucket for transfer screenshots ---------------------------------
insert into storage.buckets (id, name, public)
values ('payment-proofs', 'payment-proofs', false)
on conflict (id) do nothing;

-- 4. The receiving number lives in platform settings, not in the code --------
update public.platform_settings
set value = jsonb_set(
      jsonb_set(coalesce(value, '{}'::jsonb), '{payment_receiving_number}', '"01003909447"', true),
      '{support_phone}', '"+201003909447"', true)
where key = 'general';
