import { expect, type Page } from "@playwright/test";
import sharp from "sharp";

export async function loginAs(page: Page, user: "alice" | "bob") {
  await page.goto("/login");
  await page.getByLabel("邮箱").fill(user + "@example.test");
  await page.getByLabel("密码", { exact: true }).fill("Test-" + user + "-password-only");
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("navigation", { name: "管理导航" })).toBeVisible();
}

export async function createEntry(page: Page, kind: string, title: string, visibility: string, body?: string) {
  await page.goto("/admin/new/" + kind);
  await page.getByLabel("标题", { exact: true }).fill(title);
  await page.getByRole("combobox", { name: /^可见范围/ }).selectOption(visibility);
  if (body) await page.locator("textarea[name=body]").fill(body);
  await page.getByRole("button", { name: /^创建/ }).click();
  await expect(page).toHaveURL(/\/admin\/edit\/[a-f0-9-]+\?saved=1$/);
  const href = await page.getByRole("link", { name: "查看内容" }).getAttribute("href");
  return href!;
}

export async function uploadPng(page: Page, name: string, rgb: string) {
  const buffer = await sharp({ create: { width: 1700, height: 90, channels: 3, background: rgb } }).png().toBuffer();
  await page.getByLabel("选取文件").setInputFiles({ name, mimeType: "image/png", buffer });
  await page.getByRole("button", { name: "上传文件" }).click();
  await expect(page.getByRole("status").filter({ hasText: "上传完成" })).toHaveText("上传完成 1 / 1");
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  return (await page.getByRole("link", { name: new RegExp(name) }).getAttribute("href"))!.replace("?download=1", "");
}
