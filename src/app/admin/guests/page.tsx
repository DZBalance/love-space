import Link from "next/link";
import { clearLikes, moderateGuest } from "@/app/actions";
import { Empty, Feedback, PageIntro } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { type GuestMessage } from "@/lib/model";

export default async function Guests({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireAdmin();
  const [query, messages, likes] = await Promise.all([searchParams, db.query<GuestMessage>(
    "select id,kind,author_name,body,status,created_at from love.messages where kind='guest' order by (status='pending') desc,created_at desc limit 200"
  ), db.query<{ id: string; title: string; total: number }>(
    "select m.id,m.title,count(l.visitor_hash)::int as total from love.memories m join love.likes l on l.memory_id=m.id where m.deleted_at is null group by m.id order by total desc limit 100"
  )]);
  return <><PageIntro label="GUEST INTERACTIONS" title="访客互动" /><Feedback error={query.error} /><div className="two-columns">
    <div className="message-stack"><h2>留言审核</h2>{messages.length ? messages.map((item) => <article className="panel message" key={item.id}>
      <h3>{item.author_name} <small>{item.status === "pending" ? "待审核" : item.status === "approved" ? "公开" : "已隐藏"}</small></h3><p>{item.body}</p>
      <form className="action-row" action={moderateGuest}><input type="hidden" name="id" value={item.id} />
        {item.status !== "approved" && <button className="button subtle" name="status" value="approved">审核通过</button>}
        {item.status !== "hidden" && <button className="button subtle" name="status" value="hidden">隐藏</button>}
        <button className="button danger" name="status" value="delete">删除</button>
      </form></article>) : <Empty>没有访客留言。</Empty>}</div>
    <div className="message-stack"><h2>照片点赞</h2>{likes.length ? <div className="panel record-list">{likes.map((item) => <article className="record" key={item.id}><div><Link className="text-link" href={"/admin/edit/" + item.id}>{item.title}</Link><small>{item.total} 个点赞</small></div>
      <form action={clearLikes}><input type="hidden" name="id" value={item.id} /><button className="button danger">清除点赞</button></form></article>)}</div> : <Empty>公开照片还没有收到点赞。</Empty>}</div>
  </div></>;
}
