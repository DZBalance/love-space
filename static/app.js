import { cleanEntry, cleanSettings, daysBetween, defaults, kinds, localDate, mediaFromBackup, nextAnniversary, readPublic } from "./entries.js";
import { getSettings, importEntries, listEntries, putEntry, putSettings, removeEntry } from "./storage.js";
import { mountAlbum } from "./album.js";
import { preparePhoto, photoTypes } from "./photo.js";

const view = document.querySelector("#view");
const pages = {
  photos: ["photo", "照片墙", "平凡的日子，也值得用一张照片留住。"],
  diary: ["diary", "恋爱日记", "把想说的话写进一起度过的日子里。"],
  timeline: ["event", "恋爱时间轴", "从第一次相识，到越来越熟悉的日常。"],
  anniversaries: ["anniversary", "纪念日", "有些日子，想一起过很多年。"],
  trips: ["trip", "旅行记录", "给每一段一起走过的路留一张明信片。"],
  videos: ["video", "视频回忆", "把那些想再看一眼的时刻留住。"],
  voices: ["audio", "语音回忆", "这里收藏了想再听一遍的声音。"]
};
const publicPages = {
  photo: "photos", diary: "diary", event: "timeline", anniversary: "anniversaries", trip: "trips", video: "videos", audio: "voices"
};
const publicData = fetch("./public-content.json").then((response) => {
  if (!response.ok) throw new Error();
  return response.json();
}).then(readPublic).catch(() => ({ settings: defaults, entries: [], unavailable: true }));
let generation = 0;
let flash = "";
let closeAlbum;

function el(tag, attributes, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes ?? {})) {
    if (value === false || value == null) continue;
    if (name.startsWith("on")) element.addEventListener(name.slice(2), value);
    else element.setAttribute(name, value === true ? "" : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child != null && child !== false) element.append(child instanceof Node ? child : String(child));
  }
  return element;
}

const link = (url, text, style = "text-link") => el("a", { href: url, class: style }, text);
const button = (text, style = "subtle", attributes = {}) => el("button", { class: "button " + style, ...attributes }, text);
const section = (className, ...children) => el("section", { class: "container " + className }, children);
const heading = (title, intro, eyebrow) => el("div", { class: "page-intro" },
  eyebrow && el("span", { class: "eyebrow" }, eyebrow), el("h1", {}, title), intro && el("p", {}, intro));
