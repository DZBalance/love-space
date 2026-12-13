import { Heart, LockKeyhole } from "lucide-react";
import { redirect } from "next/navigation";
import { login } from "@/app/actions";
import { Feedback, PageIntro } from "@/components/shell";
import { viewer } from "@/lib/auth";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; updated?: string }> }) {
  if ((await viewer()).admin) redirect("/admin");
  const query = await searchParams;
  return <section className="container short-page"><PageIntro label="OUR CORNER" title="我们的角落" description="用你的管理员账号打开这扇门。" />
    <form className="panel form narrow" action={login}>
      <Feedback error={query.error} success={query.updated ? "账号已更新，请使用新凭证登录。" : undefined} />
      <label>邮箱<input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
      <label>密码<input name="password" type="password" autoComplete="current-password" required maxLength={128} /></label>
      <button className="button primary" type="submit"><LockKeyhole size={16} /> 登录</button><Heart className="form-decoration" size={17} strokeWidth={1.4} aria-hidden />
    </form></section>;
}
