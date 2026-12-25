"use client";

import { useEffect, useRef } from "react";
import { drawFrame, loadDecor, stickerInfo, stickerUrl, type Decor, type Placed } from "@/lib/decor";

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);

/** Khung vẽ lên canvas đè trên ảnh, cùng hàm vẽ với lúc xuất ảnh. */
export function FrameCanvas({ id, width, height, photo }: { id: string | null; width: number; height: number; photo?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let alive = true;
    const image = photo ? Object.assign(new Image(), { src: photo }) : null;
    Promise.all([loadDecor(), image?.decode().catch(() => {})]).then(() => {
      const ctx = ref.current?.getContext("2d");
      if (!alive || !ctx) return;
      ctx.clearRect(0, 0, width, height);
      if (image?.naturalWidth) {
        const k = Math.max(width / image.naturalWidth, height / image.naturalHeight);
        const [w, h] = [image.naturalWidth * k, image.naturalHeight * k];
        ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
      }
      if (id) drawFrame(ctx, id, width, height);
    });
    return () => {
      alive = false;
    };
  }, [id, width, height, photo]);
  return <canvas ref={ref} width={width} height={height} aria-hidden />;
}

type Point = { x: number; y: number };
type Gesture = {
  pointers: Map<number, Point>;
  from: Map<number, Point>;
  base: Placed | null;
  live: Placed | null;
  resizing: boolean;
  tapOutside: boolean;
};

type Props = {
  decor: Decor;
  editing: boolean;
  selected: number | null;
  onSelect: (key: number | null) => void;
  onChange: (sticker: Placed) => void;
  onRemove: (key: number) => void;
};

/** Kéo để di chuyển, chụm hai ngón để phóng và xoay, hoặc kéo nút tròn ở góc. */
export function StickerLayer({ decor, editing, selected, onSelect, onChange, onRemove }: Props) {
  const layer = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<number, HTMLElement>());
  const g = useRef<Gesture>({ pointers: new Map(), from: new Map(), base: null, live: null, resizing: false, tapOutside: false });

  const place = (s: Placed): React.CSSProperties => {
    const ratio = stickerInfo(s.id)?.ratio ?? 1;
    return {
      left: `${s.x * 100}%`,
      top: `${s.y * 100}%`,
      width: `calc(${s.size} * var(--short))`,
      aspectRatio: String(ratio),
      transform: `translate(-50%, -50%) rotate(${s.rotate}deg)`,
    };
  };

  /** Mỗi khi thêm hoặc bớt ngón tay thì lấy mốc mới, để sticker không nhảy. */
  function rebase() {
    const s = g.current;
    s.base = s.live;
    s.from = new Map(s.pointers);
  }

  function onPointerDown(e: React.PointerEvent) {
    if (!editing || e.button !== 0) return;
    const s = g.current;
    const el = e.target as HTMLElement;
    const hit = el.closest<HTMLElement>("[data-sticker]");
    if (s.pointers.size === 0) {
      const key = hit ? Number(hit.dataset.sticker) : selected;
      s.live = decor.stickers.find((x) => x.key === key) ?? null;
      s.resizing = el.closest("[data-resize]") !== null;
      s.tapOutside = !hit;
      if (hit) onSelect(key);
    } else {
      s.resizing = false;
      s.tapOutside = false;
    }
    s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    layer.current?.setPointerCapture(e.pointerId);
    rebase();
  }

  function onPointerMove(e: React.PointerEvent) {
    const s = g.current;
    if (!s.pointers.has(e.pointerId)) return;
    s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const box = layer.current?.getBoundingClientRect();
    const { base } = s;
    if (!base || !box || s.tapOutside) return;
    const ids = [...s.pointers.keys()];
    const now = ids.map((id) => s.pointers.get(id)!);
    const was = ids.map((id) => s.from.get(id)!);
    let { x, y, size, rotate } = base;

    const turn = (a0: Point, b0: Point, a: Point, b: Point) => {
      const grow = Math.hypot(b.x - a.x, b.y - a.y) / Math.max(Math.hypot(b0.x - a0.x, b0.y - a0.y), 1);
      size = clamp(base.size * grow, 0.08, 1.3);
      rotate = base.rotate + ((Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(b0.y - a0.y, b0.x - a0.x)) * 180) / Math.PI;
    };

    if (s.resizing) {
      const centre = { x: box.left + base.x * box.width, y: box.top + base.y * box.height };
      turn(centre, was[0], centre, now[0]);
    } else {
      const mid = (p: Point[]) => ({ x: p.reduce((n, q) => n + q.x, 0) / p.length, y: p.reduce((n, q) => n + q.y, 0) / p.length });
      const [m0, m1] = [mid(was), mid(now)];
      x = clamp(base.x + (m1.x - m0.x) / box.width, 0, 1);
      y = clamp(base.y + (m1.y - m0.y) / box.height, 0, 1);
      if (now.length > 1) turn(was[0], was[1], now[0], now[1]);
    }
    s.live = { ...base, x, y, size, rotate };
    const node = nodes.current.get(base.key);
    if (node) Object.assign(node.style, place(s.live));
  }

  function onPointerUp(e: React.PointerEvent) {
    const s = g.current;
    if (!s.pointers.delete(e.pointerId)) return;
    if (s.pointers.size > 0) {
      rebase();
      return;
    }
    if (s.tapOutside) onSelect(null);
    else if (s.live) onChange(s.live);
    s.live = s.base = null;
  }

  function onKeyDown(e: React.KeyboardEvent, s: Placed) {
    const move = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
    if (move) onChange({ ...s, x: clamp(s.x + move[0], 0, 1), y: clamp(s.y + move[1], 0, 1) });
    else if (e.key === "+" || e.key === "-") onChange({ ...s, size: clamp(s.size * (e.key === "+" ? 1.1 : 0.9), 0.08, 1.3) });
    else if (e.key === "Delete" || e.key === "Backspace") onRemove(s.key);
    else return;
    e.preventDefault();
  }

  return (
    <div
      ref={layer}
      className="stickers"
      data-editing={editing ? "" : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {decor.stickers.map((s) => (
        <div
          key={s.key}
          ref={(el) => {
            if (el) nodes.current.set(s.key, el);
            return () => {
              nodes.current.delete(s.key);
            };
          }}
          className="sticker"
          data-sticker={s.key}
          data-selected={editing && s.key === selected ? "" : undefined}
          style={place(s)}
          role="button"
          tabIndex={editing ? 0 : -1}
          aria-label={`Sticker ${stickerInfo(s.id)?.label}`}
          onFocus={() => editing && onSelect(s.key)}
          onKeyDown={(e) => onKeyDown(e, s)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={stickerUrl(s.id)} alt="" draggable={false} />
          {editing && s.key === selected && <span className="resize" data-resize />}
        </div>
      ))}
    </div>
  );
}
