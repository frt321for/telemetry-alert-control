import type { NextConfig } from "next";

function normalizeBackendBase(raw: string): string {
  const trimmed = raw.replace(/\/$/, "");
  if (trimmed.endsWith("/api")) return trimmed.slice(0, -4);
  return trimmed;
}

const backendBase = normalizeBackendBase(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000");

const nextConfig: NextConfig = {
  reactStrictMode: false,
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${backendBase}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
