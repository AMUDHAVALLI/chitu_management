"use client";

import { ArrowLeft } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { t } from "@/lib/i18n/en";

/** The page one level up, for when there is no earlier page to return to. */
function parentOf(path: string, home: string): string {
  if (path.startsWith("/months/")) return "/groups";
  return path.slice(0, path.lastIndexOf("/")) || home;
}

/** Returns to the page you came from. Shown everywhere except the home page. */
export function BackButton({ home }: { home: "/dashboard" | "/collect" }) {
  const path = usePathname();
  const router = useRouter();
  if (path === home) return null;

  function goBack() {
    // Not every browser has this; without it, or on a page opened directly, go one level up.
    const { navigation } = window as { navigation?: { canGoBack: boolean } };
    if (navigation?.canGoBack) router.back();
    else router.push(parentOf(path, home) as Parameters<typeof router.push>[0]);
  }

  return (
    <button
      type="button"
      onClick={goBack}
      className="flex items-center gap-2 justify-self-start rounded-full border bg-card px-4 py-2 text-sm font-semibold hover:bg-muted"
    >
      <ArrowLeft aria-hidden="true" className="size-5" />
      {t.common.back}
    </button>
  );
}
