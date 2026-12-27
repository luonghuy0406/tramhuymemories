"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchPage, merge } from "@/lib/feed";
import { NO_DECOR, stickerInfo, type Decor, type Placed } from "@/lib/decor";
import { decorate, shotFromFile, shotFromVideo, type Shot } from "@/lib/image";
import { MESSAGE_MAX, NAME_MAX, type MomentPage } from "@/lib/types";
import { wedding } from "@/lib/wedding";
import { FrameCanvas, StickerLayer } from "./DecorLayer";
import { DecorTray, FrameStrip } from "./DecorTray";
import { DownIcon, ExpandIcon, FlipIcon, FrameIcon, PhotosIcon, ShrinkIcon, SongHy, StickerIcon } from "./icons";
import { PaperPlane } from "./PaperPlane";
import { useCamera } from "./useCamera";
import { useFinder } from "./useFinder";
import { useFullscreen } from "./useFullscreen";
import { useOutbox } from "./useOutbox";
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

export function Memories({ initial }: { initial: MomentPage | null }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camera = useCamera(videoRef);
  const fullscreen = useFullscreen(camera.status === "starting");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  /** Khung chọn trước trên camera, giữ nguyên cho các tấm sau. */
  const [liveFrame, setLiveFrame] = useState<string | null>(null);
  /** Danh sách khung trên camera chỉ hiện khi khách bấm nút khung. */
  const [picking, setPicking] = useState(false);
  const [decor, setDecor] = useState<Decor>(NO_DECOR);
  /** Đang mở kho khung hoặc sticker; null là đang viết lời chúc. */
  const [tray, setTray] = useState<"frame" | "sticker" | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const stickerKey = useRef(0);
  /** Tấm vừa bấm gửi, đang thu nhỏ bay lên chỗ máy bay giấy. */
  const [launch, setLaunch] = useState<{ id: string; url: string } | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [items, setItems] = useState(initial?.items ?? []);
  const [total, setTotal] = useState(initial?.total ?? 0);
  const [next, setNext] = useState(initial?.next ?? null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [albumError, setAlbumError] = useState(initial === null);
  const [viewing, setViewing] = useState<string | null>(null);

  const mail = useOutbox(
    (moment) => {
      setItems((old) => merge(old, [moment]));
      setTotal((n) => n + 1);
    },
    setToast,
  );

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
  const { zoom, zoomRef, setZoom } = useFinder(frameRef, videoRef, canvasRef, live && !draft);

  async function open(make: () => Promise<Shot>) {
    setToast("");
    try {
      const shot = await make();
      setDraft({ ...shot, id: newId() });
      setDecor({ frame: liveFrame, stickers: [] });
      setTray(null);
      setSelected(null);
      setName((n) => n || localStorage.getItem(NAME_KEY) || "");
      setError("");
    } catch {
      setToast("Không đọc được ảnh này, bạn chọn ảnh khác nhé");
    }
  }

  function shoot() {
    const video = videoRef.current;
    if (live && video?.videoWidth) open(() => shotFromVideo(video, zoomRef.current));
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
  }

  function addSticker(id: string) {
    const key = ++stickerKey.current;
    const spread = ((key % 5) - 2) * 0.05; // lệch nhau một chút để không chồng khít
    const sticker: Placed = { key, id, x: 0.5 + spread, y: 0.45 + spread, size: stickerInfo(id)?.wide ? 0.6 : 0.34, rotate: 0 };
    setDecor((d) => ({ ...d, stickers: [...d.stickers, sticker] }));
    setSelected(key);
  }

  function removeSticker(key: number | null) {
    setDecor((d) => ({ ...d, stickers: d.stickers.filter((s) => s.key !== key) }));
    setSelected(null);
  }

  function send(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Bạn ghi tên để dâu rể biết ai chụp nhé");
      nameRef.current?.focus();
      return;
    }
    (document.activeElement as HTMLElement | null)?.blur();
    localStorage.setItem(NAME_KEY, cleanName);
    const { id, width, height, url } = draft;
    const wish = message.trim();
    void decorate(draft, decor).then(({ photo, thumb }) =>
      mail.send({ id, name: cleanName, message: wish, width, height, photo, thumb }),
    );
    setLaunch({ id, url });
    setDraft(null);
    setMessage("");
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

        <div className="finder">
          <div className="frame" ref={frameRef} data-live={live && !draft ? "" : undefined} data-tray={(draft ? tray || decor.frame : live && liveFrame) ? "" : undefined}>
            <video
              ref={videoRef}
              className="source"
              data-off={live && !draft ? undefined : ""}
              autoPlay
              muted
              playsInline
            />
            <canvas
              ref={canvasRef}
              className="fill"
              data-mirror={camera.facing === "user" ? "" : undefined}
              data-off={live && !draft ? undefined : ""}
            />
            {live && !draft && liveFrame && (
              <div className="live-frame"><FrameCanvas id={liveFrame} width={800} height={800} /></div>
            )}
            {!draft && (
              <div className="tools-on-photo">
                <button type="button" className="round" aria-expanded={picking} onClick={() => setPicking((on) => !on)} aria-label="Chọn khung"><FrameIcon /></button>
              </div>
            )}
            {live && !draft && zoom > 1 && (
              <button type="button" className="zoom" onClick={() => setZoom(1)} aria-label={`Đang zoom ${zoom} lần, bấm để về 1 lần`}>
                {zoom.toFixed(1).replace(".", ",")}×
              </button>
            )}
            {!live && !draft && (
              <div className="prompt">
                {camera.status === "starting" && <p>Cho phép dùng máy ảnh để chụp tặng dâu rể nhé</p>}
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
                <div
                  className="art"
                  style={{
                    width: `${Math.min(1, draft.width / draft.height) * 100}%`,
                    height: `${Math.min(1, draft.height / draft.width) * 100}%`,
                    "--short": `calc(var(--frame) * ${Math.min(draft.width / draft.height, draft.height / draft.width)})`,
                  } as React.CSSProperties}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={draft.url} alt="Ảnh bạn vừa chụp" />
                  {decor.frame && <FrameCanvas id={decor.frame} width={Math.round(draft.width / 2)} height={Math.round(draft.height / 2)} />}
                  <StickerLayer
                    decor={decor}
                    editing={tray !== null}
                    selected={selected}
                    onSelect={setSelected}
                    onChange={(s) => setDecor((d) => ({ ...d, stickers: d.stickers.map((x) => (x.key === s.key ? s : x)) }))}
                    onRemove={removeSticker}
                  />
                </div>
                {!tray && (
                  <div className="tools-on-photo">
                    <button type="button" className="round" onClick={() => setTray("frame")} aria-label="Thêm khung"><FrameIcon /></button>
                    <button type="button" className="round" onClick={() => setTray("sticker")} aria-label="Thêm sticker"><StickerIcon /></button>
                  </div>
                )}
                <label className="caption" data-framed={decor.frame && draft.width <= draft.height * 1.2 ? "" : undefined} hidden={tray !== null}>
                  <span className="sr-only">Lời chúc</span>
                  <textarea
                    form="send"
                    rows={1}
                    value={message}
                    maxLength={MESSAGE_MAX}
                    placeholder="Viết lời chúc…"
                    onChange={(e) => setMessage(e.target.value.replace(/\n/g, " "))}
                  />
                </label>
              </>
            )}
          </div>
          {launch && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={launch.id}
              className="launch"
              src={launch.url}
              alt=""
              onAnimationEnd={() => {
                URL.revokeObjectURL(launch.url);
                setLaunch(null);
              }}
            />
          )}
        </div>

        {draft && tray ? (
          <DecorTray
            tab={tray}
            onTab={setTray}
            photo={draft.url}
            frame={decor.frame}
            onFrame={(frame) => setDecor((d) => ({ ...d, frame }))}
            onSticker={addSticker}
            hasSelection={selected !== null}
            onRemove={() => removeSticker(selected)}
            onDone={() => {
              setTray(null);
              setSelected(null);
            }}
          />
        ) : draft ? (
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
              <button type="button" className="ghost" onClick={closeDraft}>Chụp lại</button>
              <button type="submit" className="pill">Gửi dâu rể</button>
            </div>
          </form>
        ) : (
          <>
            <div className="controls">
              <button className="round" onClick={() => pickerRef.current?.click()} aria-label="Chọn ảnh có sẵn"><PhotosIcon /></button>
              <button className="shutter" onClick={shoot} aria-label="Chụp ảnh"><SongHy /></button>
              <button className="round" onClick={() => { setZoom(1); camera.flip(); }} disabled={!live} aria-label="Đổi camera trước sau"><FlipIcon /></button>
            </div>
            {/* Danh sách khung mượn chỗ của nút album, nên khung ngắm luôn được to hết cỡ */}
            <div className="foot">
              {picking ? (
                <FrameStrip frame={liveFrame} onFrame={setLiveFrame} />
              ) : (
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
              )}
            </div>
          </>
        )}
        {fullscreen.supported && !draft && !picking && (
          <button
            className="round expand"
            data-fullscreen
            onClick={fullscreen.toggle}
            aria-label={fullscreen.active ? "Thoát toàn màn hình" : "Toàn màn hình"}
          >
            {fullscreen.active ? <ShrinkIcon /> : <ExpandIcon />}
          </button>
        )}
        <PaperPlane outbox={mail.outbox} onRetry={mail.retry} />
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
