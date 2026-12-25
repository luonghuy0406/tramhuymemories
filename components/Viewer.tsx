"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Moment } from "@/lib/types";
import { CloseIcon, DownIcon } from "./icons";

const time = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" });

/** Khoảng cách giữa hai thẻ, tính theo bề rộng thẻ. */
const SPREAD = 0.79;
/** Số thẻ dựng sẵn mỗi bên. */
const WINDOW = 3;
const STIFFNESS = 260;
const DAMPING_FLING = 26; // vuốt tay: nảy nhẹ khi dừng
const DAMPING_STEP = 33; // bấm nút: không nảy

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);
/** Kéo quá mép thì nặng tay dần thay vì khựng lại. */
const rubber = (p: number, max: number) => (p < 0 ? p * 0.3 : p > max ? max + (p - max) * 0.3 : p);

type Drag = {
  pointer: number;
  x: number;
  y: number;
  from: number;
  axis: "x" | "y" | null;
  lastX: number;
  lastY: number;
  lastT: number;
  vx: number;
  vy: number;
};

type Props = {
  items: Moment[];
  startId: string;
  total: number;
  onNearEnd: () => void;
  onClose: (lastId: string) => void;
};

/** Xem ảnh dạng quạt: thẻ giữa rõ nét, hai bên nghiêng và mờ. Vuốt ngang để lật, kéo xuống để đóng. */
export function Viewer({ items, startId, total, onNearEnd, onClose }: Props) {
  const [current, setCurrent] = useState(startId);
  const index = Math.max(0, items.findIndex((m) => m.id === current));

  const dialogRef = useRef<HTMLDialogElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<string, HTMLElement>());
  const list = useRef(items);
  const currentRef = useRef(startId);
  const pos = useRef(index); // vị trí liên tục trong danh sách, 2.5 là giữa thẻ 2 và 3
  const pull = useRef(0); // quãng kéo xuống, px
  const target = useRef(index);
  const frame = useRef(0);
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);

  // Ghi thẳng transform lên từng thẻ, không qua React state, để bám ngón tay ở 60-120fps.
  const paint = useCallback(() => {
    for (const el of cards.current.values()) {
      const d = Number(el.dataset.index) - pos.current;
      const far = Math.abs(d);
      const near = Math.min(far, 1);
      const x = d * SPREAD * el.offsetWidth;
      const y = Math.min(far, 3) ** 2 * 16 + (far < 0.5 ? pull.current : 0);
      el.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${clamp(d, -3, 3) * 9}deg) scale(${1 - near * 0.12})`;
      el.style.opacity = String(far <= 1 ? 1 - far * 0.35 : clamp(0.65 - (far - 1) * 0.35, 0, 1));
      el.style.zIndex = String(10 - Math.round(far));
      const [photo, note] = el.children as unknown as HTMLElement[];
      (photo.lastElementChild as HTMLElement).style.opacity = String(near);
      note.style.opacity = String(clamp(1 - far * 2.5, 0, 1)); // chỉ thẻ giữa hiện lời chúc
    }
    if (dialogRef.current) {
      const fade = clamp(pull.current / 500, 0, 0.6);
      dialogRef.current.style.backgroundColor = `rgb(50 5 14 / ${1 - fade})`;
    }
  }, []);

  const moveTo = useCallback(
    (p: number) => {
      pos.current = p;
      paint();
      const at = list.current[clamp(Math.round(p), 0, list.current.length - 1)];
      if (at && at.id !== currentRef.current) {
        currentRef.current = at.id;
        setCurrent(at.id);
      }
    },
    [paint],
  );

  const settle = useCallback(
    (to: number, velocity: number, damping: number, pullVelocity = 0) => {
      cancelAnimationFrame(frame.current);
      target.current = clamp(to, 0, list.current.length - 1);
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        pull.current = 0;
        moveTo(target.current);
        return;
      }
      let v = velocity;
      let pv = pullVelocity;
      let last = performance.now();
      const tick = (now: number) => {
        const dt = clamp((now - last) / 1000, 0.001, 0.032) / 4;
        last = now;
        let p = pos.current;
        for (let i = 0; i < 4; i++) {
          v += (-STIFFNESS * (p - target.current) - damping * v) * dt;
          p += v * dt;
          pv += (-STIFFNESS * pull.current - DAMPING_STEP * pv) * dt;
          pull.current += pv * dt;
        }
        const done =
          Math.abs(p - target.current) < 0.001 && Math.abs(v) < 0.01 && Math.abs(pull.current) < 0.3 && Math.abs(pv) < 5;
        if (done) pull.current = 0;
        moveTo(done ? target.current : p);
        if (!done) frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    },
    [moveTo],
  );

  // Có ảnh mới chèn vào đầu album thì dời vị trí theo, khách không bị nhảy ảnh.
  useLayoutEffect(() => {
    const before = list.current.findIndex((m) => m.id === currentRef.current);
    const after = items.findIndex((m) => m.id === currentRef.current);
    list.current = items;
    if (before !== after && before >= 0 && after >= 0) {
      pos.current += after - before;
      target.current += after - before;
      if (drag.current) drag.current.from += after - before;
    }
  }, [items]);

  useLayoutEffect(paint);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    paint();
    window.addEventListener("resize", paint);
    return () => {
      window.removeEventListener("resize", paint);
      cancelAnimationFrame(frame.current);
      dialog.close();
    };
  }, [paint]);

  useEffect(() => {
    if (index >= items.length - 5) onNearEnd();
  }, [index, items.length, onNearEnd]);

  const step = (dir: number) => settle(Math.round(target.current) + dir, 0, DAMPING_STEP);

  function close() {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const finish = () => {
      dialog.close();
      onClose(currentRef.current);
    };
    dialog.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: "ease-out", fill: "forwards" }).finished.then(finish, finish);
  }

  function onPointerDown(e: React.PointerEvent) {
    if (drag.current || e.button !== 0) return;
    cancelAnimationFrame(frame.current); // bắt được thẻ ngay cả khi đang chạy
    dragged.current = false;
    drag.current = {
      pointer: e.pointerId, x: e.clientX, y: e.clientY, from: pos.current, axis: null,
      lastX: e.clientX, lastY: e.clientY, lastT: e.timeStamp, vx: 0, vy: 0,
    };
  }

  const pitch = () => SPREAD * (cards.current.get(currentRef.current)?.offsetWidth ?? 300);

  function onPointerMove(e: React.PointerEvent) {
    const g = drag.current;
    if (!g || g.pointer !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.axis) {
      if (Math.hypot(dx, dy) < 6) return;
      g.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
      dragged.current = true;
      deckRef.current?.setPointerCapture(e.pointerId);
    }
    const dt = Math.max(e.timeStamp - g.lastT, 1) / 1000;
    g.vx = g.vx * 0.4 + ((e.clientX - g.lastX) / dt) * 0.6;
    g.vy = g.vy * 0.4 + ((e.clientY - g.lastY) / dt) * 0.6;
    g.lastX = e.clientX;
    g.lastY = e.clientY;
    g.lastT = e.timeStamp;
    if (g.axis === "x") {
      moveTo(rubber(g.from - dx / pitch(), list.current.length - 1));
    } else {
      pull.current = dy > 0 ? dy : dy * 0.2;
      paint();
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    const g = drag.current;
    if (!g || g.pointer !== e.pointerId) return;
    drag.current = null;
    const idle = e.timeStamp - g.lastT > 90; // giữ yên rồi mới thả thì không còn đà
    const vx = idle ? 0 : g.vx;
    const vy = idle ? 0 : g.vy;
    if (g.axis === "y" && e.type !== "pointercancel" && (pull.current > 120 || (vy > 500 && pull.current > 20))) {
      close();
      return;
    }
    if (g.axis !== "x") {
      settle(Math.round(pos.current), 0, DAMPING_STEP, g.axis === "y" ? vy : 0);
      return;
    }
    const v = -vx / pitch();
    const start = Math.round(g.from);
    settle(clamp(Math.round(pos.current + v * 0.18), start - 1, start + 1), v, DAMPING_FLING);
  }

  const first = Math.max(0, index - WINDOW);

  return (
    <dialog
      ref={dialogRef}
      className="viewer"
      aria-label="Xem ảnh"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") step(1);
        if (e.key === "ArrowLeft") step(-1);
      }}
    >
      <button className="round close" onClick={close} aria-label="Đóng"><CloseIcon /></button>

      <div
        className="deck"
        ref={deckRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {items.slice(first, index + WINDOW + 1).map((m, i) => {
          const at = first + i;
          return (
            <article
              key={m.id}
              ref={(el) => {
                if (el) cards.current.set(m.id, el);
                return () => {
                  cards.current.delete(m.id);
                };
              }}
              className="card"
              data-index={at}
              aria-hidden={at !== index}
              onClick={() => {
                if (!dragged.current && at !== index) settle(at, 0, DAMPING_STEP);
              }}
            >
              <div className="card-photo">
                {/* eslint-disable @next/next/no-img-element */}
                <img className="card-bg" src={m.thumbUrl} alt="" draggable={false} />
                <img src={m.thumbUrl} alt="" draggable={false} />
                {Math.abs(at - index) <= 1 && <img src={m.photoUrl} alt={`Ảnh ${m.name} chụp`} draggable={false} />}
                <img className="card-veil" src={m.thumbUrl} alt="" draggable={false} />
                {/* eslint-enable @next/next/no-img-element */}
              </div>
              <div className="card-note">
                {m.message && <p>{m.message}</p>}
                <footer>
                  <span className="signature">{m.name}</span>
                  <time dateTime={m.createdAt}>{time.format(new Date(m.createdAt))}</time>
                </footer>
              </div>
            </article>
          );
        })}
      </div>

      <nav className="pager" aria-label="Chuyển ảnh">
        <button className="round prev" onClick={() => step(-1)} disabled={index === 0} aria-label="Ảnh trước"><DownIcon /></button>
        <p aria-live="polite">{index + 1} / {Math.max(total, items.length)}</p>
        <button className="round next" onClick={() => step(1)} disabled={index === items.length - 1} aria-label="Ảnh sau"><DownIcon /></button>
      </nav>
    </dialog>
  );
}
