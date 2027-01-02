import type { LucideIcon } from "lucide-react";

export function SectionTitle({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-lg font-semibold">
      <span className="rounded-xl bg-secondary p-2 text-gold-dark">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      {children}
    </h2>
  );
}
