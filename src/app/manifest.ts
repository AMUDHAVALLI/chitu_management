import type { MetadataRoute } from "next";
import { t } from "@/lib/i18n/en";

/** Lets the app be added to a phone's home screen. Nothing is stored offline. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: t.appName,
    short_name: t.appName,
    start_url: "/",
    display: "standalone",
    background_color: "#f7f5f0",
    theme_color: "#081a3a",
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
