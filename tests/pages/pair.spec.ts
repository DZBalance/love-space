import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

const api = "https://albumexampleabcdefgh.supabase.co";
const photo = async (name: string) => ({ name: name + ".png", mimeType: "image/png",
  buffer: await sharp({create:{width:2200,height:1400,channels:3,background:"#dbbeca"}}).png().toBuffer() });

test("two separate mobile sessions share photos, guests see no gallery, logout clears it", async ({ browser, baseURL }) => {
  test.skip(!baseURL?.startsWith("http://127.0.0.1:"), "Local Supabase contract fixture only");
  const photos: { path: string; caption: string; bytes: Buffer; author: string }[] = [];
  const ctx = { baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
  const first = await browser.newPage(ctx);
  const second = await browser.newPage(ctx);
  const guest = await browser.newPage(ctx);
  async function open(page: Page, name: string) {
    const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS,DELETE" };
    const uid = crypto.randomUUID();
    await page.route(api + "/**", async route => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      if (path === "/auth/v1/token") {
        const user = { id: uid, email: name + "@example.test", role: "authenticated" };
        const jwt = ["header", { sub: uid, exp: Date.now() / 1000 + 3600 }, "signature"]
          .map(s => Buffer.from(JSON.stringify(s)).toString("base64url")).join(".");
        return route.fulfill({ headers, json: { access_token: jwt, refresh_token: "fixture", token_type: "bearer", expires_in: 3600, user } });
      }
      if (path === "/auth/v1/logout") return route.fulfill({ headers, status: 204 });
      if (path === "/storage/v1/bucket/love-space-pair") {
        if (name === "visitor") return route.fulfill({ headers, status: 404, json: { statusCode: "404", message: "Bucket not found" } });
        return route.fulfill({ headers, json: { id: "love-space-pair", public: false } });
      }
      if (path === "/storage/v1/object/list/love-space-pair") {
        return route.fulfill({ headers, json: photos.map(p => ({ name: p.path, created_at: new Date().toISOString() })) });
      }
      if (path.includes("/object/info/")) {
        const item = photos.find(p => path.endsWith(p.path))!;
        return route.fulfill({ headers, json: { metadata: { caption: item.caption, author: item.author } } });
      }
      if (path.startsWith("/storage/v1/object/sign/")) {
        if (req.method() === "POST") return route.fulfill({ headers, json: { signedURL: path.slice("/storage/v1".length) + "?token=fixture" } });
        const image = photos.find(p => path.endsWith(p.path));
        return route.fulfill({ headers, contentType: "image/jpeg", body: image!.bytes });
      }
      if (path.startsWith("/storage/v1/object/love-space-pair/") && req.method() === "POST") {
        const form = await new Response(new Uint8Array(req.postDataBuffer()!), {
          headers: { "Content-Type": req.headers()["content-type"] }
        }).formData();
        const bytes = Buffer.from(await (form.get("") as Blob).arrayBuffer());
        const metadata = await sharp(bytes).metadata();
        expect(metadata.format).toBe("jpeg");
        expect(metadata.width).toBe(2048);
        expect(metadata.exif).toBeUndefined();
        photos.unshift({path: path.split("/").at(-1)!, caption: JSON.parse(String(form.get("metadata"))).caption, bytes, author: uid});
        return route.fulfill({ headers, json: { Key: path, Id: crypto.randomUUID() } });
      }
      await route.abort();
    });
    await page.goto("./#/photos");
    await expect(page.getByRole("heading", { name: "双人相册" })).toBeVisible();
    await page.getByLabel("邮箱").fill(name + "@example.test");
    await page.getByLabel("密码").fill("local-fixture");
    await page.getByRole("button", { name: "登录双人相册" }).click();
  }
  await Promise.all([open(first, "alice"), open(second, "bob"), open(guest, "visitor")]);
  await expect(guest.getByText(/没有双人相册权限/)).toBeVisible();
  await expect(guest.getByLabel("选择照片")).toHaveCount(0);
  await expect(second.getByText(/相册还是空的/)).toBeVisible();
  await first.getByLabel("选择照片").setInputFiles([await photo("one"), await photo("two")]);
  await first.getByLabel("照片说明").fill("一起散步");
  await first.getByRole("button", { name: "上传到双人相册" }).click();
  await expect(first.getByText(/已上传 2 张照片/)).toBeVisible();
  await second.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(second.getByRole("img", { name: "一起散步" })).toHaveCount(2);
  await expect(second.getByText(/对方上传的/)).toHaveCount(2);
  await second.getByRole("button", { name: /查看大图/ }).first().click();
  await expect(second.getByRole("dialog").getByRole("img")).toBeVisible();
  await second.getByRole("button", { name: "关闭" }).click();
  await second.getByLabel("选择照片").setInputFiles(await photo("three"));
  await second.getByLabel("照片说明").fill("第二天");
  await second.getByRole("button", { name: "上传到双人相册" }).click();
  await expect(second.getByText(/已上传 1 张照片/)).toBeVisible();
  await first.getByRole("button", { name: "刷新照片" }).click();
  await expect(first.getByRole("img", { name: "第二天" })).toBeVisible();
  await first.reload();
  await expect(first.getByRole("img", { name: "第二天" })).toBeVisible();
  expect(await first.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await first.getByRole("button", { name: "退出相册" }).click();
  await expect(first.getByLabel("邮箱")).toBeVisible();
  await expect(first.locator("main img")).toHaveCount(0);
  await Promise.all([first.close(), second.close(), guest.close()]);
});
