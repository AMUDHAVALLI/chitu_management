import type { Metadata, Viewport } from "next";
import { t } from "@/lib/i18n/en";
import "./globals.css";

export const metadata: Metadata = {
  title: t.appName,
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#081a3a" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
