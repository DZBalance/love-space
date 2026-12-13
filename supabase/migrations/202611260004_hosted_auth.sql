-- love:hosted
alter table love.users add foreign key (auth_user_id) references auth.users(id) on delete restrict;

create function love.sync_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare linked uuid;
begin
  if new.email is distinct from old.email or new.encrypted_password is distinct from old.encrypted_password or new.banned_until is distinct from old.banned_until then
    update love.users set email = coalesce(lower(new.email), email), credentials_version = gen_random_uuid(), updated_at = now()
    where auth_user_id = new.id returning id into linked;
    update love.device_sessions set revoked_at = now()
    where user_id = linked and revoked_at is null;
  end if;
  return new;
end;
$$;
revoke all on function love.sync_auth_user() from public;

create trigger love_refresh_admin_credentials after update of email, encrypted_password, banned_until on auth.users
for each row execute function love.sync_auth_user();
