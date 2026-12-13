import { PGlite } from "@electric-sql/pglite";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import pg from "pg";

export type Database = {
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
};

const runtime = globalThis as typeof globalThis & {
  loveLocal?: Promise<PGlite>;
  lovePool?: pg.Pool;
};

export const dataDir = resolve(/* turbopackIgnore: true */ process.env.LOVE_SPACE_DATA_DIR || ".love-space");
export const isLocal = process.env.LOVE_SPACE_LOCAL === "1" ||
  (process.env.NODE_ENV !== "production" && !process.env.DATABASE_URL);

pg.types.setTypeParser(1082, (value) => value);

function pool() {
  if (!process.env.DATABASE_URL) throw new Error("请设置 DATABASE_URL 后运行数据库迁移。");
  return runtime.lovePool ??= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 4,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 8_000,
    statement_timeout: 30_000
  });
}

async function localConnection() {
  return runtime.loveLocal ??= (async () => {
    await mkdir(dataDir, { recursive: true });
    const database = await PGlite.create(resolve(dataDir, "postgres"), { parsers: { 1082: (value) => value } });
    await database.waitReady;
    return database;
  })();
}

export const db: Database = {
  async query<T>(sql: string, params: unknown[] = []) {
    if (isLocal) return (await (await localConnection()).query<T>(sql, params)).rows;
    return (await pool().query(sql, params)).rows as T[];
  },
  async exec(sql) {
    if (isLocal) await (await localConnection()).exec(sql);
    else await pool().query(sql);
  }
};

export async function transaction<T>(callback: (connection: Database) => Promise<T>): Promise<T> {
  if (isLocal) {
    return (await localConnection()).transaction((tx) => callback({
      query: async <R>(sql: string, params: unknown[] = []) => (await tx.query<R>(sql, params)).rows,
      exec: async (sql) => { await tx.exec(sql); }
    }));
  }
  const client = await pool().connect();
  try {
    await client.query("begin");
    const result = await callback({
      query: async <R>(sql: string, params: unknown[] = []) => (await client.query(sql, params)).rows as R[],
      exec: async (sql) => { await client.query(sql); }
    });
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function migrate() {
  const directory = resolve("supabase", "migrations");
  const files = (await readdir(directory)).filter((name) => /^\d+_[\w]+\.sql$/.test(name)).sort();
  await transaction(async (connection) => {
    await connection.exec("select pg_advisory_xact_lock(12031526)");
    await connection.exec("create schema if not exists love");
    await connection.exec("create table if not exists love.schema_migrations (name text primary key, applied_at timestamptz not null default now())");
    await connection.exec("alter table love.schema_migrations enable row level security");
    for (const file of files) {
      const sql = await readFile(resolve(directory, file), "utf8");
      if (isLocal && sql.startsWith("-- love:hosted")) continue;
      const applied = await connection.query("select 1 from love.schema_migrations where name = $1", [file]);
      if (applied.length) continue;
      await connection.exec(sql);
      await connection.query("insert into love.schema_migrations(name) values ($1)", [file]);
      console.log("Applied " + file);
    }
  });
}

export async function closeDatabase() {
  if (runtime.loveLocal) await (await runtime.loveLocal).close();
  if (runtime.lovePool) await runtime.lovePool.end();
}
