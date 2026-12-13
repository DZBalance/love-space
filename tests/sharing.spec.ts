import { expect, test, type Page } from "@playwright/test";
import { createEntry, loginAs, uploadPng } from "./helpers";

function entryId(path: string) {
  return path.split("/").at(-1)!;
}

async function assignAlbum(page: Page, id: string) {
  await page.locator("select[name=album_id]").selectOption(id);
  const saved = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname.includes("/admin/edit/"));
  await page.getByRole("button", { name: "保存修改" }).click();
  await saved;
  await page.reload();
  await expect(page.locator("select[name=album_id]")).toHaveValue(id);
}

test("album grants preserve each photo's permissions and media download settings", async ({ browser, page }) => {
  const guest = await browser.newPage();
  await loginAs(page, "bob");
  const album = await createEntry(page, "album", "同一片海的相册", "password_protected");
  const allowed = await createEntry(page, "photo", "相册可分享照片", "password_protected");
  await assignAlbum(page, entryId(album));
  const allowedAsset = await uploadPng(page, "shared-album.png", "#997887");
  await page.getByRole("button", { name: "允许下载", exact: true }).click();
  await expect(page.getByRole("button", { name: "禁用下载", exact: true })).toBeVisible();
  const hidden = await createEntry(page, "photo", "相册中的私密照片", "private");
  await assignAlbum(page, entryId(album));
  const hiddenAsset = await uploadPng(page, "never-shared.png", "#786588");
  await page.goto("/admin/shares?target=" + entryId(album));
  await page.getByLabel("备注").fill("相册分享验收");
  await page.getByLabel("分享密码").fill("independent-album-test");
  await page.getByRole("button", { name: "创建分享" }).click();
  const share = page.locator("article").filter({ hasText: "相册分享验收" });
  const href = await share.getByRole("link", { name: "打开分享链接" }).getAttribute("href");
  expect((await guest.request.get(allowedAsset)).status()).toBe(404);
  await guest.goto(href!);
  await guest.getByLabel("分享密码").fill("independent-album-test");
  await guest.getByRole("button", { name: "打开分享" }).click();
  await expect(guest.getByRole("heading", { name: "同一片海的相册" })).toBeVisible();
  await expect(guest.getByRole("link", { name: /相册可分享照片/ })).toBeVisible();
  await expect(guest.getByText("相册中的私密照片")).toHaveCount(0);
  expect((await guest.request.get(allowedAsset + "?download=1")).headers()["content-type"]).toBe("image/png");
  expect((await guest.request.get(hiddenAsset)).status()).toBe(404);
  expect((await guest.request.get("/api/memories/" + entryId(hidden))).status()).toBe(404);
  await share.getByRole("button", { name: "撤销" }).click();
  await expect(share.getByText(/已撤销/)).toBeVisible();
  expect((await guest.request.get(allowedAsset + "?download=1")).status()).toBe(404);
  expect((await guest.request.get("/api/memories/" + entryId(allowed))).status()).toBe(404);
  await guest.close();
});
