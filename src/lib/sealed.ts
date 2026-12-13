import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { dataDir, isLocal } from "./db";

let activeKey: Promise<Buffer> | undefined;

async function loadKey() {
  const configured = process.env.LOVE_LETTER_KEY;
  if (configured) {
    if (!/^[0-9a-f]{64}$/i.test(configured)) throw new Error("LOVE_LETTER_KEY must contain 64 hex characters.");
    return Buffer.from(configured, "hex");
  }
  if (!isLocal) throw new Error("LOVE_LETTER_KEY is required in production.");
  await mkdir(dataDir, { recursive: true });
  const path = join(dataDir, "letter-key");
  try { await writeFile(path, randomBytes(32), { flag: "wx", mode: 0o600 }); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
  const key = await readFile(path);
  if (key.length !== 32) throw new Error("The local letter key is invalid.");
  return key;
}

export async function sealLetter(id: string, body: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", await (activeKey ??= loadKey()), iv);
  cipher.setAAD(Buffer.from(id));
  const encrypted = Buffer.concat([cipher.update(body, "utf8"), cipher.final()]);
  return "v1." + [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64url")).join(".");
}

export async function openLetter(id: string, envelope: string) {
  const [version, ...parts] = envelope.split(".");
  if (version !== "v1" || parts.length !== 3) throw new Error("Unsupported letter envelope.");
  const [iv, tag, encrypted] = parts.map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", await (activeKey ??= loadKey()), iv);
  decipher.setAAD(Buffer.from(id));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}
