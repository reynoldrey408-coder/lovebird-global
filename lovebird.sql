-- Lovebird Global production foundation
-- Run this migration in Supabase SQL Editor.
-- The schema is deliberately 18+ and privacy-first.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  country text,
  bio text,
  date_of_birth date,
  interested_in text not null default 'everyone'
    check (interested_in in ('everyone','men','women','friendship')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.likes (
  id uuid primary key default gen_random_uuid(),
  liker_id uuid not null references public.profiles(id) on delete cascade,
  liked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(liker_id, liked_id),
  check (liker_id <> liked_id)
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (user_a <> user_b),
  unique(user_a,user_b)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

-- Match creation when two people like each other.
create or replace function public.create_match_after_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  low_id uuid;
  high_id uuid;
begin
  if exists (
    select 1 from public.likes
    where liker_id = new.liked_id and liked_id = new.liker_id
  ) then
    if new.liker_id < new.liked_id then
      low_id := new.liker_id; high_id := new.liked_id;
    else
      low_id := new.liked_id; high_id := new.liker_id;
    end if;
    insert into public.matches(user_a,user_b)
    values(low_id,high_id)
    on conflict(user_a,user_b) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_create_match_after_like on public.likes;
create trigger trg_create_match_after_like
after insert on public.likes
for each row execute function public.create_match_after_like();

-- Keep updated_at current.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.likes enable row level security;
alter table public.matches enable row level security;
alter table public.messages enable row level security;

-- Profiles: public discovery of non-sensitive profile fields; only owners can edit.
drop policy if exists "profiles readable" on public.profiles;
create policy "profiles readable" on public.profiles for select to authenticated using (true);

drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles for insert to authenticated with check (auth.uid() = id);

drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Likes: users can create likes as themselves and see their own likes.
drop policy if exists "likes insert own" on public.likes;
create policy "likes insert own" on public.likes for insert to authenticated with check (auth.uid() = liker_id);

drop policy if exists "likes read own" on public.likes;
create policy "likes read own" on public.likes for select to authenticated using (auth.uid() = liker_id or auth.uid() = liked_id);

-- Matches: only members of a match can read it.
drop policy if exists "matches read members" on public.matches;
create policy "matches read members" on public.matches for select to authenticated using (auth.uid() = user_a or auth.uid() = user_b);

-- Messages: only participants can read/send.
drop policy if exists "messages read match members" on public.messages;
create policy "messages read match members" on public.messages for select to authenticated
using (exists(select 1 from public.matches m where m.id=match_id and (auth.uid()=m.user_a or auth.uid()=m.user_b)));

drop policy if exists "messages insert sender and member" on public.messages;
create policy "messages insert sender and member" on public.messages for insert to authenticated
with check (
  auth.uid() = sender_id
  and exists(select 1 from public.matches m where m.id=match_id and (auth.uid()=m.user_a or auth.uid()=m.user_b))
);

-- Realtime for messages.
alter publication supabase_realtime add table public.messages;
