import Link from "next/link";
import { Empty, PageIntro } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";
import { settings } from "@/lib/content";
import { db } from "@/lib/db";

const labels: Record<string, string> = {
  "memory.read": "读取受限回忆", "media.read": "读取受限媒体", "media.download": "下载受限媒体",
  "share.unlock": "解锁好友分享", "letter.read": "阅读情书"
};

export default async function Logs({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireAdmin();
  const [query, site] = await Promise.all([searchParams, settings()]);
  const page = Math.max(1, Math.min(10000, parseInt(query.page ?? "", 10) || 1));
  const rows = await db.query<{ id: string; action: string; target: string; actor: string | null; created_at: Date }>(
    "select l.id::text,l.action,l.target,coalesce(u.nickname,s.label) as actor,l.created_at from love.access_logs l left join love.users u on u.id=l.user_id left join love.share_access s on s.id=l.share_id order by l.created_at desc,l.id desc limit 51 offset $1",
    [(page - 1) * 50]
  );
  const date = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "medium", timeZone: site.timezone });
  return <><PageIntro label="PRIVATE ACCESS" title="私密访问记录" />
    {rows.length ? <div className="panel record-list">{rows.slice(0, 50).map((row) => <article className="record" key={row.id}><div>
      <strong>{labels[row.action] ?? row.action}</strong><small>{row.actor || "好友分享访客"} · {date.format(new Date(row.created_at))}</small><small>{row.target}</small>
    </div></article>)}</div> : <Empty>暂时没有私密访问记录。</Empty>}
    {(page > 1 || rows.length > 50) && <nav className="pagination" aria-label="分页">{page > 1 && <Link href={"?page=" + (page - 1)}>上一页</Link>}{rows.length > 50 && <Link href={"?page=" + (page + 1)}>下一页</Link>}</nav>}
  </>;
}
