import packed from "./stickers.json";
import { wedding } from "./wedding";

/**
 * Kho khung hình và sticker. Tất cả vẽ bằng canvas để bản xem trước và ảnh gửi đi giống hệt nhau.
 * Sticker hình: Fluent Emoji 3D của Microsoft (giấy phép MIT, xem public/stickers/LICENSE.txt).
 */
export type Ctx = CanvasRenderingContext2D;
type Font = "--hand" | "--ui" | "--fat" | "mono";

const INK = "#1b1014";
const RED = "#a3142c";
const PINK = "#ff5fa2";
const PAPER = "#fbfaf6";

// ---------------------------------------------------------------- tài nguyên

const cssFont = (font: Font) =>
  font === "mono"
    ? "ui-monospace, Menlo, 'Roboto Mono', monospace"
    : getComputedStyle(document.documentElement).getPropertyValue(font).trim() || "sans-serif";
const WEIGHT: Record<Font, string> = { "--hand": "400", "--ui": "600", "--fat": "800", mono: "700" };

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

const PROPS = { ribbon: "/props/ribbon.webp", ball: "/props/mirror_ball.webp", sparkles: "/props/sparkles.webp", cherries: "/props/cherries.webp" };
const VIETNAMESE = "aăâbcdđeêghiklmnoôơpqrstuưvxyàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ";

/**
 * Gọi trước khi vẽ: canvas không tự chờ font và hình tải xong.
 * Truyền id sticker sẽ vẽ, hoặc "texts" khi cần mọi sticker chữ; font chữ mập chỉ tải trong hai trường hợp đó.
 */
export async function loadDecor(stickers: string[] | "texts" = []) {
  const ids = stickers === "texts" ? [] : stickers;
  const fonts: Font[] = stickers.length > 0 ? ["--hand", "--ui", "--fat"] : ["--hand", "--ui"];
  const text = `${VIETNAMESE}${VIETNAMESE.toUpperCase()}0123456789&!,. ${wedding.couple}`;
  await Promise.all([
    ...fonts.map((f) => document.fonts.load(`${WEIGHT[f]} 40px ${cssFont(f)}`, text).catch(() => {})),
    ...Object.values(PROPS).map(loadImage),
    ...ids.map((id) => byId.get(id)?.src).filter((src) => src !== undefined).map(loadImage),
  ]);
}

type Text = { x: number; y: number; size: number; max?: number; color: string | CanvasGradient; font?: Font; align?: CanvasTextAlign };

export function write(ctx: Ctx, text: string, o: Text) {
  const font = o.font ?? "--ui";
  const set = (size: number) => (ctx.font = `${WEIGHT[font]} ${size}px ${cssFont(font)}`);
  set(o.size);
  const width = ctx.measureText(text).width;
  if (o.max && width > o.max) set((o.size * o.max) / width);
  ctx.fillStyle = o.color;
  ctx.textAlign = o.align ?? "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, o.x, o.y);
}

export function prop(ctx: Ctx, name: keyof typeof PROPS, x: number, y: number, size: number, rotate = 0) {
  const img = ready.get(PROPS[name]);
  if (!img) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rotate * Math.PI) / 180);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}

const pad = (n: number) => String(n).padStart(2, "0");
const today = () => {
  const d = new Date();
  return { short: wedding.date || `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`, d };
};

// ---------------------------------------------------------------- sticker chữ

