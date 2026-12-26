-- The repertoire: books, routines, tricks, moves, authors and notes, plus the book PDFs.
-- Run it in Supabase → SQL Editor after 0001_init.sql. Safe to run again.
--
-- Private to each account: unlike training sessions, not even an administrator can read
-- these through the app.

create table if not exists public.library_items (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  id text not null check (char_length(id) between 1 and 100),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 1000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

revoke all on public.library_items from anon, authenticated;
grant select, insert, update, delete on public.library_items to authenticated;
alter table public.library_items enable row level security;

drop policy if exists "own library" on public.library_items;
create policy "own library" on public.library_items for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active()))
  with check (user_id = (select auth.uid()) and (select private.is_active()));

-- Devices sync at different moments: an older copy never replaces a newer one.
create or replace function private.keep_newer_item() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.updated_at < old.updated_at then return null; end if;
  return new;
end $$;
drop trigger if exists keep_newer_item on public.library_items;
create trigger keep_newer_item before update on public.library_items
  for each row execute function private.keep_newer_item();

-- Private bucket. Each account has a folder named after its id. 50 MB is the most the free plan allows per file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('books', 'books', false, 52428800, array['application/pdf'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "own books" on storage.objects;
create policy "own books" on storage.objects for all to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_active()))
  with check (bucket_id = 'books' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_active()));
