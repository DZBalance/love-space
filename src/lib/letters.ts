import { cache } from "react";
import { viewer } from "./auth";
import { recordAccess } from "./content";
import { db, transaction } from "./db";
import { uuidPattern } from "./model";
import { openLetter } from "./sealed";

export type Letter = {
  id: string; title: string; sender_id: string; recipient_id: string; sender: string; recipient: string;
  opens_at: Date; read_at: Date | null; created_at: Date; future: boolean; unlocked: boolean;
};

const columns = "select l.*, sender.nickname as sender, recipient.nickname as recipient, l.opens_at <= now() as unlocked from love.letters l join love.users sender on sender.id=l.sender_id join love.users recipient on recipient.id=l.recipient_id";

export async function letterList() {
  const { admin } = await viewer();
  if (!admin) return [];
  return db.query<Letter>(columns + " where $1 in (l.sender_id,l.recipient_id) order by l.created_at desc limit 150", [admin.id]);
}

export const letter = cache(async (id: string) => {
  const current = await viewer();
  if (!current.admin || !uuidPattern.test(id)) return null;
  const [row] = await db.query<Letter & { body: string | null }>(
    columns.replace("select l.*,", "select l.*,love.read_letter_body(l.id,$2) as body,") + " where l.id=$1 and $2 in (l.sender_id,l.recipient_id)",
    [id, current.admin.id]
  );
  if (row?.body != null) {
    row.body = await openLetter(row.id, row.body);
    await recordAccess(current, null, "letter.read", row.id);
  }
  return row ?? null;
});

export async function markLetterRead(id: string, reader: string) {
  return transaction(async (tx) => Boolean((await tx.query(
    "update love.letters set read_at=coalesce(read_at,now()) where id=$1 and recipient_id=$2 and opens_at<=now() returning id", [id, reader]
  )).length));
}
