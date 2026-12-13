import { expect, test } from "@playwright/test";
import { createEntry, loginAs, uploadPng } from "./helpers";

test("two administrators upload concurrently and public access excludes originals and private files", async ({ browser, page }) => {
  const second = await browser.newPage();
  const guest = await browser.newPage();
  await Promise.all([loginAs(page, "alice"), loginAs(second, "bob")]);
  const [publicMemory, privateMemory] = await Promise.all([
    createEntry(page, "photo", "公开的三月照片", "public"), createEntry(second, "photo", "私人的十一月照片", "private")
  ]);
  const [publicAsset, privateAsset] = await Promise.all([uploadPng(page, "visible.png", "#a67b95"), uploadPng(second, "hidden.png", "#5a406d")]);
  await guest.goto("/photos");
  await expect(guest.getByRole("link", { name: /公开的三月照片/ })).toBeVisible();
  await expect(guest.getByText("私人的十一月照片")).toHaveCount(0);
  const rendered = await guest.request.get(publicAsset);
  expect(rendered.status()).toBe(200);
  expect(rendered.headers()["content-type"]).toBe("image/webp");
  expect((await guest.request.get(publicAsset + "?download=1")).status()).toBe(404);
  expect((await guest.request.get(privateAsset)).status()).toBe(404);
  expect((await guest.request.get(privateAsset + "?download=1")).status()).toBe(404);
  expect((await guest.request.get("/api" + privateMemory.replace("/memory/", "/memories/"))).status()).toBe(404);
  expect((await guest.request.get("/objects/" + privateAsset.split("/").at(-1))).status()).toBe(404);
  await guest.goto(publicMemory);
  await guest.getByRole("button", { name: "放大 visible.png" }).click();
  await expect(guest.getByRole("dialog", { name: "照片预览" })).toBeVisible();
  await guest.getByRole("button", { name: "关闭预览" }).click();
  await guest.getByRole("button", { name: /点赞/ }).click();
  await expect(guest.getByRole("button", { name: "点赞 1" })).toBeVisible();
  await guest.getByRole("button", { name: "点赞 1" }).click();
  await expect(guest.getByRole("button", { name: "点赞 1" })).toBeVisible();
  await Promise.all([second.close(), guest.close()]);
});

test("private diary is denied and passwords grant only their target until revocation", async ({ browser, page }) => {
  const guest = await browser.newPage();
  await loginAs(page, "alice");
  const hidden = await createEntry(page, "diary", "没有公开的日记", "private", "**私密内容**");
  const shared = await createEntry(page, "diary", "分享给朋友的日记", "password_protected", "**一起看海**");
  const other = await createEntry(page, "diary", "另一个分享空间", "password_protected", "隔离内容");
  const api = (value: string) => value.replace("/memory/", "/api/memories/");
  expect((await guest.request.get(api(hidden))).status()).toBe(404);
  expect((await guest.request.get(api(shared))).status()).toBe(404);
  await page.goto("/admin/shares?target=" + shared.split("/").at(-1));
  await page.getByLabel("备注").fill("周末照片");
  await page.getByLabel("分享密码").fill("friend-secret-only");
  await page.getByRole("button", { name: "创建分享" }).click();
  const link = await page.getByRole("link", { name: "打开分享链接" }).first().getAttribute("href");
  await guest.goto(link!);
  await guest.getByLabel("分享密码").fill("friend-secret-only");
  await guest.getByRole("button", { name: "打开分享" }).click();
  await expect(guest.getByRole("heading", { name: "分享给朋友的日记" })).toBeVisible();
  expect((await guest.request.get(api(shared))).status()).toBe(200);
  expect((await guest.request.get(api(other))).status()).toBe(404);
  await page.getByRole("button", { name: "撤销", exact: true }).first().click();
  await expect(page.getByText(/已撤销/)).toBeVisible();
  expect((await guest.request.get(api(shared))).status()).toBe(404);
  await guest.close();
});

test("public guest messages appear after administrator approval", async ({ browser, page }) => {
  const guest = await browser.newPage();
  await guest.goto("/guestbook");
  await guest.getByLabel("昵称").fill("远方的朋友");
  await guest.getByLabel("留言", { exact: true }).fill("愿你们平安顺遂。");
  await guest.getByRole("button", { name: "送出留言" }).click();
  await expect(guest.getByRole("status")).toContainText("审核后");
  await expect(guest.getByText("愿你们平安顺遂。")).toHaveCount(0);
  await loginAs(page, "bob");
  await page.goto("/admin/guests");
  await page.getByRole("button", { name: "审核通过" }).click();
  await expect(page.getByRole("button", { name: "隐藏" })).toBeVisible();
  await guest.reload();
  await expect(guest.getByText("愿你们平安顺遂。")).toBeVisible();
  await guest.close();
});

test("the mobile home and desktop home show responsive navigation without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Love Space." })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.locator("summary").filter({ hasText: "更多" }).click();
  await expect(page.getByRole("link", { name: "照片墙", exact: true })).toBeVisible();
  if (process.env.LOVE_TEST_SCREENSHOTS) await page.screenshot({ path: "test-results/mobile-home.png", fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);
  if (process.env.LOVE_TEST_SCREENSHOTS) await page.screenshot({ path: "test-results/desktop-home.png", fullPage: true });
});
