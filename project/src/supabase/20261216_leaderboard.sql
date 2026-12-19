/*
  # Leaderboard

  Run this once in Supabase: open your project, choose SQL Editor, paste this and press Run.
  The leaderboard stores only a nickname and a points total (sample data, no real names).
  Anyone can read and write it, which is fine for a demo but not for a real product.
*/
create table if not exists public.leaderboard (
  id uuid primary key default gen_random_uuid(),
  nickname text not null unique,
  points integer not null default 0 check (points >= 0),
  updated_at timestamptz not null default now()
);

alter table public.leaderboard enable row level security;
grant select, insert, update on public.leaderboard to anon, authenticated;

drop policy if exists "Leaderboard can be read" on public.leaderboard;
drop policy if exists "Leaderboard can be added to" on public.leaderboard;
drop policy if exists "Leaderboard can be updated" on public.leaderboard;

create policy "Leaderboard can be read" on public.leaderboard for select to anon, authenticated using (true);
create policy "Leaderboard can be added to" on public.leaderboard for insert to anon, authenticated with check (true);
create policy "Leaderboard can be updated" on public.leaderboard for update to anon, authenticated using (true) with check (true);
create table if not exists public.leaderboard (
  id uuid primary key default gen_random_uuid(),
  nickname text not null unique,
  points integer not null default 0 check (points >= 0),
  updated_at timestamptz not null default now()
);

alter table public.leaderboard enable row level security;
grant select, insert, update on public.leaderboard to anon, authenticated;

drop policy if exists "Leaderboard can be read" on public.leaderboard;
drop policy if exists "Leaderboard can be added to" on public.leaderboard;
drop policy if exists "Leaderboard can be updated" on public.leaderboard;

create policy "Leaderboard can be read" on public.leaderboard for select to anon, authenticated using (true);
create policy "Leaderboard can be added to" on public.leaderboard for insert to anon, authenticated with check (true);
create policy "Leaderboard can be updated" on public.leaderboard for update to anon, authenticated using (true) with check (true);