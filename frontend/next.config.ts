import type { NextConfig } from "next";

const production = process.env.NODE_ENV === "production";
const api = new URL(process.env.NEXT_PUBLIC_API_URL || (production
  ? "https://veridex-backend-n0nf.onrender.com" : "http://127.0.0.1:8000"));
if (production && api.protocol !== "https:") throw new Error("HTTPS API required");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    if (!production) return [];
    return [{ source: "/:path*", headers: [
      { key: "Content-Security-Policy", value: [
        "default-src 'self'", "object-src 'none'", "base-uri 'none'",
        "frame-ancestors 'none'", "form-action 'self'", "img-src 'self' data: blob:",
        "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'",
        "connect-src 'self' " + api.origin,
      ].join("; ") },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }];
  },
};
export default nextConfig;
