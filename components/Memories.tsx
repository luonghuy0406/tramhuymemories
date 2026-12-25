"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { shotFromFile, shotFromVideo, type Shot } from "@/lib/image";
import { MESSAGE_MAX, NAME_MAX, type Moment, type MomentPage } from "@/lib/types";
import { wedding } from "@/lib/wedding";
import { DownIcon, ExpandIcon, FlipIcon, PhotosIcon, ShrinkIcon, SongHy } from "./icons";
import { useCamera } from "./useCamera";
import { useFullscreen } from "./useFullscreen";
import { Viewer } from "./Viewer";

const NAME_KEY = "wedding:name";
const POLL_MS = 20_000;

type Draft = Shot & { id: string };

/** randomUUID chỉ có trên https; getRandomValues chạy được cả khi thử qua http trong mạng nội bộ. */
function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function merge(a: Moment[], b: Moment[]) {
  const byId = new Map([...a, ...b].map((m) => [m.id, m]));
  return [...byId.values()].sort((x, y) => (x.createdAt < y.createdAt ? 1 : -1));
}

async function fetchPage(before?: string): Promise<MomentPage> {
  const res = await fetch(`/api/moments${before ? `?before=${encodeURIComponent(before)}` : ""}`);
  if (!res.ok) throw new Error("list");
  return res.json();
}

