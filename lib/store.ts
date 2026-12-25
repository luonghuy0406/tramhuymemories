import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Moment, MomentPage } from "./types";

export type NewMoment = Pick<Moment, "id" | "name" | "message" | "width" | "height">;

type Row = NewMoment & { created_at: string };

const BUCKET = "moments";
const COLUMNS = "id,name,message,width,height,created_at";
const LOCAL_DIR = path.join(process.cwd(), ".data");

let client: SupabaseClient | undefined;

/** Trả về null khi chạy dev mà chưa cấu hình Supabase: dữ liệu lưu tạm vào .data/ */
function supabase(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Thiếu SUPABASE_URL hoặc SUPABASE_SECRET_KEY");
    }
    return null;
  }
  client ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

const files = (id: string) => ({ photo: `${id}.jpg`, thumb: `${id}-thumb.jpg` });

function toMoment(row: Row, db: SupabaseClient | null): Moment {
  const f = files(row.id);
  const url = (file: string) =>
    db ? db.storage.from(BUCKET).getPublicUrl(file).data.publicUrl : `/api/local/${file}`;
  return {
    id: row.id,
    name: row.name,
    message: row.message,
    width: row.width,
    height: row.height,
    createdAt: row.created_at,
    photoUrl: url(f.photo),
    thumbUrl: url(f.thumb),
  };
}

export async function listMoments(before: string | null, limit: number): Promise<MomentPage> {
  const db = supabase();
  let rows: Row[];
  let total: number;

  if (db) {
    let query = db.from("moments").select(COLUMNS).order("created_at", { ascending: false }).limit(limit + 1);
    if (before) query = query.lt("created_at", before);
    const [page, count] = await Promise.all([
      query,
      db.from("moments").select("id", { count: "exact", head: true }),
    ]);
    if (page.error) throw page.error;
    if (count.error) throw count.error;
    rows = page.data;
    total = count.count ?? 0;
  } else {
    const all = await readLocal();
    total = all.length;
    rows = all.filter((r) => !before || r.created_at < before).slice(0, limit + 1);
  }

  const items = rows.slice(0, limit);
  return {
    items: items.map((r) => toMoment(r, db)),
    total,
    next: rows.length > limit ? items[items.length - 1].created_at : null,
  };
}

/** Gửi lại cùng một id (khi mạng chập chờn) trả về bản đã lưu, không ghi đè ảnh. */
export async function createMoment(input: NewMoment, photo: Uint8Array, thumb: Uint8Array): Promise<Moment> {
  const db = supabase();
  const f = files(input.id);

  if (!db) {
    const all = await readLocal();
    const existing = all.find((r) => r.id === input.id);
    if (existing) return toMoment(existing, null);
    await mkdir(LOCAL_DIR, { recursive: true });
    await writeFile(path.join(LOCAL_DIR, f.photo), photo);
    await writeFile(path.join(LOCAL_DIR, f.thumb), thumb);
    const row = { ...input, created_at: new Date().toISOString() };
    await writeLocal([row, ...all]);
    return toMoment(row, null);
  }

  const find = () => db.from("moments").select(COLUMNS).eq("id", input.id).maybeSingle<Row>();
  const existing = await find();
  if (existing.error) throw existing.error;
  if (existing.data) return toMoment(existing.data, db);

  // upsert: lần gửi trước có thể đã tải xong ảnh nhưng chưa kịp ghi vào bảng.
  const options = { contentType: "image/jpeg", cacheControl: "31536000", upsert: true };
  const uploads = await Promise.all([
    db.storage.from(BUCKET).upload(f.photo, photo, options),
    db.storage.from(BUCKET).upload(f.thumb, thumb, options),
  ]);
  for (const u of uploads) if (u.error) throw u.error;

  const inserted = await db.from("moments").insert(input).select(COLUMNS).single<Row>();
  if (inserted.error) {
    if (inserted.error.code === "23505") {
      const again = await find();
      if (again.data) return toMoment(again.data, db);
    }
    throw inserted.error;
  }
  return toMoment(inserted.data, db);
}

export async function deleteMoment(id: string): Promise<void> {
  const db = supabase();
  const f = files(id);
  if (!db) {
    await writeLocal((await readLocal()).filter((r) => r.id !== id));
    await Promise.all(Object.values(f).map((n) => rm(path.join(LOCAL_DIR, n), { force: true })));
    return;
  }
  const removed = await db.storage.from(BUCKET).remove(Object.values(f));
  if (removed.error) throw removed.error;
  const { error } = await db.from("moments").delete().eq("id", id);
  if (error) throw error;
}

export async function readLocalPhoto(file: string): Promise<Uint8Array | null> {
  if (process.env.NODE_ENV === "production" || !/^[0-9a-f-]{36}(-thumb)?\.jpg$/.test(file)) return null;
  return readFile(path.join(LOCAL_DIR, file)).catch(() => null);
}

async function readLocal(): Promise<Row[]> {
  const text = await readFile(path.join(LOCAL_DIR, "moments.json"), "utf8").catch(() => "[]");
  return JSON.parse(text);
}

async function writeLocal(rows: Row[]) {
  await mkdir(LOCAL_DIR, { recursive: true });
  await writeFile(path.join(LOCAL_DIR, "moments.json"), JSON.stringify(rows, null, 2));
}
