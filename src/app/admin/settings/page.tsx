import { Save } from "lucide-react";
import { saveAccount, saveSettings } from "@/app/actions";
import { Feedback, PageIntro } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";
import { settings } from "@/lib/content";
import { db } from "@/lib/db";

export default async function Settings({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const [site, admin, query, assets] = await Promise.all([settings(), requireAdmin(), searchParams, db.query<{ id: string; name: string; mime: string }>(
    "select a.id, a.name, a.mime from love.media_assets a join love.memories m on m.id=a.memory_id where m.deleted_at is null and m.visibility='public' and not exists(select 1 from love.album_items i where i.item_id=m.id) order by a.created_at desc"
  )]);
  const images = assets.filter((asset) => asset.mime.startsWith("image/"));
  const sounds = assets.filter((asset) => asset.mime.startsWith("audio/"));
  return <><PageIntro label="MAKE IT YOURS" title="网站设置" /><Feedback error={query.error} success={query.saved ? "设置已保存。" : undefined} />
    <div className="two-columns"><form className="panel form" action={saveSettings}>
      <h2>网站基本信息</h2>
      <label>网站名称<input name="title" defaultValue={site.title} required maxLength={55} /></label>
      <label>爱情宣言<input name="declaration" defaultValue={site.declaration} required maxLength={100} /></label>
      <label>首页介绍<textarea name="intro" rows={3} maxLength={500} defaultValue={site.intro} /></label>
      <div className="form-grid"><label>恋爱开始日期<input type="date" name="since" defaultValue={site.since ?? ""} /></label>
        <label>网站时区<input name="timezone" defaultValue={site.timezone} required maxLength={80} /></label></div>
      <label>首页背景<select name="hero_id" defaultValue={site.hero_id ?? ""}><option value="">默认月亮插画</option>{images.map((asset) => <option value={asset.id} key={asset.id}>{asset.name}</option>)}</select></label>
      <label>背景音乐<select name="music_id" defaultValue={site.music_id ?? ""}><option value="">关闭</option>{sounds.map((asset) => <option value={asset.id} key={asset.id}>{asset.name}</option>)}</select></label>
      <p className="muted">背景、音乐和头像可从已上传的独立公开媒体中选择。</p>
      <button className="button primary"><Save size={15} /> 保存网站设置</button>
    </form><form className="panel form" action={saveAccount}>
      <h2>我的账号</h2>
      <label>昵称<input name="nickname" defaultValue={admin.nickname} required maxLength={40} /></label>
      <label>头像<select name="avatar_id" defaultValue={admin.avatar_id ?? ""}><option value="">默认图案</option>{images.map((asset) => <option value={asset.id} key={asset.id}>{asset.name}</option>)}</select></label>
      <label>邮箱<input name="email" type="email" autoComplete="username" defaultValue={admin.email} required maxLength={254} /></label>
      <label>当前密码（修改邮箱或密码时必填）<input name="current_password" type="password" autoComplete="current-password" maxLength={128} /></label>
      <label>新密码<input name="new_password" type="password" autoComplete="new-password" minLength={12} maxLength={128} /></label>
      <button className="button primary"><Save size={15} /> 保存账号设置</button>
    </form></div>
  </>;
}
