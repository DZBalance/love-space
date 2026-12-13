import Link from "next/link";
import { ArrowUpRight, Feather } from "lucide-react";
import { Empty, PageIntro } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";
import { settings } from "@/lib/content";
import { letterList } from "@/lib/letters";
import { dateInZone } from "@/lib/model";

export default async function Letters() {
  const admin = await requireAdmin();
  const [rows, site] = await Promise.all([letterList(), settings()]);
  return <section className="container content-page">
    <PageIntro label="SEALED WITH LOVE" title="私密情书" description="给现在的你，也给未来的你。" />
    <Link className="button primary preview-link" href="/letters/new"><Feather size={16} /> 写一封信</Link>
    {rows.length ? <div className="panel record-list">{rows.map((row) => <Link className="record" href={"/letters/" + row.id} key={row.id}>
      <div><strong>{row.title}</strong><small>{row.sender_id === admin.id ? "寄给 " + row.recipient : "来自 " + row.sender} · {dateInZone(site.timezone, new Date(row.created_at))}</small></div>
      <span className="visibility">{!row.unlocked ? "未开启" : row.read_at ? "已读" : "未读"}</span><ArrowUpRight size={16} />
    </Link>)}</div> : <Empty>目前还没有情书。</Empty>}
  </section>;
}
