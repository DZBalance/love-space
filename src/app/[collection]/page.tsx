import Link from "next/link";
import { notFound } from "next/navigation";
import { Camera, ChevronLeft, ChevronRight, MapPin, Search } from "lucide-react";
import { Empty, PageIntro } from "@/components/shell";
import { MemoryCard } from "@/components/memory-card";
import { Gallery } from "@/components/media-controls";
import { collectionFacets, memories, settings } from "@/lib/content";
import { anniversaryOn, dateInZone, daysBetween, mediaUrl, type Kind, type Memory } from "@/lib/model";

const sections: Record<string, { kind: Kind; label: string; title: string; description: string }> = {
  photos: { kind: "photo", label: "POLAROID WALL", title: "照片墙", description: "平凡的日子，也值得用一张照片留住。" },
  diary: { kind: "diary", label: "PAGES OF US", title: "恋爱日记", description: "把想说的话，写进和你一起度过的日子里。" },
  anniversaries: { kind: "anniversary", label: "DATES TO REMEMBER", title: "纪念日", description: "有些日子，想和你一年一年地过。" },
  videos: { kind: "video", label: "MOVING MEMORIES", title: "视频回忆", description: "把说过的话和走过的路留在影像里。" },
  voices: { kind: "audio", label: "YOUR VOICE", title: "语音回忆", description: "那些想再听一遍的声音。" },
  timeline: { kind: "event", label: "OUR STORY", title: "恋爱时间轴", description: "从第一次相识，到越来越熟悉的日常。" },
  trips: { kind: "trip", label: "POSTCARDS", title: "旅行记录", description: "从一起到过的地方，寄回一张明信片。" }
};

type Query = Record<string, string | string[] | undefined>;
const value = (query: Query, key: string) => typeof query[key] === "string" ? query[key] as string : "";

function Calendar({ month, rows }: { month: string; rows: Memory[] }) {
  const first = new Date(month + "-01T00:00:00Z");
  const totalDays = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const startColumn = (first.getUTCDay() + 6) % 7;
  const previous = new Date(first);
  previous.setUTCMonth(first.getUTCMonth() - 1);
  const next = new Date(first);
  next.setUTCMonth(first.getUTCMonth() + 1);
  return <div className="panel calendar"><div className="calendar-nav">
    <Link className="icon-button" href={"?view=calendar&month=" + previous.toISOString().slice(0, 7)} aria-label="上个月"><ChevronLeft size={18} /></Link>
    <h2>{month}</h2><Link className="icon-button" href={"?view=calendar&month=" + next.toISOString().slice(0, 7)} aria-label="下个月"><ChevronRight size={18} /></Link>
  </div><div className="calendar-grid">
    {["一", "二", "三", "四", "五", "六", "日"].map((day) => <strong key={day}>{day}</strong>)}
    {Array.from({ length: startColumn }, (_, index) => <div aria-hidden key={"blank" + index} />)}
    {Array.from({ length: totalDays }, (_, index) => {
      const date = month + "-" + String(index + 1).padStart(2, "0");
      return <div className="calendar-day" key={date}><span>{index + 1}</span>
        {rows.filter((row) => row.happened_on === date).map((row) => <Link key={row.id} href={"/memory/" + row.id} title={row.title}>{row.title}</Link>)}</div>;
    })}
  </div></div>;
}

