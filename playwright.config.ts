import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testIgnore: ["**/visual/**", "**/pages/**"],
  workers: 1,
  timeout: 75_000,
  expect: { timeout: 12_000 },
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3130",
    trace: "retain-on-failure",
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] }
  },
  webServer: {
    command: "node scripts/test-server.mjs",
    url: "http://127.0.0.1:3130",
    timeout: 120_000,
    reuseExistingServer: false
  }
});
