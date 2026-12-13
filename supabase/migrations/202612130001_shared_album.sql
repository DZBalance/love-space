-- love:hosted
-- Also works on an empty Supabase project using only the Pages client.
create schema if not exists love;
create table if not exists love.album_members (
  seat smallint primary key check (seat in (1, 2)),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table love.album_members enable row level security;
revoke all on love.album_members from public, anon, authenticated;

create or replace function love.album_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from love.album_members m
    join auth.users u on u.id = m.user_id
    join auth.sessions s on s.user_id = u.id
    where m.user_id = (select auth.uid())
      and s.id::text = (select auth.jwt()->>'session_id')
      and (s.not_after is null or s.not_after > now())
      and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until <= now())
  )
$$;
revoke all on function love.album_member() from public;
grant execute on function love.album_member() to anon, authenticated;

-- Refuse to repurpose a public bucket with existing content.
do $$ begin
  if exists (select 1 from storage.buckets where id = 'love-space-pair' and public) then
    raise exception 'Expected a new or private love-space-pair bucket';
  end if;
end $$;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('love-space-pair', 'love-space-pair', false, 8388608, array['image/jpeg'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists love_pair_guard on storage.objects;
create policy love_pair_guard on storage.objects as restrictive
for all to anon, authenticated
using (bucket_id <> 'love-space-pair' or (select love.album_member()))
with check (bucket_id <> 'love-space-pair' or
  ((select love.album_member()) and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$'));

drop policy if exists love_pair_read on storage.objects;
create policy love_pair_read on storage.objects for select to authenticated
using (bucket_id = 'love-space-pair' and (select love.album_member()));
drop policy if exists love_pair_upload on storage.objects;
create policy love_pair_upload on storage.objects for insert to authenticated
with check (bucket_id = 'love-space-pair' and (select love.album_member()));

-- Storage is the single source of truth, so a successful upload needs no second insert.
create or replace function public.love_album_page(page_size integer default 12, start_at integer default 0)
returns table (path text, uploaded_at timestamptz, caption text, mine boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not love.album_member() then
    raise exception 'Album membership required' using errcode = '42501';
  end if;
  return query
    select o.name, o.created_at, left(o.user_metadata->>'caption', 100),
           o.owner_id = (select auth.uid())::text
    from storage.objects o
    where o.bucket_id = 'love-space-pair'
    order by o.created_at desc, o.name desc
    limit least(greatest(page_size, 1), 50) offset greatest(start_at, 0);
end $$;
revoke all on function public.love_album_page(integer, integer) from public, anon;
grant execute on function public.love_album_page(integer, integer) to authenticated;
