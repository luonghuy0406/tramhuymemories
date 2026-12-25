import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, Playwrite_VN } from "next/font/google";
import { wedding } from "@/lib/wedding";
import "./globals.css";

const ui = Be_Vietnam_Pro({ variable: "--ui", subsets: ["latin", "vietnamese"], weight: ["400", "500", "600"] });
const hand = Playwrite_VN({ variable: "--hand", weight: "400" });

export const metadata: Metadata = {
  title: `Khoảnh khắc cưới ${wedding.couple}`,
  description: `Chụp một tấm, viết lời chúc và gửi ngay cho ${wedding.couple}.`,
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
    <html lang="vi" className={`${ui.variable} ${hand.variable}`}>
      <body>{children}</body>
    </html>
  );
}
