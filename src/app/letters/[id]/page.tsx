import Link from "next/link";
import { notFound } from "next/navigation";
import Markdown from "react-markdown";
import { ArrowLeft, LockKeyhole, MailCheck } from "lucide-react";
import { confirmRead } from "@/app/together-actions";
import { Feedback } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";
import { settings } from "@/lib/content";
import { letter } from "@/lib/letters";
import { dateInZone } from "@/lib/model";

export default async function Letter({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const admin = await requireAdmin();
  const [row, query, site] = await Promise.all([letter((await params).id), searchParams, settings()]);
  if (!row) notFound();
  return <section className="container content-page detail-page">
    <div className="detail-toolbar"><Link className="text-link" href="/letters"><ArrowLeft size={16} /> 返回情书</Link></div>
    <article className="panel paper letter-paper">
      <span className="eyebrow">FROM {row.sender} · TO {row.recipient}</span><h1>{row.title}</h1>
      <p className="muted">写于 {dateInZone(site.timezone, new Date(row.created_at))} · {row.read_at ? "已读" : "未读"}</p>
      {row.body === null ? <p className="letter-lock"><LockKeyhole size={16} /> 这封信将在 {dateInZone(site.timezone, new Date(row.opens_at))} 开启。</p>
        : <div className="markdown"><Markdown disallowedElements={["img"]}>{row.body}</Markdown></div>}
      <Feedback error={query.error} />
      {row.body !== null && row.recipient_id === admin.id && !row.read_at && <form action={confirmRead}><input type="hidden" name="id" value={row.id} /><button className="button subtle"><MailCheck size={16} /> 已读这封信</button></form>}
    </article>
  </section>;
}
