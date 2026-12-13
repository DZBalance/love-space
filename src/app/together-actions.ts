"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { AppError, requireAdmin } from "@/lib/auth";
import { memories } from "@/lib/content";
import { db, transaction } from "@/lib/db";
import { markLetterRead } from "@/lib/letters";
import { field, idField, isoDate, log, must, siteDate } from "@/lib/mutations";
import { sealLetter } from "@/lib/sealed";
import { promptFor } from "@/lib/together";

async function perform(path: string, task: () => Promise<string | void>) {
  let target = path;
  try { target = await task() || path; }
  catch (error) {
    if (!(error instanceof AppError)) throw error;
    redirect(path + "?error=" + encodeURIComponent(error.message));
  }
  redirect(target);
}

export async function sendLetter(form: FormData) {
  const admin = await requireAdmin();
  await perform("/letters/new", async () => {
    const title = must(z.string().min(1).max(120), field(form, "title"));
    const body = must(z.string().min(1).max(24000), field(form, "body"));
    const recipient = idField(form, "recipient");
    if (recipient === admin.id) throw new AppError("请为另一位管理员写信。");
    const rawDate = field(form, "opens_on");
    const date = rawDate ? must(isoDate, rawDate) : null;
    const id = await transaction(async (tx) => {
      const [letter] = await tx.query<{ id: string }>(
        "insert into love.letters(sender_id,recipient_id,title,opens_at,future) select $1,u.id,$3,coalesce(($4::date::timestamp at time zone s.timezone),now()),$4 is not null from love.users u cross join love.site_settings s where u.id=$2 and s.id=1 and ($4::date is null or $4::date>(now() at time zone s.timezone)::date) returning id",
        [admin.id, recipient, title, date]
      );
      if (!letter) throw new AppError("请确认收件人，未来情书的开启日期必须晚于今天。");
      await tx.query("insert into love.letter_bodies(letter_id,body) values($1,$2)", [letter.id, await sealLetter(letter.id, body)]);
      await log(admin, "letter.send", letter.id, tx);
      return letter.id;
    });
    return "/letters/" + id;
  });
}

export async function confirmRead(form: FormData) {
  const admin = await requireAdmin();
  const id = idField(form);
  await perform("/letters/" + id, async () => {
    if (!await markLetterRead(id, admin.id)) throw new AppError("这封信还不能标记为已读。");
  });
}

export async function saveAnswer(form: FormData) {
  const admin = await requireAdmin();
  await perform("/together", async () => {
    const answer = must(z.string().min(1).max(2000), field(form, "answer"));
    const day = await siteDate();
    if (field(form, "day") !== day) throw new AppError("今天的问题已更新，请刷新后再回答。");
    await transaction(async (tx) => {
      await tx.query("insert into love.daily_questions(day,prompt) values($1,$2) on conflict do nothing", [day, promptFor(day)]);
      await tx.query("insert into love.daily_answers(day,user_id,answer) values($1,$2,$3) on conflict(day,user_id) do update set answer=excluded.answer,updated_at=now()",
        [day, admin.id, answer]);
    });
    return "/together?saved=1";
  });
}

export async function saveQuestion(form: FormData) {
  const admin = await requireAdmin();
  await perform("/together", async () => {
    const day = await siteDate();
    if (field(form, "day") !== day) throw new AppError("日期已更新，请重新打开页面。");
    const prompt = must(z.string().min(1).max(240), field(form, "prompt"));
    await transaction(async (tx) => {
      await tx.exec("select pg_advisory_xact_lock(12031530)");
      await tx.query("insert into love.daily_questions(day,prompt,created_by) values($1,$2,$3) on conflict do nothing", [day, prompt, admin.id]);
      await tx.query("select day from love.daily_questions where day=$1 for update", [day]);
      if ((await tx.query("select day from love.daily_answers where day=$1", [day])).length) throw new AppError("已有回答，今天的问题已锁定。");
      await tx.query("update love.daily_questions set prompt=$1,created_by=$2 where day=$3", [prompt, admin.id, day]);
    });
  });
}

export async function postTogether(form: FormData) {
  const admin = await requireAdmin();
  await perform("/together", async () => {
    const kind = must(z.enum(["couple", "quote"]), field(form, "kind"));
    const body = must(z.string().min(1).max(kind === "quote" ? 300 : 1600), field(form, "body"));
    await db.query("insert into love.messages(kind,author_name,body,author_id,status) values($1,$2,$3,$4,'approved')", [
      kind, admin.nickname, body, admin.id
    ]);
    return "/together?saved=1";
  });
}

export async function randomMemory() {
  await requireAdmin();
  const [row] = await memories({ kinds: ["photo", "diary", "event", "trip", "video", "audio"], includeAlbumItems: true, order: "random", limit: 1 });
  redirect(row ? "/memory/" + row.id : "/together?empty=1");
}
