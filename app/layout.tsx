import type { Metadata, Viewport } from "next";
import { Baloo_2, Be_Vietnam_Pro, Playwrite_VN } from "next/font/google";
import { wedding } from "@/lib/wedding";
import "./globals.css";

const ui = Be_Vietnam_Pro({ variable: "--ui", subsets: ["latin", "vietnamese"], weight: ["400", "500", "600"] });
const hand = Playwrite_VN({ variable: "--hand", weight: "400" });

/** Chữ mập cho sticker; chỉ tải khi mở kho sticker. */
const fat = Baloo_2({ variable: "--fat", subsets: ["latin", "vietnamese"], weight: "800", preload: false });

export const metadata: Metadata = {
  title: `Khoảnh khắc cưới ${wedding.couple}`,
  description: `Chụp một tấm, viết lời chúc và gửi ngay cho ${wedding.couple}.`,
  metadataBase: new URL(wedding.url),
  openGraph: {
    title: `Khoảnh khắc cưới ${wedding.couple}`,
    description: "Chụp một tấm, viết lời chúc và gửi ngay cho dâu rể.",
    url: "/",
    locale: "vi_VN",
    type: "website",
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#4a0b18",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${ui.variable} ${hand.variable} ${fat.variable}`}>
      <body>{children}</body>
    </html>
  );
}
