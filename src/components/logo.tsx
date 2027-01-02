import { t } from "@/lib/i18n/en";
import { cn } from "@/lib/utils";

/** The business logo. It sits under /icons so that signed-out visitors can load it. */
export function Logo({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small fixed file
    <img src="/icons/logo.png" alt={t.appName} className={cn("rounded-full bg-white", className)} />
  );
}
