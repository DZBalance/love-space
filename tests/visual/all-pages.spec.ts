import { expect, test } from "@playwright/test";
import { createEntry, loginAs, uploadPng } from "../helpers";

test("all pages render cleanly at desktop and mobile sizes", async ({ page }) => {
  const pageErrors: string[] = [];
  const requestFailures: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("requestfailed", (request) => {
    const abortedPrefetch = new URL(request.url()).searchParams.has("_rsc") && request.failure()?.errorText === "net::ERR_ABORTED";
    if (!abortedPrefetch && !request.url().includes("favicon.ico")) requestFailures.push(request.url() + " · " + request.failure()?.errorText);
  });

  await loginAs(page, "alice");
  const sharedPhoto = await createEntry(page, "photo", "一张公开的春日照片", "public");
  await uploadPng(page, "spring.png", "#b48599");
  const album = await createEntry(page, "album", "手账相册", "public");
  await page.goto("/admin/new/diary");
  await page.getByLabel("标题", { exact: true }).fill("今天也想和你散步");
  await page.getByLabel("可见范围").selectOption("public");
  await page.getByLabel("正文（支持 Markdown）").fill("风有点轻，路边有刚开的花。");
  await page.getByRole("button", { name: "创建日记" }).click();
  await expect(page).toHaveURL(/\/admin\/edit\//);
  const diary = "/memory/" + new URL(page.url()).pathname.split("/").at(-1);
  const anniversary = await createEntry(page, "anniversary", "我们的纪念日", "public");
  const video = await createEntry(page, "video", "一小段视频", "public");
  const audio = await createEntry(page, "audio", "想再听一次", "public");
  const timeline = await createEntry(page, "event", "第一次相遇", "public");
  const trip = await createEntry(page, "trip", "春日旅行", "public");
  const protectedMemory = await createEntry(page, "diary", "留给朋友的一封日记", "password_protected");
  await page.goto("/admin/shares?target=" + protectedMemory.split("/").at(-1));
  await page.getByLabel("备注").fill("视觉验收分享");
  await page.getByLabel("分享密码").fill("visual-audit-only");
  await page.getByRole("button", { name: "创建分享" }).click();
  const sharePath = await page.getByRole("link", { name: "打开分享链接" }).getAttribute("href");
  await page.goto("/letters/new");
  await page.getByLabel("信件标题").fill("写给今天的你");
  await page.getByLabel("正文（支持 Markdown）").fill("平凡的日子也有值得记下的温柔。");
  await page.getByRole("button", { name: "寄出情书" }).click();
  await expect(page).toHaveURL(/\/letters\/[a-f0-9-]+$/);
  const letterPath = new URL(page.url()).pathname;
  const paths = [
    "/", "/photos", "/diary", "/diary?view=calendar", "/videos", "/voices",
    "/timeline", "/trips", "/anniversaries", "/year", "/guestbook",
    "/memory/" + sharedPhoto.split("/").at(-1), "/memory/" + album.split("/").at(-1),
    diary, anniversary, video, audio, timeline, trip,
    "/login", "/admin", "/admin/batch", "/admin/settings", "/admin/shares",
    "/admin/guests", "/admin/devices", "/admin/logs", "/admin/trash",
    "/admin/data", "/letters", "/letters/new", letterPath, sharePath!,
    "/together",
    ...["photo", "album", "diary", "anniversary", "video", "audio", "event", "trip"].map((kind) => "/admin/new/" + kind)
  ];
  const missing = "/memory/00000000-0000-4000-8000-000000000001";
  paths.push(missing);

  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const path of paths) {
    await page.goto(path);
    await expect(page.locator("#main-content")).toBeVisible();
    await expect(page.locator("body")).not.toContainText("This page couldn’t load");
    if (path !== "/login") await expect(page.locator("h1").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "desktop overflow at " + path).toBeLessThanOrEqual(1);
    const unnamedButtons = await page.locator("button").evaluateAll((buttons) =>
      buttons.filter((button) => {
        const accessibleName = button.getAttribute("aria-label") || button.textContent?.trim();
        return !accessibleName;
      }).length
    );
    expect(unnamedButtons, "unnamed button at " + path).toBe(0);
    if (process.env.LOVE_TEST_SCREENSHOTS && ["/", "/photos", "/diary", "/anniversaries", "/letters", letterPath, "/letters/new", "/together", "/admin", "/admin/settings"].includes(path)) {
      const name = path.replaceAll("/", "_").replaceAll("?", "-") || "home";
      await page.screenshot({ path: "test-results/audit-desktop-" + name + ".png", fullPage: true });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/", "/photos", "/diary", "/anniversaries", "/memory/" + sharedPhoto.split("/").at(-1),
    "/letters", letterPath, "/letters/new", "/together", "/guestbook", "/admin", "/admin/settings", "/admin/edit/" + video.split("/").at(-1)]) {
    await page.goto(path);
    await expect(page.locator("#main-content")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "mobile overflow at " + path).toBeLessThanOrEqual(1);
    const smallButtons = await page.locator("button:visible").evaluateAll((buttons) =>
      buttons.filter((button) => {
        const { width, height } = button.getBoundingClientRect();
        return width < 36 || height < 36;
      }).map((button) => button.textContent?.trim() || button.getAttribute("aria-label"))
    );
    expect(smallButtons, "undersized mobile buttons at " + path).toEqual([]);
    if (process.env.LOVE_TEST_SCREENSHOTS && ["/", "/photos", "/diary", "/anniversaries", "/letters", letterPath, "/letters/new", "/together", "/admin", "/admin/settings"].includes(path)) {
      const name = path.replaceAll("/", "_") || "home";
      await page.screenshot({ path: "test-results/audit-mobile-" + name + ".png", fullPage: true });
    }
  }
  await page.goto("/");
  await page.locator(".nav-more summary").click();
  await page.locator(".nav-popover a[href='/photos']").click();
  await expect(page).toHaveURL(/\/photos$/);
  expect(await page.locator("details.nav-more").evaluate((element) => (element as HTMLDetailsElement).open)).toBe(false);
  await page.goto("/admin");
  await page.locator(".admin-tools summary").click();
  await page.locator(".admin-popover a[href='/admin/data']").click();
  await expect(page).toHaveURL(/\/admin\/data$/);
  expect(await page.locator("details.admin-tools").evaluate((element) => (element as HTMLDetailsElement).open)).toBe(false);
  expect(pageErrors, "browser runtime errors").toEqual([]);
  expect(requestFailures, "failed browser asset requests").toEqual([]);
});
