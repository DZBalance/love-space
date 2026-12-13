import { createReadStream, createWriteStream } from "node:fs";
import { copyFile, mkdir, rm, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { dataDir, isLocal } from "./db";
import { AppError } from "./errors";
import { supabaseServer } from "./supabase";

export const bucketName = "love-space-private";
let client: ReturnType<typeof supabaseServer> | undefined;

function bucket() {
  client ??= supabaseServer(true);
  return client.storage.from(bucketName);
}

function pathFor(key: string) {
  if (!/^(staging|objects)\/[a-f0-9-]+(?:-preview)?$/i.test(key)) throw new Error("Invalid storage key");
  return resolve(dataDir, "media", key);
}

export async function createUpload(key: string, id: string) {
  if (isLocal) return { url: "/api/uploads/" + id, token: null };
  const { data, error } = await bucket().createSignedUploadUrl(key, { upsert: false });
  if (error || !data) throw new AppError("无法创建上传链接，请检查存储配置。", 502);
  return { url: data.signedUrl, token: data.token };
}

export async function writeLocalUpload(key: string, body: ReadableStream<Uint8Array>, size: number) {
  const target = pathFor(key);
  await mkdir(dirname(target), { recursive: true });
  let received = 0;
  let created = false;
  const output = createWriteStream(target, { flags: "wx" });
  output.on("open", () => { created = true; });
  const guard = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      received += chunk.length;
      if (received > size) return done(new AppError("文件超过申报大小。", 413));
      done(null, chunk);
    },
    flush(done) { done(received === size ? undefined : new AppError("上传不完整。")); }
  });
  try {
    await pipeline(Readable.fromWeb(body as Parameters<typeof Readable.fromWeb>[0]), guard, output);
  } catch (error) {
    if (created) await rm(target, { force: true });
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new AppError("该文件已经上传。", 409);
    throw error;
  }
}

export async function copyObject(from: string, to: string) {
  if (isLocal) {
    const target = pathFor(to);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(pathFor(from), target);
    return;
  }
  const { error } = await bucket().copy(from, to);
  if (error) throw new AppError("上传文件仍未到达存储，请重试。", 409);
}

export async function writeObject(key: string, buffer: Buffer, mime: string) {
  if (isLocal) {
    const target = pathFor(key);
    await mkdir(dirname(target), { recursive: true });
    await pipeline(Readable.from(buffer), createWriteStream(target, { flags: "wx" }));
    return;
  }
  const { error } = await bucket().upload(key, buffer, { contentType: mime, upsert: false });
  if (error) throw new AppError("写入媒体失败。", 502);
}

export async function removeObjects(keys: string[]) {
  if (!keys.length) return;
  if (isLocal) {
    await Promise.all(keys.map((key) => rm(pathFor(key), { force: true })));
    return;
  }
  const { error } = await bucket().remove(keys);
  if (error) throw new Error("Unable to remove storage objects");
}

export async function objectSize(key: string) {
  if (isLocal) return (await stat(pathFor(key)).catch(() => null))?.size ?? null;
  const { data, error } = await bucket().info(key);
  return error || !data ? null : Number(data.size);
}

export async function openObject(key: string, range?: string | null, head = false): Promise<Response> {
  if (!isLocal) {
    const { data, error } = await bucket().createSignedUrl(key, 45);
    if (error || !data) return new Response(null, { status: 404 });
    return fetch(data.signedUrl, { method: head ? "HEAD" : "GET", headers: range ? { Range: range } : undefined, cache: "no-store" });
  }
  const file = pathFor(key);
  const info = await stat(file).catch(() => null);
  if (!info) return new Response(null, { status: 404 });
  const size = info.size;
  const headers: Record<string, string> = { "Accept-Ranges": "bytes" };
  let start = 0;
  let end = size - 1;
  if (range) {
    const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!parts || (!parts[1] && !parts[2])) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
    if (parts[1]) {
      start = Number(parts[1]);
      if (parts[2]) end = Math.min(end, Number(parts[2]));
    } else {
      start = Math.max(0, size - Number(parts[2]));
    }
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
    headers["Content-Range"] = "bytes " + start + "-" + end + "/" + size;
  }
  headers["Content-Length"] = String(end - start + 1);
  const body = head ? null : Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream<Uint8Array>;
  return new Response(body, { status: range ? 206 : 200, headers });
}
