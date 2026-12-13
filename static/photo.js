import { checkMedia } from "./entries.js";

export const photoTypes = "image/jpeg,image/png,image/webp,image/avif,image/gif,image/heic,image/heif,.heic,.heif";

// Re-encoding removes EXIF (including location) and limits storage and mobile data use.
export async function preparePhoto(file, shared = true) {
  if (!file?.size || file.size > 25 * 1024 * 1024) throw new Error("请选择一张 25 MB 以内的照片。");
  const heic = /^image\/hei[cf](-sequence)?$/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
  if (!heic && !shared) return checkMedia(file);
  if (!heic && !/^image\/(jpeg|png|webp|avif|gif)$/.test(file.type)) {
    throw new Error("请选择 JPG、PNG、HEIC、WebP、AVIF 或 GIF 照片。");
  }
  let bitmap;
  const canvas = document.createElement("canvas");
  try {
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      if (!heic) throw new Error();
      const { heicTo } = await import("./heic.js");
      bitmap = await heicTo({ blob: file, type: "bitmap" });
    }
    const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d", { alpha: false });
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.87));
    if (!jpeg || jpeg.type !== "image/jpeg" || jpeg.size > 8 * 1024 * 1024) throw new Error();
    return jpeg;
  } catch {
    throw new Error("这张照片无法转换，请用系统相册另存为 JPG 后再试。");
  } finally {
    bitmap?.close();
    canvas.width = canvas.height = 1;
  }
}
