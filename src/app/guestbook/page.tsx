import { Feather } from "lucide-react";
import { submitGuest } from "@/app/actions";
import { Empty, Feedback, PageIntro } from "@/components/shell";
import { publicMessages } from "@/lib/content";

export default async function Guestbook({ searchParams }: { searchParams: Promise<{ error?: string; sent?: string }> }) {
  const [messages, query] = await Promise.all([publicMessages(), searchParams]);
  return <section className="container content-page"><PageIntro label="GUESTBOOK" title="来访留言" description="如果你愿意，可以留下一句想对我们说的话。" />
    <div className="two-columns"><form className="panel form" action={submitGuest}>
      <h2>写下留言</h2><Feedback error={query.error} success={query.sent ? "留言已送出，审核后会在这里出现。" : undefined} />
      <label>昵称<input name="name" maxLength={40} required /></label>
      <label>留言<textarea name="body" rows={5} maxLength={500} required /></label>
      <label className="honeypot" aria-hidden>网站<input name="website" tabIndex={-1} autoComplete="off" /></label>
      <button className="button primary"><Feather size={16} /> 送出留言</button>
    </form><div className="message-stack">{messages.length ? messages.map((message) => <article className="panel message" key={message.id}><h3>{message.author_name}</h3><p>{message.body}</p></article>) : <Empty>这里还没有公开留言。</Empty>}</div></div>
  </section>;
}