const empty = (text) => el("div", { class: "empty" }, el("span", { "aria-hidden": "true" }, "☾"), el("p", {}, text));
const memoryPath = (entry, local) => "#/" + (local ? "notebook/" : "") + "entry/" + entry.id;
const dateText = (date) => el("time", { datetime: date }, date);
const sorted = (rows) => [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

function mediaUrl(media) {
  return media instanceof Blob ? URL.createObjectURL(media) : "./" + media.path;
}

function card(entry, local) {
  const kind = kinds[entry.kind];
  const preview = entry.media?.type.startsWith("image/")
    ? el("img", { src: mediaUrl(entry.media), alt: "", loading: "lazy", decoding: "async" })
    : el("span", { "aria-hidden": "true", class: "memory-symbol" }, kind.icon);
  return el("a", { class: "memory-card", href: memoryPath(entry, local) },
    el("div", { class: "memory-image memory-" + entry.kind }, preview),
    el("div", { class: "memory-caption" }, el("div", { class: "memory-date" }, dateText(entry.date), " · ", kind.label), el("h3", {}, entry.title)),
    el("span", { class: "card-arrow", "aria-hidden": "true" }, "↗"));
}

function cards(entries, local = false) {
  return el("div", { class: "cards" }, entries.map((entry) => card(entry, local)));
}

function collectionPart(title, entries, url, label) {
  return section("home-section",
    el("div", { class: "section-heading" }, el("h2", {}, title), link(url, label)),
    entries.length ? cards(entries) : empty("已发布的回忆会出现在这里。"));
}

function closestAnniversary(entries) {
  const today = localDate();
  return entries.filter((entry) => entry.kind === "anniversary")
    .map((entry) => ({ entry, date: nextAnniversary(entry, today) }))
    .filter((item) => item.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}

function home({ settings, entries }) {
  const latest = sorted(entries);
  const photo = latest.filter((entry) => entry.kind === "photo").slice(0, 3);
  const days = settings.since ? Math.max(0, daysBetween(settings.since, localDate())) : null;
  const next = closestAnniversary(latest);
  return [
    el("section", { class: "hero" },
      el("div", { class: "hero-art", "aria-hidden": "true" }),
      el("div", { class: "hero-shade", "aria-hidden": "true" }),
      el("div", { class: "hero-inner" }, el("div", { class: "hero-copy" },
        el("span", { class: "eyebrow hero-kicker" }, "✦ A LITTLE UNIVERSE, JUST FOR YOU."),
        el("h1", {}, "Love Space", el("span", {}, ".")),
        el("p", { class: "declaration" }, settings.declaration),
        el("p", { class: "hero-intro" }, settings.intro),
        el("div", { class: "hero-actions" },
          button("进入我们的宇宙 ↓", "primary", { type: "button", onclick: () => {
            const target = document.querySelector("#universe");
            target.focus({ preventScroll: true });
            target.scrollIntoView();
          } }),
          link("#/diary", "读我们的故事", "button outline"))),
      el("div", { class: "hero-stars", "aria-hidden": "true" }, el("span", {}, "✦"), el("span", {}, "✧"), el("span", {}, "✦")))),
    el("section", { class: "keepsake-band", id: "universe", tabindex: "-1", "aria-label": "关于我们" },
      el("div", { class: "container keepsake-inner" },
        el("div", { class: "couple-strip" }, el("div", { class: "avatars", "aria-hidden": "true" },
          el("span", { class: "avatar" }, "☾"), el("span", { class: "avatar" }, "♡")), el("p", {}, settings.names)),
        el("div", { class: "stat" }, el("span", { class: "eyebrow" }, "相伴的日子"),
          el("p", {}, days == null ? "等待设定" : [el("strong", {}, days.toLocaleString("zh-CN")), " 天"])),
        el("a", { class: "stat next-anniversary", href: next ? memoryPath(next.entry, false) : "#/anniversaries" },
          el("div", {}, el("span", { class: "eyebrow" }, "下一个纪念日"),
            el("p", {}, next ? next.entry.title + " · " + countdown(next.date) : "查看纪念日"))))),
    collectionPart("用照片收藏时光", photo, "#/photos", "去照片墙 ↗"),
    el("div", { class: "home-recent" }, collectionPart("最近的回忆", latest.filter((entry) => entry.kind !== "photo").slice(0, 3), "#/timeline", "浏览时间轴 ↗")),
    section("public-extra", link("#/trips", "旅行"), link("#/videos", "视频"), link("#/voices", "语音"))
  ];
}

function countdown(date) {
  const remaining = daysBetween(localDate(), date);
  return remaining === 0 ? "就在今天" : remaining > 0 ? "还有 " + remaining + " 天" : "已过去 " + -remaining + " 天";
}

function collection(page, entries) {
  const [kind, title, intro] = page;
  const rows = sorted(entries.filter((entry) => entry.kind === kind));
  if (kind === "photo") {
    const album = el("div", { class: "pair-album" });
    closeAlbum = mountAlbum(album, { el, button, link, input, label, show, feedback, withSubmission });
    return section("content-page", heading(title, intro), album,
      rows.length ? [el("h2", { class: "public-photo-title" }, "公开照片"), cards(rows)] : null);
  }
  if (kind === "event") rows.reverse();
  const listing = kind === "anniversary" ? el("div", { class: "anniversary-grid" }, rows.map((row) => {
    const date = nextAnniversary(row, localDate());
    return el("a", { class: "panel anniversary-card", href: memoryPath(row, false) },
      dateText(date), el("h2", {}, row.title), el("p", {}, countdown(date)));
  })) : cards(rows);
  return section("content-page", heading(title, intro), rows.length ? listing : empty("这里还没有公开回忆。"));
}

function detail(row, local) {
  if (!row) return section("short-page", heading("没有找到这份回忆"), link(local ? "#/notebook" : "#/", "返回"));
  let media;
  if (row.media) {
    const { type } = row.media;
    const src = mediaUrl(row.media);
    if (type.startsWith("image/")) media = el("img", { class: "entry-photo", src, alt: row.title });
    if (type.startsWith("video/")) media = el("video", { src, controls: true, playsinline: true, preload: "metadata" });
    if (type.startsWith("audio/")) media = el("audio", { src, controls: true, preload: "metadata" });
  }
  return section("content-page detail-page",
    el("div", { class: "detail-toolbar" }, link(local ? "#/notebook" : "#/" + publicPages[row.kind], "← 返回"),
      local && link("#/notebook/edit/" + row.id, "编辑", "button subtle")),
    el("article", { class: "panel paper" + (row.kind === "diary" ? " diary-paper" : "") },
      el("div", { class: "eyebrow" }, kinds[row.kind].label + " · ", dateText(row.date)),
      el("h1", {}, row.title),
      row.kind === "anniversary" && el("p", { class: "location" }, countdown(nextAnniversary(row, localDate()))),
      row.location && el("p", { class: "location" }, "地点 · " + row.location),
      row.body && el("p", { class: "entry-body" }, row.body),
      media && el("figure", { class: "player" }, media)));
}

function feedback() {
  return el("p", { role: "status", class: "feedback", hidden: true });
}

function show(status, message, error = false) {
  status.hidden = false;
  status.classList.toggle("error", error);
  status.textContent = message;
}

function input(name, attributes = {}) {
  return el("input", { name, ...attributes });
}

function label(text, field) {
  return el("label", {}, text, field);
}

function withSubmission(form, status, task) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = form.querySelector("[type='submit']");
    submit.disabled = true;
    try { await task(new FormData(form)); }
    catch (error) { show(status, error?.name === "QuotaExceededError" ? "浏览器存储空间不足，请先导出备份。" : error?.message || "操作未完成，请重试。", true); }
    finally { submit.disabled = false; }
  });
  return form;
}

