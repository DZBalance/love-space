import Link from "next/link";
import { PageIntro } from "@/components/shell";

export default function NotFound() {
  return <section className="container short-page"><PageIntro label="LOVE SPACE" title="没有找到这份回忆" description="它可能已被移除、设为私密，或需要通过好友分享打开。" /><Link className="button primary" href="/">回首页</Link></section>;
}
