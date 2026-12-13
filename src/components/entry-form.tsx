import Link from "next/link";
import { Save } from "lucide-react";
import { saveEntry, trashEntry } from "@/app/actions";
import { kindLabels, milestones, visibilityLabels, type Kind, type Memory, type TripLocation } from "@/lib/model";

export function EntryForm({ kind, row, today, albums, stops = [] }: { kind: Kind; row?: Memory; today: string; albums: Memory[]; stops?: TripLocation[] }) {
  const returnTo = row ? "/admin/edit/" + row.id : "/admin/new/" + kind;
  return <div className="editor-column"><form className="panel form" action={saveEntry}>
    <input type="hidden" name="returnTo" value={returnTo} /><input type="hidden" name="kind" value={kind} />{row && <input type="hidden" name="id" value={row.id} />}
    <label>标题<input name="title" defaultValue={row?.title} maxLength={120} required /></label>
    <div className="form-grid">
      <label>{kind === "photo" ? "拍摄日期" : kind === "trip" ? "开始日期" : "日期"}<input type="date" name="happened_on" defaultValue={row?.happened_on || today} required /></label>
      {kind === "trip" && <label>结束日期<input type="date" name="ends_on" defaultValue={row?.ends_on || ""} /></label>}
      <label>可见范围<select name="visibility" defaultValue={row?.visibility ?? "private"}>{Object.entries(visibilityLabels).map(([value, text]) => <option value={value} key={value}>{text}</option>)}</select></label>
      <label>{kind === "event" ? "事件类型" : "分类"}<input name="category" defaultValue={row?.category} maxLength={60} list={kind === "event" ? "milestones" : undefined} /></label>
      {kind === "event" && <datalist id="milestones">{milestones.map((milestone) => <option key={milestone} value={milestone} />)}</datalist>}
      <label>标签（用逗号分隔）<input name="tags" defaultValue={row?.tags.join(", ")} maxLength={720} /></label>
      {kind === "photo" && <><label>相册<select name="album_id" defaultValue={row?.album_id ?? ""}><option value="">独立照片</option>{albums.map((album) => <option key={album.id} value={album.id}>{album.title}</option>)}</select></label>
        <label>排序（越小越靠前）<input type="number" name="position" min={-100000} max={100000} defaultValue={row?.position ?? 0} /></label></>}
    </div>
    <label>{kind === "photo" || kind === "album" ? "描述" : "正文"}（支持 Markdown）<textarea name="body" rows={8} defaultValue={row?.body} maxLength={20000} /></label>
    {kind === "trip" && <><label>旅行地点<input name="location" defaultValue={row?.location} maxLength={150} /></label>
      <label>地图地点名称（每行一处）<textarea name="locations" defaultValue={stops.map((stop) => stop.latitude === null ? stop.name : [stop.name, stop.latitude, stop.longitude].join(" | ")).join("\n")} rows={4} /></label>
      <p className="muted">默认只保存地点名称。若要加概略标记，填写「地点 | 纬度 | 经度」，经纬度各最多一位小数。</p>
      <label className="check"><input type="checkbox" name="map_consent" defaultChecked={stops.some((stop) => stop.latitude !== null)} /> 同意按旅行的可见范围展示这些概略坐标</label></>}
    {kind === "anniversary" && <><label className="check"><input type="checkbox" name="annual" defaultChecked={row?.metadata.annual ?? true} /> 每年重复</label>
      <label>当天的惊喜（支持 Markdown）<textarea name="surprise" defaultValue={row?.metadata.surprise} maxLength={4000} rows={3} /></label></>}
    {kind === "photo" && <label className="check"><input type="checkbox" name="featured" defaultChecked={row?.featured} /> 首页与年度回顾精选照片</label>}
    {row?.visibility === "password_protected" && <Link className="text-link" href={"/admin/shares?target=" + row.id}>管理这份回忆的好友分享</Link>}
    <button className="button primary"><Save size={16} /> {row ? "保存修改" : "创建" + kindLabels[kind]}</button>
  </form>
  {row && <form className="panel deletion" action={trashEntry}><input type="hidden" name="id" value={row.id} /><button className="button danger">移入回收站</button></form>}</div>;
}
