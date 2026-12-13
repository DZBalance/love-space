import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { z } from "zod";
import { backupData, tables, type BackupData, type BackupRow } from "../src/lib/backup-data";
import { transaction } from "../src/lib/db";
import { openLetter } from "../src/lib/sealed";
import { openObject, removeObjects, writeObject } from "../src/lib/storage";

const backupFormat = "love-space-backup-1";
const keyFormat = /^objects\/[a-f0-9-]{36}(?:-preview)?$/i;
const assetSchema = z.object({
  id: z.uuid(),
  object_key: z.string().regex(keyFormat),
  preview_key: z.string().regex(keyFormat).nullable(),
  bytes: z.coerce.number().int().positive().max(200 * 1024 * 1024),
  mime: z.string().regex(/^(image|audio|video)\/[a-z0-9.+-]+$/)
});
const manifestEntry = z.object({
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  bytes: z.number().int().positive()
});
const manifestSchema = z.object({
  format: z.literal(backupFormat),
  dataSha256: z.string().regex(/^[a-f0-9]{64}$/),
  media: z.record(z.string().regex(keyFormat), manifestEntry)
});
const rowSchema = z.record(z.string(), z.unknown());
const snapshotSchema = z.object({
  version: z.literal(1),
  created_at: z.string(),
  users: z.array(z.object({ id: z.uuid(), slot: z.union([z.literal(1), z.literal(2)]), nickname: z.string().min(1).max(40), avatar_id: z.uuid().nullable() })).length(2),
  settings: rowSchema,
  tables: z.object(Object.fromEntries(tables.map((name) => [name, z.array(rowSchema)])) as Record<(typeof tables)[number], z.ZodArray<typeof rowSchema>>)
});

type Manifest = z.infer<typeof manifestSchema>;

function filesFor(data: BackupData) {
  return data.tables.media_assets.flatMap((row) => {
    const asset = assetSchema.parse(row);
    if (asset.object_key !== "objects/" + asset.id || (asset.preview_key && asset.preview_key !== asset.object_key + "-preview")) {
      throw new Error("The backup contains an invalid media path.");
    }
    return [
      { key: asset.object_key, mime: asset.mime, size: asset.bytes },
      ...(asset.preview_key ? [{ key: asset.preview_key, mime: "image/webp", size: undefined }] : [])
    ];
  });
}

function sha256(buffer: string | Buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function fileHash(path: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

export async function exportBackup(directory: string) {
  const root = resolve(directory);
  const data = await backupData();
  if (data.users.length !== 2) throw new Error("Initialize both administrator accounts before exporting a complete backup.");
  const json = JSON.stringify(data);
  const manifest: Manifest = { format: backupFormat, dataSha256: sha256(json), media: {} };
  await mkdir(root, { mode: 0o700 });
  for (const { key, size } of filesFor(data)) {
    const destination = join(root, "media", key);
    await mkdir(dirname(destination), { recursive: true });
    const source = await openObject(key);
    if (!source.ok || !source.body) throw new Error("A recorded media object could not be read: " + key);
    let bytes = 0;
    const hash = createHash("sha256");
    const track = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        bytes += chunk.length;
        hash.update(chunk);
        done(null, chunk);
      }
    });
    await pipeline(Readable.fromWeb(source.body as Parameters<typeof Readable.fromWeb>[0]), track,
      createWriteStream(destination, { flags: "wx", mode: 0o600 }));
    if (!bytes || (size && bytes !== size)) throw new Error("A media object's size does not match its record: " + key);
    manifest.media[key] = { bytes, sha256: hash.digest("hex") };
  }
  await writeFile(join(root, "data.json"), json, { flag: "wx", mode: 0o600 });
  await writeFile(join(root, "manifest.json"), JSON.stringify(manifest, null, 2), { flag: "wx", mode: 0o600 });
  console.log("Backup written to " + root);
}

const userColumns: Partial<Record<(typeof tables)[number], string[]>> = {
  memories: ["created_by"], media_assets: ["created_by"], letters: ["sender_id", "recipient_id"], daily_questions: ["created_by"],
  daily_answers: ["user_id"], messages: ["author_id"], share_access: ["created_by"], activity_logs: ["user_id"], access_logs: ["user_id"]
};

