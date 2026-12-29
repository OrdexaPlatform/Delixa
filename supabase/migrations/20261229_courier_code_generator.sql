-- Employee codes are unique per company, and are now generated in the database
-- (atomic counter per company) instead of being typed by hand.

alter table public.companies add column if not exists code_prefix text;

create or replace function public.company_code_prefix(p_company_id uuid)
returns text
language plpgsql security definer
as $fn$
declare
  v_name text;
  v_existing text;
  v_base text := '';
  v_prefix text;
  v_word text;
  v_i int := 0;
  v_hex text;
begin
  select code_prefix, name into v_existing, v_name from public.companies where id = p_company_id;
  if v_existing is not null and length(v_existing) > 0 then
    return v_existing;
  end if;

  foreach v_word in array regexp_split_to_array(coalesce(v_name, ''), ' +') loop
    if v_word ~ '^[A-Za-z]' then
      v_base := v_base || upper(substr(v_word, 1, 1));
      exit when length(v_base) >= 3;
    end if;
  end loop;

  if length(v_base) < 2 then
    v_hex := upper(regexp_replace(p_company_id::text, '[^a-zA-Z0-9]', '', 'g'));
    v_base := substr(v_hex, 1, 2);
  end if;

  v_prefix := v_base;
  while exists (select 1 from public.companies c where c.id <> p_company_id and c.code_prefix = v_prefix) loop
    v_i := v_i + 1;
    v_prefix := v_base || v_i::text;
  end loop;

  update public.companies set code_prefix = v_prefix where id = p_company_id;
  return v_prefix;
end
$fn$;

create table if not exists public.company_courier_code_seq (
  company_id uuid primary key references public.companies(id) on delete cascade,
  last_number integer not null default 1000
);
alter table public.company_courier_code_seq enable row level security;

create or replace function public.next_courier_code(p_company_id uuid)
returns text
language plpgsql security definer
as $fn$
declare
  v_prefix text;
  v_num integer;
begin
  if p_company_id is null then
    raise exception 'company_id required';
  end if;

  v_prefix := public.company_code_prefix(p_company_id);

  insert into public.company_courier_code_seq (company_id, last_number)
  values (p_company_id, 1001)
  on conflict (company_id) do update
    set last_number = public.company_courier_code_seq.last_number + 1
  returning last_number into v_num;

  return v_prefix || '-' || v_num::text;
end
$fn$;

grant execute on function public.next_courier_code(uuid) to anon, authenticated;
grant execute on function public.company_code_prefix(uuid) to anon, authenticated;

-- last-resort guarantee against duplicates inside one company
create unique index if not exists uq_couriers_company_employee_id
  on public.couriers (company_id, lower(employee_id));

-- repair a code that got merged while editing (CR-103CR-104 -> CR-104)
update public.couriers set employee_id = 'CR-104', updated_at = now()
where employee_id = 'CR-103CR-104'
  and not exists (
    select 1 from public.couriers c2
    where c2.company_id = public.couriers.company_id and lower(c2.employee_id) = 'cr-104'
  );
