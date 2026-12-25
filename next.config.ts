import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Loaded from node_modules on the server: bundling it trips on an optional cloud package.
  serverExternalPackages: ["exceljs"],
  // The PDF fonts are read from disk at run time, so ship them with the report route.
  outputFileTracingIncludes: { "/api/reports/[kind]": ["./assets/fonts/*"] },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        // No other site may put this app in a frame.
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
    {
      // The address is the key: never cache it, index it or pass it on.
      source: "/bill/:token",
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Cache-Control", value: "private, no-store" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
    },
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
