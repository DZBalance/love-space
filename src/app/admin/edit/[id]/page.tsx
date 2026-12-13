import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { updateAssetDownload } from "@/app/actions";
import { EntryForm } from "@/components/entry-form";
import { Feedback, PageIntro } from "@/components/shell";
import { Uploader } from "@/components/uploader";
import { requireAdmin } from "@/lib/auth";
import { assetsFor, memories, memory, tripStops } from "@/lib/content";
import { kindLabels, mediaUrl } from "@/lib/model";
import { siteDate } from "@/lib/mutations";

export default async function Edit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const row = await memory(id);
  if (!row) notFound();
  const [today, albums, assets, query, stops] = await Promise.all([siteDate(), memories({ kinds: ["album"], limit: 1000 }), assetsFor(id), searchParams, row.kind === "trip" ? tripStops(id) : []]);
  return <><PageIntro label="EDIT MEMORY" title={"编辑" + kindLabels[row.kind]} /><Feedback error={query.error} success={query.saved ? "已保存。" : undefined} />
    <Link className="text-link preview-link" href={"/memory/" + id}>查看内容 <ArrowUpRight size={16} /></Link>
    <div className="two-columns editor"><EntryForm row={row} kind={row.kind} today={today} albums={albums} stops={stops} /><div className="editor-column"><Uploader memoryId={id} kind={row.kind} />
      {assets.length > 0 && <div className="panel record-list"><h2 className="list-heading">已上传文件</h2>{assets.map((asset) =>
        <article className="record" key={asset.id}><div><a className="text-link" href={mediaUrl(asset.id, true)}><strong>{asset.name}</strong></a><small>{Math.ceil(Number(asset.bytes) / 1024)} KB · {asset.allow_download ? "允许原文件下载" : "禁用原文件下载"}</small></div>
          <form action={updateAssetDownload}><input type="hidden" name="id" value={asset.id} /><input type="hidden" name="memory_id" value={id} /><button className="button subtle" name="allowed" value={asset.allow_download ? "no" : "yes"}>{asset.allow_download ? "禁用下载" : "允许下载"}</button></form></article>)}</div>}
    </div></div>
  </>;
}