export default async function Collection({ params, searchParams }: { params: Promise<{ collection: string }>; searchParams: Promise<Query> }) {
  const [{ collection }, query, site] = await Promise.all([params, searchParams, settings()]);
  const section = Object.hasOwn(sections, collection) ? sections[collection] : null;
  if (!section) notFound();
  const isPhotos = section.kind === "photo";
  const isDiary = section.kind === "diary";
  const hasFacets = isPhotos || section.kind === "video" || section.kind === "audio";
  const isAnniversary = section.kind === "anniversary";
  const isTimeline = section.kind === "event" || section.kind === "trip";
  const calendar = isDiary && value(query, "view") === "calendar";
  const today = dateInZone(site.timezone);
  const typedMonth = value(query, "month");
  const month = /^(?:19\d\d|2\d{3})-(?:0[1-9]|1[0-2])$/.test(typedMonth) ? typedMonth : today.slice(0, 7);
  const search = value(query, "q").slice(0, 100);
  const category = value(query, "category").slice(0, 60);
  const tag = value(query, "tag").slice(0, 35);
  const selected = value(query, "sort");
  const order = selected === "oldest" || selected === "added" || selected === "newest" ? selected : isPhotos ? "manual" : section.kind === "event" ? "oldest" : "newest";
  const page = Math.max(1, Math.min(1000, parseInt(value(query, "page"), 10) || 1));
  const [rows, albums, facets, calendarRows] = await Promise.all([
    memories({ kinds: [section.kind], search, category, tag, order, limit: 37, offset: (page - 1) * 36, includeAlbumItems: isPhotos }),
    isPhotos ? memories({ kinds: ["album"], limit: 36 }) : [],
    hasFacets ? collectionFacets(section.kind) : [],
    calendar ? memories({ kinds: ["diary"], month, limit: 1000 }) : []
  ]);
  const visible = rows.slice(0, 36);
  const pageLink = (number: number) => "?" + new URLSearchParams({ q: search, category, tag, sort: selected, page: String(number) });
  return <section className="container content-page"><PageIntro label={section.label} title={section.title} description={section.description} />
    <form className="filter-bar" action={"/" + collection}>
      <label className="filter-search"><Search size={17} aria-hidden /><input aria-label="搜索标题或内容" name="q" defaultValue={search} placeholder="搜索标题或内容" maxLength={100} /></label>
      {hasFacets && <>
        <select aria-label="分类" name="category" defaultValue={category}><option value="">全部分类</option>{[...new Set(facets.map((row) => row.category).filter(Boolean))].sort().map((item) => <option key={item}>{item}</option>)}</select>
        <select aria-label="标签" name="tag" defaultValue={tag}><option value="">全部标签</option>{[...new Set(facets.flatMap((row) => row.tags))].sort().map((item) => <option key={item}>{item}</option>)}</select>
      </>}
      <select aria-label="排序" name="sort" defaultValue={selected}><option value="">{isPhotos ? "自定义顺序" : "默认日期顺序"}</option><option value="oldest">日期从远到近</option><option value="newest">日期从近到远</option><option value="added">最近上传</option></select>
      <button className="button subtle">筛选</button>{isDiary && <Link className="button subtle" href={calendar ? "/diary" : "/diary?view=calendar"}>{calendar ? "列表查看" : "日历查看"}</Link>}
    </form>
    {isPhotos && albums.length > 0 && <section className="collection-block"><h2>相册</h2><div className="cards">{albums.map((row) => <MemoryCard row={row} key={row.id} />)}</div></section>}
    {isPhotos && visible.filter((row) => row.cover_id).length > 1 && <details className="collection-block"><summary className="text-link"><Camera size={16} /> 照片预览与幻灯片</summary><Gallery photos={visible.flatMap((row) => row.cover_id ? [{ src: mediaUrl(row.cover_id), name: row.title }] : [])} /></details>}
    {calendar ? <Calendar month={month} rows={calendarRows} /> : <>
      {visible.length ? <div className={isAnniversary ? "anniversary-grid" : isTimeline ? "story-timeline" : "cards"}>{visible.map((row) => {
        if (isTimeline) return <article className="timeline-stop" key={row.id}><div><time dateTime={row.happened_on}>{row.happened_on}</time>
          {row.ends_on && <small>至 {row.ends_on}</small>}{row.location && <small><MapPin size={14} /> {row.location}</small>}</div><MemoryCard row={row} /></article>;
        if (!isAnniversary) return <MemoryCard row={row} key={row.id} />;
        const next = anniversaryOn(row.happened_on, today, Boolean(row.metadata.annual));
        const days = daysBetween(today, next);
        return <Link key={row.id} className="panel anniversary-card" href={"/memory/" + row.id}><span className="eyebrow">{next}</span><h2>{row.title}</h2>
          <p>{days === 0 ? "就在今天" : days > 0 ? "还有 " + days + " 天" : "已经过去 " + Math.abs(days) + " 天"}</p></Link>;
      })}</div> : <Empty>{search || category || tag ? "没有符合筛选条件的回忆。" : "这里还没有可浏览的回忆。"}</Empty>}
      {(page > 1 || rows.length > 36) && <nav className="pagination" aria-label="分页">{page > 1 && <Link className="button subtle" href={pageLink(page - 1)}>上一页</Link>}<span>第 {page} 页</span>{rows.length > 36 && <Link className="button subtle" href={pageLink(page + 1)}>下一页</Link>}</nav>}
    </>}
  </section>;
}
