import Link from "next/link";
import { LogOut } from "lucide-react";
import { logout } from "@/app/actions";
import { requireAdmin } from "@/lib/auth";
import { NavigationMenu } from "@/components/navigation-menu";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return <section className="container content-page admin-page"><div className="admin-bar">
    <Link className="admin-name" href="/admin">管理中心 <span>{admin.nickname}</span></Link>
    <nav aria-label="管理导航" className="admin-nav"><Link href="/admin">回忆</Link><Link href="/admin/settings">设置</Link><Link href="/admin/shares">好友分享</Link><Link href="/admin/guests">访客互动</Link><Link href="/letters">情书</Link><Link href="/together">情侣互动</Link>
      <NavigationMenu variant="admin" /></nav>
    <form action={logout}><button className="button subtle"><LogOut size={15} /> 退出</button></form>
  </div>{children}</section>;
}
