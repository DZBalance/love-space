import { memory } from "@/lib/content";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const row = await memory((await params).id);
  const headers = { "Cache-Control": "private, no-store" };
  if (!row) return Response.json({ error: "内容不存在。" }, { status: 404, headers });
  const { id, title, kind, body, happened_on } = row;
  return Response.json({ id, title, kind, body, happened_on }, { headers });
}
