import Link from "next/link";
import { ArrowUpRight, MoonStar, Sparkles } from "lucide-react";
import { viewer } from "@/lib/auth";
import { settings } from "@/lib/content";
import { NavigationMenu } from "@/components/navigation-menu";
import { primaryLinks } from "@/components/navigation-data";

export function Brand({ title }: { title: string }) {
  return <Link className="brand" href="/" aria-label={title + " 首页"}><span className="brand-mark"><MoonStar size={21} strokeWidth={1.45} /></span><span>{title}</span></Link>;
}

export async function Header() {
  const [site, { admin }] = await Promise.all([settings(), viewer()]);
  return <header className="site-header"><div className="header-inner">
    <Brand title={site.title} />
    <nav className="main-nav" aria-label="网站导航">
      <Link href="/">首页</Link>
      {primaryLinks.map(({ href, label }) => <Link href={href} key={href}>{label}</Link>)}
      <NavigationMenu variant="site" admin={Boolean(admin)} />
    </nav>
    <Link className="header-admin" href={admin ? "/admin" : "/login"} aria-label={admin ? "管理中心" : "我们的角落"}><Sparkles size={15} /> <span>{admin ? "管理中心" : "我们的角落"}</span><ArrowUpRight size={13} className="header-arrow" /></Link>
  </div></header>;
}

export async function Footer() {
  const site = await settings();
  return <footer className="site-footer"><div className="footer-inner"><Brand title={site.title} /><p>A LITTLE UNIVERSE, JUST FOR YOU.</p><Link href="/guestbook">访客留言 <ArrowUpRight size={13} /></Link></div></footer>;
}

export function PageIntro({ label, title, description }: { label: string; title: string; description?: string }) {
  return <div className="page-intro"><span className="eyebrow"><Sparkles size={15} /> {label}</span><h1>{title}</h1>{description && <p>{description}</p>}</div>;
}

export function Feedback({ error, success }: { error?: string; success?: string }) {
  if (!error && !success) return null;
  return <p role={error ? "alert" : "status"} className={error ? "feedback error" : "feedback"}>{error ?? success}</p>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty"><MoonStar size={25} strokeWidth={1.3}/><p>{children}</p></div>;
}
