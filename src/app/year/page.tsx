import Link from "next/link";
import { BookHeart, CalendarHeart, Camera, Map, Sparkles } from "lucide-react";
import { Empty, PageIntro } from "@/components/shell";
import { MemoryCard } from "@/components/memory-card";
import { memories, settings, yearOverview } from "@/lib/content";
import { anniversaryOn, dateInZone, kindLabels } from "@/lib/model";

export default async function Year({ searchParams }: { searchParams: Promise<{ year?: string; page?: string }> }) {
  const [site, query] = await Promise.all([settings(), searchParams]);
  const present = Number(dateInZone(site.timezone).slice(0, 4));
  const year = /^\d{4}$/.test(query.year ?? "") ? Math.max(1900, Math.min(9998, Number(query.year))) : present;
  const from = year + "-01-01";
  const until = (year + 1) + "-01-01";
  const page = Math.max(1, Math.min(1000, parseInt(query.page ?? "", 10) || 1));
  const [overview, photos, stories, anniversaries] = await Promise.all([
    yearOverview(year, site.timezone),
    memories({ kinds: ["photo"], from, until, featured: true, requireCover: true, includeAlbumItems: true, limit: 18 }),
    memories({ kinds: ["diary", "event", "trip"], from, until, order: "oldest", limit: 25, offset: (page - 1) * 24 }),
    memories({ kinds: ["anniversary"], from, until, includeRecurring: true, order: "oldest", limit: 500 })
  ]);
  const indicators = [
    { kind: "photo", Icon: Camera, label: "上传的照片" }, { kind: "diary", Icon: BookHeart, label: "记录的日记" },
    { kind: "trip", Icon: Map, label: "旅行" }, { kind: "event", Icon: Sparkles, label: "时间轴事件" }, { kind: "anniversary", Icon: CalendarHeart, label: "纪念日" }
  ] as const;
  return <section className="container content-page">
    <PageIntro label="OUR YEAR IN MEMORIES" title={year + " 年的我们"} description="从这一年上传的照片和写下的故事里，翻一翻我们的回忆。" />
    <form action="/year" className="filter-bar"><label>选择年份<input type="number" name="year" min={1900} max={9998} defaultValue={year} required /></label><button className="button subtle">查看这一年</button></form>
    <div className="year-counts">{indicators.map(({ kind, label, Icon }) => <div className="panel year-stat" key={kind}><Icon size={19} aria-hidden /><strong>{overview.find((item) => item.kind === kind)?.total ?? 0}</strong><span>{label}</span></div>)}</div>
    <div className="collection-block"><h2>精选照片</h2>{photos.length ? <div className="cards">{photos.map((row) => <MemoryCard row={row} key={row.id} />)}</div> : <Empty>这一年还没有可浏览的精选照片。</Empty>}</div>
    <div className="collection-block"><h2>纪念日</h2>{anniversaries.length ? <div className="panel record-list">{anniversaries.map((row) =>
      <Link className="record" key={row.id} href={"/memory/" + row.id}><strong>{row.title}</strong><span>{anniversaryOn(row.happened_on, from, Boolean(row.metadata.annual))}</span></Link>)}</div> : <Empty>这一年还没有可浏览的纪念日。</Empty>}</div>
    <div className="collection-block"><h2>这一年的故事</h2>{stories.length ? <div className="panel record-list">{stories.slice(0, 24).map((row) => <Link className="record" key={row.id} href={"/memory/" + row.id}><div><strong>{row.title}</strong><small>{kindLabels[row.kind]} · {row.happened_on}</small></div></Link>)}</div> : <Empty>这一年还没有可浏览的故事。</Empty>}
      {(page > 1 || stories.length > 24) && <nav className="pagination" aria-label="分页">{page > 1 && <Link href={"?year=" + year + "&page=" + (page - 1)}>上一页</Link>}{stories.length > 24 && <Link href={"?year=" + year + "&page=" + (page + 1)}>下一页</Link>}</nav>}
    </div>
  </section>;
}
