create schema if not exists love;
revoke all on schema love from public;

create table love.users (
  id uuid primary key default gen_random_uuid(),
  slot smallint not null unique check (slot in (1, 2)),
  email text not null unique check (email = lower(email)),
  password_hash text not null,
  nickname text not null,
  avatar_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table love.site_settings (
  id integer primary key check (id = 1),
  title text not null default 'Love Space',
  declaration text not null default '因为是你，宇宙才有了意义。',
  intro text not null default '在浩瀚宇宙的角落里，我们留下一点光，把并肩走过的日子慢慢收藏。',
  since date,
  timezone text not null default 'Asia/Shanghai',
  hero_id uuid,
  music_id uuid,
  updated_by uuid references love.users,
  updated_at timestamptz not null default now()
);
insert into love.site_settings (id) values (1);

create table love.device_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references love.users,
  token_hash text not null unique,
  device text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index device_sessions_user_idx on love.device_sessions(user_id, expires_at);
create table love.rate_limits (
  scope text not null,
  key text not null,
  hits int not null,
  expires_at timestamptz not null,
  primary key(scope, key)
);
create index rate_limit_expiry_idx on love.rate_limits(expires_at);

create table love.memories (
  id uuid primary key default gen_random_uuid(),
  kind text not null constraint memory_kinds check (kind in ('photo','album','diary','anniversary')),
  title text not null,
  body text not null default '',
  visibility text not null check (visibility in ('public','private','password_protected')),
  happened_on date not null,
  ends_on date,
  category text not null default '',
  tags text[] not null default '{}',
  location text not null default '',
  metadata jsonb not null default '{}',
  featured boolean not null default false,
  position int not null default 0,
  created_by uuid not null references love.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (ends_on is null or ends_on >= happened_on)
);
create index memories_browse_idx on love.memories(kind, visibility, happened_on desc) where deleted_at is null;
create index memories_creation_idx on love.memories(created_at desc) where deleted_at is null;
create table love.album_items (
  item_id uuid primary key references love.memories on delete cascade,
  album_id uuid not null references love.memories on delete cascade,
  check (item_id <> album_id)
);
create index album_items_album_idx on love.album_items(album_id);

create table love.media_assets (
  id uuid primary key,
  memory_id uuid not null references love.memories on delete cascade,
  role text not null check (role in ('attachment','picture','cover','sound','clip')),
  name text not null,
  mime text not null,
  bytes bigint not null check (bytes > 0),
  object_key text not null unique,
  preview_key text unique,
  position int not null default 0,
  allow_download boolean not null default false,
  created_by uuid not null references love.users,
  created_at timestamptz not null default now()
);
create index media_memory_idx on love.media_assets(memory_id, position, created_at);
alter table love.users add foreign key (avatar_id) references love.media_assets on delete set null;
alter table love.site_settings add foreign key (hero_id) references love.media_assets on delete set null;
alter table love.site_settings add foreign key (music_id) references love.media_assets on delete set null;
create table love.pending_uploads (
  id uuid primary key,
  memory_id uuid not null references love.memories on delete cascade,
  user_id uuid not null references love.users,
  role text not null check (role in ('attachment','picture','cover','sound','clip')),
  name text not null,
  mime text not null,
  bytes bigint not null check (bytes > 0),
  allow_download boolean not null default false,
  status text not null default 'pending' check (status in ('pending','processing','rejected')),
  expires_at timestamptz not null default now() + interval '2 hours'
);

create table love.share_access (
  id uuid primary key default gen_random_uuid(),
  target_id uuid not null references love.memories on delete cascade,
  label text not null,
  password_hash text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid not null references love.users,
  created_at timestamptz not null default now()
);
create index share_access_target_idx on love.share_access(target_id) where revoked_at is null;
create table love.share_grants (
  share_id uuid not null references love.share_access on delete cascade,
  visitor_hash text not null,
  expires_at timestamptz not null,
  primary key (share_id, visitor_hash)
);
create index share_grants_visitor_idx on love.share_grants(visitor_hash);
create table love.likes (
  memory_id uuid not null references love.memories on delete cascade,
  visitor_hash text not null,
  created_at timestamptz not null default now(),
  primary key (memory_id, visitor_hash)
);
create table love.messages (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('guest','couple','quote')),
  author_name text not null,
  body text not null,
  author_id uuid references love.users,
  status text not null check (status in ('pending','approved','hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index messages_moderation_idx on love.messages(kind, status, created_at desc);

create table love.activity_logs (
  id bigint generated always as identity primary key,
  user_id uuid references love.users,
  action text not null,
  target text,
  created_at timestamptz not null default now()
);
create table love.access_logs (
  id bigint generated always as identity primary key,
  user_id uuid references love.users,
  share_id uuid references love.share_access on delete set null,
  action text not null,
  target text not null,
  created_at timestamptz not null default now()
);
create index access_logs_latest_idx on love.access_logs(created_at desc);

do $$
declare tbl text;
begin
  foreach tbl in array array['users','site_settings','device_sessions','rate_limits','memories','album_items','media_assets','pending_uploads','share_access','share_grants','likes','messages','activity_logs','access_logs']
  loop
    execute format('alter table love.%I enable row level security', tbl);
    execute format('revoke all on love.%I from public', tbl);
  end loop;
end $$;
