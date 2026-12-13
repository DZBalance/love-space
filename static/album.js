import config from "./album-config.js";
import { photoTypes, preparePhoto } from "./photo.js";

let connection;
function getClient() {
  return connection ??= import("./supabase.js").then(({ createClient }) =>
    createClient(config.url, config.key, {
      auth: { detectSessionInUrl: false, storage: sessionStorage, storageKey: "love-pair-" + new URL(config.url).hostname }
    }));
}

export function mountAlbum(root, { el, button, link, input, label, show, feedback, withSubmission }) {
  const local = link("#/notebook/new/photo", "仅存到我的手账", "button subtle");
  const title = el("h2", {}, "双人相册");
  const note = el("p", { class: "muted" }, config ?
    "用你们各自的账号登录。共享照片只对你们两人可见。" :
    "双人相册尚未连接云端。现在可以把照片存到本机手账，另一台设备暂时看不到。");
  const body = el("div");
  const status = feedback();
  root.append(el("div", { class: "pair-header" }, el("div", {}, title, note), local), body, status);
  if (!config) return;

  let client;
  let closed = false;
  let cleanup;
  let subscription;
  let version = 0;
  const clear = () => {
    version++;
    cleanup?.();
    cleanup = null;
    body.replaceChildren();
    root.append(status);
    status.hidden = true;
  };

  function login(reason) {
    if (closed) return;
    clear();
    if (reason) show(status, reason, true);
    const form = el("form", { class: "form panel pair-login" },
      label("登录名或邮箱", input("account", { type: "text", autocapitalize: "none",
        autocomplete: "username", spellcheck: "false", maxlength: 254, required: true })),
      label("密码", input("password", { type: "password", autocomplete: "current-password", required: true })),
      button("登录双人相册", "primary", { type: "submit" }));
    withSubmission(form, status, async (data) => {
      const account = data.get("account").trim().toLowerCase();
      const email = account.includes("@") ? account : account + "@love-space.invalid";
      const { data: result, error } = await client.auth.signInWithPassword({ email, password: data.get("password") });
      if (error) throw new Error(error.status === 429 ? "操作太频繁了，请稍后再试。" :
        "登录失败，请检查网络、登录名和密码。");
      if (!closed) gallery(result.user.id);
    });
    body.append(form, status);
  }

  function gallery(userID) {
    clear();
    const id = version;
    const active = () => !closed && id === version;
    const bucketName = "love-space-pair";
    const bucket = client.storage.from(bucketName);
    const grid = el("div", { class: "cards" });
    const picker = input("photo", { type: "file", accept: photoTypes, multiple: true, required: true });
    const caption = input("caption", { maxlength: 100, placeholder: "给这一天留句话" });
    const sync = feedback();
    const submit = button("上传到双人相册", "primary", { type: "submit" });
    const form = el("form", { class: "panel form pair-upload", hidden: true },
      label("选择照片（可多选）", picker), label("照片说明（选填）", caption),
      el("p", { class: "muted" }, "每张不超过 25 MB，支持 JPG、PNG、HEIC 等。上传前转为压缩 JPG，移除定位信息。"),
      submit);
    const exit = button("退出相册", "subtle", { type: "button", onclick: async () => {
      clear();
      show(status, "正在退出…");
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) login("退出未完成，请检查网络后重试，或关闭此标签页。");
      else login();
    } });
    const refresh = button("刷新照片", "subtle", { type: "button", onclick: () => load(false, true) });
    const more = button("查看更多", "subtle", { type: "button", hidden: true, onclick: () => load(true) });
    const empty = el("p", { class: "empty", hidden: true }, "相册还是空的，选一张两个人都喜欢的照片吧。");
    const viewer = el("dialog", { class: "pair-viewer", "aria-label": "查看大图" });
    const close = button("关闭", "subtle", { type: "button", onclick: () => viewer.close() });
    const tools = el("div", { class: "action-row pair-tools" }, refresh, exit);
    body.append(tools, form, status, sync, empty, grid, more, viewer);
    const cards = new Map();
    const urls = new Set();
    let loading = false;
    let queued = false;
    let busy = false;
    let loaded = false;

    async function preview(row, frame) {
      try {
        const [{ data, error }, info] = await Promise.all([
          bucket.createSignedUrl(row.path, 60), bucket.info(row.path)
        ]);
        if (!active()) return;
        if (error || new URL(data.signedUrl).origin !== config.url) throw new Error();
        const meta = info.data?.metadata;
        row.caption = typeof meta?.caption === "string" ? meta.caption.slice(0, 100) : "";
        // The byline is only a display hint. All access decisions are made by Storage RLS.
        const byline = meta?.author ? (meta.author === userID ? " · 我上传的" : " · 对方上传的") : "";
        row.description.replaceChildren(el("p", { class: "memory-date" }, row.date + byline));
        if (row.caption) row.description.append(el("h3", {}, row.caption));
        frame.setAttribute("aria-label", "查看大图 " + row.caption);
        const response = await fetch(data.signedUrl, { cache: "no-store", credentials: "omit", redirect: "error" });
        if (!response.ok) throw new Error();
        const blob = await response.blob();
        if (!active() || !frame.isConnected) return;
        const src = URL.createObjectURL(blob);
        urls.add(src);
        const image = el("img", { src, alt: row.caption || "双人相册照片", decoding: "async" });
        await image.decode();
        if (!active()) return;
        frame.replaceChildren(image);
        frame.onclick = () => {
          viewer.replaceChildren(close, image.cloneNode(), el("p", {}, row.caption));
          viewer.showModal();
        };
      } catch {
        if (!active()) return;
        frame.textContent = "照片加载失败，点此重试";
        frame.onclick = () => {
          frame.onclick = null;
          frame.textContent = "正在加载…";
          void preview(row, frame);
        };
      }
    }

    const observer = new IntersectionObserver((changes) => {
      for (const { target, isIntersecting } of changes) {
        if (!isIntersecting || !active()) continue;
        observer.unobserve(target);
        const row = cards.get(target.dataset.path);
        if (row) void preview(row, target);
      }
    }, { rootMargin: "200px" });
    function add(row, before) {
      if (cards.has(row.path)) return;
      const frame = el("button", { type: "button", class: "memory-image", "data-path": row.path,
        "aria-label": "查看大图 " + (row.caption || "") }, "正在加载…");
      row.date = new Date(row.uploaded_at).toLocaleDateString("zh-CN");
      row.description = el("div", { class: "memory-caption" }, el("p", { class: "memory-date" }, row.date));
      const card = el("article", { class: "memory-card" }, frame, row.description);
      cards.set(row.path, row);
      grid.insertBefore(card, before);
      observer.observe(frame);
    }

    async function load(append = false, manual = false) {
      if (!active()) return;
      if (loading) { queued = true; return; }
      loading = true;
      refresh.disabled = more.disabled = true;
      if (!loaded || manual) show(sync, "正在同步照片…");
      try {
        const [access, { data, error }] = await Promise.all([
          client.storage.getBucket(bucketName),
          bucket.list("", { limit: 13, offset: append ? cards.size : 0,
            sortBy: { column: "created_at", order: "desc" } })
        ]);
        if (!active()) return;
        if ([401, 403, 404].includes(Number(access.error?.statusCode ?? error?.statusCode))) {
          clear();
          await client.auth.signOut({ scope: "local" });
          login("此账号没有双人相册权限，或登录已失效。");
          return;
        }
        if (access.error || access.data?.public !== false || error || !Array.isArray(data)) throw new Error();
        const fresh = data.slice(0, 12).map((file) => ({ path: file.name, uploaded_at: file.created_at }));
        const before = append ? null : grid.firstChild;
        // Catch up after both partners have added many photos while a tab was asleep.
        if (!append && cards.size && !fresh.some((row) => cards.has(row.path))) {
          resetPhotos();
        }
        for (const row of fresh) add(row, before?.isConnected ? before : null);
        if (append || cards.size <= 12) more.hidden = data.length <= 12;
        loaded = true;
        form.hidden = false;
        empty.hidden = cards.size > 0;
        sync.hidden = true;
      } catch {
        if (active()) show(sync, "暂时无法同步，请检查网络和相册配置后刷新。", true);
      } finally {
        loading = false;
        refresh.disabled = more.disabled = false;
        if (queued && active()) { queued = false; void load(); }
      }
    }
    withSubmission(form, status, async (data) => {
      const files = data.getAll("photo");
      if (files.length > 12) throw new Error("每次最多选择 12 张照片。");
      busy = true;
      picker.disabled = caption.disabled = true;
      let count = 0;
      try {
        for (const file of files) {
          show(status, "正在处理第 " + (count + 1) + " / " + files.length + " 张照片…");
          const jpeg = await preparePhoto(file);
          if (!active()) return;
          const { error } = await bucket.upload(crypto.randomUUID() + ".jpg", jpeg, {
            contentType: "image/jpeg", cacheControl: "0", upsert: false,
            metadata: { caption: data.get("caption").trim(), author: userID }
          });
          if (error) throw new Error("上传失败，请检查网络、权限和存储空间。");
          count++;
          if (!active()) return;
        }
        form.reset();
        show(status, "已上传 " + count + " 张照片，对方打开双人相册即可看到。");
      } catch (error) {
        if (active()) {
          picker.value = "";
          show(status, "已上传 " + count + " 张。" + error.message + " 请重新选择剩下的照片。", true);
        }
      } finally {
        busy = false;
        picker.disabled = caption.disabled = false;
        if (count && active()) void load();
      }
    });
    function resetPhotos() {
      viewer.close();
      viewer.replaceChildren();
      observer.disconnect();
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
      grid.replaceChildren();
      cards.clear();
    }
    const resume = () => { if (!document.hidden && !busy) void load(); };
    const timer = setInterval(resume, 15000);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    cleanup = () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      resetPhotos();
    };
    void load();
  }

  void (async () => {
    client = await getClient();
    const { data } = await client.auth.getSession();
    if (closed) return;
    subscription = client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") login();
    }).data.subscription;
    if (data.session) gallery(data.session.user.id);
    else login();
  })().catch(() => show(status, "无法启动双人相册，请允许浏览器保存站点数据后刷新。", true));
  return () => {
    closed = true;
    subscription?.unsubscribe();
    clear();
  };
}
