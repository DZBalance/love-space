import { PageIntro } from "@/components/shell";
import { Uploader } from "@/components/uploader";
import { requireAdmin } from "@/lib/auth";
import { memories } from "@/lib/content";
import { siteDate } from "@/lib/mutations";

export default async function Batch() {
  await requireAdmin();
  const [today, albums] = await Promise.all([siteDate(), memories({ kinds: ["album"], limit: 1000 })]);
  return <><PageIntro label="PHOTO IMPORT" title="添加多张照片" /><div className="editor-column"><Uploader today={today} albums={albums} /></div></>;
}
