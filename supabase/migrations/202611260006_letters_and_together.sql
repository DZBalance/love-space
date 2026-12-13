create table love.letters (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references love.users,
  recipient_id uuid not null references love.users,
  title text not null,
  opens_at timestamptz not null,
  future boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index letters_pair_idx on love.letters(sender_id,recipient_id,created_at desc);
create table love.letter_bodies (
  letter_id uuid primary key references love.letters on delete cascade,
  body text not null
);

create function love.read_letter_body(letter_key uuid, reader uuid) returns text
language sql stable set search_path = '' as $$
  select b.body from love.letters l join love.letter_bodies b on b.letter_id=l.id
  where l.id=letter_key and reader in (l.sender_id,l.recipient_id) and l.opens_at<=now()
$$;
revoke all on function love.read_letter_body(uuid,uuid) from public;

create table love.daily_questions (
  day date primary key,
  prompt text not null,
  created_by uuid references love.users,
  created_at timestamptz not null default now()
);
create table love.daily_answers (
  day date not null references love.daily_questions on delete cascade,
  user_id uuid not null references love.users,
  answer text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(day,user_id)
);

alter table love.letters enable row level security;
alter table love.letter_bodies enable row level security;
alter table love.daily_questions enable row level security;
alter table love.daily_answers enable row level security;
revoke all on love.letters,love.letter_bodies,love.daily_questions,love.daily_answers from public;
