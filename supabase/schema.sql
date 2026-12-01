-- Greenline Budget — Supabase schema
-- Run this once in the Supabase SQL editor of a NEW project dedicated to this app.

create extension if not exists "pgcrypto";

-- ---------- Profiles & settings ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  monthly_budget numeric(12,2),            -- overall monthly cap (optional; falls back to sum of category budgets)
  warn_threshold int not null default 80   -- % of budget at which a category turns orange
    check (warn_threshold between 10 and 99),
  notify_frequency text not null default 'daily'
    check (notify_frequency in ('off','daily','every_other_day','weekly')),
  notify_email boolean not null default true,
  notify_push boolean not null default false,
  timezone text not null default 'America/New_York',
  last_notified_at timestamptz,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Plaid items (access tokens: server-only, no client policies) ----------
create table if not exists public.plaid_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null unique,
  access_token text not null,
  institution_name text,
  cursor text,
  last_synced_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- Accounts ----------
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text,                         -- plaid item_id (null for demo/manual)
  plaid_account_id text unique,
  name text not null,
  official_name text,
  mask text,
  type text,
  subtype text,
  institution_name text,
  current_balance numeric(14,2),
  available_balance numeric(14,2),
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists accounts_user_idx on public.accounts(user_id);

-- ---------- Transactions ----------
-- amount convention (same as Plaid): positive = money OUT (expense), negative = money IN
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references public.accounts(id) on delete cascade,  -- null = cash / manual
  plaid_transaction_id text unique,
  name text not null,
  merchant_name text,
  amount numeric(14,2) not null,
  date date not null,
  category text not null default 'Other',
  plaid_category text,
  pending boolean not null default false,
  is_manual_category boolean not null default false,
  is_manual boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists tx_user_date_idx on public.transactions(user_id, date desc);

-- ---------- Budgets (per category, monthly) ----------
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  monthly_limit numeric(12,2) not null check (monthly_limit > 0),
  unique (user_id, category)
);

-- ---------- Merchant -> category rules ----------
create table if not exists public.category_rules (
  user_id uuid not null references auth.users(id) on delete cascade,
  merchant text not null,               -- lowercased merchant key
  category text not null,
  primary key (user_id, merchant)
);

-- ---------- Push subscriptions ----------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  subscription jsonb not null,
  created_at timestamptz not null default now()
);

-- ---------- In-app notification feed ----------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text not null,
  level text not null default 'green' check (level in ('green','orange','red')),
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notif_user_idx on public.notifications(user_id, created_at desc);

-- ---------- Row Level Security ----------
alter table public.profiles           enable row level security;
alter table public.plaid_items        enable row level security;  -- no policies = client can't touch tokens
alter table public.accounts           enable row level security;
alter table public.transactions       enable row level security;
alter table public.budgets            enable row level security;
alter table public.category_rules     enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notifications      enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

do $$
declare t text;
begin
  foreach t in array array['accounts','transactions','budgets','category_rules','push_subscriptions','notifications'] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;