type StickerDef = { id: string; label: string; w: number; h: number; wide?: boolean; src?: string; draw?: (ctx: Ctx) => void };

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Bong bóng tin nhắn. */
const bubble = (text: string, w: number, from: string, to: string, color: string, mine: boolean): StickerDef => ({
  id: text, label: text, w, h: 60, wide: true,
  draw: (ctx) => {
    const shape = new Path2D();
    shape.roundRect(5, 5, w - 10, 44, 22);
    const tail = new Path2D(mine ? `M${w - 24} 38C${w - 18} 48 ${w - 12} 52 ${w - 5} 53C${w - 14} 56 ${w - 28} 54 ${w - 36} 47Z` : "M24 38C18 48 12 52 5 53C14 56 28 54 36 47Z");
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 7;
    ctx.lineJoin = "round";
    ctx.stroke(shape);
    ctx.stroke(tail);
    const paint = ctx.createLinearGradient(0, 5, 0, 52);
    paint.addColorStop(0, from);
    paint.addColorStop(1, to);
    ctx.fillStyle = paint;
    ctx.fill(shape);
    ctx.fill(tail);
    write(ctx, text, { x: w / 2, y: 27.5, size: 20, max: w - 36, color });
  },
});

/** Chữ mập viền hai lớp. */
const fat = (text: string, w: number, from: string, to: string, tilt = -4): StickerDef => ({
  id: text, label: text, w, h: 84, wide: true,
  draw: (ctx) => {
    ctx.translate(w / 2, 45);
    ctx.rotate((tilt * Math.PI) / 180);
    ctx.lineJoin = "round";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 46px ${cssFont("--fat")}`;
    for (const [color, width] of [["#fff", 17], [INK, 9]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeText(text, 0, 0, w - 24);
    }
    const paint = ctx.createLinearGradient(0, -22, 0, 22);
    paint.addColorStop(0, from);
    paint.addColorStop(1, to);
    ctx.fillStyle = paint;
    ctx.fillText(text, 0, 0, w - 24);
  },
});

/** Băng dính đánh máy, mỗi dòng một miếng. */
const tape = (id: string, lines: string[], back: string, color: string): StickerDef => ({
  id, label: lines.join(" "), w: 200, h: 34 * lines.length + 8, wide: true,
  draw: (ctx) => {
    lines.forEach((line, i) => {
      ctx.save();
      ctx.translate(100 + (i % 2 ? 9 : -9), 21 + i * 33);
      ctx.rotate(((i % 2 ? 1.5 : -2) * Math.PI) / 180);
      ctx.font = `600 21px ${cssFont("--ui")}`;
      const w = Math.min(ctx.measureText(line).width + 24, 178);
      ctx.shadowColor = "rgb(0 0 0 / 0.3)";
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;
      box(ctx, -w / 2, -16, w, 32, 3, back);
      ctx.shadowColor = "transparent";
      write(ctx, line, { x: 0, y: 1, size: 21, max: w - 16, color });
      ctx.restore();
    });
  },
});

/** Thẻ thông báo. */
const notice = (title: string, body: string): StickerDef => ({
  id: title, label: `${title} ${body}`, w: 250, h: 66, wide: true,
  draw: (ctx) => {
    ctx.shadowColor = "rgb(0 0 0 / 0.28)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    box(ctx, 6, 4, 238, 54, 17, "rgb(255 255 255 / 0.95)");
    ctx.shadowColor = "transparent";
    box(ctx, 14, 13, 36, 36, 11, PINK);
    heart(ctx, 32, 31.5, 9, "#fff");
    write(ctx, title, { x: 60, y: 22, size: 14, max: 140, color: INK, align: "left" });
    write(ctx, "bây giờ", { x: 234, y: 22, size: 10.5, color: "#8b8287", align: "right" });
    write(ctx, body, { x: 60, y: 41, size: 13.5, max: 174, color: "#4b4046", align: "left" });
  },
});

function heart(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 40, r / 40);
  ctx.fillStyle = color;
  ctx.fill(new Path2D("M0 38C-32 14-42-4-42-19C-42-33-31-41-20-41C-11-41-4-36 0-28C4-36 11-41 20-41C31-41 42-33 42-19C42-4 32 14 0 38Z"));
  ctx.restore();
}

const TEXT_STICKERS: StickerDef[] = [
  bubble("cưới thiệt rồi nè", 210, "#4ea6ff", "#0a7cff", "#fff", true),
  fat("XINH XỈU", 236, "#ffc2dc", PINK),
  tape("dinh-noc", ["đỉnh nóc", "kịch trần"], "#fff", INK),
  fat("HẾT Ế", 176, "#f1ff8a", "#c8f000", 4),
  notice("Cô dâu", "đã thả tim ảnh của bạn"),
  tape("nha-gai", ["team nhà gái"], "#ffb3d1", INK),
  tape("nha-trai", ["team nhà trai"], "#a9d4ff", INK),
  fat("DZÔ 100%", 246, "#ffe08a", "#ff9d1c", -3),
  bubble("ủa khóc hả trời", 196, "#f1f1f3", "#e2e2e6", INK, false),
  fat("MÃI KEO", 220, "#d9c8ff", "#9a7bff", 3),
];

// Xen hình với chữ để kệ sticker không bị tách làm hai khối.
export const STICKERS: StickerDef[] = packed.flatMap((s, i) => {
  const image: StickerDef = { ...s, src: `/stickers/${s.id}.webp` };
  return i % 3 === 1 && TEXT_STICKERS[(i - 1) / 3] ? [image, TEXT_STICKERS[(i - 1) / 3]] : [image];
});
const byId = new Map(STICKERS.map((s) => [s.id, s]));

export function stickerInfo(id: string) {
  const s = byId.get(id);
  return s && { label: s.label, ratio: s.w / s.h, wide: s.wide === true };
}

function drawSticker(ctx: Ctx, id: string, width: number) {
  const s = byId.get(id);
  if (!s) return;
  ctx.save();
  const k = width / s.w;
  ctx.scale(k, k);
  const img = s.src && ready.get(s.src);
  if (img) ctx.drawImage(img, 0, 0, s.w, s.h);
  else s.draw?.(ctx);
  ctx.restore();
}

const textUrls = new Map<string, string>();
export function stickerUrl(id: string): string {
  const s = byId.get(id);
  if (s?.src) return s.src;
  let url = textUrls.get(id);
  if (!url) {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = Math.round(640 / (stickerInfo(id)?.ratio ?? 1));
    drawSticker(canvas.getContext("2d")!, id, canvas.width);
    url = canvas.toDataURL();
    textUrls.set(id, url);
  }
  return url;
}

// ---------------------------------------------------------------- khung

/** u = 1% cạnh ngắn, để khung cân đối với cả ảnh vuông, ngang và dọc. */
type FrameDef = { id: string; label: string; draw: (ctx: Ctx, w: number, h: number, u: number) => void };

/** Tô phần viền, chừa ô ảnh ở giữa. */
function mat(ctx: Ctx, w: number, h: number, fill: string | CanvasGradient, l: number, t: number, r: number, b: number, radius = 0) {
  const p = new Path2D();
  p.rect(0, 0, w, h);
  p.roundRect(l, t, w - l - r, h - t - b, radius);
  ctx.fillStyle = fill;
  ctx.fill(p, "evenodd");
}

const booth = (id: string, label: string, back: string, color: string): FrameDef => ({
  id, label,
  draw: (ctx, w, h, u) => {
    mat(ctx, w, h, back, 4 * u, 4 * u, 4 * u, 15 * u, 1.2 * u);
    const y = h - 7.4 * u;
    write(ctx, wedding.couple, { x: 5 * u, y, size: 4.6 * u, max: w - 36 * u, color, align: "left" });
    write(ctx, today().short, { x: w - 5 * u, y, size: 3.4 * u, color, font: "mono", align: "right" });
  },
});

export const FRAMES: FrameDef[] = [
  booth("booth-hong", "Booth hồng", "#ffd3e2", "#7a1238"),
  booth("booth-den", "Booth đen", "#141113", "#fff"),
  {
    id: "digicam", label: "Digicam",
    draw: (ctx, w, h, u) => {
      ctx.strokeStyle = "rgb(255 255 255 / 0.92)";
      ctx.lineWidth = 0.55 * u;
      ctx.lineCap = "round";
      const corner = (x: number, y: number, dx: number, dy: number, n: number) => {
        ctx.beginPath();
        ctx.moveTo(x + dx * n, y);
        ctx.lineTo(x, y);
        ctx.lineTo(x, y + dy * n);
        ctx.stroke();
      };
      const m = 5 * u;
      for (const [x, dx] of [[m, 1], [w - m, -1]] as const) for (const [y, dy] of [[m, 1], [h - m, -1]] as const) corner(x, y, dx, dy, 7 * u);
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) corner(w / 2 + dx * 11 * u, h / 2 + dy * 8 * u, -dx, -dy, 3 * u);
      ctx.fillStyle = "#ff3b30";
      ctx.beginPath();
      ctx.arc(10 * u, 10.5 * u, 1.3 * u, 0, Math.PI * 2);
      ctx.fill();
      const white = { color: "#fff", font: "mono" as const, size: 3.6 * u };
      write(ctx, "REC", { ...white, x: 12.8 * u, y: 10.6 * u, align: "left" });
      ctx.beginPath();
      ctx.roundRect(w - 18 * u, 8.6 * u, 7.4 * u, 3.8 * u, 0.8 * u);
      ctx.stroke();
      for (let i = 0; i < 3; i++) box(ctx, w - (17.1 - i * 2.05) * u, 9.5 * u, 1.5 * u, 2 * u, 0.3 * u, "#fff");
      box(ctx, w - 10.3 * u, 9.8 * u, 0.8 * u, 1.4 * u, 0.3 * u, "#fff");
      const { d } = today();
      ctx.shadowColor = "#ff6a00";
      ctx.shadowBlur = 1.6 * u;
      write(ctx, `'${pad(d.getFullYear() % 100)} ${pad(d.getMonth() + 1)} ${pad(d.getDate())}  ${pad(d.getHours())}:${pad(d.getMinutes())}`, { x: w - 9 * u, y: h - 10 * u, size: 5 * u, color: "#ffb03a", font: "mono", align: "right" });
      ctx.shadowBlur = 0;
    },
  },
  {
    id: "no", label: "Coquette",
    draw: (ctx, w, h, u) => {
      const t = 6 * u;
      mat(ctx, w, h, "#ffe3ec", t, t, t, t);
      // Viền ren: nửa hình tròn trắng chạy quanh mép ảnh.
      const lace = (x: number, y: number) => {
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(x, y, 2.5 * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffb9cf";
        ctx.beginPath();
        ctx.arc(x, y, 0.7 * u, 0, Math.PI * 2);
        ctx.fill();
      };
      const nx = Math.round((w - 2 * t) / (4.2 * u));
      const ny = Math.round((h - 2 * t) / (4.2 * u));
      for (let i = 0; i <= nx; i++) for (const y of [t, h - t]) lace(t + (i * (w - 2 * t)) / nx, y);
      for (let i = 1; i < ny; i++) for (const x of [t, w - t]) lace(x, t + (i * (h - 2 * t)) / ny);
      prop(ctx, "ribbon", 12 * u, 11 * u, 23 * u, -16);
      prop(ctx, "ribbon", w - 12 * u, 11 * u, 23 * u, 16);
      prop(ctx, "cherries", w - 11 * u, h - 12 * u, 18 * u, 8);
    },
  },
  {
    id: "nhac", label: "Đang phát",
    draw: (ctx, w, h, u) => {
      const [x, ch] = [4 * u, 27 * u];
      const y = h - ch - 4 * u;
      const cw = w - 8 * u;
      box(ctx, x, y, cw, ch, 5 * u, "rgb(24 14 20 / 0.72)");
      const art = ctx.createLinearGradient(x, y, x + 12 * u, y + 12 * u);
      art.addColorStop(0, "#ff8cc0");
      art.addColorStop(1, "#8b5cff");
      box(ctx, x + 3 * u, y + 3 * u, 11 * u, 11 * u, 2.2 * u, art);
      heart(ctx, x + 8.5 * u, y + 8.7 * u, 3 * u, "#fff");
      write(ctx, "Ngày Chung Đôi", { x: x + 17 * u, y: y + 6.2 * u, size: 4.6 * u, max: cw - 22 * u, color: "#fff", align: "left" });
      write(ctx, wedding.couple, { x: x + 17 * u, y: y + 11.4 * u, size: 3.5 * u, max: cw - 22 * u, color: "#d9cbd3", align: "left" });
      const [bx, bw, by] = [x + 3 * u, cw - 6 * u, y + 17.2 * u];
      box(ctx, bx, by, bw, 0.8 * u, 0.4 * u, "rgb(255 255 255 / 0.3)");
      box(ctx, bx, by, bw * 0.62, 0.8 * u, 0.4 * u, "#fff");
      ctx.beginPath();
      ctx.arc(bx + bw * 0.62, by + 0.4 * u, 1.1 * u, 0, Math.PI * 2);
      ctx.fill();
      const cy = y + 22.4 * u;
      ctx.fillStyle = "#fff";
      const tri = (cx: number, dir: number) => {
        ctx.beginPath();
        ctx.moveTo(cx - dir * 1.3 * u, cy - 1.6 * u);
        ctx.lineTo(cx + dir * 1.3 * u, cy);
        ctx.lineTo(cx - dir * 1.3 * u, cy + 1.6 * u);
        ctx.fill();
      };
      for (const dir of [-1, 1]) {
        tri(w / 2 + dir * 13 * u, dir);
        tri(w / 2 + dir * 15.6 * u, dir);
      }
      box(ctx, w / 2 - 1.9 * u, cy - 2.2 * u, 1.3 * u, 4.4 * u, 0.4 * u, "#fff");
      box(ctx, w / 2 + 0.6 * u, cy - 2.2 * u, 1.3 * u, 4.4 * u, 0.4 * u, "#fff");
      write(ctx, "20:27", { x: bx, y: cy, size: 2.7 * u, color: "#d9cbd3", align: "left" });
      write(ctx, "mãi mãi", { x: bx + bw, y: cy, size: 2.7 * u, color: "#d9cbd3", align: "right" });
    },
  },
  {
    id: "polaroid", label: "Ảnh lấy liền",
    draw: (ctx, w, h, u) => {
      mat(ctx, w, h, PAPER, 6 * u, 6 * u, 6 * u, 20 * u, 0.6 * u);
      ctx.strokeStyle = "rgb(27 16 20 / 0.16)";
      ctx.lineWidth = 0.4 * u;
      ctx.beginPath();
      ctx.roundRect(6 * u, 6 * u, w - 12 * u, h - 26 * u, 0.6 * u);
      ctx.stroke();
      write(ctx, "tụi mình cưới rồi!", { x: w / 2, y: h - 10.4 * u, size: 5.6 * u, max: w - 20 * u, color: INK, font: "--hand" });
    },
  },
  {
    id: "y2k", label: "Cửa sổ Y2K",
    draw: (ctx, w, h, u) => {
      const back = ctx.createLinearGradient(0, 0, w, h);
      back.addColorStop(0, "#cdb8ff");
      back.addColorStop(0.5, "#ffc4e4");
      back.addColorStop(1, "#b3dcff");
      const [l, t, b] = [4 * u, 12 * u, 11 * u];
      mat(ctx, w, h, back, l, t, l, b);
      const edge = (x: number, y: number, bw: number, bh: number, up: boolean) => {
        ctx.lineWidth = 0.6 * u;
        ctx.lineCap = "butt";
        ctx.strokeStyle = up ? "#fff" : "#7b62b8";
        ctx.beginPath();
        ctx.moveTo(x, y + bh);
        ctx.lineTo(x, y);
        ctx.lineTo(x + bw, y);
        ctx.stroke();
        ctx.strokeStyle = up ? "#7b62b8" : "#fff";
        ctx.beginPath();
        ctx.moveTo(x + bw, y);
        ctx.lineTo(x + bw, y + bh);
        ctx.lineTo(x, y + bh);
        ctx.stroke();
      };
      edge(1 * u, 1 * u, w - 2 * u, h - 2 * u, true);
      edge(l, t, w - 2 * l, h - t - b, false);
      const bar = ctx.createLinearGradient(0, 0, w, 0);
      bar.addColorStop(0, "#6b3fe0");
      bar.addColorStop(1, "#ff6fb5");
      ctx.fillStyle = bar;
      ctx.fillRect(2.4 * u, 2.4 * u, w - 4.8 * u, 7.6 * u);
      write(ctx, "ngay_cuoi.exe", { x: 5 * u, y: 6.4 * u, size: 3.7 * u, color: "#fff", font: "mono", align: "left" });
      ["_", "□", "×"].forEach((mark, i) => {
        const x = w - (20 - i * 5.8) * u;
        box(ctx, x, 3.8 * u, 4.9 * u, 4.8 * u, 0, "#eadfff");
        edge(x, 3.8 * u, 4.9 * u, 4.8 * u, true);
        write(ctx, mark, { x: x + 2.45 * u, y: 6.2 * u, size: 3.4 * u, color: INK, font: "mono" });
      });
      write(ctx, wedding.couple, { x: 5 * u, y: h - 5.4 * u, size: 3.7 * u, max: w - 40 * u, color: "#3b2170", align: "left" });
      for (let i = 0; i < 5; i++) heart(ctx, w - (7 + i * 5) * u, h - 5.4 * u, 1.8 * u, i ? "#ff4f9a" : "#fff");
      prop(ctx, "sparkles", w - 11 * u, h - 20 * u, 19 * u);
    },
  },
  {
    id: "khoa", label: "Màn hình khoá",
    draw: (ctx, w, h, u) => {
      const shade = ctx.createLinearGradient(0, 0, 0, 34 * u);
      shade.addColorStop(0, "rgb(10 6 10 / 0.55)");
      shade.addColorStop(1, "rgb(10 6 10 / 0)");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, 34 * u);
      const { d } = today();
      const day = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"][d.getDay()];
      write(ctx, `${day}, ${d.getDate()} tháng ${d.getMonth() + 1}`, { x: w / 2, y: 7 * u, size: 3.7 * u, color: "#fff" });
      write(ctx, `${pad(d.getHours())}:${pad(d.getMinutes())}`, { x: w / 2, y: 17.5 * u, size: 16 * u, color: "#fff" });
      const [x, y, cw, ch] = [4 * u, h - 20 * u, w - 8 * u, 16 * u];
      box(ctx, x, y, cw, ch, 4.6 * u, "rgb(250 244 247 / 0.88)");
      box(ctx, x + 3 * u, y + 3 * u, 10 * u, 10 * u, 2.6 * u, PINK);
      heart(ctx, x + 8 * u, y + 8.2 * u, 2.7 * u, "#fff");
      write(ctx, wedding.couple, { x: x + 16 * u, y: y + 5.4 * u, size: 3.7 * u, max: cw - 32 * u, color: INK, align: "left" });
      write(ctx, "bây giờ", { x: x + cw - 3 * u, y: y + 5.4 * u, size: 2.8 * u, color: "#7a6d74", align: "right" });
      write(ctx, "Tụi mình cưới rồi nè, tới quẩy thôi!", { x: x + 16 * u, y: y + 10.8 * u, size: 3.6 * u, max: cw - 20 * u, color: "#40343a", align: "left" });
    },
  },
  {
    id: "disco", label: "Disco",
    draw: (ctx, w, h, u) => {
      const glow = (x: number, y: number, r: number, color: string) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgb(${color} / 0.62)`);
        g.addColorStop(1, `rgb(${color} / 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      };
      const far = Math.min(w, h) * 0.72;
      glow(0, 0, far, "255 47 146");
      glow(w, h, far, "116 58 255");
      glow(0, h, far * 0.8, "255 122 40");
      glow(w, 0, far * 0.8, "60 120 255");
      // Đốm sáng gương hắt quanh mép, chừa phần giữa cho khuôn mặt.
      for (let i = 0; i < 46; i++) {
        const a = i * 2.4;
        const r = 0.36 + ((i * 37) % 17) / 100;
        const [x, y] = [w * (0.5 + r * Math.cos(a) * 1.05), h * (0.5 + r * Math.sin(a) * 1.05)];
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.fillStyle = `rgb(255 255 255 / ${0.35 + ((i * 7) % 5) / 10})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, (0.8 + (i % 3) * 0.45) * u, (0.5 + (i % 3) * 0.2) * u, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = "rgb(255 255 255 / 0.7)";
      ctx.fillRect(w - 19.2 * u, 0, 0.4 * u, 8 * u);
      prop(ctx, "ball", w - 19 * u, 17 * u, 27 * u);
      prop(ctx, "sparkles", 12 * u, h - 13 * u, 17 * u);
    },
  },
  {
    id: "film", label: "Film 35mm",
    draw: (ctx, w, h, u) => {
      mat(ctx, w, h, "#120d0b", 5 * u, 11 * u, 5 * u, 11 * u, 1.6 * u);
      const n = Math.round(w / (7 * u));
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) * w) / n - 1.7 * u;
        for (const y of [1.6 * u, h - 5 * u]) box(ctx, x, y, 3.4 * u, 3.4 * u, 0.8 * u, "#f4ece2");
      }
      const amber = { size: 2.8 * u, color: "#ff9f3f", font: "mono" as const };
      write(ctx, `${wedding.couple} 400`, { ...amber, x: 6 * u, y: 8.1 * u, max: w * 0.6, align: "left" });
      write(ctx, "27A", { ...amber, x: w - 6 * u, y: 8.1 * u, align: "right" });
      write(ctx, "▷ 27", { ...amber, x: 6 * u, y: h - 8 * u, align: "left" });
      write(ctx, today().short, { ...amber, x: w - 6 * u, y: h - 8 * u, align: "right" });
    },
  },
];

export function drawFrame(ctx: Ctx, id: string, w: number, h: number) {
  const frame = FRAMES.find((f) => f.id === id);
  if (!frame) return;
  ctx.save();
  frame.draw(ctx, w, h, Math.min(w, h) / 100);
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
    const width = s.size * Math.min(w, h);
    const height = width / (stickerInfo(s.id)?.ratio ?? 1);
    ctx.save();
    ctx.translate(s.x * w, s.y * h);
    ctx.rotate((s.rotate * Math.PI) / 180);
    ctx.translate(-width / 2, -height / 2);
    drawSticker(ctx, s.id, width);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- thẻ đặt bàn cho dâu rể in

export async function tableCard(qrUrl: string): Promise<HTMLCanvasElement> {
  const [, qr] = await Promise.all([loadDecor(), loadImage(qrUrl)]);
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
  ctx.fillStyle = "#fff3ea";
  ctx.fillRect(w / 2 - 150, 30, 300, 50);
  prop(ctx, "ribbon", w / 2, 82, 230);
  write(ctx, wedding.couple, { x: w / 2, y: 300, size: 92, max: w - 240, color: RED, font: "--hand" });
  if (wedding.date) write(ctx, wedding.date, { x: w / 2, y: 408, size: 40, color: RED });
  write(ctx, "Chụp một tấm tặng tụi mình nhé!", { x: w / 2, y: 500, size: 50, max: w - 220, color: INK });
  box(ctx, w / 2 - 390, 590, 780, 780, 70, "#fff");
  if (qr) ctx.drawImage(qr, w / 2 - 350, 630, 700, 700);
  write(ctx, "Quét mã, chụp ảnh, gửi lời chúc nhé", { x: w / 2, y: 1464, size: 44, color: INK });
  write(ctx, wedding.url.replace("https://", ""), { x: w / 2, y: 1620, size: 34, color: RED });
  return canvas;
}
