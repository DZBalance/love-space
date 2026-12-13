-- love:hosted
insert into storage.buckets(id, name, public, file_size_limit)
values ('love-space-private', 'love-space-private', false, 209715200)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

-- Restrictive isolation also takes precedence over any broad storage policy in the project.
create policy love_space_private_isolation on storage.objects as restrictive
for all to anon, authenticated
using (bucket_id <> 'love-space-private')
with check (bucket_id <> 'love-space-private');
