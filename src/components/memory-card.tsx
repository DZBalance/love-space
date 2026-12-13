/* eslint-disable @next/next/no-img-element -- Authorized media must go straight through the app server. */
import Link from "next/link";
import { ArrowUpRight, BookHeart, BookOpen, CalendarHeart, Camera, Heart, MapPin, Mic, Video } from "lucide-react";
import { kindLabels, mediaUrl, type Memory } from "@/lib/model";

export function MemoryCard({ row }: { row: Memory }) {
  const Placeholder = {
    photo: Camera,
    album: BookHeart,
    diary: BookOpen,
    anniversary: CalendarHeart,
    video: Video,
    audio: Mic,
    event: Heart,
    trip: MapPin
  }[row.kind];
  return <Link className="memory-card" href={"/memory/" + row.id}>
    <div className={"memory-image memory-" + row.kind}>
      {row.cover_id ? <img loading="lazy" decoding="async" src={mediaUrl(row.cover_id)} alt={row.title} /> : <Placeholder aria-hidden size={32} strokeWidth={1.15} />}
    </div>
    <div className="memory-caption"><span className="memory-date">{row.happened_on} · {kindLabels[row.kind]}</span><h3>{row.title}</h3>
      {row.kind === "photo" && <span className="card-likes"><Heart size={13} /> {row.likes ?? 0}</span>}<ArrowUpRight className="card-arrow" size={17} />
    </div>
  </Link>;
}
