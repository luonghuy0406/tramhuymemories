"use client";

import { wedding } from "@/lib/wedding";
import { SongHy } from "./icons";
import type { Outbox } from "./useOutbox";

const ROUTE = "M4 23 Q70 -9 136 13";

/** Máy bay giấy chở ảnh tới dâu rể; vị trí bám theo tiến độ tải thật. */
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
        <button className="mail" data-state={state} onClick={onRetry} disabled={state !== "stalled"}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={flight.thumbUrl} alt="" />
          <span className="mail-mid">
            <span className="route" key={flight.id}>
              <svg viewBox="0 0 140 28" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden>
                <path d={ROUTE} strokeWidth="1.6" strokeDasharray="0.5 5" opacity="0.6" />
                <path className="trail" d={ROUTE} strokeWidth="1.8" pathLength={1} style={{ strokeDashoffset: 1 - flight.progress }} />
              </svg>
              <span className="plane" style={{ offsetPath: `path("${ROUTE}")`, offsetDistance: `${flight.progress * 100}%` }}>
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M23 12 2 3l4 9z" fill="currentColor" />
                  <path d="M23 12 2 21l4-9z" fill="currentColor" opacity="0.72" />
                </svg>
              </span>
            </span>
            <span className="mail-text">{text}</span>
          </span>
          <span className="mail-to"><SongHy /></span>
        </button>
      )}
      <p className="sr-only" role="status">
        {flight && state === "delivered" ? `Đã gửi tới ${wedding.couple}` : flight && state === "stalled" ? text : ""}
      </p>
    </>
  );
}
