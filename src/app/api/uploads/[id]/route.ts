import { apiError, AppError, checkOrigin, viewer } from "@/lib/auth";
import { isLocal } from "@/lib/db";
import { uuidPattern } from "@/lib/model";
import { writeLocalUpload } from "@/lib/storage";
import { finalizeUpload, getPending } from "@/lib/uploads";

export const maxDuration = 60;
type Route = { params: Promise<{ id: string }> };

async function context(request: Request, route: Route) {
  checkOrigin(request);
  const { admin } = await viewer();
  if (!admin) throw new AppError("请先登录。", 401);
  const { id } = await route.params;
  if (!uuidPattern.test(id)) throw new AppError("上传不存在。", 404);
  return { admin, id };
}

export async function PUT(request: Request, route: Route) {
  try {
    const { admin, id } = await context(request, route);
    if (!isLocal) throw new AppError("上传地址无效。", 404);
    const pending = await getPending(admin, id);
    if (!pending || !request.body) throw new AppError("上传不存在。", 404);
    await writeLocalUpload("staging/" + id, request.body, Number(pending.bytes));
    return new Response(null, { status: 204 });
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request, route: Route) {
  try {
    const { admin, id } = await context(request, route);
    return Response.json(await finalizeUpload(admin, id));
  } catch (error) { return apiError(error); }
}
