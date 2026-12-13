import Link from "next/link";
import { ArrowUpRight, Plus, Upload } from "lucide-react";
import { Empty, Feedback, PageIntro } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";
import { memories } from "@/lib/content";
import { kindLabels, kinds, visibilityLabels } from "@/lib/model";

export default async function Admin({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string; page?: string; error?: string }> }) {
  await requireAdmin();
  const query = await searchParams;
  const filtered = kinds.find((kind) => kind === query.kind);
  const search = typeof query.q === "string" ? query.q : "";
  const page = Math.max(1, Math.min(1000, parseInt(query.page ?? "", 10) || 1));
  const rows = await memories({ kinds: filtered ? [filtered] : undefined, includeAlbumItems: true, search, order: "added", limit: 51, offset: (page - 1) * 50 });
  const pageLink = (next: number) => "?" + new URLSearchParams({ q: search, kind: filtered ?? "", page: String(next) });
  return <><PageIntro label="LOVE SPACE STUDIO" title="我们的回忆" description="创建、整理和分享属于两个人的故事。" /><Feedback error={query.error} />
    <div className="action-row">{kinds.map((kind) => <Link href={"/admin/new/" + kind} className="button subtle" key={kind}><Plus size={15} /> {kindLabels[kind]}</Link>)}
      <Link className="button primary" href="/admin/batch"><Upload size={16} /> 批量照片</Link></div>
    <form className="filter-bar" action="/admin"><input name="q" aria-label="搜索回忆" placeholder="搜索回忆" maxLength={100} defaultValue={search} />
      <select name="kind" aria-label="类型" defaultValue={filtered ?? ""}><option value="">所有类型</option>{kinds.map((kind) => <option value={kind} key={kind}>{kindLabels[kind]}</option>)}</select><button className="button subtle">筛选</button></form>
    {rows.length ? <div className="panel record-list">{rows.slice(0, 50).map((row) => <Link className="record" href={"/admin/edit/" + row.id} key={row.id}>
      <div><strong>{row.title}</strong><small>{row.happened_on} · {kindLabels[row.kind]}</small></div><span className="visibility">{visibilityLabels[row.visibility]}</span><ArrowUpRight size={16} /></Link>)}</div> : <Empty>还没有回忆。可以从添加第一张照片开始。</Empty>}
    {(page > 1 || rows.length > 50) && <nav className="pagination" aria-label="分页">{page > 1 && <Link href={pageLink(page - 1)}>上一页</Link>}<span>第 {page} 页</span>{rows.length > 50 && <Link href={pageLink(page + 1)}>下一页</Link>}</nav>}
  </>;
}
