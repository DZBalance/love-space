import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const mode = process.argv[2];
if (mode === "seed" || mode === "verify") {
  const { db, closeDatabase } = await import("../src/lib/db");
  const { sealLetter, openLetter } = await import("../src/lib/sealed");
  const { writeObject, openObject } = await import("../src/lib/storage");
  try {
    const [a, b] = await db.query<{ id: string; nickname: string }>("select id,nickname from love.users order by slot");
    if (mode === "seed") {
      const asset = randomUUID();
      const id = randomUUID();
      const key = "objects/" + asset;
      const preview = key + "-preview";
      const [memory] = await db.query<{ id: string }>("insert into love.memories(kind,title,body,visibility,happened_on,created_by) values('photo','验证备份','备份记录','private','2024-06-02',$1) returning id", [a.id]);
      await db.query("insert into love.media_assets(id,memory_id,role,name,mime,bytes,object_key,preview_key,created_by) values($1,$2,'picture','proof.png','image/png',4,$3,$4,$5)", [asset, memory.id, key, preview, a.id]);
      await writeObject(key, Buffer.from([1, 2, 3, 4]), "image/png");
      await writeObject(preview, Buffer.from([5, 6, 7]), "image/webp");
      await db.query("update love.users set nickname='备份账号A',avatar_id=$2 where id=$1", [a.id, asset]);
      await db.query("update love.site_settings set declaration='测试恢复',updated_by=$1 where id=1", [a.id]);
      await db.query("insert into love.letters(id,sender_id,recipient_id,title,opens_at,future) values($1,$2,$3,'测试未来情书',now()+interval '80 years',true)", [id, a.id, b.id]);
      await db.query("insert into love.letter_bodies(letter_id,body) values($1,$2)", [id, await sealLetter(id, "backup-secret-until-open")]);
      await db.query("insert into love.access_logs(user_id,action,target) values($1,'memory.read',$2)", [a.id, memory.id]);
    } else {
      assert.equal(a.nickname, "备份账号A");
      const [memory] = await db.query<{ id: string; created_by: string; visibility: string; happened_on: string }>("select id,created_by,visibility,happened_on from love.memories");
      assert.equal(memory.created_by, a.id);
      assert.equal(memory.visibility, "private");
      assert.equal(memory.happened_on, "2024-06-02");
      const [asset] = await db.query<{ object_key: string; preview_key: string }>("select object_key,preview_key from love.media_assets");
      assert.deepEqual(new Uint8Array(await (await openObject(asset.object_key)).arrayBuffer()), Uint8Array.of(1, 2, 3, 4));
      assert.deepEqual(new Uint8Array(await (await openObject(asset.preview_key)).arrayBuffer()), Uint8Array.of(5, 6, 7));
      const [letter] = await db.query<{ id: string; sender_id: string; recipient_id: string; envelope: string }>("select id,sender_id,recipient_id,body as envelope from love.letters join love.letter_bodies on letter_id=id");
      assert.equal(letter.sender_id, a.id);
      assert.equal(letter.recipient_id, b.id);
      assert.equal(await openLetter(letter.id, letter.envelope), "backup-secret-until-open");
      assert.deepEqual(await db.query("select love.read_letter_body($1,$2) as body", [letter.id, b.id]), [{ body: null }]);
      await db.query("update love.letters set opens_at=now()-interval '1 second' where id=$1", [letter.id]);
      assert.deepEqual(await db.query("select love.read_letter_body($1,$2) as body", [letter.id, b.id]), [{ body: letter.envelope }]);
      await db.query("insert into love.access_logs(user_id,action,target) values($1,'memory.read',$2)", [b.id, memory.id]);
      assert.deepEqual(await db.query("select id::int from love.access_logs order by id"), [{ id: 1 }, { id: 2 }]);
    }
  } finally {
    await closeDatabase();
  }
} else {
  const root = await mkdtemp(join(tmpdir(), "love-space-restore-"));
  const source = join(root, "source");
  const target = join(root, "target");
  const backup = join(root, "backup");
  const env = {
    ...process.env, LOVE_SPACE_LOCAL: "1", LOVE_LETTER_KEY: randomBytes(32).toString("hex"),
    LOVE_ADMIN_A_EMAIL: "source-a@example.test", LOVE_ADMIN_A_PASSWORD: "Restore-fixture-only-A",
    LOVE_ADMIN_B_EMAIL: "source-b@example.test", LOVE_ADMIN_B_PASSWORD: "Restore-fixture-only-B"
  };
  function run(data: string, script: string, args: string[], expected: number = 0) {
    const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/" + script + ".ts", ...args], {
      env: { ...env, LOVE_SPACE_DATA_DIR: data }, encoding: "utf8"
    });
    assert.equal(result.status, expected, result.stdout + result.stderr);
    return result.stdout + result.stderr;
  }
  try {
    for (const targetDir of [source, target]) {
      run(targetDir, "manage", ["migrate"]);
      run(targetDir, "manage", ["init"]);
    }
    run(source, "check-restore", ["seed"]);
    run(source, "manage", ["backup", backup]);
    const path = join(backup, "data.json");
    const copied = await readFile(path, "utf8");
    assert(!copied.includes("backup-secret-until-open") && !copied.includes("Restore-fixture-only"));
    await writeFile(path, copied + " ");
    assert.match(run(target, "manage", ["restore", backup], 1), /checksum/);
    await writeFile(path, copied);
    run(target, "manage", ["restore", backup]);
    run(target, "check-restore", ["verify"]);
    assert.match(run(target, "manage", ["restore", backup], 1), /empty destination/);
    console.log("Restored complete data and media to a fresh PostgreSQL database. Verified checksums, account remapping, and the future-letter gate before and after release.");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
