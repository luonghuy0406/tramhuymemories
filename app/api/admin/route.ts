import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminToken, checkPasscode } from "@/lib/admin";

export async function POST(request: Request) {
  const token = adminToken();
  if (!token) {
    return Response.json({ error: "Chưa đặt ADMIN_PASSCODE (tối thiểu 8 ký tự)" }, { status: 503 });
  }
  const body = await request.json().catch(() => null);
  if (!checkPasscode(String(body?.passcode ?? ""))) {
    await new Promise((resolve) => setTimeout(resolve, 800)); // làm chậm việc dò mật mã
    return Response.json({ error: "Mật mã chưa đúng" }, { status: 401 });
  }
  (await cookies()).set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return Response.json({ ok: true });
}

export async function DELETE() {
  (await cookies()).delete(ADMIN_COOKIE);
  return Response.json({ ok: true });
}
