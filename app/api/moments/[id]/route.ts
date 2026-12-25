import { isAdmin } from "@/lib/admin";
import { deleteMoment } from "@/lib/store";

export async function DELETE(_request: Request, ctx: RouteContext<"/api/moments/[id]">) {
  if (!(await isAdmin())) return Response.json({ error: "Bạn cần đăng nhập" }, { status: 401 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return Response.json({ error: "Không tìm thấy ảnh" }, { status: 404 });
  try {
    await deleteMoment(id);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[moments:delete]", error);
    return Response.json({ error: "Chưa xoá được ảnh, thử lại nhé" }, { status: 500 });
  }
}
