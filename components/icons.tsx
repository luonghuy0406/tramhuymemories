const stroke = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export const PhotosIcon = () => (
  <svg {...stroke}>
    <rect x="3" y="6" width="15" height="15" rx="4" />
    <path d="M7.5 3H17a4 4 0 0 1 4 4v9.5M3.5 17.5l4-4 3 3 2.5-2.5 4.5 4.5" />
  </svg>
);

export const FlipIcon = () => (
  <svg {...stroke}>
    <path d="M20 11a8 8 0 0 0-14.3-4.2L4 8.6M4 4v4.6h4.6M4 13a8 8 0 0 0 14.3 4.2l1.7-1.8M20 20v-4.6h-4.6" />
  </svg>
);

export const CloseIcon = () => (
  <svg {...stroke}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const ExpandIcon = () => (
  <svg {...stroke}>
    <path d="M4 9V7a3 3 0 0 1 3-3h2M15 4h2a3 3 0 0 1 3 3v2M20 15v2a3 3 0 0 1-3 3h-2M9 20H7a3 3 0 0 1-3-3v-2" />
  </svg>
);

export const ShrinkIcon = () => (
  <svg {...stroke}>
    <path d="M9 4v2a3 3 0 0 1-3 3H4M20 9h-2a3 3 0 0 1-3-3V4M15 20v-2a3 3 0 0 1 3-3h2M4 15h2a3 3 0 0 1 3 3v2" />
  </svg>
);

export const FrameIcon = () => (
  <svg {...stroke}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
    <rect x="7.5" y="7.5" width="9" height="9" rx="1.5" />
  </svg>
);

export const NoFrameIcon = () => (
  <svg {...stroke}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M6 18L18 6" />
  </svg>
);

export const StickerIcon = () => (
  <svg {...stroke}>
    <path d="M20.5 12.5V8a4.5 4.5 0 0 0-4.5-4.5H8A4.5 4.5 0 0 0 3.5 8v8A4.5 4.5 0 0 0 8 20.5h4.5zM12.5 20.5v-3.5a4.5 4.5 0 0 1 4.5-4.5h3.5M8.5 9.5v.5M15 9.5v.5M8.5 13.5q1.200 1.5 3 1.5" />
  </svg>
);

export const DownIcon = () => (
  <svg {...stroke}>
    <path d="M6 9.5l6 6 6-6" />
  </svg>
);

/** Chữ Song Hỷ vẽ bằng nét: hai chữ hỷ đối xứng, chung hai nét ngang. */
export const SongHy = () => {
  const half = (
    <>
      <path d="M27 3v21M10 24h34M19 50l3 7M36 50l-3 7" />
      <rect x="14" y="33" width="27" height="12" />
      <rect x="11" y="71" width="33" height="24" />
    </>
  );
  return (
    <svg viewBox="0 0 110 100" fill="none" stroke="currentColor" strokeWidth="6.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M5 13h100M3 61h104" />
      {half}
      <g transform="translate(110 0) scale(-1 1)">{half}</g>
    </svg>
  );
};
