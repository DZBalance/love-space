import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const options = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function derive(secret: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(secret, salt, 64, options, (error, key) => error ? reject(error) : resolve(key));
  });
}

export function token() {
  return randomBytes(32).toString("base64url");
}

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function hashPassword(secret: string) {
  const salt = randomBytes(24).toString("hex");
  return salt + ":" + (await derive(secret, salt)).toString("hex");
}

export async function verifyPassword(secret: string, encoded?: string) {
  const [salt, hash] = encoded?.split(":") ?? ["ce90741e4274c7314fb3b0ac39cefe08254a0659645e9515", "0".repeat(128)];
  const saved = Buffer.from(hash, "hex");
  const calculated = await derive(secret, salt);
  return Boolean(encoded) && saved.length === calculated.length && timingSafeEqual(saved, calculated);
}
