/** A coloured initial, so that names are quick to find. Decoration only. */
const TONES = [
  "bg-teal-100 text-teal-800",
  "bg-amber-100 text-amber-800",
  "bg-sky-100 text-sky-800",
  "bg-rose-100 text-rose-800",
  "bg-violet-100 text-violet-800",
  "bg-lime-100 text-lime-800",
];

export function Avatar({ name }: { name: string }) {
  const letters = [...new Intl.Segmenter().segment(name.trim())];
  const tone = TONES[[...name].reduce((sum, c) => sum + c.codePointAt(0)!, 0) % TONES.length];
  return (
    <span
      aria-hidden="true"
      className={`flex size-11 shrink-0 items-center justify-center rounded-full text-lg font-bold ${tone}`}
    >
      {letters[0]?.segment.toUpperCase()}
    </span>
  );
}
