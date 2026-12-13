import { expect, test } from "@playwright/test";
import { createEntry, loginAs } from "./helpers";

test("an administrator can revoke their other device without signing out their partner", async ({ browser, page }) => {
  const second = await browser.newPage();
  const partner = await browser.newPage();
  await Promise.all([loginAs(page, "alice"), loginAs(second, "alice"), loginAs(partner, "bob")]);
  const memory = await createEntry(page, "diary", "验证相互独立的会话", "private", "only-two-accounts");
  const api = memory.replace("/memory/", "/api/memories/");
  expect((await second.request.get(api)).status()).toBe(200);
  await page.goto("/admin/devices");
  await expect(page.getByText("当前设备", { exact: true })).toBeVisible();
  await expect(page.getByText("另一台设备", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "撤销设备" }).click();
  await expect(page.getByText("设备会话已撤销。")).toBeVisible();
  expect((await second.request.get(api)).status()).toBe(404);
  expect((await partner.request.get(api)).status()).toBe(200);
  await page.getByRole("button", { name: "退出此设备" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get(api)).status()).toBe(404);
  await Promise.all([second.close(), partner.close()]);
});

test("trash hides and restores content, logs private reads, and yearly highlights respect visibility", async ({ browser, page }) => {
  const guest = await browser.newPage();
  await loginAs(page, "bob");
  const visible = await createEntry(page, "diary", "年度公开故事", "public");
  const hidden = await createEntry(page, "diary", "年度私密故事", "private");
  await page.request.get(hidden.replace("/memory/", "/api/memories/"));
  await page.goto("/admin/logs");
  await expect(page.getByText("读取受限回忆", { exact: true }).first()).toBeVisible();
  await guest.goto("/year");
  await expect(guest.getByText("年度公开故事")).toBeVisible();
  await expect(guest.getByText("年度私密故事")).toHaveCount(0);
  const edit = visible.replace("/memory/", "/admin/edit/");
  await page.goto(edit);
  await page.getByRole("button", { name: "移入回收站" }).click();
  await page.goto("/admin/trash");
  await expect(page.getByText("年度公开故事")).toBeVisible();
  await guest.reload();
  await expect(guest.getByText("年度公开故事")).toHaveCount(0);
  await page.getByRole("button", { name: "恢复", exact: true }).click();
  await expect(page.getByText("已恢复。")).toBeVisible();
  await guest.reload();
  await expect(guest.getByText("年度公开故事")).toBeVisible();
  await guest.close();
});

test("site settings control the relationship count and public anniversary reminders", async ({ page }) => {
  await loginAs(page, "alice");
  await page.goto("/admin/settings");
  await page.getByLabel("恋爱开始日期").fill("2021-01-01");
  await page.getByLabel("爱情宣言").fill("我们一起记录平凡日子。");
  await page.getByRole("button", { name: "保存网站设置" }).click();
  await expect(page.getByRole("status").filter({ hasText: "设置已保存" })).toBeVisible();
  await page.goto("/admin/new/anniversary");
  await page.getByLabel("标题", { exact: true }).fill("一起等春天");
  await page.getByLabel("日期", { exact: true }).fill("2021-01-01");
  await page.getByLabel("可见范围").selectOption("public");
  await page.getByRole("button", { name: "创建纪念日" }).click();
  await expect(page).toHaveURL(/\/admin\/edit\//);
  await page.goto("/");
  await expect(page.getByText("我们一起记录平凡日子。")).toBeVisible();
  await expect(page.locator(".stat strong")).toHaveText(/\d/);
  await expect(page.getByRole("link", { name: /一起等春天/ })).toBeVisible();
});
