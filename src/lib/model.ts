export const kinds = ["photo", "album", "diary", "anniversary", "video", "audio", "event", "trip"] as const;
export type Kind = typeof kinds[number];
export type Visibility = "public" | "private" | "password_protected";
export const visibilityLabels: Record<Visibility, string> = { public: "公开", private: "私密", password_protected: "密码保护" };
export const kindLabels: Record<Kind, string> = {
  photo: "照片", album: "相册", diary: "日记", anniversary: "纪念日", video: "视频", audio: "语音", event: "时间轴", trip: "旅行"
};
export const kindPaths: Record<Kind, string> = {
  photo: "/photos", album: "/photos", diary: "/diary", anniversary: "/anniversaries",
  video: "/videos", audio: "/voices", event: "/timeline", trip: "/trips"
};
export type Memory = {
  id: string; kind: Kind; title: string; body: string; visibility: Visibility;
  happened_on: string; ends_on: string | null; category: string; tags: string[];
  location: string; metadata: { annual?: boolean; surprise?: string; locations?: string[] };
  featured: boolean; position: number; created_at: Date; updated_at: Date; deleted_at: Date | null;
  cover_id: string | null; album_id?: string | null; likes?: number;
};
export type Asset = {
  id: string; memory_id: string; role: string; name: string; mime: string; bytes: number;
  object_key: string; preview_key: string | null; allow_download: boolean; created_at: Date;
};
export type Settings = {
  title: string; declaration: string; intro: string; since: string | null; timezone: string;
  hero_id: string | null; music_id: string | null;
};
export type Admin = { id: string; slot: number; email: string; nickname: string; avatar_id: string | null; session_id: string };
export type Viewer = { admin: Admin | null; visitorHash: string | null };
export type GuestMessage = { id: string; kind: string; author_name: string; body: string; status: string; created_at: Date };
export type TripLocation = { name: string; latitude: string | number | null; longitude: string | number | null };
export const milestones = ["相识", "表白", "第一次约会", "第一次旅行", "第一次看电影", "第一次送礼物"];

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function dateInZone(timezone: string, date = new Date()) {
  const pieces = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  return ["year", "month", "day"].map((type) => pieces.find((piece) => piece.type === type)?.value).join("-");
}

export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
}

export function anniversaryOn(date: string, today: string, annual: boolean) {
  if (!annual || date > today) return date;
  const year = Number(today.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const occurrence = (targetYear: number) => {
    const last = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
    return new Date(Date.UTC(targetYear, month - 1, Math.min(last, day))).toISOString().slice(0, 10);
  };
  const thisYear = occurrence(year);
  return thisYear < today ? occurrence(year + 1) : thisYear;
}

export function mediaUrl(id: string, download = false) {
  return "/api/media/" + id + (download ? "?download=1" : "");
}
