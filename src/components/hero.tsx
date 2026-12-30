/** The coloured card at the top of a page: what it is, and the figures that matter. */
export function Hero({
  title,
  eyebrow,
  badge,
  children,
}: {
  title: string;
  eyebrow?: React.ReactNode;
  badge?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="grid gap-3 rounded-3xl bg-linear-to-br from-teal-700 to-teal-950 p-5 text-white shadow-lg">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {eyebrow && <p className="text-sm opacity-80">{eyebrow}</p>}
          <h1 className="text-2xl font-bold break-words">{title}</h1>
        </div>
        {badge && <span className="shrink-0 rounded-full bg-white/20 px-3 py-1 text-sm font-semibold">{badge}</span>}
      </div>
      {children}
    </header>
  );
}

/** A figure inside a Hero. */
export function HeroStat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white/12 p-3">
      <p className="text-xs opacity-80">{label}</p>
      <p className="text-lg font-bold tabular-nums">{value}</p>
    </div>
  );
}

export function Bar({ value, max }: { value: number; max: number }) {
  return (
    <progress
      aria-hidden="true"
      className="h-2 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-white [&::-webkit-progress-bar]:bg-white/25 [&::-webkit-progress-value]:bg-white"
      value={value}
      max={Math.max(max, 1)}
    />
  );
}