export async function restoreBackup(directory: string) {
  const root = resolve(directory);
  const json = await readFile(join(root, "data.json"));
  const manifest = manifestSchema.parse(JSON.parse(await readFile(join(root, "manifest.json"), "utf8")));
  if (sha256(json) !== manifest.dataSha256) throw new Error("The database backup checksum does not match.");
  const data = snapshotSchema.parse(JSON.parse(json.toString("utf8")));
  const assets = filesFor(data);
  if (new Set(data.users.map((user) => user.slot)).size !== 2) throw new Error("The backup must contain both administrator slots.");
  if (assets.length !== Object.keys(manifest.media).length || new Set(assets.map((asset) => asset.key)).size !== assets.length) {
    throw new Error("The backup media manifest does not match the database.");
  }
  for (const item of assets) {
    const path = join(root, "media", item.key);
    const expected = manifest.media[item.key];
    const local = await stat(path);
    if (!expected || !local.isFile() || local.size !== expected.bytes || (item.size && item.size !== local.size) ||
      local.size > 200 * 1024 * 1024 || await fileHash(path) !== expected.sha256) {
      throw new Error("The media checksum or size does not match: " + item.key);
    }
  }
  // Verify the independently supplied encryption key before changing the destination.
  for (const row of data.tables.letter_bodies) {
    const id = z.uuid().parse(row.letter_id);
    await openLetter(id, z.string().parse(row.body));
  }

  const written: string[] = [];
  try {
    await transaction(async (tx) => {
      await tx.exec("select pg_advisory_xact_lock(12031528)");
      await tx.exec("lock table " + [...tables, "device_sessions", "pending_uploads", "share_grants", "site_settings", "users"]
        .map((name) => "love." + name).join(",") + " in share row exclusive mode");
      for (const name of [...tables, "pending_uploads", "share_grants"]) {
        if ((await tx.query("select 1 from love." + name + " limit 1")).length) {
          throw new Error("Restore requires an empty destination. Existing records were found in " + name + ".");
        }
      }
      const accounts = await tx.query<{ id: string; slot: number }>("select id,slot from love.users");
      if (accounts.length !== 2) throw new Error("Initialize both destination administrator accounts before restoring.");
      const users = new Map(data.users.map((user) => [user.id, accounts.find((account) => account.slot === user.slot)!.id]));
      function remap(value: unknown) {
        if (value == null) return null;
        const target = typeof value === "string" ? users.get(value) : undefined;
        if (!target) throw new Error("A backup record references an unknown administrator.");
        return target;
      }
      function remapRow(row: BackupRow, columns: string[]) {
        return { ...row, ...Object.fromEntries(columns.map((key) => [key, remap(row[key])])) };
      }
      for (const name of tables) {
        const values = data.tables[name].map((row) => remapRow(row, userColumns[name] ?? []));
        for (let index = 0; index < values.length; index += 250) {
          await tx.query("insert into love." + name + (name === "activity_logs" || name === "access_logs" ? " overriding system value" : "") +
            " select * from jsonb_populate_recordset(null::love." + name + ", $1::jsonb)", [JSON.stringify(values.slice(index, index + 250))]);
        }
      }
      for (const log of ["activity_logs", "access_logs"]) {
        await tx.query("select setval(pg_get_serial_sequence($1,'id'), greatest(coalesce(max(id),0)+1, 1), false) from love." + log, ["love." + log]);
      }
      await tx.query("update love.device_sessions set revoked_at=now() where revoked_at is null");
      for (const user of data.users) {
        await tx.query("update love.users set nickname=$1,avatar_id=$2,updated_at=now() where id=$3",
          [user.nickname, user.avatar_id, remap(user.id)]);
      }
      await tx.query("delete from love.site_settings where id=1");
      await tx.query("insert into love.site_settings select * from jsonb_populate_record(null::love.site_settings,$1::jsonb)",
        [JSON.stringify({ ...remapRow(data.settings, ["updated_by"]), id: 1 })]);
      for (const item of assets) {
        const buffer = await readFile(join(root, "media", item.key));
        if (sha256(buffer) !== manifest.media[item.key].sha256) throw new Error("Media changed during restore: " + item.key);
        await writeObject(item.key, buffer, item.mime);
        written.push(item.key);
      }
    });
  } catch (error) {
    for (let index = 0; index < written.length; index += 100) {
      await removeObjects(written.slice(index, index + 100)).catch(() => console.error("Unable to clean up part of the failed media restore."));
    }
    throw error;
  }
  console.log("Backup restored from " + root);
}
