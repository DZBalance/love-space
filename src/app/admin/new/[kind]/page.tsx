import { notFound } from "next/navigation";
import { EntryForm } from "@/components/entry-form";
import { Feedback, PageIntro } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";
import { memories } from "@/lib/content";
import { kindLabels, kinds } from "@/lib/model";
import { siteDate } from "@/lib/mutations";

export default async function New({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ error?: string }> }) {
  await requireAdmin();
  const { kind } = await params;
  const typed = kinds.find((item) => item === kind);
  if (!typed) notFound();
  const [today, albums, query] = await Promise.all([siteDate(), memories({ kinds: ["album"], limit: 1000 }), searchParams]);
  return <><PageIntro label="NEW MEMORY" title={"创建" + kindLabels[typed]} description="保存后可上传媒体附件。" /><Feedback error={query.error} /><EntryForm kind={typed} today={today} albums={albums} /></>;
}
