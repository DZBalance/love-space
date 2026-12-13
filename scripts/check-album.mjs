import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

// Model only the Supabase tables touched by this migration. PostgreSQL executes the actual policies.
const db = await PGlite.create();
const sql = (await Promise.all(["202612130001_shared_album.sql", "202612130002_album_storage_list.sql"].map(
  file => readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8")
))).join("\n");
const people = Array.from({ length: 3 }, () => ({ user: randomUUID(), session: randomUUID() }));
const runAs = async (who) => {
  await db.exec("reset role");
  await db.query("select set_config('test.claims', $1, false)",
    [JSON.stringify(who ? { sub: who.user, session_id: who.session } : {})]);
  await db.exec(who ? "set role authenticated" : "set role anon");
};
const read = async () => (await db.query("select * from public.love_album_page()")).rows;
const add = () => db.query("insert into storage.objects (name, bucket_id, owner_id) values ($1, 'love-space-pair', auth.uid()::text)", [randomUUID() + ".jpg"]);
const objects = async () => (await db.query("select name from storage.objects")).rows.length;
try {
  await db.exec(`
    create role authenticated;
    create role anon;
    create schema auth;
    create schema storage;
    create table auth.users(id uuid primary key, email_confirmed_at timestamptz, banned_until timestamptz);
    create table auth.sessions(id uuid primary key, user_id uuid, not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$ select current_setting('test.claims')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(name text, bucket_id text, owner_id text, user_metadata jsonb, created_at timestamptz default now());
    alter table storage.objects enable row level security;
    alter table storage.buckets enable row level security;
    grant select on storage.buckets to authenticated, anon;
    grant usage on schema auth, storage to authenticated, anon;
    grant select, insert on storage.objects to authenticated, anon;
  `);
  await db.exec(sql);
  await db.exec(sql);
  for (const [i, person] of people.entries()) {
    await db.query("insert into auth.users values($1, now(), null)", [person.user]);
    await db.query("insert into auth.sessions values($1, $2, null)", [person.session, person.user]);
    if (i < 2) await db.query("insert into love.album_members values ($1,$2)", [i + 1, person.user]);
  }
  await assert.rejects(db.query("insert into love.album_members values (3, $1)", [people[2].user]), { code: "23514" });
  assert.equal((await db.query("select public from storage.buckets")).rows[0].public, false);
  await runAs(people[0]);
  assert.equal((await db.query("select id from storage.buckets")).rows.length, 1);
  await add();
  await runAs(people[1]);
  assert.equal((await read())[0].mine, false);
  await add();
  await runAs(people[0]);
  assert.equal(await objects(), 2);
  assert.equal((await read()).length, 2);
  await db.exec("reset role; create policy unrelated_access on storage.objects for all using (true) with check (true)");
  await db.query("delete from auth.sessions where id = $1", [people[0].session]);
  for (const denied of [null, people[2], people[0]]) {
    await runAs(denied);
    assert.equal((await db.query("select id from storage.buckets")).rows.length, 0);
    assert.equal(await objects(), 0);
    await assert.rejects(read(), { code: "42501" });
    await assert.rejects(add(), { code: "42501" });
  }
  console.log("Album SQL passed: two members, private bucket, anonymous, non-member and ended session.");
} finally {
  await db.close();
}
