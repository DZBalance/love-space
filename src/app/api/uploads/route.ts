import { apiError, AppError, checkOrigin, rateLimit, viewer } from "@/lib/auth";
import { prepareUpload } from "@/lib/uploads";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { admin } = await viewer();
    if (!admin) throw new AppError("请先登录。", 401);
    await rateLimit("upload", admin.id, 250, 3600);
    return Response.json(await prepareUpload(admin, await request.json()));
  } catch (error) {
    return apiError(error);
  }
}
