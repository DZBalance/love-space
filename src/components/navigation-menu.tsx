"use client";

import Link from "next/link";
import { useRef } from "react";
import { BookOpen, Camera, ChevronDown, Heart, Map, Orbit } from "lucide-react";
import { adminTools, primaryLinks } from "./navigation-data";

const icons = { camera: Camera, book: BookOpen, orbit: Orbit, map: Map, heart: Heart };

export function NavigationMenu({ variant, admin = false }: { variant: "site" | "admin"; admin?: boolean }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const closeMenu = () => { menu.current?.removeAttribute("open"); };
  const siteItems = [
    ...primaryLinks.map((item) => ({ ...item, mobile: true })),
    { href: "/videos", label: "视频回忆" },
    { href: "/voices", label: "语音回忆" },
    { href: "/guestbook", label: "访客留言" },
    { href: "/year", label: "年度回顾" },
    ...(admin ? [{ href: "/together", label: "情侣互动" }, { href: "/letters", label: "私密情书" }] : [])
  ];
  const items = variant === "site" ? siteItems : adminTools;
  return <details ref={menu} className={variant === "site" ? "nav-more" : "admin-tools"}>
    <summary>{variant === "site" ? "更多" : "管理工具"}{variant === "site" && <ChevronDown size={13} />}</summary>
    <div className={variant === "site" ? "nav-popover" : "admin-popover"}>
      {items.map((item) => {
        const Icon = "icon" in item && item.icon ? icons[item.icon] : null;
        return <Link key={item.href} href={item.href}
          className={("mobile" in item && item.mobile ? "mobile-nav" : "")}
          onClick={closeMenu}>
          {Icon && <Icon size={15} />} {item.label}
        </Link>;
      })}
    </div>
  </details>;
}