function go(hash, message = "") {
  flash = message;
  if (location.hash === hash) void render();
  else location.hash = hash;
}

function editor(row, loaded, initialKind = "diary") {
  const status = feedback();
  const kind = el("select", { name: "kind" }, Object.entries(kinds).map(([value, { label }]) =>
    el("option", { value, selected: value === (row?.kind ?? initialKind) }, label)));
  const file = input("file", { type: "file" });
  const clearMedia = row?.media && el("label", { class: "check" }, input("removeMedia", { type: "checkbox" }), "移除原附件");
  const form = el("form", { class: "panel form" }, status,
    label("标题", input("title", { value: row?.title, required: true, maxlength: 120 })),
    el("div", { class: "form-grid" }, label("类型", kind),
      label("日期", input("date", { type: "date", required: true, value: row?.date ?? localDate() }))),
    label("地点（选填）", input("location", { value: row?.location, maxlength: 120 })),
    label("正文", el("textarea", { name: "body", rows: 7, maxlength: 12000 }, row?.body ?? "")),
    el("label", { class: "check" }, input("annual", { type: "checkbox", checked: row?.annual }), "每年重复（纪念日）"),
    label(row?.media ? "更换附件（25 MB 以内）" : "添加照片、音频或视频（25 MB 以内）", file), clearMedia,
    button("保存回忆", "primary", { type: "submit" }));
  const annual = form.querySelector("[name='annual']").parentElement;
  const updateAnnual = () => {
    annual.hidden = kind.value !== "anniversary";
    file.accept = kind.value === "photo" ? photoTypes : "image/*,audio/*,video/*,.heic,.heif";
    file.required = kind.value === "photo" && !row?.media;
  };
  kind.addEventListener("change", updateAnnual);
  updateAnnual();
  withSubmission(form, status, async (data) => {
    const entry = cleanEntry({
      ...Object.fromEntries(data), id: row?.id ?? crypto.randomUUID(),
      annual: data.has("annual")
    });
    const attachment = data.get("file");
    if (attachment.name) {
      show(status, "正在处理附件…");
      entry.media = await preparePhoto(attachment, false);
    }
    else if (row?.media && !data.has("removeMedia")) entry.media = row.media;
    if (entry.kind === "photo" && !entry.media?.type.startsWith("image/")) throw new Error("请添加一张照片。");
    await putEntry(entry);
    go(memoryPath(entry, true));
  });
  const remove = row && el("details", { class: "panel message delete-entry" }, el("summary", {}, "删除回忆"),
    el("p", {}, "这会删除此浏览器中保存的回忆和附件。"),
    button("确认删除", "danger", { type: "button", onclick: async () => {
      try { await removeEntry(row.id); go("#/notebook", "回忆已删除。"); }
      catch (error) { show(status, error?.message || "无法删除，请重试。", true); }
    } }));
  return section("short-page", link("#/notebook", "← 返回手账"),
    heading(loaded ? "编辑回忆" : "写一份回忆", "只保存到当前浏览器，不会上传到双人相册。"), form, remove);
}