export function Memories({ initial }: { initial: MomentPage | null }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const camera = useCamera(videoRef);
  const fullscreen = useFullscreen(camera.status === "starting");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [phase, setPhase] = useState<"edit" | "sending" | "flying">("edit");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [items, setItems] = useState(initial?.items ?? []);
  const [total, setTotal] = useState(initial?.total ?? 0);
  const [next, setNext] = useState(initial?.next ?? null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [albumError, setAlbumError] = useState(initial === null);
  const [viewing, setViewing] = useState<string | null>(null);

  const pickerRef = useRef<HTMLInputElement>(null);
  const nativeCameraRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const albumRef = useRef<HTMLElement>(null);
  const loadingRef = useRef(false);

  const { suspend } = camera;
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const seen = new IntersectionObserver(([e]) => suspend(e.intersectionRatio < 0.05), { threshold: [0, 0.05, 0.1] });
    seen.observe(stage);
    return () => seen.disconnect();
  }, [suspend]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const page = await fetchPage();
        setItems((old) => merge(old, page.items));
        setTotal(page.total);
        // Chỉ đặt con trỏ khi album chưa từng tải được; nếu không sẽ mất vị trí "Xem thêm".
        setNext((old) => (initial === null && old === null ? page.next : old));
        setAlbumError(false);
      } catch {
        // Giữ album đang có, lượt sau thử lại.
      }
    };
    const t = setInterval(refresh, POLL_MS);
    return () => clearInterval(t);
  }, [initial]);

  const live = camera.status === "live";

  async function open(make: () => Promise<Shot>) {
    setToast("");
    try {
      const shot = await make();
      setDraft({ ...shot, id: newId() });
      setName((n) => n || localStorage.getItem(NAME_KEY) || "");
      setError("");
      setPhase("edit");
    } catch {
      setToast("Không đọc được ảnh này, bạn chọn ảnh khác nhé");
    }
  }

  function shoot() {
    const video = videoRef.current;
    if (live && video?.videoWidth) open(() => shotFromVideo(video));
    else if (camera.status === "idle") camera.start();
    else if (camera.status !== "starting") nativeCameraRef.current?.click();
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) open(() => shotFromFile(file));
  }

  function closeDraft() {
    if (draft) URL.revokeObjectURL(draft.url);
    setDraft(null);
    setMessage("");
    setPhase("edit");
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!draft || phase !== "edit") return;
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Bạn ghi tên để dâu rể biết ai chụp nhé");
      nameRef.current?.focus();
      return;
    }
    (document.activeElement as HTMLElement | null)?.blur();
    setError("");
    setPhase("sending");

    const body = new FormData();
    body.set("id", draft.id);
    body.set("name", cleanName);
    body.set("message", message.trim());
    body.set("width", String(draft.width));
    body.set("height", String(draft.height));
    body.set("photo", draft.photo, "photo.jpg");
    body.set("thumb", draft.thumb, "thumb.jpg");

    try {
      const res = await fetch("/api/moments", { method: "POST", body });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? "Chưa gửi được, bạn thử lại nhé");
        setPhase("edit");
        return;
      }
      localStorage.setItem(NAME_KEY, cleanName);
      setPhase("flying");
      setTimeout(() => {
        setItems((old) => merge(old, [data as Moment]));
        setTotal((n) => n + 1);
        closeDraft();
        setToast(`Đã gửi tới ${wedding.couple}. Cảm ơn ${cleanName}!`);
      }, 520);
    } catch {
      setError("Mạng đang yếu. Ảnh vẫn còn đây, bạn bấm gửi lại nhé");
      setPhase("edit");
    }
  }

  const loadMore = useCallback(async () => {
    if (!next || loadingRef.current) return;
    loadingRef.current = true;
    setLoadingMore(true);
    try {
      const page = await fetchPage(next);
      setItems((old) => merge(old, page.items));
      setNext(page.next);
    } catch {
      setToast("Chưa tải thêm được, bạn thử lại nhé");
    }
    loadingRef.current = false;
    setLoadingMore(false);
  }, [next]);

  return (
    <main className="shell" data-composing={draft ? "" : undefined}>
      <section className="stage" ref={stageRef}>
        <header className="top">
          <h1 className="couple">{wedding.couple}</h1>
          {wedding.date && <p className="date">{wedding.date}</p>}
        </header>
        {fullscreen.supported && !draft && (
          <button
            className="round expand"
            data-fullscreen
            onClick={fullscreen.toggle}
            aria-label={fullscreen.active ? "Thoát toàn màn hình" : "Toàn màn hình"}
          >
            {fullscreen.active ? <ShrinkIcon /> : <ExpandIcon />}
          </button>
        )}

        <div className="frame" data-phase={draft ? phase : undefined}>
          <video
            ref={videoRef}
            className="fill"
            data-mirror={camera.facing === "user" ? "" : undefined}
            data-off={live ? undefined : ""}
            autoPlay
            muted
            playsInline
          />
          {!live && !draft && (
            <div className="prompt">
              {camera.status === "idle" && (
                <>
                  <p>Chụp một tấm tặng dâu rể nhé</p>
                  <button className="pill" onClick={camera.start}>Mở máy ảnh</button>
                </>
              )}
              {camera.status === "starting" && <p>Đang mở máy ảnh…</p>}
              {camera.status === "denied" && (
                <>
                  <p>Máy ảnh đang bị chặn. Bạn cho phép trong cài đặt trình duyệt, hoặc dùng ứng dụng máy ảnh của điện thoại.</p>
                  <button className="pill" onClick={() => nativeCameraRef.current?.click()}>Dùng máy ảnh điện thoại</button>
                  <button className="link" onClick={camera.start}>Thử lại</button>
                </>
              )}
              {camera.status === "unavailable" && (
                <>
                  <p>Trình duyệt này không mở được máy ảnh ngay trong trang.</p>
                  <button className="pill" onClick={() => nativeCameraRef.current?.click()}>Dùng máy ảnh điện thoại</button>
                </>
              )}
            </div>
          )}
          {draft && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="fill contain" src={draft.url} alt="Ảnh bạn vừa chụp" />
              <label className="caption">
                <span className="sr-only">Lời chúc</span>
                <textarea
                  form="send"
                  rows={1}
                  value={message}
                  maxLength={MESSAGE_MAX}
                  placeholder="Viết lời chúc…"
                  onChange={(e) => setMessage(e.target.value.replace(/\n/g, " "))}
                  readOnly={phase !== "edit"}
                />
              </label>
            </>
          )}
        </div>

        {draft ? (
          <form id="send" className="compose" onSubmit={send}>
            <div className="wishes" role="group" aria-label="Gợi ý lời chúc">
              {wedding.wishes.map((w) => (
                <button type="button" key={w} onClick={() => setMessage(w)}>{w}</button>
              ))}
            </div>
            <label className="sign">
              <span>Từ</span>
              <input
                ref={nameRef}
                value={name}
                maxLength={NAME_MAX}
                autoComplete="name"
                enterKeyHint="send"
                placeholder="Tên của bạn"
                aria-invalid={error && !name.trim() ? true : undefined}
                onChange={(e) => {
                  setName(e.target.value);
                  setError("");
                }}
              />
            </label>
            <p className="error" role="alert">{error}</p>
            <div className="actions">
              <button type="button" className="ghost" onClick={closeDraft} disabled={phase !== "edit"}>Chụp lại</button>
              <button type="submit" className="pill" disabled={phase !== "edit"}>
                {phase === "edit" ? "Gửi dâu rể" : "Đang gửi…"}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="controls">
              <button className="round" onClick={() => pickerRef.current?.click()} aria-label="Chọn ảnh có sẵn"><PhotosIcon /></button>
              <button className="shutter" onClick={shoot} aria-label="Chụp ảnh"><SongHy /></button>
              <button className="round" onClick={camera.flip} disabled={!live} aria-label="Đổi camera trước sau"><FlipIcon /></button>
            </div>
            <button className="peek" onClick={() => albumRef.current?.scrollIntoView()}>
              {items.length > 0 && (
                <span className="stack">
                  {items.slice(0, 3).map((m) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={m.id} src={m.thumbUrl} alt="" />
                  ))}
                </span>
              )}
              <span>{total > 0 ? `${total} khoảnh khắc` : "Album cưới"}</span>
              <DownIcon />
            </button>
          </>
        )}
        <p className="toast" role="status" data-show={toast ? "" : undefined}>{toast}</p>
      </section>

      <input ref={pickerRef} type="file" accept="image/*" hidden onChange={onFile} />
      <input ref={nativeCameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />

      <section className="album" ref={albumRef} aria-labelledby="album-title" hidden={draft !== null}>
        <header className="album-top">
          <h2 id="album-title">Mọi người đã chụp</h2>
          {total > 0 && <p>{total}</p>}
        </header>
        {items.length === 0 ? (
          <p className="empty">
            {albumError ? "Chưa tải được album. Trang sẽ tự thử lại sau ít giây." : "Chưa có tấm nào. Bạn mở hàng nhé!"}
          </p>
        ) : (
          <ul className="grid">
            {items.map((m) => (
              <li key={m.id}>
                <button id={`m-${m.id}`} onClick={() => setViewing(m.id)} aria-label={`Xem ảnh của ${m.name}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.thumbUrl} alt="" loading="lazy" decoding="async" />
                  <span>{m.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {next && (
          <button className="ghost more" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Đang tải…" : "Xem thêm"}
          </button>
        )}
        <div className="back">
          <button className="pill" onClick={() => stageRef.current?.scrollIntoView()}>
            <span><SongHy /></span>Chụp ảnh
          </button>
        </div>
      </section>

      {viewing && (
        <Viewer
          items={items}
          startId={viewing}
          total={total}
          onNearEnd={loadMore}
          onClose={(id) => {
            setViewing(null);
            document.getElementById(`m-${id}`)?.focus();
          }}
        />
      )}
    </main>
  );
}
