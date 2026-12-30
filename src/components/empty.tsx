import type { LucideIcon } from "lucide-react";

/** Shown instead of a blank space when there is nothing to list. */
export function Empty({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed bg-card/60 p-8 text-center text-muted-foreground">
      <Icon aria-hidden="true" className="size-10 text-primary/60" />
      <p>{children}</p>
    </div>
  );
}