function download(name, data) {
  const address = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  const anchor = el("a", { href: address, download: name });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(address), 30000);
}

function encodeMedia(media) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("无法读取备份中的媒体。"));
    reader.readAsDataURL(media);
  });
}

function backupTools(entries, settings) {
  const status = feedback();
  const file = input("backup", { type: "file", accept: ".json,application/json", required: true });
  const restore = el("form", { class: "action-row" }, label("选择手账备份", file), button("合并导入", "subtle", { type: "submit" }));
  withSubmission(restore, status, async (form) => {
    const backup = form.get("backup");
    if (backup.size > 80 * 1024 * 1024) throw new Error("备份不能超过 80 MB。");
    let data;
    try { data = JSON.parse(await backup.text()); }
    catch { throw new Error("无法读取这个 JSON 备份。"); }
    if (data?.version !== 1 || !Array.isArray(data.entries)) throw new Error("这不是支持的 LOVE SPACE 手账备份。");
    const rows = data.entries.map((item) => {
      const row = cleanEntry(item);
      if (item.media) row.media = mediaFromBackup(item.media);
      return row;
    });
    if (new Set(rows.map((row) => row.id)).size !== rows.length) throw new Error("备份包含重复的回忆编号。");
    await importEntries(rows, data.settings ? cleanSettings(data.settings) : null);
    go("#/notebook", "已导入 " + rows.length + " 条回忆。");
  });
  return el("details", { class: "panel message notebook-tools" }, el("summary", {}, "备份与恢复"), status,
    el("p", { class: "muted" }, "备份包含正文和媒体。只在自己信任的设备上保存或导入。导入时相同编号的回忆会更新。"),
    button("导出本地手账", "subtle", { type: "button", onclick: async (event) => {
      const control = event.currentTarget;
      control.disabled = true;
      try {
        const bytes = entries.reduce((total, entry) => total + (entry.media?.size ?? 0), 0);
        const text = JSON.stringify(entries.map(cleanEntry));
        if (bytes * 1.34 + new Blob([text]).size > 79 * 1024 * 1024) throw new Error("手账过大，当前备份上限为 80 MB。");
        const rows = await Promise.all(entries.map(async ({ media, ...row }) => media ? { ...row, media: await encodeMedia(media) } : row));
        download("love-space-notebook.json", { version: 1, entries: rows, settings });
        show(status, "手账已导出。");
      } catch (error) { show(status, error?.message || "导出失败。", true); }
      finally { control.disabled = false; }
    } }), restore);
}

function notebookSettings(settings) {
  const status = feedback();
  const form = el("form", { class: "form" }, status,
    label("彼此的昵称", input("names", { value: settings.names, maxlength: 80 })),
    label("我们在一起的日期", input("since", { value: settings.since, type: "date" })),
    label("给彼此的一句话", input("declaration", { value: settings.declaration, maxlength: 100 })),
    button("保存手账设置", "primary", { type: "submit" }));
  withSubmission(form, status, async (data) => {
    await putSettings(cleanSettings({ ...settings, ...Object.fromEntries(data) }));
    go("#/notebook", "手账设置已保存。");
  });
  return el("details", { class: "panel message notebook-tools" }, el("summary", {}, "手账设置"), form);
}

