import { z } from "zod";
import { db, transaction, type Database } from "./db";
import { AppError } from "./auth";
import { dateInZone, kinds, uuidPattern, type Admin } from "./model";

export const isoDate = z.iso.date();
export const visibility = z.enum(["public", "private", "password_protected"]);

export function must<T>(schema: z.ZodType<T>, input: unknown, message = "请检查表单中的必填字段和格式。") {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new AppError(message);
  return parsed.data;
}

export function field(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

export function idField(form: FormData, name = "id") {
  return must(z.uuid(), field(form, name), "内容不存在。");
}

export async function log(admin: Admin, action: string, target: string, connection: Database = db) {
  await connection.query("insert into love.activity_logs(user_id,action,target) values($1,$2,$3)", [admin.id, action, target]);
}

const inputSchema = z.object({
  id: z.uuid().nullable(), kind: z.enum(kinds), title: z.string().min(1).max(120), body: z.string().max(20000),
  visibility, happened: isoDate, ends: isoDate.nullable(), category: z.string().max(60),
  tags: z.array(z.string().max(35)).max(20), location: z.string().max(150),
  locations: z.array(z.string().max(180)).max(25), surprise: z.string().max(4000),
  annual: z.boolean(), featured: z.boolean(), position: z.number().int().min(-100000).max(100000), album: z.uuid().nullable()
});

export async function saveMemory(admin: Admin, form: FormData) {
  const data = must(inputSchema, {
    id: field(form, "id") || null, kind: field(form, "kind"), title: field(form, "title"), body: field(form, "body"),
    visibility: field(form, "visibility"), happened: field(form, "happened_on"), ends: field(form, "ends_on") || null,
    category: field(form, "category"), tags: [...new Set(field(form, "tags").split(/[,，]+/).map((text) => text.trim()).filter(Boolean))],
    location: field(form, "location"), locations: field(form, "locations").split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
    surprise: field(form, "surprise"),
    annual: form.has("annual"), featured: form.has("featured"), position: Number(field(form, "position")), album: field(form, "album_id") || null
  });
  if (data.ends && data.ends < data.happened) throw new AppError("结束日期不能早于开始日期。");
  if (data.album && data.kind !== "photo") throw new AppError("当前仅照片可加入相册。");
  const stops = data.kind === "trip" ? data.locations.map((line) => {
    const [rawName, rawLat, rawLng, ...extra] = line.split("|").map((value) => value.trim());
    const name = must(z.string().min(1).max(150), rawName, "旅行地点名称无效。");
    if (rawLat === undefined) return { name, latitude: null, longitude: null };
    const approximate = /^-?\d{1,3}(?:\.\d)?$/;
    if (!approximate.test(rawLat) || !rawLng || !approximate.test(rawLng) || extra.length ||
      Math.abs(Number(rawLat)) > 90 || Math.abs(Number(rawLng)) > 180 || !form.has("map_consent")) {
      throw new AppError("地图坐标须为最多一位小数的概略坐标，并确认可随旅行可见范围展示。");
    }
    return { name, latitude: Number(rawLat), longitude: Number(rawLng) };
  }) : [];
  return transaction(async (tx) => {
    if (data.album && !(await tx.query("select id from love.memories where id = $1 and kind = 'album' and deleted_at is null for update", [data.album])).length) {
      throw new AppError("指定相册不存在。");
    }
    const values = [data.title, data.body, data.visibility, data.happened, data.ends, data.category, data.tags,
      data.location, JSON.stringify({ annual: data.annual, surprise: data.surprise }), data.featured, data.position, data.kind];
    const sql = data.id
      ? "update love.memories set title=$1,body=$2,visibility=$3,happened_on=$4,ends_on=$5,category=$6,tags=$7,location=$8,metadata=$9,featured=$10,position=$11,updated_at=now() where kind=$12 and id=$13 and deleted_at is null returning id"
      : "insert into love.memories(title,body,visibility,happened_on,ends_on,category,tags,location,metadata,featured,position,kind,created_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id";
    const [row] = await tx.query<{ id: string }>(sql, [...values, data.id ?? admin.id]);
    if (!row) throw new AppError("内容不存在。", 404);
    if (data.album) {
      await tx.query("insert into love.album_items(album_id,item_id) values($1,$2) on conflict(item_id) do update set album_id=excluded.album_id", [data.album, row.id]);
    } else {
      await tx.query("delete from love.album_items where item_id=$1", [row.id]);
    }
    if (data.visibility !== "password_protected") await tx.query("update love.share_access set revoked_at = now() where target_id=$1 and revoked_at is null", [row.id]);
    if (data.kind === "trip") {
      await tx.query("delete from love.trip_locations where trip_id=$1", [row.id]);
      for (const [index, stop] of stops.entries()) {
        await tx.query("insert into love.trip_locations(trip_id,position,name,latitude,longitude) values($1,$2,$3,$4,$5)", [
          row.id, index, stop.name, stop.latitude, stop.longitude
        ]);
      }
    }
    await log(admin, data.id ? "memory.edit" : "memory.create", row.id, tx);
    return row.id;
  });
}

export async function selectSiteAsset(value: string, family: "audio" | "image") {
  if (!value) return null;
  if (!uuidPattern.test(value) || !(await db.query(
    "select 1 from love.media_assets a join love.memories m on m.id=a.memory_id where a.id=$1 and a.mime like $2 and m.visibility='public' and m.deleted_at is null and not exists(select 1 from love.album_items i where i.item_id=m.id)",
    [value, family + "/%"]
  )).length) throw new AppError("请从公开媒体中选择合适的文件。");
  return value;
}

export async function siteDate() {
  const [row] = await db.query<{ timezone: string }>("select timezone from love.site_settings where id=1");
  return dateInZone(row.timezone);
}
