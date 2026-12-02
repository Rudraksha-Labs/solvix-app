import type { NextConfig } from "next";

import { STATIC_SECURITY_HEADERS } from "./src/lib/security/headers";

/** The fixed security headers on every response, static files included; the proxy adds the CSP. */
const everyResponse = Object.entries(STATIC_SECURITY_HEADERS).map(([key, value]) => ({
  key,
  value,
}));

const nextConfig: NextConfig = {
  // One self-contained server for the Docker image (see Dockerfile).
  output: "standalone",
  poweredByHeader: false,
  // Pictures are re-encoded by Solvix before they are stored (later tickets); no optimiser needed.
  images: { unoptimized: true },
  headers: () => Promise.resolve([{ source: "/(.*)", headers: everyResponse }]),
};

export default nextConfig;
