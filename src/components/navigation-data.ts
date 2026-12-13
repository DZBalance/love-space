export const primaryLinks = [
  { href: "/photos", label: "照片墙", icon: "camera" },
  { href: "/diary", label: "恋爱日记", icon: "book" },
  { href: "/timeline", label: "时间轴", icon: "orbit" },
  { href: "/trips", label: "旅行", icon: "map" },
  { href: "/anniversaries", label: "纪念日", icon: "heart" }
] as const;

export const adminTools = [
  { href: "/admin/devices", label: "登录设备" },
  { href: "/admin/logs", label: "私密访问记录" },
  { href: "/admin/trash", label: "回收站" },
  { href: "/admin/data", label: "数据备份" }
] as const;
