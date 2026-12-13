import { randomUUID } from "node:crypto";
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import { z } from "zod";
import { AppError } from "./auth";
import { db, isLocal, transaction } from "./db";
import type { Admin } from "./model";
import { copyObject, createUpload, objectSize, openObject, removeObjects, writeObject } from "./storage";

const limits = { image: 20, audio: 50, video: 200 };
const formats: Record<string, string[]> = {
  image: ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"],
  audio: ["audio/mpeg", "audio/wav", "audio/ogg", "audio/mp4", "audio/webm", "audio/flac", "audio/aac"],
  video: ["video/mp4", "video/webm", "video/quicktime", "video/ogg"]
};
const requestSchema = z.object({
  memoryId: z.uuid(), name: z.string().trim().min(1).max(150), mime: z.string().max(50),
  bytes: z.number().int().positive(), role: z.enum(["attachment", "picture", "cover", "sound", "clip"]),
  allowDownload: z.boolean().default(false)
});

type Pending = {
  id: string; memory_id: string; user_id: string; role: string; name: string; mime: string;
  bytes: number; allow_download: boolean;
};

export async function prepareUpload(admin: Admin, input: unknown) {
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) throw new AppError("上传参数无效。");
  const { memoryId, name, mime, bytes, role, allowDownload } = parsed.data;
  const family = mime.split("/")[0] as keyof typeof limits;
  if (!formats[family]?.includes(mime)) throw new AppError("此媒体格式不受支持。", 415);
  if (bytes > limits[family] * 1024 * 1024) throw new AppError("文件大小超出限制。", 413);
  const [target] = await db.query<{ kind: string }>("select kind from love.memories where id = $1 and deleted_at is null", [memoryId]);
  if (!target) throw new AppError("内容不存在。", 404);
  if ((role === "picture" || role === "cover") && family !== "image" || role === "sound" && family !== "audio" || role === "clip" && family !== "video") {
    throw new AppError("文件类型与所选用途不匹配。", 415);
  }
  const id = randomUUID();
  const upload = await createUpload("staging/" + id, id);
  await db.query("insert into love.pending_uploads(id,memory_id,user_id,role,name,mime,bytes,allow_download) values($1,$2,$3,$4,$5,$6,$7,$8)", [
    id, memoryId, admin.id, role, name, mime, bytes, allowDownload
  ]);
  const endpoint = process.env.SUPABASE_STORAGE_ENDPOINT || (process.env.SUPABASE_URL ?? "").replace(".supabase.co", ".storage.supabase.co");
  return { id, url: upload.url, token: upload.token, local: isLocal,
    resumable: !isLocal && bytes > 6 * 1024 * 1024 ? endpoint + "/storage/v1/upload/resumable" : null };
}

export async function getPending(admin: Admin, id: string) {
  return (await db.query<Pending>(
    "select * from love.pending_uploads where id = $1 and user_id = $2 and status = 'pending' and expires_at > now()", [id, admin.id]
  ))[0];
}

export async function finalizeUpload(admin: Admin, id: string) {
  const [upload] = await db.query<Pending>(
    "update love.pending_uploads set status = 'processing' where id = $1 and user_id = $2 and status = 'pending' and expires_at > now() returning *",
    [id, admin.id]
  );
  if (!upload) {
    if ((await db.query("select 1 from love.media_assets where id = $1 and created_by = $2", [id, admin.id])).length) return { id };
    throw new AppError("上传已完成、正在处理或已过期。", 409);
  }
  const stage = "staging/" + id;
  const permanent = "objects/" + id;
  const preview = permanent + "-preview";
  let copied = false;
  try {
    if (await objectSize(stage) !== Number(upload.bytes)) {
      throw new AppError("上传尚未完成或文件大小不符。", 409);
    }
    await copyObject(stage, permanent);
    copied = true;
    const sample = await openObject(permanent, "bytes=0-" + Math.min(Number(upload.bytes) - 1, 32767));
    if (sample.status !== 206) {
      await sample.body?.cancel();
      throw new AppError("无法验证媒体文件。", 502);
    }
    const type = await fileTypeFromBuffer(Buffer.from(await sample.arrayBuffer())).catch(() => undefined);
    const compatible: Record<string, string[]> = {
      "audio/webm": ["video/webm"], "audio/ogg": ["application/ogg", "audio/opus"], "audio/mp4": ["video/mp4"],
      "video/mp4": ["application/mp4"], "audio/wav": ["audio/vnd.wave"], "image/avif": ["image/avif"]
    };
    if (!type || (upload.mime !== type.mime && !compatible[upload.mime]?.includes(type.mime))) {
      throw new AppError("文件内容与所选媒体格式不匹配。", 415);
    }
    const image = upload.mime.startsWith("image/");
    if (image) {
      const original = await openObject(permanent);
      if (!original.ok) throw new AppError("无法读取上传照片。", 502);
      const bytes = Buffer.from(await original.arrayBuffer());
      const rendered = await sharp(bytes, { limitInputPixels: 55_000_000 }).rotate().resize({
        width: 1600, height: 1600, fit: "inside", withoutEnlargement: true
      }).webp({ quality: 84 }).toBuffer().catch(() => null);
      if (!rendered) throw new AppError("照片无法解码或尺寸过大。", 415);
      await writeObject(preview, rendered, "image/webp");
    }
    await transaction(async (connection) => {
      const target = await connection.query("select id from love.memories where id = $1 and deleted_at is null for update", [upload.memory_id]);
      if (!target.length) throw new AppError("内容已被移除。", 409);
      await connection.query(
        "insert into love.media_assets(id,memory_id,role,name,mime,bytes,object_key,preview_key,allow_download,created_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [id, upload.memory_id, upload.role, upload.name, upload.mime, upload.bytes, permanent, image ? preview : null, upload.allow_download, admin.id]
      );
      await connection.query("delete from love.pending_uploads where id = $1", [id]);
      await connection.query("insert into love.activity_logs(user_id,action,target) values($1,'media.upload',$2)", [admin.id, id]);
    });
    await removeObjects([stage]).catch(() => undefined);
    return { id };
  } catch (error) {
    if (copied) await removeObjects([permanent, preview]).catch(() => undefined);
    const invalid = error instanceof AppError && error.status === 415;
    await db.query("update love.pending_uploads set status = $2 where id = $1", [id, invalid ? "rejected" : "pending"]);
    if (invalid) await removeObjects([stage]).catch(() => undefined);
    throw error;
  }
}
