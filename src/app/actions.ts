"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { AppError, networkKey, rateLimit, requireAdmin, signIn, signOut, viewer, visitorIdentity } from "@/lib/auth";
import { recordAccess } from "@/lib/content";
import { digest, hashPassword, verifyPassword } from "@/lib/crypto";
import { db, isLocal, transaction } from "@/lib/db";
import { field, idField, isoDate, log, must, saveMemory, selectSiteAsset } from "@/lib/mutations";
import { supabaseServer, verifyHostedAccount } from "@/lib/supabase";

function backTo(form: FormData, fallback: string) {
  const value = field(form, "returnTo");
  return /^\/[a-z0-9/?=&_-]*$/i.test(value) && !value.startsWith("//") ? value : fallback;
}

async function perform(path: string, task: () => Promise<string | void>) {
  let destination = path;
  try {
    destination = await task() || path;
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    redirect(path + (path.includes("?") ? "&" : "?") + "error=" + encodeURIComponent(error.message));
  }
  redirect(destination);
}

export async function login(form: FormData) {
  await perform("/login", async () => {
    const email = must(z.email().max(254), field(form, "email").toLowerCase(), "请输入有效邮箱。");
    const password = must(z.string().min(1).max(128), String(form.get("password") ?? ""), "请输入密码。");
    await signIn(email, password);
    return "/admin";
  });
}

export async function logout() {
  await signOut();
  redirect("/");
}

export async function saveEntry(form: FormData) {
  const admin = await requireAdmin();
  await perform(backTo(form, "/admin"), async () => "/admin/edit/" + await saveMemory(admin, form) + "?saved=1");
}

export async function trashEntry(form: FormData) {
  const admin = await requireAdmin();
  await perform("/admin", async () => {
    const id = idField(form);
    await transaction(async (tx) => {
      await tx.query("update love.memories set deleted_at=now(),updated_at=now() where id=$1 and deleted_at is null", [id]);
      await tx.query("update love.share_access set revoked_at=now() where target_id=$1 and revoked_at is null", [id]);
      await log(admin, "memory.trash", id, tx);
    });
  });
}

export async function saveSettings(form: FormData) {
  const admin = await requireAdmin();
  await perform("/admin/settings", async () => {
    const parsed = must(z.object({
      title: z.string().min(1).max(55), declaration: z.string().min(1).max(100), intro: z.string().max(500),
      since: isoDate.nullable(), timezone: z.string().min(1).max(80)
    }), {
      title: field(form, "title"), declaration: field(form, "declaration"), intro: field(form, "intro"),
      since: field(form, "since") || null, timezone: field(form, "timezone")
    });
    try { new Intl.DateTimeFormat("en", { timeZone: parsed.timezone }); }
    catch { throw new AppError("请输入有效的 IANA 时区，例如 Asia/Shanghai。"); }
    const [hero, music] = await Promise.all([selectSiteAsset(field(form, "hero_id"), "image"), selectSiteAsset(field(form, "music_id"), "audio")]);
    await transaction(async (tx) => {
      await tx.query("update love.site_settings set title=$1,declaration=$2,intro=$3,since=$4,timezone=$5,hero_id=$6,music_id=$7,updated_by=$8,updated_at=now() where id=1",
        [parsed.title, parsed.declaration, parsed.intro, parsed.since, parsed.timezone, hero, music, admin.id]);
      await log(admin, "settings.edit", "site", tx);
    });
    return "/admin/settings?saved=1";
  });
}

