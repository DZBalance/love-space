import { cookies, headers } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db, isLocal, transaction } from "./db";
import { digest, token, verifyPassword } from "./crypto";
import { AppError } from "./errors";
import type { Admin, Viewer } from "./model";
import { verifyHostedAccount } from "./supabase";

const secure = !isLocal;
const sessionCookie = secure ? "__Host-love_session" : "love_session";
const visitorCookie = secure ? "__Host-love_visitor" : "love_visitor";
const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure, path: "/" };
const thirtyDays = 60 * 60 * 24 * 30;

export { AppError } from "./errors";

export const viewer = cache(async (): Promise<Viewer> => {
  const jar = await cookies();
  const session = jar.get(sessionCookie)?.value;
  const visitor = jar.get(visitorCookie)?.value;
  const admin = session && session.length === 43 ? (await db.query<Admin & { touch: boolean }>(
    "select u.id, u.slot, u.nickname, u.email, u.avatar_id, s.id as session_id, s.last_seen_at<now()-interval '5 minutes' as touch from love.device_sessions s join love.users u on u.id = s.user_id where s.token_hash = $1 and s.revoked_at is null and s.expires_at > now()",
    [digest(session)]
  ))[0] : null;
  if (admin?.touch) await db.query("update love.device_sessions set last_seen_at=now() where id=$1 and revoked_at is null and last_seen_at<now()-interval '5 minutes'", [admin.session_id]);
  return { admin: admin ?? null, visitorHash: visitor?.length === 43 ? digest(visitor) : null };
});

export async function requireAdmin() {
  const { admin } = await viewer();
  if (!admin) redirect("/login");
  return admin;
}

export async function visitorIdentity() {
  const jar = await cookies();
  const existing = jar.get(visitorCookie)?.value;
  if (existing?.length === 43) return digest(existing);
  const fresh = token();
  jar.set(visitorCookie, fresh, { ...cookieOptions, maxAge: 60 * 60 * 24 * 365 });
  return digest(fresh);
}

export async function networkKey() {
  const requestHeaders = await headers();
  const address = requestHeaders.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    || requestHeaders.get("x-real-ip")?.trim() || "local";
  return digest(address);
}

export async function rateLimit(scope: string, key: string, maximum: number, seconds: number) {
  const [row] = await db.query<{ hits: number }>(
    "insert into love.rate_limits(scope,key,hits,expires_at) values($1,$2,1,now() + make_interval(secs => $3)) on conflict(scope,key) do update set hits = case when love.rate_limits.expires_at <= now() then 1 else love.rate_limits.hits + 1 end, expires_at = case when love.rate_limits.expires_at <= now() then excluded.expires_at else love.rate_limits.expires_at end returning hits",
    [scope, key, seconds]
  );
  if (row.hits > maximum) throw new AppError("操作过于频繁，请稍后再试。", 429);
  if (Math.random() < 0.02) await db.query("delete from love.rate_limits where expires_at < now() - interval '1 day'");
}

export async function signIn(email: string, password: string) {
  const address = await networkKey();
  await rateLimit("login-network", address, 30, 900);
  await rateLimit("login-account", digest(email + ":" + address), 8, 900);
  const [user] = await db.query<{ id: string; password_hash: string | null; auth_user_id: string | null; credentials_version: string }>(
    "select id,password_hash,auth_user_id,credentials_version from love.users where email = $1", [email]
  );
  const valid = isLocal
    ? await verifyPassword(password, user?.password_hash ?? undefined)
    : user?.auth_user_id ? await verifyHostedAccount(email, password, user.auth_user_id) : false;
  if (!valid) throw new AppError("邮箱或密码不正确。", 401);
  const value = token();
  const device = (await headers()).get("user-agent")?.slice(0, 250) || "未知设备";
  await transaction(async (tx) => {
    const [current] = await tx.query<{ credentials_version: string }>("select credentials_version from love.users where id = $1 for update", [user.id]);
    if (!current || current.credentials_version !== user.credentials_version) throw new AppError("账号信息已变更，请重新登录。", 401);
    await tx.query("insert into love.device_sessions(user_id,token_hash,device,expires_at) values($1,$2,$3,now() + interval '30 days')", [user.id, digest(value), device]);
  });
  (await cookies()).set(sessionCookie, value, { ...cookieOptions, maxAge: thirtyDays });
}

export async function signOut() {
  const { admin } = await viewer();
  if (admin) await db.query("update love.device_sessions set revoked_at = now() where id = $1", [admin.session_id]);
  (await cookies()).set(sessionCookie, "", { ...cookieOptions, maxAge: 0 });
}

export function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const accepted = [
    process.env.SITE_ORIGIN,
    process.env.VERCEL_URL && "https://" + process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL && "https://" + process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL && "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL,
    isLocal && new URL(request.url).origin,
    isLocal && "http://" + request.headers.get("host"),
    isLocal && "https://" + request.headers.get("host")
  ];
  if (request.headers.get("sec-fetch-site") === "cross-site" || !origin || !accepted.includes(origin)) {
    throw new AppError("请求来源无效。", 403);
  }
}

export function apiError(error: unknown) {
  if (error instanceof AppError) return Response.json({ error: error.message }, { status: error.status });
  console.error(error instanceof Error ? error.name : "Request error");
  return Response.json({ error: "操作失败，请稍后再试。" }, { status: 500 });
}
