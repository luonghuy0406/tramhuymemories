import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "wedding_admin";

function passcode(): string | null {
  const value = process.env.ADMIN_PASSCODE ?? "";
  return value.length >= 8 ? value : null;
}

const digest = (key: string, text: string) => createHmac("sha256", key).update(text).digest();

/** Token cookie dẫn xuất từ mật mã: đổi mật mã là mọi phiên cũ hết hiệu lực. */
export function adminToken(): string | null {
  const code = passcode();
  return code && digest(code, "wedding-admin-session").toString("hex");
}

export function checkPasscode(input: string): boolean {
  const code = passcode();
  return code !== null && timingSafeEqual(digest("compare", input), digest("compare", code));
}

export async function isAdmin(): Promise<boolean> {
  const token = adminToken();
  const cookie = (await cookies()).get(ADMIN_COOKIE)?.value;
  return !!token && !!cookie && timingSafeEqual(digest("compare", cookie), digest("compare", token));
}
