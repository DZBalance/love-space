import { notFound } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import { unlockShare } from "@/app/actions";
import { Feedback, PageIntro } from "@/components/shell";
import { uuidPattern } from "@/lib/model";

export default async function Share({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();
  return <section className="container short-page"><PageIntro label="SHARED WITH YOU" title="好友分享" description="请输入分享这份回忆的人提供给你的密码。" />
    <form className="panel form narrow" action={unlockShare}><input type="hidden" name="id" value={id} /><Feedback error={(await searchParams).error} />
      <label>分享密码<input type="password" name="password" maxLength={128} required autoComplete="current-password" /></label><button className="button primary"><LockKeyhole size={16} /> 打开分享</button>
    </form></section>;
}
