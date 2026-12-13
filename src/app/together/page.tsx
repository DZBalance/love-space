import Link from "next/link";
import { BookHeart, Heart, Send, Shuffle } from "lucide-react";
import { postTogether, randomMemory, saveAnswer, saveQuestion } from "@/app/together-actions";
import { Empty, Feedback, PageIntro } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";
import { settings } from "@/lib/content";
import { db } from "@/lib/db";
import { dateInZone, type GuestMessage } from "@/lib/model";
import { questionFor, quoteFor } from "@/lib/together";

export default async function Together({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; empty?: string }> }) {
  const admin = await requireAdmin();
  const [site, query] = await Promise.all([settings(), searchParams]);
  const today = dateInZone(site.timezone);
  const [prompt, answers, board, quote, previous] = await Promise.all([
    questionFor(today),
    db.query<{ user_id: string; nickname: string; answer: string }>("select a.user_id,u.nickname,a.answer from love.daily_answers a join love.users u on u.id=a.user_id where a.day=$1 order by u.slot", [today]),
    db.query<GuestMessage>("select id,kind,author_name,body,status,created_at from love.messages where kind='couple' order by created_at desc limit 60"),
    db.query<{ body: string }>("select body from love.messages where kind='quote' and (created_at at time zone $1)::date=$2 order by created_at desc limit 1", [site.timezone, today]),
    db.query<{ day: string; prompt: string; nickname: string; answer: string }>("select a.day,q.prompt,u.nickname,a.answer from love.daily_answers a join love.daily_questions q on q.day=a.day join love.users u on u.id=a.user_id where a.day<$1 order by a.day desc,u.slot limit 30", [today])
  ]);
  return <section className="container content-page">
    <PageIntro label="JUST THE TWO OF US" title="两个人的角落" description="留一点时间给彼此。" />
    <Feedback error={query.error} success={query.saved ? "已保存。" : query.empty ? "还没有可以抽取的回忆。" : undefined} />
    <div className="action-row preview-link"><form action={randomMemory}><button className="button subtle"><Shuffle size={16} /> 抽一份回忆</button></form><Link href="/letters" className="button subtle"><BookHeart size={16} /> 情书</Link></div>
    <div className="two-columns">
      <div className="message-stack">
        <form action={saveAnswer} className="panel form"><input type="hidden" name="day" value={today} />
          <h2>每日问答</h2><p>{prompt}</p><label>我的回答<textarea name="answer" defaultValue={answers.find((item) => item.user_id === admin.id)?.answer} rows={4} maxLength={2000} required /></label>
          <button className="button primary"><Send size={15} /> 保存回答</button>
          {answers.filter((item) => item.user_id !== admin.id).map((item) => <div key={item.user_id} className="message"><h3>{item.nickname}</h3><p>{item.answer}</p></div>)}
        </form>
        {answers.length === 0 && <details className="panel message"><summary className="text-link">更换今天的问题</summary><form action={saveQuestion} className="action-row"><input type="hidden" name="day" value={today} /><input aria-label="新的问题" name="prompt" maxLength={240} required /><button className="button subtle">保存问题</button></form></details>}
        {previous.length > 0 && <details className="panel message"><summary className="text-link">回顾之前的问答</summary>{previous.map((item, index) => <div className="message" key={index}><small>{item.day} · {item.nickname}</small><h3>{item.prompt}</h3><p>{item.answer}</p></div>)}</details>}
        <form className="panel form" action={postTogether}><input type="hidden" name="kind" value="quote" /><h2><Heart size={16} /> 今日一句</h2>
          <blockquote className="quote">{quote[0]?.body || quoteFor(today)}</blockquote><label>换成自己的话<input name="body" maxLength={300} required /></label><button className="button subtle">保存今日情话</button>
        </form>
      </div>
      <div className="message-stack"><form className="panel form" action={postTogether}><input type="hidden" name="kind" value="couple" /><h2>情侣留言板</h2>
        <label>想说的话<textarea name="body" rows={4} maxLength={1600} required /></label><button className="button primary"><Send size={15} /> 留给彼此</button>
      </form>
      {board.length ? board.map((item) => <article className="panel message" key={item.id}><h3>{item.author_name}</h3>
        <small>{dateInZone(site.timezone, new Date(item.created_at))}</small><p>{item.body}</p></article>) : <Empty>这里等着你们的第一句话。</Empty>}</div>
    </div>
  </section>;
}
