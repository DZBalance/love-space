import { viewer } from "@/lib/auth";
import { authorizedAsset, recordAccess } from "@/lib/content";
import { openObject } from "@/lib/storage";

async function serve(request: Request, { params }: { params: Promise<{ id: string }> }, head = false) {
  const { id } = await params;
  const current = await viewer();
  const asset = await authorizedAsset(id, current);
  const headers = new Headers({ "Cache-Control": "private, no-store", "Cross-Origin-Resource-Policy": "same-origin" });
  const download = new URL(request.url).searchParams.get("download") === "1";
  if (!asset || (download && !asset.allow_download && !current.admin)) return new Response(null, { status: 404, headers });
  const key = !download ? asset.preview_key || asset.object_key : asset.object_key;
  const range = request.headers.get("range");
  if (range && !/^bytes=(?:\d{1,12}-\d{0,12}|-\d{1,12})$/.test(range)) return new Response(null, { status: 416, headers });
  const source = await openObject(key, range, head);
  if (![200, 206, 416].includes(source.status)) {
    await source.body?.cancel();
    return new Response(null, { status: 404, headers });
  }
  if (!head && source.ok && (asset.visibility !== "public" || (asset.album_visibility && asset.album_visibility !== "public"))) {
    await recordAccess(current, asset.grant_id, download ? "media.download" : "media.read", id);
  }
  for (const name of ["content-length", "content-range", "accept-ranges"]) {
    const value = source.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set("Content-Type", !download && asset.preview_key ? "image/webp" : asset.mime);
  if (download) headers.set("Content-Disposition", "attachment; filename*=UTF-8''" + encodeURIComponent(asset.name));
  return new Response(head ? null : source.body, { status: source.status, headers });
}

export function GET(request: Request, route: { params: Promise<{ id: string }> }) { return serve(request, route); }
export function HEAD(request: Request, route: { params: Promise<{ id: string }> }) { return serve(request, route, true); }
