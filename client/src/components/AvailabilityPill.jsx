import { getAvailability } from '../lib/book'

const TONES = {
  ok: {
    pill: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    dot: 'bg-emerald-400 shadow-[0_0_8px_rgb(52_211_153)] animate-pulse-dot',
  },
  low: {
    pill: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    dot: 'bg-amber-400 shadow-[0_0_8px_rgb(251_191_36)]',
  },
  out: {
    pill: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
    dot: 'bg-rose-400',
  },
}

export default function AvailabilityPill({ book, size = 'sm' }) {
  const { tone, label } = getAvailability(book)
  const styles = TONES[tone]
  const sizing = size === 'lg' ? 'px-3.5 py-1.5 text-sm' : 'px-2.5 py-1 text-xs'

  return (
    <span
      data-availability={tone}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-semibold ${sizing} ${styles.pill}`}
    >
      <span className={`size-1.5 rounded-full ${styles.dot}`} aria-hidden="true" />
      {label}
    </span>
  )
}
