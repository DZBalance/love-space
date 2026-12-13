import { expect, test } from "@playwright/test";
import { createEntry, loginAs } from "./helpers";

test("browser recording and private video upload play only for authenticated viewers", async ({ page, browser }) => {
  await loginAs(page, "alice");
  await page.context().grantPermissions(["microphone"]);
  const audio = await createEntry(page, "audio", "给你的一段语音", "private");
  await page.getByRole("button", { name: "浏览器录音" }).click();
  await expect(page.getByText(/录音中，最长/)).toBeVisible();
  await page.waitForTimeout(550);
  await page.getByRole("button", { name: "停止录音" }).click();
  await expect(page.getByText("待上传录音")).toBeVisible();
  await page.getByRole("button", { name: "上传文件" }).click();
  await expect(page.getByText("上传完成 1 / 1"), "the browser recording should pass the server's file-type check").toBeVisible();
  await page.goto(audio);
  const audioUrl = await page.locator("audio").getAttribute("src");
  await expect.poll(() => page.locator("audio").evaluate((audio) => (audio as HTMLAudioElement).readyState)).toBeGreaterThan(0);

  const video = await createEntry(page, "video", "一起拍的小短片", "private");
  const contents = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 80;
    canvas.height = 80;
    const context = canvas.getContext("2d")!;
    const capture = new MediaRecorder(canvas.captureStream(12), { mimeType: "video/webm" });
    const stopped = new Promise<Blob>((resolve) => {
      const chunks: Blob[] = [];
      capture.ondataavailable = (event) => chunks.push(event.data);
      capture.onstop = () => resolve(new Blob(chunks));
    });
    capture.start();
    for (let index = 0; index < 5; index++) {
      context.fillStyle = index % 2 ? "#be8eac" : "#312842";
      context.fillRect(0, 0, 80, 80);
      await new Promise((resolve) => setTimeout(resolve, 130));
    }
    capture.stop();
    return [...new Uint8Array(await (await stopped).arrayBuffer())];
  });
  await page.getByLabel("选取文件").setInputFiles({ name: "us.webm", mimeType: "video/webm", buffer: Buffer.from(contents) });
  await page.getByRole("button", { name: "上传文件" }).click();
  await expect(page.getByText("上传完成 1 / 1")).toBeVisible();
  await page.goto(video);
  const videoUrl = await page.locator("video").getAttribute("src");
  await expect.poll(() => page.locator("video").evaluate((video) => (video as HTMLVideoElement).readyState)).toBeGreaterThan(0);
  expect((await page.request.get(videoUrl!, { headers: { Range: "bytes=0-30" } })).status()).toBe(206);
  const guest = await browser.newPage();
  expect((await guest.request.get(videoUrl!)).status()).toBe(404);
  expect((await guest.request.get(audioUrl!)).status()).toBe(404);
  await guest.close();
});

test("timeline events sort by date and trip coordinates require explicit consent and coarse precision", async ({ page, browser }) => {
  await loginAs(page, "bob");
  for (const [title, date] of [["后来一起旅行", "2025-07-20"], ["第一次遇见", "2024-05-12"]]) {
    await page.goto("/admin/new/event");
    await page.getByLabel("标题", { exact: true }).fill(title);
    await page.getByLabel("日期", { exact: true }).fill(date);
    await page.getByLabel("可见范围").selectOption("public");
    await page.getByRole("button", { name: "创建时间轴" }).click();
    await expect(page).toHaveURL(/\/admin\/edit\//);
  }
  await page.goto("/admin/new/trip");
  await page.getByLabel("标题", { exact: true }).fill("旅行明信片");
  await page.getByRole("combobox", { name: /^可见范围/ }).selectOption("public");
  const stops = page.getByLabel("地图地点名称（每行一处）");
  await stops.fill("里斯本\n波尔图 | 41.157 | -8.6");
  await page.getByRole("button", { name: "创建旅行" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "概略坐标" })).toBeVisible();
  await page.getByLabel("标题", { exact: true }).fill("旅行明信片");
  await page.getByRole("combobox", { name: /^可见范围/ }).selectOption("public");
  await stops.fill("里斯本\n波尔图 | 41.2 | -8.6");
  await page.getByLabel(/同意按旅行/).check();
  await page.getByRole("button", { name: "创建旅行" }).click();
  await expect(page).toHaveURL(/\/admin\/edit\//);
  const guest = await browser.newPage();
  await guest.goto("/timeline");
  expect(await guest.locator(".timeline-stop h3").allTextContents()).toEqual(["第一次遇见", "后来一起旅行"]);
  await guest.goto("/trips");
  await guest.getByRole("link", { name: /旅行明信片/ }).click();
  const nameLink = guest.getByRole("link", { name: /里斯本/ });
  await expect(nameLink).toHaveAttribute("href", /search\?query=/);
  await expect(guest.getByRole("link", { name: /波尔图/ })).toHaveAttribute("href", /mlat=41.2&mlon=-8.6/);
  await guest.close();
});
