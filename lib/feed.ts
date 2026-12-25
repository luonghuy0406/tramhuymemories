import type { Moment, MomentPage } from "./types";

export async function fetchPage(before?: string | null, limit = 30): Promise<MomentPage> {
  const query = new URLSearchParams({ limit: String(limit) });
  if (before) query.set("before", before);
  const res = await fetch(`/api/moments?${query}`);
  if (!res.ok) throw new Error("list");
  return res.json();
}

/** Gộp hai danh sách, bỏ trùng, mới nhất lên đầu. */
export function merge(a: Moment[], b: Moment[]): Moment[] {
  const byId = new Map([...a, ...b].map((m) => [m.id, m]));
  return [...byId.values()].sort((x, y) => (x.createdAt < y.createdAt ? 1 : -1));
}
