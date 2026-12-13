import { Monitor, ShieldCheck } from "lucide-react";
import { revokeDevice } from "@/app/actions";
import { Feedback, PageIntro } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";
import { settings } from "@/lib/content";
import { db } from "@/lib/db";

export default async function Devices({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const admin = await requireAdmin();
  const [query, site, rows] = await Promise.all([searchParams, settings(), db.query<{
    id: string; device: string; created_at: Date; last_seen_at: Date; expires_at: Date;
  }>("select id,device,created_at,last_seen_at,expires_at from love.device_sessions where user_id=$1 and revoked_at is null and expires_at>now() order by last_seen_at desc", [admin.id])]);
  const date = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short", timeZone: site.timezone });
  return <><PageIntro label="ACCOUNT SECURITY" title="登录设备" description="管理与你自己的账号关联的会话。" />
    <Feedback error={query.error} success={query.saved ? "设备会话已撤销。" : undefined} />
    <div className="panel record-list">{rows.map((row) => <article className="record" key={row.id}>
      <div><strong><Monitor size={16} /> {row.id === admin.session_id ? "当前设备" : "另一台设备"}</strong>
        <small>{row.device}</small><small>登录 {date.format(new Date(row.created_at))} · 最近活动 {date.format(new Date(row.last_seen_at))} · 到期 {date.format(new Date(row.expires_at))}</small></div>
      <form action={revokeDevice}><input type="hidden" name="id" value={row.id} /><button className="button danger"><ShieldCheck size={15} /> {row.id === admin.session_id ? "退出此设备" : "撤销设备"}</button></form>
    </article>)}</div>
  </>;
}
