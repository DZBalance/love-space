import type { Metadata } from "next";
import { Footer, Header } from "@/components/shell";
import "./site.css";

export const metadata: Metadata = {
  title: { default: "Love Space · 我们的小宇宙", template: "%s · Love Space" },
  description: "A little universe, just for you. 一起收藏两个人的日常。",
  icons: { icon: "/moon.png" }
};
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN"><body><a href="#main-content" className="skip-link">跳到正文</a><Header /><main id="main-content">{children}</main><Footer /></body></html>;
}
