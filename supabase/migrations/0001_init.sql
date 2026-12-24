-- Card Magic Training Suite: complete database setup.
-- Paste into Supabase → SQL Editor → Run. Safe to run again.
--
-- The app only ever uses the public (publishable/anon) key, so every rule about
-- who may read or write what is enforced here by row level security.

create schema if not exists private;

-- ---------------------------------------------------------------- tables

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null default '',
  display_name text not null default '' check (char_length(display_name) <= 60),
  role text not null default 'user' check (role in ('user', 'admin')),
  status text not null default 'pending' check (status in ('pending', 'active', 'blocked')),
  created_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key default auth.uid() references public.profiles on delete cascade,
  data jsonb not null default '{}' check (pg_column_size(data) < 20000),
  updated_at timestamptz not null default now()
);

create table if not exists public.training_sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  module text not null check (module in ('butterfly', 'mnemonica', 'acaan', 'custom')),
  mode text not null check (char_length(mode) <= 40),
  started_at timestamptz not null,
  duration_ms integer not null check (duration_ms >= 0),
  total integer not null check (total > 0),
  correct integer not null check (correct between 0 and total),
  avg_ms integer not null check (avg_ms >= 0),
  score integer not null check (score between 0 and 100),
  attempts jsonb not null check (jsonb_typeof(attempts) = 'array' and pg_column_size(attempts) < 500000)
);
create index if not exists training_sessions_user_started on public.training_sessions (user_id, started_at desc);

-- One row per key: mnemonica, butterfly, acaan, global, and draft_acaan (admins only).
create table if not exists public.app_config (
  key text primary key check (key in ('mnemonica', 'butterfly', 'acaan', 'global', 'draft_acaan')),
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- --------------------------------------------------------------- helpers

create or replace function private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'active')
$$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'active' and role = 'admin')
$$;

revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function private.is_active(), private.is_admin() to authenticated;

-- The first account becomes the administrator. Later accounts wait for approval
-- unless Admin → Global turns that off.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  first_user boolean;
  needs_approval boolean;
begin
  perform pg_advisory_xact_lock(hashtext('profiles_first_user'));
  select not exists (select 1 from public.profiles) into first_user;
  select coalesce((select (value ->> 'requireApproval')::boolean from public.app_config where key = 'global'), true)
    into needs_approval;
  insert into public.profiles (id, email, display_name, role, status)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(coalesce(new.email, ''), '@', 1)), 60),
    case when first_user then 'admin' else 'user' end,
    case when first_user or not needs_approval then 'active' else 'pending' end
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- -------------------------------------------------------- admin functions

-- Admins cannot change themselves, so there is always one left.
create or replace function public.admin_update_user(target uuid, new_role text, new_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if target = auth.uid() then raise exception 'You cannot change your own access'; end if;
  update public.profiles set role = new_role, status = new_status where id = target;
  if not found then raise exception 'User not found'; end if;
end $$;

create or replace function public.admin_user_stats()
returns table (
  id uuid, email text, display_name text, role text, status text, created_at timestamptz,
  sessions bigint, exercises bigint, correct bigint, duration_ms bigint, last_active timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
    select p.id, p.email, p.display_name, p.role, p.status, p.created_at,
      count(s.id), coalesce(sum(s.total), 0)::bigint, coalesce(sum(s.correct), 0)::bigint,
      coalesce(sum(s.duration_ms), 0)::bigint, max(s.started_at)
    from public.profiles p left join public.training_sessions s on s.user_id = p.id
    group by p.id order by p.created_at;
end $$;

revoke all on function public.admin_update_user(uuid, text, text), public.admin_user_stats() from public, anon;
grant execute on function public.admin_update_user(uuid, text, text), public.admin_user_stats() to authenticated;

-- ----------------------------------------------------- grants and policies

revoke all on public.profiles, public.user_settings, public.training_sessions, public.app_config from anon, authenticated;
grant select, update (display_name) on public.profiles to authenticated;
grant select, insert, update on public.user_settings to authenticated;
grant select, insert, delete on public.training_sessions to authenticated;
grant select, insert, update, delete on public.app_config to authenticated;

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.training_sessions enable row level security;
alter table public.app_config enable row level security;

drop policy if exists "read own profile or as admin" on public.profiles;
create policy "read own profile or as admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
drop policy if exists "rename self" on public.profiles;
create policy "rename self" on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select private.is_active())) with check (id = (select auth.uid()));

drop policy if exists "own settings" on public.user_settings;
create policy "own settings" on public.user_settings for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active()))
  with check (user_id = (select auth.uid()) and (select private.is_active()));

drop policy if exists "read own sessions or as admin" on public.training_sessions;
create policy "read own sessions or as admin" on public.training_sessions for select to authenticated
  using ((user_id = (select auth.uid()) and (select private.is_active())) or (select private.is_admin()));
drop policy if exists "add own sessions" on public.training_sessions;
create policy "add own sessions" on public.training_sessions for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_active()));
drop policy if exists "delete own sessions or as admin" on public.training_sessions;
create policy "delete own sessions or as admin" on public.training_sessions for delete to authenticated
  using ((user_id = (select auth.uid()) and (select private.is_active())) or (select private.is_admin()));

drop policy if exists "read published config" on public.app_config;
create policy "read published config" on public.app_config for select to authenticated
  using ((key not like 'draft%' and (select private.is_active())) or (select private.is_admin()));
drop policy if exists "admins write config" on public.app_config;
create policy "admins write config" on public.app_config for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ------------------------------------------------- storage for card images

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cards', 'cards', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "admins manage card images" on storage.objects;
create policy "admins manage card images" on storage.objects for all to authenticated
  using (bucket_id = 'cards' and (select private.is_admin()))
  with check (bucket_id = 'cards' and (select private.is_admin()));
