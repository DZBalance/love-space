import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, spawnSync } from "node:child_process";

const env = {
  ...process.env, LOVE_SPACE_LOCAL: "1", LOVE_SPACE_DATA_DIR: mkdtempSync(join(tmpdir(), "love-space-e2e-")),
  LOVE_ADMIN_A_EMAIL: "alice@example.test", LOVE_ADMIN_B_EMAIL: "bob@example.test",
  LOVE_ADMIN_A_PASSWORD: "Test-alice-password-only", LOVE_ADMIN_B_PASSWORD: "Test-bob-password-only"
};
for (const action of ["migrate", "init"]) {
  const { status } = spawnSync(process.execPath, ["--import", "tsx", "scripts/manage.ts", action], { env, stdio: "inherit" });
  if (status !== 0) process.exit(status ?? 1);
}
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next",
  process.env.LOVE_TEST_PRODUCTION ? "start" : "dev", "--hostname", "127.0.0.1", "--port", "3130"], { env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill());
child.on("exit", (status) => process.exit(status ?? 0));