export async function saveAccount(form: FormData) {
  const admin = await requireAdmin();
  await perform("/admin/settings", async () => {
    const nickname = must(z.string().min(1).max(40), field(form, "nickname"));
    const email = must(z.email().max(254), field(form, "email").toLowerCase());
    const avatar = await selectSiteAsset(field(form, "avatar_id"), "image");
    const currentPassword = String(form.get("current_password") ?? "");
    const newPassword = String(form.get("new_password") ?? "");
    if (email !== admin.email || newPassword) {
      await rateLimit("account", admin.id, 8, 900);
      if (newPassword) must(z.string().min(12).max(128), newPassword, "新密码需要 12–128 个字符。");
      const [user] = await db.query<{ password_hash: string | null; auth_user_id: string | null }>("select password_hash,auth_user_id from love.users where id=$1", [admin.id]);
      const valid = currentPassword.length <= 128 && (isLocal
        ? await verifyPassword(currentPassword, user.password_hash ?? undefined)
        : user.auth_user_id && await verifyHostedAccount(admin.email, currentPassword, user.auth_user_id));
      if (!valid) throw new AppError("请输入正确的当前密码。");
      if (!isLocal && user.auth_user_id) {
        const { error } = await supabaseServer(true).auth.admin.updateUserById(user.auth_user_id, {
          email, email_confirm: true, ...(newPassword ? { password: newPassword } : {})
        });
        if (error) throw new AppError("Supabase 无法更新登录凭证，请检查邮箱和密码。");
        await db.query("update love.users set nickname=$1,avatar_id=$2,updated_at=now() where id=$3", [nickname, avatar, admin.id]);
        await log(admin, "account.credentials", admin.id);
        await signOut();
        return "/login?updated=1";
      }
      const hash = newPassword ? await hashPassword(newPassword) : user.password_hash;
      await transaction(async (tx) => {
        await tx.exec("select pg_advisory_xact_lock(12031527)");
        const existing = await tx.query("select 1 from love.users where email=$1 and id<>$2", [email, admin.id]);
        if (existing.length) throw new AppError("该邮箱已由另一个账号使用。");
        const updated = await tx.query("update love.users set email=$1,nickname=$2,password_hash=$3,avatar_id=$4,credentials_version=gen_random_uuid(),updated_at=now() where id=$5 and password_hash=$6 returning id",
          [email, nickname, hash, avatar, admin.id, user.password_hash]);
        if (!updated.length) throw new AppError("密码已变更，请刷新页面后再试。");
        await tx.query("update love.device_sessions set revoked_at=now() where user_id=$1 and revoked_at is null and id<>$2", [admin.id, admin.session_id]);
        await log(admin, "account.credentials", admin.id, tx);
      });
    } else {
      await db.query("update love.users set nickname=$1,avatar_id=$2,updated_at=now() where id=$3", [nickname, avatar, admin.id]);
    }
    return "/admin/settings?saved=1";
  });
}

export async function createShare(form: FormData) {
  const admin = await requireAdmin();
  await perform("/admin/shares", async () => {
    const target = idField(form, "target_id");
    const label = must(z.string().min(1).max(80), field(form, "label"));
    const secret = must(z.string().min(10).max(128), String(form.get("password") ?? ""), "分享密码需要 10–128 个字符。");
    const days = must(z.coerce.number().int().min(1).max(365), field(form, "days"), "有效期须为 1–365 天。");
    const hash = await hashPassword(secret);
    await transaction(async (tx) => {
      const allowed = await tx.query("select 1 from love.memories m where m.id=$1 and m.deleted_at is null and m.visibility='password_protected' and not exists (select 1 from love.album_items i join love.memories a on a.id=i.album_id where i.item_id=m.id and (a.visibility<>'public' or a.deleted_at is not null)) for update", [target]);
      if (!allowed.length) throw new AppError("请选择密码保护的内容。位于受限相册里的照片请通过相册分享。");
      const [row] = await tx.query<{ id: string }>("insert into love.share_access(target_id,label,password_hash,expires_at,created_by) values($1,$2,$3,now()+make_interval(days => $4),$5) returning id", [target, label, hash, days, admin.id]);
      await log(admin, "share.create", row.id, tx);
    });
  });
}

export async function revokeShare(form: FormData) {
  const admin = await requireAdmin();
  await perform("/admin/shares", async () => {
    const id = idField(form);
    await transaction(async (tx) => {
      await tx.query("update love.share_access set revoked_at=now() where id=$1 and revoked_at is null", [id]);
      await tx.query("delete from love.share_grants where share_id=$1", [id]);
      await log(admin, "share.revoke", id, tx);
    });
  });
}

export async function unlockShare(form: FormData) {
  const id = idField(form);
  await perform("/share/" + id, async () => {
    const address = await networkKey();
    await rateLimit("share-network", address, 30, 900);
    await rateLimit("share-target", digest(id + ":" + address), 8, 900);
    const password = must(z.string().min(1).max(128), String(form.get("password") ?? ""));
    const [share] = await db.query<{ target_id: string; password_hash: string }>("select s.target_id,s.password_hash from love.share_access s join love.memories m on m.id=s.target_id where s.id=$1 and s.revoked_at is null and s.expires_at>now() and m.deleted_at is null and m.visibility='password_protected'", [id]);
    if (!await verifyPassword(password, share?.password_hash)) throw new AppError("密码不正确，或分享已失效。");
    const hash = await visitorIdentity();
    const granted = await db.query("insert into love.share_grants(share_id,visitor_hash,expires_at) select id,$2,least(expires_at,now()+interval '7 days') from love.share_access where id=$1 and revoked_at is null and expires_at>now() on conflict(share_id,visitor_hash) do update set expires_at=excluded.expires_at returning share_id", [id, hash]);
    if (!granted.length) throw new AppError("分享已失效。");
    await recordAccess({ admin: (await viewer()).admin, visitorHash: hash }, id, "share.unlock", share.target_id);
    return "/memory/" + share.target_id;
  });
}

