"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

/** Phóng trên hình nên quá mức này ảnh sẽ mờ. */
const ZOOM_MAX = 4;
const SIZE_EVENTS = ["loadedmetadata", "resize", "playing", "timeupdate"] as const;

const gap = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

/** Giữ hình camera luôn phủ kín khung vuông, và chụm hai ngón để zoom. */
export function useFinder(
  frameRef: RefObject<HTMLElement | null>,
  videoRef: RefObject<HTMLVideoElement | null>,
  enabled: boolean,
) {
  const zoomRef = useRef(1);
  const [zoom, setZoomState] = useState(1);

  const setZoom = useCallback(
    (value: number) => {
      const z = Math.min(Math.max(value, 1), ZOOM_MAX);
      zoomRef.current = z;
      videoRef.current?.style.setProperty("--zoom", String(z)); // ghi thẳng để bám ngón tay
      setZoomState(Math.round(z * 10) / 10);
    },
    [videoRef],
  );

  // Không dùng object-fit: có trình duyệt giữ tỉ lệ của luồng cũ khi đổi camera hoặc mở lại camera,
  // làm hình không còn phủ kín khung. Ở đây tự đặt kích thước theo đúng luồng đang phát.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let last = 0;
    const fit = () => {
      const { videoWidth: w, videoHeight: h } = video;
      if (!w || !h || w / h === last) return;
      last = w / h;
      video.style.width = `${Math.max(1, last) * 100}%`;
      video.style.height = `${Math.max(1, 1 / last) * 100}%`;
    };
    fit();
    SIZE_EVENTS.forEach((e) => video.addEventListener(e, fit));
    return () => SIZE_EVENTS.forEach((e) => video.removeEventListener(e, fit));
  }, [videoRef]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !enabled) return;
    let from = 0;
    let base = 1;
    const begin = (e: TouchEvent) => {
      if (e.touches.length !== 2) {
        from = 0;
        return;
      }
      if (e.cancelable) e.preventDefault(); // không để trang tự phóng to hay cuộn xuống album
      from = gap(e.touches);
      base = zoomRef.current;
    };
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !from) return;
      if (e.cancelable) e.preventDefault();
      setZoom((base * gap(e.touches)) / from);
    };
    const options = { passive: false };
    frame.addEventListener("touchstart", begin, options);
    frame.addEventListener("touchmove", move, options);
    frame.addEventListener("touchend", begin, options);
    frame.addEventListener("touchcancel", begin, options);
    return () => {
      frame.removeEventListener("touchstart", begin);
      frame.removeEventListener("touchmove", move);
      frame.removeEventListener("touchend", begin);
      frame.removeEventListener("touchcancel", begin);
    };
  }, [enabled, frameRef, setZoom]);

  return { zoom, zoomRef, setZoom };
}
