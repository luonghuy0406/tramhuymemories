import { drawDecor, loadDecor, type Decor } from "./decor";

const PHOTO_EDGE = 1600;
const THUMB_EDGE = 480;

export type Shot = { photo: Blob; thumb: Blob; width: number; height: number; url: string };

type Source = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;
type Rect = { x: number; y: number; w: number; h: number };

async function draw(source: Source, rect: Rect, maxEdge: number, quality: number) {
  const scale = Math.min(1, maxEdge / Math.max(rect.w, rect.h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(rect.w * scale));
  canvas.height = Math.max(1, Math.round(rect.h * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, rect.x, rect.y, rect.w, rect.h, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
  if (!blob) throw new Error("encode");
  return { blob, width: canvas.width, height: canvas.height };
}

async function toShot(source: Source, rect: Rect): Promise<Shot> {
  const full = await draw(source, rect, PHOTO_EDGE, 0.84);
  const thumb = await draw(source, rect, THUMB_EDGE, 0.72);
  return {
    photo: full.blob,
    thumb: thumb.blob,
    width: full.width,
    height: full.height,
    url: URL.createObjectURL(full.blob),
  };
}

/** Phần vuông ở giữa hình camera. Khung ngắm và ảnh chụp dùng chung, nên thấy sao chụp vậy. */
export function visibleRect(video: HTMLVideoElement, zoom: number): Rect {
  const side = Math.min(video.videoWidth, video.videoHeight) / zoom;
  return { x: (video.videoWidth - side) / 2, y: (video.videoHeight - side) / 2, w: side, h: side };
}

export function shotFromVideo(video: HTMLVideoElement, zoom = 1): Promise<Shot> {
  return toShot(video, visibleRect(video, zoom));
}

/** Ảnh chọn từ máy giữ nguyên tỉ lệ để không cắt mất ai trong ảnh nhóm. */
export async function shotFromFile(file: File): Promise<Shot> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    return await toShot(img, { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight });
  } finally {
    URL.revokeObjectURL(src);
  }
}

/** Gộp khung và sticker vào ảnh trước khi gửi. */
export async function decorate(shot: Shot, decor: Decor): Promise<Pick<Shot, "photo" | "thumb">> {
  if (!decor.frame && decor.stickers.length === 0) return shot;
  const src = URL.createObjectURL(shot.photo);
  try {
    const img = new Image();
    img.src = src;
    await Promise.all([img.decode(), loadDecor(decor)]);
    const canvas = document.createElement("canvas");
    canvas.width = shot.width;
    canvas.height = shot.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return shot;
    ctx.drawImage(img, 0, 0, shot.width, shot.height);
    drawDecor(ctx, decor, shot.width, shot.height);
    const all = { x: 0, y: 0, w: shot.width, h: shot.height };
    const full = await draw(canvas, all, PHOTO_EDGE, 0.86);
    const thumb = await draw(canvas, all, THUMB_EDGE, 0.74);
    return { photo: full.blob, thumb: thumb.blob };
  } catch {
    return shot; // thà gửi ảnh gốc còn hơn mất ảnh
  } finally {
    URL.revokeObjectURL(src);
  }
}
