-- Split the return amount into goods value and return cost.
--
-- Until now `returns.total_return_amount` stored the return COST (what the
-- merchant/customer pays to ship the item back) while the UI and the reports
-- presented it as the total value of the return. The application now derives
-- the total as return_amount + other_cost + cost on read, so nothing is
-- blocked by this migration; it makes the schema honest and lets future code
-- read the two numbers directly.
--
-- Safe to run more than once (IF NOT EXISTS + idempotent backfill).

alter table public.returns
  add column if not exists goods_amount numeric(12,2),
  add column if not exists return_cost_amount numeric(12,2);

-- Backfill from the values that already exist on every row.
update public.returns
set
  goods_amount = coalesce(return_amount, 0) + coalesce(other_cost, 0),
  return_cost_amount = coalesce(return_shipping_cost, 0)
where goods_amount is null or return_cost_amount is null;

-- Keep them in sync for rows written by older clients.
create or replace function public.sync_return_amounts() returns trigger as $$
begin
  if new.goods_amount is null then
    new.goods_amount := coalesce(new.return_amount, 0) + coalesce(new.other_cost, 0);
  end if;
  if new.return_cost_amount is null then
    new.return_cost_amount := coalesce(new.return_shipping_cost, 0);
  end if;
  new.total_return_amount := new.goods_amount + new.return_cost_amount;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_sync_return_amounts on public.returns;
create trigger trg_sync_return_amounts
before insert or update on public.returns
for each row execute function public.sync_return_amounts();

-- Verification (expected: zero rows on both sides)
--   select count(*) from public.returns where goods_amount is null;
--   select count(*) from public.returns
--    where total_return_amount <> goods_amount + return_cost_amount;