export async function likePhoto(form: FormData) {
  const id = idField(form);
  await perform(backTo(form, "/memory/" + id), async () => {
    const hash = await visitorIdentity();
    await rateLimit("like-network", await networkKey(), 60, 3600);
    await db.query("insert into love.likes(memory_id,visitor_hash) select m.id,$2 from love.memories m where m.id=$1 and m.kind='photo' and m.visibility='public' and m.deleted_at is null and not exists(select 1 from love.album_items i join love.memories a on a.id=i.album_id where i.item_id=m.id and (a.visibility<>'public' or a.deleted_at is not null)) on conflict do nothing", [id, hash]);
  });
}

export async function submitGuest(form: FormData) {
  await perform("/guestbook", async () => {
    if (field(form, "website")) return "/guestbook?sent=1";
    const address = await networkKey();
    await rateLimit("guest-network", address, 10, 3600);
    await rateLimit("guest-visitor", await visitorIdentity(), 4, 3600);
    const name = must(z.string().min(1).max(40), field(form, "name"));
    const body = must(z.string().min(2).max(500), field(form, "body"));
    if ((body.match(/https?:\/\//gi) ?? []).length > 1) throw new AppError("留言最多可包含一个链接。");
    await db.query("insert into love.messages(kind,author_name,body,status) values('guest',$1,$2,'pending')", [name, body]);
    return "/guestbook?sent=1";
  });
}

export async function moderateGuest(form: FormData) {
  const admin = await requireAdmin();
  await perform("/admin/guests", async () => {
    const id = idField(form);
    const status = must(z.enum(["approved", "hidden", "delete"]), field(form, "status"));
    await transaction(async (tx) => {
      if (status === "delete") await tx.query("delete from love.messages where id=$1 and kind='guest'", [id]);
      else await tx.query("update love.messages set status=$2,updated_at=now() where id=$1 and kind='guest'", [id, status]);
      await log(admin, "guest." + status, id, tx);
    });
  });
}

export async function revokeDevice(form: FormData) {
  const admin = await requireAdmin();
  const id = idField(form);
  if (id === admin.session_id) {
    await signOut();
    redirect("/login");
  }
  await perform("/admin/devices", async () => {
    await transaction(async (tx) => {
      const changed = await tx.query("update love.device_sessions set revoked_at=now() where id=$1 and user_id=$2 and revoked_at is null returning id", [id, admin.id]);
      if (!changed.length) throw new AppError("找不到该设备会话。", 404);
      await log(admin, "device.revoke", id, tx);
    });
    return "/admin/devices?saved=1";
  });
}

export async function restoreEntry(form: FormData) {
  const admin = await requireAdmin();
  await perform("/admin/trash", async () => {
    const id = idField(form);
    await transaction(async (tx) => {
      const changed = await tx.query("update love.memories set deleted_at=null,updated_at=now() where id=$1 and deleted_at is not null returning id", [id]);
      if (!changed.length) throw new AppError("该内容已恢复或不存在。", 404);
      await log(admin, "memory.restore", id, tx);
    });
    return "/admin/trash?saved=1";
  });
}

export async function updateAssetDownload(form: FormData) {
  const admin = await requireAdmin();
  const memoryId = idField(form, "memory_id");
  await perform("/admin/edit/" + memoryId, async () => {
    const id = idField(form);
    await transaction(async (tx) => {
      const changed = await tx.query("update love.media_assets a set allow_download=$1 from love.memories m where a.id=$2 and a.memory_id=$3 and m.id=a.memory_id and m.deleted_at is null returning a.id",
        [form.get("allowed") === "yes", id, memoryId]);
      if (!changed.length) throw new AppError("文件不存在。", 404);
      await log(admin, "media.download_settings", id, tx);
    });
  });
}

export async function clearLikes(form: FormData) {
  const admin = await requireAdmin();
  await perform("/admin/guests", async () => {
    const id = idField(form);
    await transaction(async (tx) => {
      await tx.query("delete from love.likes where memory_id=$1", [id]);
      await log(admin, "likes.clear", id, tx);
    });
  });
}
