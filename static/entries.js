export const kinds = {
  photo: { label: "照片", icon: "▣" },
  diary: { label: "日记", icon: "✎" },
  event: { label: "时间轴", icon: "✧" },
  anniversary: { label: "纪念日", icon: "♡" },
  trip: { label: "旅行", icon: "✦" },
  video: { label: "视频", icon: "▷" },
  audio: { label: "语音", icon: "♫" }
};

export const defaults = {
  declaration: "因为是你，宇宙才有了意义。",
  intro: "在浩瀚宇宙的角落里，我们留下一点光，把并肩走过的日子慢慢收藏。",
  names: "两个人的小宇宙",
  since: ""
};

const maxFileSize = 25 * 1024 * 1024;
const safeTypes = new Set([
  "image/avif", "image/gif", "image/jpeg", "image/png", "image/webp",
  "video/mp4", "video/quicktime", "video/webm",
  "audio/aac", "audio/flac", "audio/mp4", "audio/mpeg", "audio/ogg", "audio/wav", "audio/webm"
]);

function isDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function bounded(value, length, fallback = "") {
  return typeof value === "string" ? value.trim().slice(0, length) : fallback;
}

export function cleanSettings(settings = {}) {
  return {
    declaration: bounded(settings.declaration, 100, defaults.declaration),
    intro: bounded(settings.intro, 500, defaults.intro),
    names: bounded(settings.names, 80, defaults.names),
    since: isDate(settings.since) ? settings.since : ""
  };
}

export function cleanEntry(entry) {
  if (!entry || typeof entry.id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(entry.id) ||
      !Object.hasOwn(kinds, entry.kind) || !isDate(entry.date) || !bounded(entry.title, 120)) {
    throw new Error("回忆的标题、类型或日期无效。");
  }
  return {
    id: entry.id, kind: entry.kind, date: entry.date, title: bounded(entry.title, 120),
    body: bounded(entry.body, 12000), location: bounded(entry.location, 120),
    annual: entry.kind === "anniversary" && entry.annual === true
  };
}

export function checkMedia(blob) {
  if (!safeTypes.has(blob.type)) throw new Error("请选择常用的照片、音频或视频格式。");
  if (!blob.size || blob.size > maxFileSize) throw new Error("单个文件大小须在 1 字节到 25 MB 之间。");
  return blob;
}

export function readPublic(data) {
  if (!data || !Array.isArray(data.entries)) throw new Error("公开纪念册的数据格式有误。");
  const entries = data.entries.map((entry) => {
    const row = cleanEntry(entry);
    const media = entry.media;
    if (media && typeof media.path === "string" &&
        /^public-media\/(?:[\w-]+\/)*[\w.-]+\.(?:avif|gif|jpe?g|png|webp|mp4|mov|webm|aac|flac|m4a|mp3|ogg|wav)$/i.test(media.path) &&
        safeTypes.has(media.type)) row.media = { path: media.path, type: media.type };
    return row;
  });
  return { settings: cleanSettings(data.settings ?? {}), entries };
}

export function localDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((value) => String(value).padStart(2, "0")).join("-");
}

export function daysBetween(start, end) {
  return Math.round((Date.parse(end) - Date.parse(start)) / 86400000);
}

export function nextAnniversary(entry, today) {
  if (!entry.annual) return entry.date;
  const [, month, day] = entry.date.split("-").map(Number);
  const year = Number(today.slice(0, 4));
  const occurrence = (y) => new Date(Date.UTC(y, month - 1, Math.min(day, new Date(Date.UTC(y, month, 0)).getUTCDate()))).toISOString().slice(0, 10);
  const initial = occurrence(year);
  return initial < today ? occurrence(year + 1) : initial;
}

export function mediaFromBackup(encoded) {
  if (typeof encoded !== "string" || encoded.length > maxFileSize * 1.34 + 100) throw new Error("备份中的媒体文件过大。");
  const parts = /^data:([^;]+);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(encoded);
  if (!parts || !safeTypes.has(parts[1])) throw new Error("备份中的媒体格式无效。");
  const buffer = Uint8Array.from(atob(parts[2]), (character) => character.charCodeAt(0));
  return checkMedia(new Blob([buffer], { type: parts[1] }));
}
