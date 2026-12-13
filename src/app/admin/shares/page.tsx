import Link from "next/link";
import { Link2 } from "lucide-react";
import { createShare, revokeShare } from "@/app/actions";
import { Empty, Feedback, PageIntro } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";
import { settings } from "@/lib/content";
import { db } from "@/lib/db";
import { dateInZone, kindLabels, type Kind } from "@/lib/model";

export default async function Shares({ searchParams }: { searchParams: Promise<{ error?: string; target?: string }> }) {
  await requireAdmin();
  const [query, site, shares, targets] = await Promise.all([searchParams, settings(), db.query<{ id: string; title: string; label: string; expires_at: Date; revoked_at: Date | null }>(
    "select s.id,s.label,s.expires_at,s.revoked_at,m.title from love.share_access s join love.memories m on m.id=s.target_id order by s.created_at desc"
  ), db.query<{ id: string; title: string; kind: Kind }>(
    "select m.id,m.title,m.kind from love.memories m where m.deleted_at is null and m.visibility='password_protected' and not exists(select 1 from love.album_items i join love.memories a on a.id=i.album_id where i.item_id=m.id and (a.visibility<>'public' or a.deleted_at is not null)) order by m.created_at desc"
  )]);
  return <><PageIntro label="INVITE A FRIEND" title="好友分享" description="每个链接只授权其指定的内容。撤销后，下次读取就会要求重新授权。" />
    <Feedback error={query.error} /><div className="two-columns"><form className="panel form" action={createShare}>
      <h2>创建分享</h2>{!targets.length && <p className="muted">先将一份回忆或相册设置为密码保护。</p>}
      <label>分享内容<select name="target_id" required defaultValue={query.target ?? ""}><option value="">选择内容</option>{targets.map((item) => <option key={item.id} value={item.id}>{kindLabels[item.kind]} · {item.title}</option>)}</select></label>
      <label>备注<input name="label" required maxLength={80} /></label>
      <label>分享密码<input name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} /></label>
      <label>有效期（天）<input name="days" type="number" defaultValue={7} min={1} max={365} required /></label>
      <button className="button primary" disabled={!targets.length}><Link2 size={16} /> 创建分享</button>
    </form><div className="message-stack">{shares.length ? shares.map((item) => {
      const active = !item.revoked_at && new Date(item.expires_at).getTime() > Date.now();
      return <article className="panel message" key={item.id}><h3>{item.label}</h3><p>{item.title} · {item.revoked_at ? "已撤销" : "到期 " + dateInZone(site.timezone, new Date(item.expires_at))}</p>
        {active && <div className="action-row"><Link className="text-link" href={"/share/" + item.id}>打开分享链接</Link><form action={revokeShare}><input type="hidden" name="id" value={item.id} /><button className="button danger">撤销</button></form></div>}
      </article>;
    }) : <Empty>还没有分享链接。</Empty>}</div></div>
  </>;
}
