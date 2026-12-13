import { letter } from "@/lib/letters";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const row = await letter((await params).id);
  const headers = { "Cache-Control": "private, no-store" };
  if (!row || row.body === null) return Response.json({ error: "情书暂不可读取。" }, { status: 404, headers });
  return Response.json({ id: row.id, title: row.title, body: row.body }, { headers });
}
