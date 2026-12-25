import frames from "./frames.json";
import stickers from "./stickers.json";
import { wedding } from "./wedding";

/**
 * Kho khung hình và sticker do dâu rể tự tạo.
 * Khung: public/frames/<id>.webp (1200x1200, ruột trong suốt) và <id>-nho.webp cho ô chọn.
 * Sticker: public/stickers/<id>.webp.
 */
export type Ctx = CanvasRenderingContext2D;
type Font = "--hand" | "--ui";

const INK = "#1b1014";
const RED = "#a3142c";

// ---------------------------------------------------------------- tài nguyên

const cssFont = (font: Font) => getComputedStyle(document.documentElement).getPropertyValue(font).trim() || "sans-serif";
const WEIGHT: Record<Font, string> = { "--hand": "400", "--ui": "600" };

const images = new Map<string, Promise<HTMLImageElement | null>>();
const ready = new Map<string, HTMLImageElement>();
function loadImage(src: string) {
  let job = images.get(src);
  if (!job) {
    const img = new Image();
    img.src = src;
    job = img.decode().then(
      () => (ready.set(src, img), img),
      () => (images.delete(src), null), // lần sau thử tải lại
    );
    images.set(src, job);
  }
  return job;
}

/** Canvas không tự chờ font tải xong. */
const loadFonts = () =>
  Promise.all(
    (["--hand", "--ui"] as const).map((f) =>
      document.fonts.load(`${WEIGHT[f]} 40px ${cssFont(f)}`, `${wedding.couple} ${wedding.date} aăâđêôơưạảấầẩẫậắằẳẵặ`).catch(() => {}),
    ),
  );

/** Gọi trước khi vẽ: tải đúng khung và sticker sẽ dùng. */
export async function loadDecor(decor: Decor) {
  const sources = decor.stickers.map((s) => stickerUrl(s.id));
  if (decor.frame) sources.push(frameUrl(decor.frame));
  await Promise.all(sources.map(loadImage));
}

type Text = { x: number; y: number; size: number; max?: number; color: string; font?: Font };

function write(ctx: Ctx, text: string, o: Text) {
  const font = o.font ?? "--ui";
  const set = (size: number) => (ctx.font = `${WEIGHT[font]} ${size}px ${cssFont(font)}`);
  set(o.size);
  const width = ctx.measureText(text).width;
  if (o.max && width > o.max) set((o.size * o.max) / width);
  ctx.fillStyle = o.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, o.x, o.y);
}

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

// ---------------------------------------------------------------- sticker

type StickerDef = { id: string; label: string; w: number; h: number };
export const STICKERS: StickerDef[] = stickers;
const byId = new Map(STICKERS.map((s) => [s.id, s]));

export const stickerUrl = (id: string) => `/stickers/${id}.webp`;
export function stickerInfo(id: string) {
  const s = byId.get(id);
  return s && { label: s.label, ratio: s.w / s.h, wide: s.w / s.h > 1.3 };
}

// ---------------------------------------------------------------- khung

/**
 * Toạ độ tính trên khung 1200x1200.
 * cut: cột và hàng ít hoa văn nhất; ảnh ngang hoặc dọc thì chỉ nới ở đó, hình trang trí không bị méo.
 * band: bề rộng đoạn nới; khung kẻ ô có band bằng một chu kỳ ô và được lặp lại thay vì kéo dãn.
 */
type FrameDef = { id: string; label: string; cut: number[]; band: number[] };
export const FRAMES: FrameDef[] = frames;
const SIDE = 1200;

export const frameUrl = (id: string) => `/frames/${id}.webp`;
export const frameThumb = (id: string) => `/frames/${id}-nho.webp`;

/** Chia một cạnh thành các đoạn [từ, dài, đến, dài mới]; đoạn giữa gánh toàn bộ phần dư. */
function split(cut: number, band: number, length: number, u: number) {
  const a = cut - band / 2;
  const b = cut + band / 2;
  const start = Math.round(a * u);
  const end = Math.round(length - (SIDE - b) * u);
  const times = band > 20 ? Math.max(1, Math.round((end - start) / (band * u))) : 1;
  const at = (i: number) => Math.round(start + ((end - start) * i) / times);
  return [
    [0, a, 0, start],
    ...Array.from({ length: times }, (_, i) => [a, band, at(i), at(i + 1) - at(i)]),
    [b, SIDE - b, end, length - end],
  ];
}

export function drawFrame(ctx: Ctx, id: string, w: number, h: number) {
  const frame = FRAMES.find((f) => f.id === id);
  const img = frame && ready.get(frameUrl(id));
  if (!frame || !img) return;
  const u = Math.min(w, h) / SIDE;
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  if (w === h) ctx.drawImage(img, 0, 0, w, h);
  else {
    const rows = w > h ? [[0, SIDE, 0, h]] : split(frame.cut[1], frame.band[1], h, u);
    const cols = w > h ? split(frame.cut[0], frame.band[0], w, u) : [[0, SIDE, 0, w]];
    for (const [sy, sh, dy, dh] of rows) for (const [sx, sw, dx, dw] of cols) ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- trang trí của một tấm ảnh

/** x, y: tâm sticker theo tỉ lệ ảnh; size: bề rộng theo cạnh ngắn; rotate: độ. */
export type Placed = { key: number; id: string; x: number; y: number; size: number; rotate: number };
export type Decor = { frame: string | null; stickers: Placed[] };
export const NO_DECOR: Decor = { frame: null, stickers: [] };

export function drawDecor(ctx: Ctx, decor: Decor, w: number, h: number) {
  if (decor.frame) drawFrame(ctx, decor.frame, w, h);
  for (const s of decor.stickers) {
    const img = ready.get(stickerUrl(s.id));
    if (!img) continue;
    const width = s.size * Math.min(w, h);
    const height = width / (stickerInfo(s.id)?.ratio ?? 1);
    ctx.save();
    ctx.imageSmoothingQuality = "high";
    ctx.translate(s.x * w, s.y * h);
    ctx.rotate((s.rotate * Math.PI) / 180);
    ctx.drawImage(img, -width / 2, -height / 2, width, height);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- thẻ đặt bàn cho dâu rể in

export async function tableCard(qrUrl: string): Promise<HTMLCanvasElement> {
  const [qr, bow] = await Promise.all([loadImage(qrUrl), loadImage(stickerUrl("no-hong")), loadFonts()]);
  const canvas = document.createElement("canvas");
  const [w, h] = [1240, 1748]; // A6 dọc, 300 dpi
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff3ea";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = RED;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(52, 52, w - 104, h - 104, 64);
  ctx.stroke();
  if (bow) {
    const bw = 230;
    ctx.drawImage(bow, (w - bw) / 2, 16, bw, (bw * bow.naturalHeight) / bow.naturalWidth);
  }
  write(ctx, wedding.couple, { x: w / 2, y: 320, size: 92, max: w - 240, color: RED, font: "--hand" });
  if (wedding.date) write(ctx, wedding.date, { x: w / 2, y: 418, size: 40, color: RED });
  write(ctx, "Chụp một tấm tặng tụi mình nhé!", { x: w / 2, y: 506, size: 50, max: w - 220, color: INK });
  box(ctx, w / 2 - 390, 590, 780, 780, 70, "#fff");
  if (qr) ctx.drawImage(qr, w / 2 - 350, 630, 700, 700);
  write(ctx, "Quét mã, chụp ảnh, gửi lời chúc nhé", { x: w / 2, y: 1464, size: 44, color: INK });
  write(ctx, wedding.url.replace("https://", ""), { x: w / 2, y: 1620, size: 34, color: RED });
  return canvas;
}
