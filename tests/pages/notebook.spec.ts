import { expect, test } from "@playwright/test";

test("static site resolves its assets inside a GitHub Pages project path on desktop, tablet and mobile", async ({ page }) => {
  const badResponses: string[] = [];
  const runtimeErrors: string[] = [];
  page.on("response", (response) => { if (!response.ok()) badResponses.push(response.url()); });
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  for (const width of [1440, 820, 390]) {
    await page.setViewportSize({ width, height: 880 });
    await page.goto("./");
    await expect(page.getByRole("heading", { name: "Love Space." })).toBeVisible();
    await expect(page.locator(".hero-art")).toHaveCSS("background-image", /\/love-space\/moon-clouds.webp/);
    await page.getByRole("button", { name: "进入我们的宇宙" }).click();
    await expect(page.locator("#universe")).toBeFocused();
    for (const [name, title] of [["照片墙", "照片墙"], ["恋爱日记", "恋爱日记"], ["时间轴", "恋爱时间轴"], ["纪念日", "纪念日"]]) {
      await page.getByRole("navigation").getByRole("link", { name, exact: true }).click();
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
  await page.reload();
  await expect(page.getByRole("heading", { name: "纪念日" })).toBeVisible();
  expect(badResponses).toEqual([]);
  expect(runtimeErrors).toEqual([]);
});

test("IndexedDB preserves diary and media across reload and exports an importable copy", async ({ page, browser }) => {
  await page.goto("./#/notebook");
  await page.getByRole("link", { name: "写一份回忆" }).click();
  await page.getByLabel("标题").fill("海边的一天");
  await page.getByLabel("正文").fill("风很轻，我们沿着海走了很远。");
  await page.getByLabel("添加照片").setInputFiles({
    name: "photo.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j2ioAAAAASUVORK5CYII=", "base64")
  });
  await page.getByRole("button", { name: "保存回忆" }).click();
  await expect(page.getByRole("heading", { name: "海边的一天" })).toBeVisible();
  const localUrl = page.url();
  await page.reload();
  await expect(page.getByText("风很轻，我们沿着海走了很远。")).toBeVisible();
  const photo = page.getByRole("img", { name: "海边的一天" });
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
  await page.getByRole("link", { name: "编辑" }).click();
  await page.getByLabel("标题").fill("海边的回忆");
  await page.getByRole("button", { name: "保存回忆" }).click();
  await expect(page.getByRole("heading", { name: "海边的回忆" })).toBeVisible();
  await page.getByRole("link", { name: "返回" }).click();
  await page.getByRole("searchbox", { name: "搜索回忆" }).fill("没有匹配");
  await expect(page.getByText("没有找到匹配的回忆。")).toBeVisible();
  await page.getByText("备份与恢复", { exact: true }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出本地手账" }).click();
  const backup = await pending;

  const other = await browser.newPage();
  await other.goto(localUrl);
  await expect(other.getByText("没有找到这份回忆")).toBeVisible();
  await other.getByRole("link", { name: "返回" }).click();
  await other.getByText("备份与恢复", { exact: true }).click();
  await other.getByLabel("选择手账备份").setInputFiles((await backup.path())!);
  await other.getByRole("button", { name: "合并导入" }).click();
  await expect(other.getByText("已导入 1 条回忆。")).toBeVisible();
  await other.getByRole("link", { name: /海边的回忆/ }).click();
  await expect.poll(() => other.getByRole("img", { name: "海边的回忆" }).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
  await other.getByRole("link", { name: "编辑" }).click();
  await other.getByText("删除回忆", { exact: true }).click();
  await other.getByRole("button", { name: "确认删除" }).click();
  await expect(other.getByText("回忆已删除。")).toBeVisible();
  await other.goto(localUrl);
  await expect(other.getByText("没有找到这份回忆")).toBeVisible();
  await page.goto(localUrl);
  await expect(page.getByRole("heading", { name: "海边的回忆" })).toBeVisible();
  await page.goto("./#/diary");
  await expect(page.getByText("海边的回忆")).toHaveCount(0);
  await other.close();
});
