"use client";

import { useEffect, useRef } from "react";
import { FRAMES, frameThumb, STICKERS, stickerUrl } from "@/lib/decor";
import { NoFrameIcon } from "./icons";

type Props = {
  tab: "frame" | "sticker";
  onTab: (tab: "frame" | "sticker") => void;
  photo: string;
  frame: string | null;
  onFrame: (id: string | null) => void;
  onSticker: (id: string) => void;
  hasSelection: boolean;
  onRemove: () => void;
  onDone: () => void;
};

export function DecorTray({ tab, onTab, photo, frame, onFrame, onSticker, hasSelection, onRemove, onDone }: Props) {
  return (
    <div className="tray">
      <div className="tray-top">
        <div className="tabs">
          <button type="button" aria-pressed={tab === "frame"} onClick={() => onTab("frame")}>Khung</button>
          <button type="button" aria-pressed={tab === "sticker"} onClick={() => onTab("sticker")}>Sticker</button>
        </div>
        {hasSelection && <button type="button" className="link" onClick={onRemove}>Xoá sticker</button>}
        <button type="button" className="pill" onClick={onDone}>Xong</button>
      </div>
      {tab === "frame" ? (
        <div className="shelf frames" key="frame">
          {[{ id: null, label: "Không khung" }, ...FRAMES].map((f) => (
            <button type="button" key={f.id ?? "none"} aria-pressed={frame === f.id} onClick={() => onFrame(f.id)}>
              <span className="mini">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo} alt="" draggable={false} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {f.id && <img src={frameThumb(f.id)} alt="" draggable={false} loading="lazy" />}
              </span>
              <span>{f.label}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="shelf picks" key="sticker">
          {STICKERS.map((s) => (
            <button type="button" key={s.id} data-wide={s.w / s.h > 1.3 ? "" : undefined} aria-label={`Thêm sticker ${s.label}`} onClick={() => onSticker(s.id)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={stickerUrl(s.id)} alt="" draggable={false} loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Dải khung dưới khung ngắm: chọn trước khi chụp, khung hiện thẳng lên hình camera. */
export function FrameStrip({ frame, onFrame }: { frame: string | null; onFrame: (id: string | null) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Quay lại camera thì khung đang dùng vẫn nằm trong tầm mắt.
    const box = strip.current;
    const on = box?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (box && on) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  }, []);

  return (
    <div className="strip-frames" ref={strip} role="group" aria-label="Chọn khung trước khi chụp">
      <button type="button" aria-pressed={frame === null} aria-label="Không khung" onClick={() => onFrame(null)}><NoFrameIcon /></button>
      {FRAMES.map((f) => (
        <button type="button" key={f.id} aria-pressed={frame === f.id} aria-label={`Khung ${f.label}`} onClick={() => onFrame(f.id)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={frameThumb(f.id)} alt="" draggable={false} loading="lazy" />
        </button>
      ))}
    </div>
  );
}
