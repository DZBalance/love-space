alter table love.users alter column password_hash drop not null;
alter table love.users add column auth_user_id uuid unique;
alter table love.users add column credentials_version uuid not null default gen_random_uuid();
alter table love.users add constraint one_identity_provider
  check ((password_hash is null) <> (auth_user_id is null));
