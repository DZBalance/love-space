import { expect, test, type Page } from "@playwright/test";
import { loginAs } from "./helpers";

async function send(page: Page, title: string, message: string, future = false) {
  await page.goto("/letters/new");
  await page.getByLabel("信件标题").fill(title);
  await page.getByLabel("正文（支持 Markdown）").fill(message);
  if (future) await page.getByLabel(/开启日期/).fill("2099-01-01");
  await page.getByRole("button", { name: "寄出情书" }).click();
  await expect(page).toHaveURL(/\/letters\/[a-f0-9-]+$/);
  return new URL(page.url()).pathname;
}

test("both admins can send letters and sealed content never reaches the page or API early", async ({ browser, page }) => {
  const recipient = await browser.newPage();
  const guest = await browser.newPage();
  await Promise.all([loginAs(page, "alice"), loginAs(recipient, "bob")]);
  const future = await send(page, "多年以后", "hidden-message-only-after-date", true);
  await expect(page.getByText(/将在 2099-01-01 开启/)).toBeVisible();
  const recipientPage = await recipient.goto(future);
  expect(await recipientPage!.text()).not.toContain("hidden-message-only-after-date");
  for (const client of [page, recipient, guest]) {
    const response = await client.request.get("/api" + future);
    expect(response.status()).toBe(404);
    expect(await response.text()).not.toContain("hidden-message-only-after-date");
  }
  const browserExport = await page.request.get("/api/admin/export");
  expect(browserExport.status()).toBe(200);
  expect(await browserExport.text()).not.toContain("hidden-message-only-after-date");
  expect((await guest.request.get("/api/admin/export")).status()).toBe(401);
  expect((await guest.request.get(future, { maxRedirects: 0 })).status()).toBe(307);
  const arrived = await send(recipient, "今天给你的信", "**今天想见你。**");
  await page.goto(arrived);
  await expect(page.getByText("今天想见你。", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "已读这封信" }).click();
  await expect(page.getByText(/写于 .* · 已读/)).toBeVisible();
  const response = await page.request.get("/api" + arrived);
  expect(response.status()).toBe(200);
  expect((await response.json()).body).toBe("**今天想见你。**");
  expect((await guest.request.get("/api" + arrived)).status()).toBe(404);
  await Promise.all([recipient.close(), guest.close()]);
});

test("couple answers, custom quote, and messages persist privately", async ({ browser, page }) => {
  const other = await browser.newPage();
  const guest = await browser.newPage();
  await Promise.all([loginAs(page, "alice"), loginAs(other, "bob")]);
  await page.goto("/together");
  await page.getByText("更换今天的问题").click();
  await page.getByRole("textbox", { name: "新的问题" }).fill("周末想去哪里？");
  await page.getByRole("button", { name: "保存问题" }).click();
  await expect(page.getByText("周末想去哪里？")).toBeVisible();
  await page.getByLabel("我的回答").fill("想和你去海边。");
  await page.getByRole("button", { name: "保存回答" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已保存" })).toBeVisible();
  await page.getByLabel("换成自己的话").fill("我给你留了靠窗的位置。");
  await page.getByRole("button", { name: "保存今日情话" }).click();
  await expect(page.locator("blockquote")).toHaveText("我给你留了靠窗的位置。");
  await page.getByLabel("想说的话").fill("晚上见，我带相机。");
  await page.getByRole("button", { name: "留给彼此" }).click();
  await expect(page.getByText("晚上见，我带相机。")).toBeVisible();
  await other.goto("/together");
  await expect(other.getByText("想和你去海边。")).toBeVisible();
  await expect(other.getByText("晚上见，我带相机。")).toBeVisible();
  const denied = await guest.request.get("/together", { maxRedirects: 0 });
  expect(denied.status()).toBe(307);
  expect(await denied.text()).not.toContain("晚上见，我带相机。");
  await other.getByRole("button", { name: "抽一份回忆" }).click();
  await expect(other).toHaveURL(/\/memory\/|\/together\?empty=1/);
  await Promise.all([other.close(), guest.close()]);
});
