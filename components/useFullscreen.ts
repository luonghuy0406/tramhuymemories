"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

const TEXT_FIELD = "textarea, input:not([type=file])";

const canFullscreen = () => /Android/i.test(navigator.userAgent) && document.fullscreenEnabled === true;
const isFullscreen = () => document.fullscreenElement !== null;
const never = () => () => {};
const onChange = (notify: () => void) => {
  document.addEventListener("fullscreenchange", notify);
  return () => document.removeEventListener("fullscreenchange", notify);
};

const enter = () => document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
const leave = () => document.exitFullscreen().catch(() => {});

/**
 * Toàn màn hình trên Android. Trình duyệt chỉ cho phép bật sau một lần chạm, nên bật ở lần chạm đầu tiên.
 * `busy`: đang hỏi quyền camera, lúc này trình duyệt có thể tự thoát toàn màn hình.
 */
export function useFullscreen(busy: boolean) {
  const supported = useSyncExternalStore(never, canFullscreen, () => false);
  const active = useSyncExternalStore(onChange, isFullscreen, () => false);
  const auto = useRef(true);
  const expected = useRef(false); // lần thoát sắp tới không phải do khách
  const busyRef = useRef(busy);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    if (!supported) return;
    let pickerAt = -Infinity;

    const onClick = (e: MouseEvent) => {
      const el = e.target as Element;
      // Mở thư viện ảnh cũng cần "lượt chạm" này; giành mất thì nút chọn ảnh sẽ không chạy.
      if (el.matches("input[type=file]")) pickerAt = e.timeStamp;
      if (e.timeStamp - pickerAt < 500 || el.closest("[data-fullscreen]")) return;
      if (document.activeElement?.matches(TEXT_FIELD)) return;
      if (auto.current && !isFullscreen()) enter();
    };
    // Khi toàn màn hình, bàn phím Android có thể che ô nhập, nên tạm thoát lúc gõ chữ.
    const onFocus = (e: FocusEvent) => {
      if (isFullscreen() && (e.target as Element).matches(TEXT_FIELD)) {
        expected.current = true;
        leave();
      }
    };
    const onFullscreen = () => {
      if (isFullscreen()) return;
      const byGuest = !expected.current && !busyRef.current && !document.hidden && performance.now() - pickerAt > 3000;
      expected.current = false;
      if (byGuest) auto.current = false; // khách tự thoát thì tôn trọng, không bật lại
    };

    // Nghe ở window để chạy sau các nút của React.
    window.addEventListener("click", onClick);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      window.removeEventListener("click", onClick);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [supported]);

  const toggle = () => {
    auto.current = !active;
    if (active) leave();
    else enter();
  };

  return { supported, active, toggle };
}
