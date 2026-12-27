"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { visibleRect } from "@/lib/image";

/** Phóng trên hình nên quá mức này ảnh sẽ mờ. */
const ZOOM_MAX = 4;
const CANVAS_MAX = 1080;
const FRAME_MS = 24; // tối đa khoảng 30-40 hình/giây cho đỡ nóng máy

const gap = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

/** Giữ hình camera luôn phủ kín khung vuông, và chụm hai ngón để zoom. */
export function useFinder(
  frameRef: RefObject<HTMLElement | null>,
  videoRef: RefObject<HTMLVideoElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  enabled: boolean,
) {
  const zoomRef = useRef(1);
  const [zoom, setZoomState] = useState(1);

  const setZoom = useCallback((value: number) => {
    zoomRef.current = Math.min(Math.max(value, 1), ZOOM_MAX);
    setZoomState(Math.round(zoomRef.current * 10) / 10);
  }, []);

  // Vẽ hình camera lên canvas vuông thay vì để trình duyệt tự co giãn thẻ video: có máy giữ kích thước
  // của luồng cũ khi đổi hoặc mở lại camera, làm hình bị méo hay không phủ kín khung.
  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!enabled || !video || !canvas || !ctx) return;
    let frame = 0;
    let last = -FRAME_MS;
    const paint = (now: number) => {
      frame = requestAnimationFrame(paint);
      if (now - last < FRAME_MS || !video.videoWidth || video.readyState < 2) return;
      last = now;
      const size = Math.min(CANVAS_MAX, Math.round(canvas.clientWidth * devicePixelRatio));
      if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
      const { x, y, w, h } = visibleRect(video, zoomRef.current);
      ctx.drawImage(video, x, y, w, h, 0, 0, size, size);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [enabled, canvasRef, videoRef]);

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
