import { transaction } from "./db";

export const tables = [
  "memories", "media_assets", "album_items", "trip_locations", "letters", "letter_bodies",
  "daily_questions", "daily_answers", "messages", "likes", "share_access", "activity_logs", "access_logs"
] as const;

export type BackupRow = Record<string, unknown>;
export type BackupUser = { id: string; slot: number; nickname: string; avatar_id: string | null };
export type BackupData = {
  version: 1; created_at: string; users: BackupUser[]; settings: BackupRow;
  tables: Record<(typeof tables)[number], BackupRow[]>;
};

export async function backupData(): Promise<BackupData> {
  return transaction(async (tx) => {
    await tx.exec("set transaction isolation level repeatable read read only");
    const users = await tx.query<BackupUser>("select id,slot,nickname,avatar_id from love.users order by slot");
    const [settings] = await tx.query<BackupRow>("select * from love.site_settings where id=1");
    const rows = {} as BackupData["tables"];
    for (const name of tables) {
      // Convert bigint identities and counts to lossless JSON values.
      const sql = name === "access_logs" || name === "activity_logs"
        ? "select x.*,x.id::text as id from love." + name + " x order by x.id"
        : "select * from love." + name;
      rows[name] = await tx.query<BackupRow>(sql);
    }
    return { version: 1, created_at: new Date().toISOString(), users, settings, tables: rows };
  });
}
