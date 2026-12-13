alter table love.memories drop constraint memory_kinds;
alter table love.memories add constraint memory_kinds
  check (kind in ('photo','album','diary','anniversary','video','audio','event','trip'));

create table love.trip_locations (
  trip_id uuid not null references love.memories on delete cascade,
  position int not null check (position between 0 and 24),
  name text not null,
  latitude numeric(5,1) check (latitude between -90 and 90),
  longitude numeric(5,1) check (longitude between -180 and 180),
  check ((latitude is null) = (longitude is null)),
  primary key (trip_id, position)
);
alter table love.trip_locations enable row level security;
revoke all on love.trip_locations from public;
