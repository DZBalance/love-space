import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { restoreEntry } from "@/app/actions";
import { Empty, Feedback, PageIntro } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";
import { settings } from "@/lib/content";
import { db } from "@/lib/db";
import { dateInZone, kindLabels, type Kind } from "@/lib/model";

export default async function Trash({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; page?: string }> }) {
  await requireAdmin();
  const [query, site] = await Promise.all([searchParams, settings()]);
  const page = Math.max(1, Math.min(1000, parseInt(query.page ?? "", 10) || 1));
  const rows = await db.query<{ id: string; kind: Kind; title: string; deleted_at: Date }>(
    "select id,kind,title,deleted_at from love.memories where deleted_at is not null order by deleted_at desc,id limit 51 offset $1", [(page - 1) * 50]
  );
  return <><PageIntro label="TRASH" title="回收站" description="恢复后会沿用删除前的可见范围。此前撤销的分享链接仍然失效。" />
    <Feedback error={query.error} success={query.saved ? "已恢复。" : undefined} />
    {rows.length ? <div className="panel record-list">{rows.slice(0, 50).map((row) => <article className="record" key={row.id}>
      <div><strong>{row.title}</strong><small>{kindLabels[row.kind]} · 删除于 {dateInZone(site.timezone, new Date(row.deleted_at))}</small></div>
      <form action={restoreEntry}><input type="hidden" name="id" value={row.id} /><button className="button subtle"><RotateCcw size={16} /> 恢复</button></form>
    </article>)}</div> : <Empty>回收站是空的。</Empty>}
    {(page > 1 || rows.length > 50) && <nav className="pagination" aria-label="分页">{page > 1 && <Link href={"?page=" + (page - 1)}>上一页</Link>}{rows.length > 50 && <Link href={"?page=" + (page + 1)}>下一页</Link>}</nav>}
  </>;
}
