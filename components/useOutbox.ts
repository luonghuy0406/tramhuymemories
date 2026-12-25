"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { dropLetter, pendingLetters, saveLetter, type Letter } from "@/lib/outbox-db";
import type { Moment } from "@/lib/types";

/** Server từ chối hẳn (dữ liệu sai): gửi lại cũng vô ích. */
class Rejected extends Error {}

/** Dùng XMLHttpRequest vì fetch không báo được tiến độ tải lên. */
function post(letter: Letter, onProgress: (ratio: number) => void): Promise<Moment> {
  const body = new FormData();
  body.set("id", letter.id);
  body.set("name", letter.name);
  body.set("message", letter.message);
  body.set("width", String(letter.width));
  body.set("height", String(letter.height));
  body.set("photo", letter.photo, "photo.jpg");
  body.set("thumb", letter.thumb, "thumb.jpg");

  return new Promise((ok, no) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/moments");
    xhr.responseType = "json";
    xhr.timeout = 60_000;
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      if (xhr.status === 201 && xhr.response) ok(xhr.response);
      else if (xhr.status === 400) no(new Rejected(xhr.response?.error ?? "Ảnh này không gửi được"));
      else no(new Error(String(xhr.status)));
    };
    xhr.onerror = xhr.ontimeout = xhr.onabort = () => no(new Error("network"));
    xhr.send(body);
  });
}

export type Flight = { id: string; thumbUrl: string; progress: number };
export type Outbox = {
  /** Thư đang bay; giữ lại một lát sau khi tới nơi. */
  flight: Flight | null;
  waiting: number;
  state: "sending" | "stalled" | "delivered";
};

/** Hàng đợi gửi nền: khách chụp tiếp ngay, thư đi lần lượt, mất mạng thì tự gửi lại. */
export function useOutbox(onSent: (moment: Moment) => void, onRejected: (reason: string) => void) {
  const [outbox, setOutbox] = useState<Outbox>({ flight: null, waiting: 0, state: "sending" });
  const queue = useRef<Letter[]>([]);
  const running = useRef(false);
  const attempt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const callbacks = useRef({ onSent, onRejected });

  useEffect(() => {
    callbacks.current = { onSent, onRejected };
  });

  const pump = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    clearTimeout(timer.current);
    let thumbUrl = "";
    let retry = false;

    while (queue.current.length && !retry) {
      const letter = queue.current[0];
      URL.revokeObjectURL(thumbUrl);
      thumbUrl = URL.createObjectURL(letter.thumb);
      const show = (progress: number, state: Outbox["state"] = "sending") =>
        setOutbox({ flight: { id: letter.id, thumbUrl, progress }, waiting: queue.current.length, state });
      show(0.06);
      try {
        // Tải xong mới đi được 85% đường: phần còn lại chờ server lưu xong.
        const moment = await post(letter, (ratio) => show(0.06 + ratio * 0.79));
        attempt.current = 0;
        queue.current.shift();
        void dropLetter(letter.id);
        callbacks.current.onSent(moment);
        show(1, queue.current.length ? "sending" : "delivered");
        await new Promise((done) => setTimeout(done, 550)); // cho máy bay hạ cánh
      } catch (error) {
        if (error instanceof Rejected) {
          queue.current.shift();
          void dropLetter(letter.id);
          callbacks.current.onRejected(error.message);
        } else {
          retry = true;
          show(0.06, "stalled");
        }
      }
    }

    running.current = false;
    if (retry) {
      timer.current = setTimeout(pumpRef.current, Math.min(30_000, 3000 * 2 ** attempt.current++));
    } else {
      timer.current = setTimeout(() => {
        URL.revokeObjectURL(thumbUrl);
        setOutbox({ flight: null, waiting: 0, state: "sending" });
      }, 2200);
    }
  }, []);

  const pumpRef = useRef(pump);

  const send = useCallback(
    (letter: Letter) => {
      queue.current.push(letter);
      setOutbox((o) => ({ ...o, waiting: queue.current.length }));
      void saveLetter(letter);
      void pump();
    },
    [pump],
  );

  useEffect(() => {
    let alive = true;
    pendingLetters().then((saved) => {
      if (!alive) return;
      const known = new Set(queue.current.map((l) => l.id));
      queue.current.push(...saved.filter((l) => !known.has(l.id)));
      if (queue.current.length) void pump();
    });
    const wake = () => {
      if (!document.hidden && queue.current.length) void pump();
    };
    const warn = (e: BeforeUnloadEvent) => {
      if (queue.current.length) e.preventDefault();
    };
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("beforeunload", warn);
    return () => {
      alive = false;
      clearTimeout(timer.current);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("beforeunload", warn);
    };
  }, [pump]);

  return { outbox, send, retry: pump };
}
