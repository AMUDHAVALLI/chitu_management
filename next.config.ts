import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Loaded from node_modules on the server: bundling it trips on an optional cloud package.
  serverExternalPackages: ["exceljs"],
  // The PDF fonts are read from disk at run time, so ship them with the report route.
  outputFileTracingIncludes: { "/api/reports/[kind]": ["./assets/fonts/*"] },
  headers: async () => [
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
