-- Car-O-Gama Supabase PostgreSQL Schema with Row-Level Security (RLS)
-- Paste and run this in Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)

create extension if not exists "pgcrypto";

create table if not exists public.prediction_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  brand text not null,
  model text not null,
  variant text,
  year integer not null,
  kilometer integer not null,
  fuel text not null,
  transmission text not null,
  city text not null,
  estimated_price_inr bigint not null,
  price_low_inr bigint not null,
  price_high_inr bigint not null,
  payload jsonb not null,
  created_at timestamptz default now() not null
);

create table if not exists public.saved_garage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  nickname text,
  brand text not null,
  model text not null,
  variant text,
  year integer not null,
  kilometer integer not null,
  fuel text not null,
  transmission text not null,
  city text not null,
  is_favourite boolean default false not null,
  created_at timestamptz default now() not null
);

create table if not exists public.shared_valuations (
  id uuid primary key default gen_random_uuid(),
  payload jsonb not null,
  created_at timestamptz default now() not null
);

create table if not exists public.feedback_submissions (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  message text not null,
  email text,
  created_at timestamptz default now() not null
);

alter table public.prediction_history enable row level security;
alter table public.saved_garage enable row level security;
alter table public.shared_valuations enable row level security;
alter table public.feedback_submissions enable row level security;

create policy "Users manage own prediction history"
  on public.prediction_history for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own garage"
  on public.saved_garage for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Anyone can read or create shared valuation snapshots"
  on public.shared_valuations for select using (true);
create policy "Anyone can insert shared valuation snapshots"
  on public.shared_valuations for insert with check (true);

create policy "Anyone can submit feedback"
  on public.feedback_submissions for insert with check (true);
