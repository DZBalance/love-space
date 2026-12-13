import Link from "next/link";
import { notFound } from "next/navigation";
import Markdown from "react-markdown";
import { ArrowLeft, Download, Heart, MapPin, Pencil } from "lucide-react";
import { likePhoto } from "@/app/actions";
import { Gallery } from "@/components/media-controls";
import { MemoryCard } from "@/components/memory-card";
import { Empty, Feedback } from "@/components/shell";
import { viewer } from "@/lib/auth";
import { assetsFor, memories, memory, settings, tripStops } from "@/lib/content";
import { anniversaryOn, dateInZone, kindLabels, kindPaths, mediaUrl, visibilityLabels } from "@/lib/model";

export default async function Detail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; page?: string }> }) {
  const { id } = await params;
  const [row, current, site, query] = await Promise.all([memory(id), viewer(), settings(), searchParams]);
  if (!row) notFound();
  const page = Math.max(1, Math.min(1000, parseInt(query.page ?? "", 10) || 1));
  const [assets, children, stops] = await Promise.all([
    assetsFor(id), row.kind === "album" ? memories({ album: id, order: "manual", limit: 73, offset: (page - 1) * 72 }) : [],
    row.kind === "trip" ? tripStops(id) : []
  ]);
  const images = assets.filter((item) => item.mime.startsWith("image/"));
  const poster = images.find((item) => item.role === "cover");
  const photos = images.map((item) => ({ src: mediaUrl(item.id), name: item.name }));
  const publicPhoto = row.kind === "photo" && row.visibility === "public" && (!row.album_visibility || row.album_visibility === "public");
  const today = dateInZone(site.timezone);
  const surprise = row.kind === "anniversary" && anniversaryOn(row.happened_on, today, Boolean(row.metadata.annual)) === today && row.metadata.surprise;
  return <section className="container content-page detail-page"><div className="detail-toolbar">
    <Link className="text-link" href={row.album_id ? "/memory/" + row.album_id : kindPaths[row.kind]}><ArrowLeft size={16} /> 返回{row.album_id ? "相册" : ""}</Link>
    {current.admin && <Link className="button subtle" href={"/admin/edit/" + id}><Pencil size={15} /> 编辑</Link>}
  </div><article className={row.kind === "diary" ? "panel paper diary-paper" : "panel paper"}>
    <div className="eyebrow">{kindLabels[row.kind]} · {row.happened_on}{row.ends_on && " — " + row.ends_on}{current.admin && " · " + visibilityLabels[row.visibility]}</div>
    <h1>{row.title}</h1><div className="entry-meta">
      {row.category && <span>{row.category}</span>}{row.tags.map((tag) => <span key={tag}>#{tag}</span>)}
      {row.kind === "photo" && <span>上传于 {dateInZone(site.timezone, new Date(row.created_at))}</span>}
    </div>
    {row.location && <p className="location"><MapPin size={16} />{row.location}</p>}
    {row.body && <div className="markdown"><Markdown disallowedElements={["img"]}>{row.body}</Markdown></div>}
    {stops.length > 0 && <section className="trip-stops"><h2>旅行地图</h2><ol>{stops.map((stop, index) => {
      const locationUrl = stop.latitude === null
        ? "https://www.openstreetmap.org/search?query=" + encodeURIComponent(stop.name)
        : "https://www.openstreetmap.org/?mlat=" + stop.latitude + "&mlon=" + stop.longitude + "#map=9/" + stop.latitude + "/" + stop.longitude;
      return <li key={index}><MapPin aria-hidden size={16} /><a className="text-link" href={locationUrl} target="_blank" rel="noreferrer">{stop.name} · 在地图中查看</a></li>;
    })}</ol></section>}
    {surprise && <details className="surprise"><summary><Heart size={15} /> 打开今天的惊喜</summary><div className="markdown"><Markdown disallowedElements={["img"]}>{row.metadata.surprise}</Markdown></div></details>}
    {row.kind !== "video" && <Gallery photos={photos} />}
    {assets.filter((item) => !item.mime.startsWith("image/")).map((item) => <figure key={item.id} className="player">
      {item.mime.startsWith("video/") ? <video controls playsInline preload="metadata" src={mediaUrl(item.id)} poster={poster ? mediaUrl(poster.id) : undefined} />
        : <audio controls preload="metadata" src={mediaUrl(item.id)} />}
      <figcaption>{item.name}</figcaption>
    </figure>)}
    <div className="detail-toolbar downloads">{assets.filter((item) => item.allow_download || current.admin).map((item) => <a className="text-link" key={item.id} href={mediaUrl(item.id, true)}><Download size={14} /> 下载 {item.name}</a>)}</div>
    <Feedback error={query.error} />
    {publicPhoto && <form action={likePhoto}><input type="hidden" name="id" value={id} /><button className="button subtle"><Heart size={17} /> 点赞 <span>{row.likes ?? 0}</span></button></form>}
  </article>
  {row.kind === "album" && <div className="collection-block">
    {children.length ? <><Gallery photos={children.slice(0, 72).flatMap((item) => item.cover_id ? [{ src: mediaUrl(item.cover_id), name: item.title }] : [])} /><div className="cards">{children.slice(0, 72).map((item) => <MemoryCard row={item} key={item.id} />)}</div></> : <Empty>这个相册里没有可浏览的照片。</Empty>}
    <nav className="pagination" aria-label="相册分页">{page > 1 && <Link href={"?page=" + (page - 1)}>上一页</Link>}{children.length > 72 && <Link href={"?page=" + (page + 1)}>下一页</Link>}</nav>
  </div>}</section>;
}
