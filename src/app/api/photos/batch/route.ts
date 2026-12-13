import { apiError, AppError, checkOrigin, rateLimit, viewer } from "@/lib/auth";
import { saveMemory } from "@/lib/mutations";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { admin } = await viewer();
    if (!admin) throw new AppError("请先登录。", 401);
    await rateLimit("batch", admin.id, 250, 3600);
    const data = await request.json();
    const form = new FormData();
    for (const key of ["title", "visibility", "happened_on", "category", "tags", "album_id"]) {
      if (typeof data?.[key] === "string") form.set(key, data[key]);
    }
    form.set("kind", "photo");
    return Response.json({ id: await saveMemory(admin, form) });
  } catch (error) { return apiError(error); }
}
