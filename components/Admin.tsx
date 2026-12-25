"use client";

import { strToU8, zip, type Zippable } from "fflate";
import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";
import { tableCard } from "@/lib/decor";
import { fetchPage, merge } from "@/lib/feed";
import type { Moment } from "@/lib/types";
import { wedding } from "@/lib/wedding";
import { Viewer } from "./Viewer";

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
  let all: Moment[] = [];
  let before: string | null = null;
  do {
    const page = await fetchPage(before, 200);
    all = merge(all, page.items);
    before = page.next;
  } while (before);
  return all;
}

const fileName = (m: Moment, order: number) => `${String(order).padStart(4, "0")}-${slug(m.name) || "khach"}.jpg`;
const two = (n: number) => String(n).padStart(2, "0");
const when = (iso: string) => {
  const d = new Date(iso);
  return `${two(d.getHours())}:${two(d.getMinutes())}, ngày ${d.getDate()}/${d.getMonth() + 1}`;
};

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
      <h1 className="couple">{wedding.couple}</h1>
      <p className="login-note">Trang riêng của dâu rể. Nhập mật mã để xem và tải ảnh.</p>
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
  const [qr, setQr] = useState("");
  const [card, setCard] = useState("");
  const [tab, setTab] = useState<"photos" | "wishes">("photos");
  const [guest, setGuest] = useState("");
  const [progress, setProgress] = useState("");
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    // Luôn trỏ về tên miền thật, kể cả khi mở trang này ở localhost.
    QRCode.toDataURL(wedding.url, { width: 1200, margin: 1, errorCorrectionLevel: "M", color: { dark: "#4a0b18", light: "#ffffff" } })
      .then((data) => {
        if (alive) setQr(data);
        return tableCard(data);
      })
      .then((canvas) => alive && setCard(canvas.toDataURL("image/png")))
      .catch(() => alive && setNote("Chưa tạo được thẻ đặt bàn, bạn tải lại trang nhé"));

    fetchAll().then(
      (all) => alive && setItems(all),
      () => alive && setNote("Chưa tải được album, bạn tải lại trang nhé"),
    );
    // Trong tiệc cứ mở trang này, ảnh mới tự hiện lên đầu.
    const timer = setInterval(() => {
      if (document.hidden) return;
      fetchPage(null, 60).then(
        (page) => alive && setItems((old) => old && merge(old, page.items)),
        () => {},
      );
    }, 20_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const guests = useMemo(() => {
    const count = new Map<string, number>();
    for (const m of items ?? []) count.set(m.name, (count.get(m.name) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "vi"));
  }, [items]);

  const shown = useMemo(
    () => (items ?? []).filter((m) => (!guest || m.name === guest) && (tab === "photos" || m.message !== "")),
    [items, guest, tab],
  );
  const wishCount = (items ?? []).filter((m) => m.message !== "").length;

  async function downloadAll() {
    setNote("");
    setProgress("Đang chuẩn bị…");
    try {
      const all = await fetchAll();
      const bundle: Zippable = {};
      const rows = [["File", "Tên", "Lời chúc", "Thời gian"].map(cell).join(",")];
      let missing = 0;
      let done = 0;
      const queue = all.map((m, i) => ({ m, file: fileName(m, all.length - i) }));
      for (const { m, file } of queue) {
        rows.push([file, m.name, m.message, new Date(m.createdAt).toLocaleString("vi-VN")].map(cell).join(","));
      }
      const worker = async () => {
        for (let job = queue.shift(); job; job = queue.shift()) {
          const res = await fetch(job.m.photoUrl).catch(() => null);
          if (res?.ok) bundle[job.file] = new Uint8Array(await res.arrayBuffer());
          else missing++;
          setProgress(`Đang tải ${++done}/${all.length} ảnh…`);
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      bundle["loi-chuc.csv"] = strToU8("\ufeff" + rows.join("\r\n"));
      const data = await new Promise<Uint8Array>((ok, no) =>
        zip(bundle, { level: 0 }, (err, out) => (err ? no(err) : ok(out))),
      );
      save(new Blob([new Uint8Array(data)], { type: "application/zip" }), "anh-cuoi.zip");
      setNote(missing ? `Thiếu ${missing} ảnh do lỗi mạng, bạn tải lại lần nữa nhé` : `Đã tải ${all.length} ảnh kèm lời chúc`);
    } catch {
      setNote("Chưa tải được, bạn thử lại nhé");
    }
    setProgress("");
  }

  async function downloadOne(m: Moment) {
    const res = await fetch(m.photoUrl).catch(() => null);
    if (res?.ok) save(await res.blob(), `${slug(m.name) || "khach"}-${m.id.slice(0, 4)}.jpg`);
    else setNote("Chưa tải được ảnh, bạn thử lại nhé");
  }

  async function remove(id: string) {
    setConfirming(null);
    const res = await fetch(`/api/moments/${id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) setItems((old) => old && old.filter((m) => m.id !== id));
    else setNote("Chưa xoá được ảnh, bạn thử lại nhé");
  }

  async function copyLink() {
    const ok = await navigator.clipboard.writeText(wedding.url).then(() => true, () => false);
    setNote(ok ? "Đã chép link" : `Bạn chép tay giúp nhé: ${wedding.url}`);
  }

  async function logout() {
    await fetch("/api/admin", { method: "DELETE" }).catch(() => null);
    window.location.reload();
  }

  const controls = (m: Moment) =>
    confirming === m.id ? (
      <div className="confirm">
        <button className="ghost danger" onClick={() => remove(m.id)}>Xoá hẳn</button>
        <button className="ghost" onClick={() => setConfirming(null)}>Giữ lại</button>
      </div>
    ) : (
      <div className="confirm">
        <button className="link" onClick={() => downloadOne(m)}>Tải</button>
        <button className="link" onClick={() => setConfirming(m.id)}>Xoá</button>
      </div>
    );

  return (
    <>
      <header className="admin-top">
        <div>
          <h1 className="couple">{wedding.couple}</h1>
          <p>{items ? `${items.length} tấm ảnh từ ${guests.length} vị khách, ${wishCount} lời chúc` : "Đang tải album…"}</p>
        </div>
        <div className="admin-actions">
          <button className="pill" onClick={downloadAll} disabled={!!progress || !items?.length}>{progress || "Tải tất cả ảnh"}</button>
          <button className="ghost" onClick={logout}>Thoát</button>
        </div>
      </header>

      <div className="admin-main">
        <aside className="invite">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {card ? <img src={card} alt="Thẻ đặt bàn có mã QR" /> : <div className="invite-wait" />}
          <div className="invite-side">
            <h2>Thẻ đặt bàn</h2>
            <p>In khổ A6, đặt mỗi bàn một tấm. Khách quét mã là mở trang chụp ảnh.</p>
            <a className="url" href={wedding.url} target="_blank" rel="noreferrer">{wedding.url.replace("https://", "")}</a>
          </div>
          <div className="invite-actions">
            {card && <a className="pill" href={card} download="the-dat-ban.png">Tải thẻ</a>}
            {qr && <a className="ghost" href={qr} download="ma-qr.png">Mã QR</a>}
            <button className="ghost" onClick={copyLink}>Chép link</button>
          </div>
        </aside>

        <section className="library" aria-label="Album">
          <div className="library-top">
            <div className="tabs">
              <button aria-pressed={tab === "photos"} onClick={() => setTab("photos")}>Ảnh</button>
              <button aria-pressed={tab === "wishes"} onClick={() => setTab("wishes")}>Lời chúc</button>
            </div>
            <label className="pick">
              <span className="sr-only">Lọc theo khách</span>
              <select value={guest} onChange={(e) => setGuest(e.target.value)}>
                <option value="">Tất cả khách</option>
                {guests.map(([name, n]) => <option key={name} value={name}>{`${name} (${n})`}</option>)}
              </select>
            </label>
          </div>
          <p className="note" role="status">{note}</p>

          {items && shown.length === 0 && (
            <p className="empty">{tab === "wishes" ? "Chưa có lời chúc nào ở đây." : "Chưa có ảnh nào. Ảnh khách gửi sẽ tự hiện ở đây."}</p>
          )}

          {tab === "photos" ? (
            <ul className="cards">
              {shown.map((m) => (
                <li key={m.id}>
                  <button id={`m-${m.id}`} className="shot" onClick={() => setViewing(m.id)} aria-label={`Xem ảnh của ${m.name}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.thumbUrl} alt="" loading="lazy" decoding="async" />
                  </button>
                  <p className="who">{m.name}</p>
                  <time dateTime={m.createdAt}>{when(m.createdAt)}</time>
                  {controls(m)}
                </li>
              ))}
            </ul>
          ) : (
            <ul className="letters">
              {shown.map((m) => (
                <li key={m.id}>
                  <button id={`m-${m.id}`} className="shot" onClick={() => setViewing(m.id)} aria-label={`Xem ảnh của ${m.name}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.thumbUrl} alt="" loading="lazy" decoding="async" />
                  </button>
                  <blockquote>
                    <p>{m.message}</p>
                    <footer><span className="signature">{m.name}</span></footer>
                  </blockquote>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {viewing && (
        <Viewer
          items={shown}
          startId={viewing}
          total={shown.length}
          onNearEnd={noop}
          onClose={(id) => {
            setViewing(null);
            document.getElementById(`m-${id}`)?.focus();
          }}
        />
      )}
    </>
  );
}

const noop = () => {};
