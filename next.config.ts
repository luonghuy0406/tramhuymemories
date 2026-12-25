import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cho phép mở bản dev từ điện thoại trong cùng mạng wifi.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  devIndicators: false,
};

export default nextConfig;
