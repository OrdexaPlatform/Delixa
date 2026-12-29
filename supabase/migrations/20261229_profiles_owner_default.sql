-- A brand-new company's first admin is the owner: default the flag to true so
-- the account has full permissions from day one.
alter table public.profiles alter column is_owner set default true;
