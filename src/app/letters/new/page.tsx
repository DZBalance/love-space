import { Feather } from "lucide-react";
import { sendLetter } from "@/app/together-actions";
import { Feedback, PageIntro } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";
import { profiles } from "@/lib/content";
import { siteDate } from "@/lib/mutations";

export default async function NewLetter({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const admin = await requireAdmin();
  const [query, people, today] = await Promise.all([searchParams, profiles(), siteDate()]);
  const other = people.find((person) => person.id !== admin.id);
  const tomorrow = new Date(Date.parse(today) + 86_400_000).toISOString().slice(0, 10);
  return <section className="container short-page"><PageIntro label="DEAR YOU" title="写一封情书" description="填写开启日期，就可以把这封信留给未来的彼此。" />
    <form className="panel form letter-compose" action={sendLetter}><Feedback error={query.error} />
      <label>收件人<select name="recipient" required>{other && <option value={other.id}>{other.nickname}</option>}</select></label>
      <label>信件标题<input name="title" required maxLength={120} /></label>
      <label>开启日期（选填，留空立即送达）<input name="opens_on" type="date" min={tomorrow} /></label>
      <label>正文（支持 Markdown）<textarea name="body" rows={12} maxLength={24000} required /></label>
      <button className="button primary" disabled={!other}><Feather size={16} /> 寄出情书</button>
    </form>
  </section>;
}
