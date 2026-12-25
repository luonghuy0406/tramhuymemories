import type { NextRequest } from "next/server";
import { createMoment, listMoments } from "@/lib/store";
import { MESSAGE_MAX, NAME_MAX } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PHOTO_MAX = 3 * 1024 * 1024;
const THUMB_MAX = 400 * 1024;

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const before = params.get("before");
  if (before && Number.isNaN(Date.parse(before))) return fail("Tham số không hợp lệ", 400);
  const limit = Math.min(Math.max(Number(params.get("limit")) || 30, 1), 200);
  try {
    return Response.json(await listMoments(before, limit), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[moments:list]", error);
    return fail("Chưa tải được album", 500);
  }
}

async function readJpeg(value: FormDataEntryValue | null, max: number): Promise<Uint8Array | null> {
  if (!(value instanceof File) || value.size === 0 || value.size > max) return null;
  const bytes = new Uint8Array(await value.arrayBuffer());
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? bytes : null;
}

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  if (!form) return fail("Dữ liệu gửi lên bị lỗi", 400);

  const text = (key: string) => String(form.get(key) ?? "").trim();
  const id = text("id");
  const name = text("name");
  const message = text("message");
  const width = Number(text("width"));
  const height = Number(text("height"));
  const isSize = (n: number) => Number.isInteger(n) && n > 0 && n <= 4096;

  if (!UUID.test(id) || !isSize(width) || !isSize(height)) return fail("Dữ liệu gửi lên bị lỗi", 400);
  if (!name || [...name].length > NAME_MAX) return fail(`Tên cần từ 1 đến ${NAME_MAX} ký tự`, 400);
  if ([...message].length > MESSAGE_MAX) return fail(`Lời chúc tối đa ${MESSAGE_MAX} ký tự`, 400);

  const [photo, thumb] = await Promise.all([
    readJpeg(form.get("photo"), PHOTO_MAX),
    readJpeg(form.get("thumb"), THUMB_MAX),
  ]);
  if (!photo || !thumb) return fail("Ảnh không hợp lệ hoặc quá lớn", 400);

  try {
    const moment = await createMoment({ id, name, message, width, height }, photo, thumb);
    return Response.json(moment, { status: 201 });
  } catch (error) {
    console.error("[moments:create]", error);
    return fail("Chưa lưu được ảnh, bạn thử gửi lại nhé", 500);
  }
}
