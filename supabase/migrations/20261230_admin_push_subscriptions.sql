-- Push subscriptions for the DELIXA admin PWA (super admin devices only).
create table if not exists public.super_admin_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

alter table public.super_admin_push_subscriptions enable row level security;
-- No policies: only the API (service role) reads and writes these rows.
