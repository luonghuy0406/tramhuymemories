import { readLocalPhoto } from "@/lib/store";

/** Chỉ dùng khi dev chưa nối Supabase. */
export async function GET(_request: Request, ctx: RouteContext<"/api/local/[file]">) {
  const { file } = await ctx.params;
  const bytes = await readLocalPhoto(file);
  if (!bytes) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "image/jpeg" } });
}
