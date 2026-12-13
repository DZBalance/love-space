import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = await mkdtemp(join(tmpdir(), "love-space-db-"));
process.env.LOVE_SPACE_LOCAL = "1";
process.env.LOVE_SPACE_DATA_DIR = directory;
const { closeDatabase, db, migrate, transaction } = await import("../src/lib/db");

try {
  await migrate();
  await migrate();
  const tables = await db.query<{ relname: string; relrowsecurity: boolean }>(
    "select c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='love' and c.relkind='r'"
  );
  assert(tables.length >= 15 && tables.every((table) => table.relrowsecurity));
  await transaction(async (tx) => {
    await tx.exec("create role love_policy_test; grant usage on schema love to love_policy_test; grant select on all tables in schema love to love_policy_test");
    await tx.exec("set local role love_policy_test");
    assert.deepEqual(await tx.query("select id from love.site_settings"), []);
    assert.deepEqual(await tx.query("select id from love.users"), []);
    await tx.exec("reset role; revoke select on all tables in schema love from love_policy_test; revoke usage on schema love from love_policy_test; drop role love_policy_test");
  });
  await db.exec("create role anon; create role authenticated; create schema storage; create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint); create table storage.objects(bucket_id text); alter table storage.objects enable row level security");
  await db.exec(await readFile("supabase/migrations/202611260002_private_storage.sql", "utf8"));
  await db.exec("create policy broad_policy on storage.objects for all to anon using(true) with check(true); grant usage on schema storage to anon; grant select on storage.objects to anon; insert into storage.objects values('love-space-private'),('other')");
  await transaction(async (tx) => {
    await tx.exec("set local role anon");
    assert.deepEqual(await tx.query("select bucket_id from storage.objects"), [{ bucket_id: "other" }]);
  });
  await db.exec("create schema auth; create table auth.users(id uuid primary key default gen_random_uuid(),email text, encrypted_password text, banned_until timestamptz)");
  await db.exec(await readFile("supabase/migrations/202611260004_hosted_auth.sql", "utf8"));
  await db.exec("insert into auth.users(email,encrypted_password) values('fixture@example.test','initial'); insert into love.users(slot,email,nickname,auth_user_id) select 1,email,'Test',id from auth.users");
  await db.exec("insert into love.device_sessions(user_id,token_hash,device,expires_at) select id,'test-only-hash','fixture',now()+interval '1 day' from love.users");
  await db.exec("update auth.users set email='new@example.test',encrypted_password='updated'");
  assert.deepEqual(await db.query("select email from love.users"), [{ email: "new@example.test" }]);
  assert.deepEqual(await db.query("select revoked_at is not null as revoked from love.device_sessions"), [{ revoked: true }]);
  console.log("Validated SQL migrations, application RLS, storage isolation, and the hosted Auth trigger against PostgreSQL.");
} finally {
  await closeDatabase();
  await rm(directory, { recursive: true, force: true });
}
