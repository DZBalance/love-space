import { db } from "./db";
import { daysBetween } from "./model";

const prompts = [
  "最近哪一件小事，让你又想起了我？",
  "如果下周有一个无所事事的下午，你想一起做什么？",
  "哪一首歌最像我们最近的生活？",
  "你想保留我们哪一个日常习惯？",
  "最近有什么新鲜事，想第一个分享给我？",
  "如果重过一次某个平凡日子，你会选哪一天？",
  "什么时候，你觉得自己被我好好理解了？",
  "有没有一件没试过的小事，想约我一起做？",
  "最近哪一句话让你记了很久？",
  "你希望我们把什么写进下一页日记里？",
  "最近忙碌的时候，怎样陪伴你最合适？",
  "如果为今年的我们拍一张照片，它应该在哪里拍？"
];
const quotes = [
  "我想和你把普通的日子过得很认真。",
  "谢谢你，让我有了许多想慢慢说的话。",
  "我们一起把生活过成喜欢的样子。",
  "忙完以后，记得留一点时间给我们。",
  "我喜欢关于你的小事，也想听听你今天过得怎么样。",
  "明天有明天的事。今天想先给你一个拥抱。",
  "能和你一起见证彼此的小变化，是很多很多好事里的一件。"
];

const indexFor = (day: string, length: number) => ((daysBetween("2024-01-01", day) % length) + length) % length;
export const promptFor = (day: string) => prompts[indexFor(day, prompts.length)];
export const quoteFor = (day: string) => quotes[indexFor(day, quotes.length)];

export async function questionFor(day: string) {
  const [row] = await db.query<{ prompt: string }>("select prompt from love.daily_questions where day=$1", [day]);
  return row?.prompt ?? promptFor(day);
}
