import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    unoptimized: false,
    formats: ["image/avif", "image/webp"],
  },
  async rewrites() {
    // Allow optional same-origin API proxying via NEXT_PUBLIC_API_URL="" if desired.
    return [];
  },
};

export default nextConfig;
