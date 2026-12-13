import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/pages",
  workers: 1,
  use: { baseURL: "http://127.0.0.1:3212/love-space/", trace: "retain-on-failure" },
  webServer: {
    command: "node scripts/build-pages.mjs && node scripts/preview-pages.mjs",
    url: "http://127.0.0.1:3212/love-space/",
    env: { LOVE_PAGES_PORT: "3212" }
  }
});
