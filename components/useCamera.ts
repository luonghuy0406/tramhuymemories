"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

export type CameraStatus = "idle" | "starting" | "live" | "denied" | "unavailable";
type Facing = "environment" | "user";

const ALLOWED_KEY = "wedding:camera-ok";

export function useCamera(videoRef: RefObject<HTMLVideoElement | null>) {
  const streamRef = useRef<MediaStream | null>(null);
  const requestRef = useRef(0);
  const wanted = useRef(false);
  const suspended = useRef(false);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [facing, setFacing] = useState<Facing>("environment");

  const stop = useCallback(() => {
    requestRef.current++;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(
    async (want: Facing) => {
      stop();
      const request = requestRef.current;
      // Không có khi mở bằng http, hoặc trong một số trình duyệt nhúng (Zalo, Facebook).
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("unavailable");
        return;
      }
      wanted.current = true;
      setStatus("starting");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: want, width: { ideal: 1920 }, height: { ideal: 1440 } },
        });
        if (request !== requestRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }
        if (request !== requestRef.current) return;
        setFacing(want);
        setStatus("live");
        localStorage.setItem(ALLOWED_KEY, "1");
      } catch (error) {
        if (request !== requestRef.current) return;
        stop();
        wanted.current = false;
        const denied = error instanceof DOMException && error.name === "NotAllowedError";
        if (denied) localStorage.removeItem(ALLOWED_KEY);
        setStatus(denied ? "denied" : "unavailable");
      }
    },
    [stop, videoRef],
  );

  // Camera chỉ chạy khi khách thật sự nhìn thấy khung ngắm: tắt khi rời tab hoặc đang xem album.
  const facingRef = useRef<Facing>("environment");
  useEffect(() => {
    facingRef.current = facing;
  }, [facing]);

  const sync = useCallback(() => {
    if (suspended.current || document.hidden) stop();
    else if (wanted.current && !streamRef.current) start(facingRef.current);
  }, [start, stop]);

  const suspend = useCallback(
    (value: boolean) => {
      if (suspended.current === value) return;
      suspended.current = value;
      sync();
    },
    [sync],
  );

  useEffect(() => {
    const boot = setTimeout(() => {
      wanted.current ||= localStorage.getItem(ALLOWED_KEY) !== null;
      sync();
    }, 0);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(boot);
      document.removeEventListener("visibilitychange", sync);
      stop();
    };
  }, [sync, stop]);

  return {
    status,
    facing,
    suspend,
    start: () => start(facing),
    flip: () => start(facing === "user" ? "environment" : "user"),
  };
}
