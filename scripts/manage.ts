import { loadEnvFile } from "node:process";

for (const file of [".env.local", ".env"]) {
  try { loadEnvFile(file); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
}

const { closeDatabase, isLocal, migrate, transaction } = await import("../src/lib/db");
const { hashPassword } = await import("../src/lib/crypto");
const { supabaseServer } = await import("../src/lib/supabase");
try {
  const command = process.argv[2];
  if (command === "migrate") {
    await migrate();
    console.log("Database is up to date.");
  } else if (command === "init") {
    const accounts = await Promise.all(["A", "B"].map(async (slot, index) => {
      const email = process.env["LOVE_ADMIN_" + slot + "_EMAIL"]?.trim().toLowerCase();
      const password = process.env["LOVE_ADMIN_" + slot + "_PASSWORD"];
      if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !password || password.length < 12 || password.length > 128) {
        throw new Error("Set a valid LOVE_ADMIN_" + slot + "_EMAIL and a 12–128 character LOVE_ADMIN_" + slot + "_PASSWORD.");
      }
      const nickname = process.env["LOVE_ADMIN_" + slot + "_NICKNAME"]?.trim().slice(0, 40) || "管理员 " + slot;
      return { slot: index + 1, email, password, nickname, hash: isLocal ? await hashPassword(password) : null };
    }));
    if (accounts[0].email === accounts[1].email || accounts[0].password === accounts[1].password) {
      throw new Error("The two administrators need different email addresses and passwords.");
    }
    const provider = isLocal ? null : supabaseServer(true);
    const created: string[] = [];
    try {
      await transaction(async (tx) => {
        await tx.exec("select pg_advisory_xact_lock(12031527)");
        const existing = await tx.query("select 1 from love.users");
        if (existing.length) throw new Error("Administrator accounts already exist. Use the account settings to update them.");
        for (const account of accounts) {
          let authId: string | null = null;
          if (provider) {
            const { data, error } = await provider.auth.admin.createUser({ email: account.email, password: account.password, email_confirm: true });
            if (error || !data.user) throw new Error("Supabase could not provision administrator " + account.slot + ". Check Auth settings and whether the email already exists.");
            authId = data.user.id;
            created.push(authId);
          }
          await tx.query("insert into love.users(slot,email,password_hash,nickname,auth_user_id) values($1,$2,$3,$4,$5)",
            [account.slot, account.email, account.hash, account.nickname, authId]);
        }
      });
    } catch (error) {
      if (provider) await Promise.allSettled(created.map((id) => provider.auth.admin.deleteUser(id)));
      throw error;
    }
    console.log("Both administrator accounts were initialized.");
  } else if (command === "backup" || command === "restore") {
    const directory = process.argv[3];
    if (!directory) throw new Error("Provide the backup directory as an argument.");
    const { exportBackup, restoreBackup } = await import("./backup");
    if (command === "backup") await exportBackup(directory);
    else await restoreBackup(directory);
  } else {
    throw new Error("Unknown management command.");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Management command failed.");
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
