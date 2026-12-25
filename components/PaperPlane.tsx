"use client";

import { wedding } from "@/lib/wedding";
import type { Outbox } from "./useOutbox";

const [W, H] = [348, 92];

/** Đường bay khép kín: lượn quanh tên dâu rể, vừa đi vừa nhào lộn bốn vòng. */
const ORBIT = (() => {
  const steps = 72;
  const at = (t: number) => [W / 2 + 120 * Math.cos(t) + 38 * Math.cos(5 * t), H / 2 + 14 * Math.sin(t) + 24 * Math.sin(5 * t)];
  const slope = (t: number) => [-120 * Math.sin(t) - 190 * Math.sin(5 * t), 14 * Math.cos(t) + 120 * Math.cos(5 * t)];
  const dt = (Math.PI * 2) / steps;
  const f = (n: number) => n.toFixed(1);
  let d = `M${at(0).map(f).join(" ")}`;
  for (let i = 0; i < steps; i++) {
    const [a, b] = [i * dt, (i + 1) * dt];
    const [p, q, v, u] = [at(a), at(b), slope(a), slope(b)];
    d += `C${f(p[0] + (v[0] * dt) / 3)} ${f(p[1] + (v[1] * dt) / 3)} ${f(q[0] - (u[0] * dt) / 3)} ${f(q[1] - (u[1] * dt) / 3)} ${f(q[0])} ${f(q[1])}`;
  }
  return `${d}Z`;
})();

/** Máy bay giấy lượn vòng trong lúc gửi; dòng chữ nhỏ bên dưới tô dần theo tiến độ tải thật. */
export function PaperPlane({ outbox, onRetry }: { outbox: Outbox; onRetry: () => void }) {
  const { flight, waiting, state } = outbox;
  const text =
    state === "delivered"
      ? "Dâu rể nhận được rồi!"
      : state === "stalled"
        ? "Mạng yếu, chạm để gửi lại"
        : waiting > 1
          ? `Đang gửi, còn ${waiting} tấm`
          : "Đang gửi…";

  return (
    <>
      {flight && (
        <div className="mail" data-state={state} data-dated={wedding.date ? "" : undefined}>
          <div className="sky" aria-hidden>
            <svg viewBox={`0 0 ${W} ${H}`} fill="none" stroke="currentColor" strokeLinecap="round">
              {[15, 9, 4].map((n) => (
                <path key={n} className="wake" d={ORBIT} pathLength={100} strokeDasharray={`${n} ${100 - n}`} style={{ "--n": n } as React.CSSProperties} />
              ))}
            </svg>
            <span className="plane" style={{ offsetPath: `path("${ORBIT}")` }}>
              <svg viewBox="0 0 24 24">
                <path d="M23 12 2 3l4 9z" fill="#fff3ea" />
                <path d="M23 12 2 21l4-9z" fill="#ffb8ae" />
              </svg>
            </span>
          </div>
          <button className="mail-text" onClick={onRetry} disabled={state !== "stalled"}>
            <span className="fill-up" style={{ scale: `${flight.progress} 1` }} />
            <span>{text}</span>
          </button>
        </div>
      )}
      <p className="sr-only" role="status">
        {flight && state === "delivered" ? `Đã gửi tới ${wedding.couple}` : flight && state === "stalled" ? text : ""}
      </p>
    </>
  );
}