function notebook(entries, settings) {
  const search = input("search", { type: "search", placeholder: "搜索回忆", "aria-label": "搜索回忆", maxlength: 120 });
  const filter = el("select", { "aria-label": "回忆类型" }, el("option", { value: "" }, "所有类型"),
    Object.entries(kinds).map(([value, { label }]) => el("option", { value }, label)));
  const list = el("div", { class: "notebook-list" });
  const refresh = () => {
    const term = search.value.trim().toLocaleLowerCase();
    const rows = sorted(entries).filter((entry) => (!filter.value || filter.value === entry.kind) &&
      (!term || (entry.title + " " + entry.body + " " + entry.location).toLocaleLowerCase().includes(term)));
    for (const image of list.querySelectorAll("img")) {
      URL.revokeObjectURL(image.src);
    }
    list.replaceChildren(rows.length ? cards(rows, true) : empty(entries.length ? "没有找到匹配的回忆。" : "写下你的第一份回忆吧。"));
  };
  search.addEventListener("input", refresh);
  filter.addEventListener("change", refresh);
  refresh();
  const relation = settings.since ? " · 相伴 " + Math.max(0, daysBetween(settings.since, localDate())) + " 天" : "";
  return section("content-page",
    heading("我的手账", "回忆仅保存在当前浏览器。换设备前，可以导出备份并在新设备导入。"),
    el("div", { class: "notebook-note" }, el("p", { class: "eyebrow" }, settings.names + relation),
      el("p", {}, settings.declaration)),
    flash && el("p", { class: "feedback", role: "status" }, flash),
    el("div", { class: "action-row" }, link("#/notebook/new", "写一份回忆", "button primary"), search, filter),
    list, notebookSettings(settings), backupTools(entries, settings));
}

async function render() {
  const current = ++generation;
  closeAlbum?.();
  closeAlbum = undefined;
  const route = (location.hash.startsWith("#/") ? location.hash.slice(2) : "").split("/");
  const [page, action, id] = route;
  let content;
  if (page === "notebook") {
    try {
      const [entries, settings] = await Promise.all([listEntries(), getSettings()]);
      if (current !== generation) return;
      const row = entries.find((entry) => entry.id === id);
      if (action === "new") content = editor(null, false, id === "photo" ? "photo" : "diary");
      else if (action === "edit" && row) content = editor(row, true);
      else if (action === "entry" || action === "edit") content = detail(row, true);
      else content = notebook(entries, settings ?? defaults);
    } catch {
      content = section("short-page", heading("暂时无法打开本地手账", "请在支持 IndexedDB 的浏览器窗口打开本站。"), link("#/", "返回首页"));
    }
  } else {
    const data = await publicData;
    if (current !== generation) return;
    if (!page) content = home(data);
    else if (Object.hasOwn(pages, page)) content = collection(pages[page], data.entries);
    else if (page === "entry") content = detail(data.entries.find((entry) => entry.id === action), false);
    else content = section("short-page", heading("没有找到这一页"), link("#/", "返回首页"));
    if (data.unavailable) content = [el("p", { class: "container feedback error", role: "status" }, "暂时无法载入已发布的回忆。"), content];
  }
  if (current !== generation) return;
  const priorUrls = [...view.querySelectorAll("[src^='blob:']")].map((item) => item.getAttribute("src"));
  view.replaceChildren(...[content].flat(Infinity));
  for (const url of priorUrls) {
    URL.revokeObjectURL(url);
  }
  flash = "";
  document.querySelectorAll("header nav a, .header-admin").forEach((item) => {
    if (item.getAttribute("href") === "#/" + page) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
  document.title = (view.querySelector("h1")?.textContent ?? "我们的小宇宙") + " · Love Space";
  window.scrollTo(0, 0);
}

document.querySelector(".skip-link").addEventListener("click", (event) => {
  event.preventDefault();
  document.querySelector("#main-content").focus();
});
window.addEventListener("hashchange", () => {
  void render().then(() => document.querySelector("#main-content").focus({ preventScroll: true }));
});
void render();
