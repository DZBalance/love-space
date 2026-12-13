/* eslint-disable @next/next/no-img-element -- Local artwork and authenticated media use their original URLs. */
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, CalendarHeart, Camera, Heart, MoonStar, Sparkles } from "lucide-react";
import { Empty } from "@/components/shell";
import { MemoryCard } from "@/components/memory-card";
import { Music } from "@/components/media-controls";
import { memories, profiles, settings } from "@/lib/content";
import { anniversaryOn, dateInZone, daysBetween, mediaUrl } from "@/lib/model";

export default async function Home() {
  const [site, people, picks, recent, anniversaries] = await Promise.all([
    settings(), profiles(), memories({ kinds: ["photo"], onlyPublic: true, featured: true, requireCover: true, includeAlbumItems: true, limit: 3 }),
    memories({ kinds: ["diary", "event", "trip"], onlyPublic: true, limit: 4 }),
    memories({ kinds: ["anniversary"], onlyPublic: true, limit: 365 })
  ]);
  const today = dateInZone(site.timezone);
  const days = site.since ? Math.max(0, daysBetween(site.since, today)) : null;
  const next = anniversaries.map((row) => ({ ...row, next: anniversaryOn(row.happened_on, today, Boolean(row.metadata.annual)) }))
    .filter((row) => row.next >= today).sort((a, b) => a.next.localeCompare(b.next))[0];
  return <>
    <section className="hero">
      <div className="hero-art" aria-hidden="true" />
      {site.hero_id && <img className="hero-custom" src={mediaUrl(site.hero_id)} alt="" />}
      <div className="hero-shade" />
      <div className="hero-inner">
        <div className="hero-copy">
          <span className="eyebrow hero-kicker"><Sparkles size={15} strokeWidth={1.5} /> A LITTLE UNIVERSE, JUST FOR YOU.</span>
          <h1>{site.title}<span>.</span></h1>
          <p className="declaration">{site.declaration}</p>
          <p className="hero-intro">{site.intro}</p>
          <div className="hero-actions"><Link className="button primary" href="#universe">进入我们的宇宙 <ArrowRight size={16} /></Link>
            <Link className="button outline" href="/diary"><BookOpen size={16} /> 读我们的故事</Link></div>
        </div>
        <div className="hero-stars" aria-hidden><span>✦</span><span>✧</span><span>✦</span></div>
        {site.music_id && <Music src={mediaUrl(site.music_id)} />}
        <Link className="scroll-note" href="#universe" aria-label="向下浏览"><ArrowDown size={16} /></Link>
      </div>
    </section>
    <section id="universe" className="keepsake-band"><div className="container keepsake-inner">
      <div className="couple-strip"><div className="avatars">
        {[0, 1].map((index) => <span className="avatar" key={index}>{people[index]?.avatar_id ? <img src={mediaUrl(people[index].avatar_id)} alt="" /> : index ? <Heart size={19} strokeWidth={1.4} /> : <MoonStar size={19} strokeWidth={1.4} />}</span>)}
      </div><div><span className="eyebrow">BETTER TOGETHER</span><p>{people.length === 2 ? people.map((person) => person.nickname).join("  &  ") : "两个人的小宇宙"}</p></div></div>
      <div className="stat"><span className="eyebrow">DAYS TOGETHER</span><p>{days !== null ? <><strong>{days.toLocaleString("zh-CN")}</strong> 天</> : "等待纪念日设定"}</p></div>
      <Link className="stat next-anniversary" href="/anniversaries"><CalendarHeart size={24} strokeWidth={1.25} /><div><span className="eyebrow">NEXT ANNIVERSARY</span><p>{next ? next.title + " · " + (next.next === today ? "就在今天" : daysBetween(today, next.next) + " 天后") : "纪念日"}</p></div><ArrowUpRight size={15} /></Link>
    </div></section>
    <section className="container home-section"><div className="section-heading"><div><span className="eyebrow"><Camera size={15} /> OUR LITTLE MOMENTS</span><h2>用照片收藏时光</h2></div><Link className="text-link" href="/photos">去照片墙 <ArrowUpRight size={15} /></Link></div>
      {picks.length ? <div className="cards">{picks.map((row) => <MemoryCard row={row} key={row.id} />)}</div> : <Empty>精选照片会在这里出现。</Empty>}
    </section>
    <section className="container home-section home-recent"><div className="section-heading"><div><span className="eyebrow"><BookOpen size={15} /> PAGES OF US</span><h2>最近的回忆</h2></div><Link className="text-link" href="/timeline">浏览时间轴 <ArrowUpRight size={15} /></Link></div>
      {recent.length ? <div className="cards">{recent.map((row) => <MemoryCard row={row} key={row.id} />)}</div> : <Empty>公开发布的日记、旅行和故事会在这里出现。</Empty>}
    </section>
  </>;
}
