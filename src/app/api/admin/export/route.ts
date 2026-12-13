import { viewer } from "@/lib/auth";
import { backupData } from "@/lib/backup-data";
import { log } from "@/lib/mutations";

export async function GET() {
  const { admin } = await viewer();
  const headers = { "Cache-Control": "private, no-store" };
  if (!admin) return Response.json({ error: "请先登录。" }, { status: 401, headers });
  await log(admin, "data.export", "site");
  const data = await backupData();
  // The browser export omits link authentication data and internal ciphertext.
  const { share_access, letter_bodies, likes, media_assets, ...remaining } = data.tables;
  return Response.json({
    ...data,
    tables: {
      ...remaining,
      letters: remaining.letters.map(({ sender_id, recipient_id, title, opens_at, future, read_at, created_at }) =>
        ({ sender_id, recipient_id, title, opens_at, future, read_at, created_at })),
      letter_bodies_exported: letter_bodies.length,
      likes: Object.entries(likes.reduce<Record<string, number>>((counts, row) => {
        const key = String(row.memory_id);
        counts[key] = (counts[key] ?? 0) + 1;
        return counts;
      }, {})).map(([memory_id, total]) => ({ memory_id, total })),
      share_access: share_access.map(({ id, target_id, label, expires_at, revoked_at }) => ({ id, target_id, label, expires_at, revoked_at })),
      media_assets: media_assets.map(({ id, memory_id, name, mime, bytes, role, allow_download, created_at }) =>
        ({ id, memory_id, name, mime, bytes, role, allow_download, created_at }))
    }
  }, { headers: { ...headers, "Content-Disposition": 'attachment; filename="love-space-data.json"' } });
}
