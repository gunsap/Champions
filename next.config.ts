import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Server actions accept 1 MB by default, which is too small for roster spreadsheets.
  // Vercel caps a request at 4.5 MB, so the importer allows files up to 4 MB.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  async headers() {
    return [
      // Phones must always fetch the newest service worker file and app manifest.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
      { source: "/manifest.webmanifest", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default nextConfig;
