"use client";

import { strToU8, zip, type Zippable } from "fflate";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import type { Moment, MomentPage } from "@/lib/types";

function save(blob: Blob, filename: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

/** Dấu ' phía trước chặn Excel hiểu nhầm nội dung khách nhập thành công thức. */
const cell = (v: string) => `"${(/^[=+\-@\t]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;

const slug = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").replace(/[^a-zA-Z0-9]+/g, "-").slice(0, 30);

async function fetchAll(): Promise<Moment[]> {
  const all: Moment[] = [];
  let before: string | null = null;
  do {
    const res: Response = await fetch(`/api/moments?limit=200${before ? `&before=${encodeURIComponent(before)}` : ""}`);
    if (!res.ok) throw new Error("list");
    const page: MomentPage = await res.json();
    all.push(...page.items);
    before = page.next;
  } while (before);
  return all;
}

export function Login() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const passcode = new FormData(e.currentTarget).get("passcode");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      if (res.ok) return window.location.reload();
      setError((await res.json()).error);
    } catch {
      setError("Mạng đang yếu, bạn thử lại nhé");
    }
    setBusy(false);
  }

  return (
    <form className="login" onSubmit={login}>
      <h1>Góc của dâu rể</h1>
      <label className="sign">
        <span>Mật mã</span>
        <input name="passcode" type="password" autoComplete="current-password" required />
      </label>
      <p className="error" role="alert">{error}</p>
      <button className="pill" disabled={busy}>{busy ? "Đang vào…" : "Vào album"}</button>
    </form>
  );
}

export function Dashboard() {
  const [items, setItems] = useState<Moment[] | null>(null);
  const [link, setLink] = useState("");
  const [qr, setQr] = useState("");
  const [progress, setProgress] = useState("");
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const url = window.location.origin;
    QRCode.toDataURL(url, { width: 1200, margin: 2, errorCorrectionLevel: "M", color: { dark: "#4a0b18", light: "#ffffff" } }).then((data) => {
      if (!alive) return;
      setLink(url);
      setQr(data);
    });
    fetchAll().then(
      (all) => alive && setItems(all),
      () => alive && setNote("Chưa tải được album, bạn tải lại trang nhé"),
    );
    return () => {
      alive = false;
    };
  }, []);

  async function downloadAll() {
    setNote("");
    setProgress("Đang chuẩn bị…");
    try {
      const all = await fetchAll();
      const bundle: Zippable = {};
      const rows = [["File", "Tên", "Lời chúc", "Thời gian"].map(cell).join(",")];
      const missing: string[] = [];
      let done = 0;
      const queue = all.map((m, i) => ({ m, file: `${String(all.length - i).padStart(4, "0")}-${slug(m.name) || "khach"}.jpg` }));
      for (const { m, file } of queue) {
        rows.push([file, m.name, m.message, new Date(m.createdAt).toLocaleString("vi-VN")].map(cell).join(","));
      }
      const worker = async () => {
        for (let job = queue.shift(); job; job = queue.shift()) {
          const res = await fetch(job.m.photoUrl).catch(() => null);
          if (res?.ok) bundle[job.file] = new Uint8Array(await res.arrayBuffer());
          else missing.push(job.file);
          setProgress(`Đang tải ${++done}/${all.length} ảnh…`);
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      bundle["loi-chuc.csv"] = strToU8("\ufeff" + rows.join("\r\n"));
      const data = await new Promise<Uint8Array>((ok, no) =>
        zip(bundle, { level: 0 }, (err, out) => (err ? no(err) : ok(out))),
      );
      save(new Blob([new Uint8Array(data)], { type: "application/zip" }), "anh-cuoi.zip");
      setNote(missing.length ? `Thiếu ${missing.length} ảnh do lỗi mạng, bạn tải lại lần nữa nhé` : `Đã tải ${all.length} ảnh kèm lời chúc`);
    } catch {
      setNote("Chưa tải được, bạn thử lại nhé");
    }
    setProgress("");
  }

  async function remove(id: string) {
    setConfirming(null);
    const res = await fetch(`/api/moments/${id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) setItems((old) => old && old.filter((m) => m.id !== id));
    else setNote("Chưa xoá được ảnh, bạn thử lại nhé");
  }

  return (
    <>
      <h1>Góc của dâu rể</h1>
      <div className="tools">
        <div className="qr">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr && <img src={qr} alt={`Mã QR mở ${link}`} />}
          <div>
            <p>In mã này đặt lên từng bàn. Khách quét là chụp được ngay.</p>
            <p className="url">{link}</p>
            {qr && <a className="ghost" href={qr} download="ma-qr-tiec-cuoi.png">Tải mã QR</a>}
          </div>
        </div>
        <button className="pill" onClick={downloadAll} disabled={!!progress || !items?.length}>
          {progress || "Tải tất cả ảnh và lời chúc"}
        </button>
        <p role="status">{note}</p>
      </div>

      <h2>{items ? `${items.length} khoảnh khắc` : "Đang tải album…"}</h2>
      <ul className="cards">
        {items?.map((m) => (
          <li key={m.id}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <a href={m.photoUrl} target="_blank" rel="noreferrer"><img src={m.thumbUrl} alt={`Ảnh ${m.name} chụp`} loading="lazy" /></a>
            <p className="signature">{m.name}</p>
            <p>{m.message}</p>
            {confirming === m.id ? (
              <div className="confirm">
                <button className="ghost danger" onClick={() => remove(m.id)}>Xoá hẳn</button>
                <button className="ghost" onClick={() => setConfirming(null)}>Giữ lại</button>
              </div>
            ) : (
              <button className="link" onClick={() => setConfirming(m.id)}>Xoá ảnh</button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
