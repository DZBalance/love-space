-- love:hosted
-- Only a current member may check the bucket even when no photos exist.
drop policy if exists love_pair_bucket_guard on storage.buckets;
create policy love_pair_bucket_guard on storage.buckets as restrictive
for select to anon, authenticated
using (id <> 'love-space-pair' or (select love.album_member()));
drop policy if exists love_pair_bucket_read on storage.buckets;
create policy love_pair_bucket_read on storage.buckets
for select to authenticated
using (id = 'love-space-pair' and (select love.album_member()));
