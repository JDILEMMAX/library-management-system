// Full class names are listed so Tailwind can detect them at build time
const TONES = {
  REQUESTED: {
    label: 'Requested',
    box: 'border-amber-400/40 bg-amber-500/10 text-amber-200',
    dot: 'bg-amber-300',
  },
  APPROVED: {
    label: 'Approved',
    box: 'border-cyan-400/40 bg-cyan-500/10 text-cyan-200',
    dot: 'bg-cyan-300',
  },
  BORROWED: {
    label: 'Borrowed',
    box: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200',
    dot: 'bg-emerald-300',
  },
  OVERDUE: {
    label: 'Overdue',
    box: 'border-rose-400/50 bg-rose-500/15 text-rose-200',
    dot: 'bg-rose-300 animate-pulse-dot',
  },
  RETURNED: {
    label: 'Returned',
    box: 'border-slate-500/40 bg-slate-500/10 text-slate-300',
    dot: 'bg-slate-400',
  },
  CANCELLED: {
    label: 'Cancelled',
    box: 'border-slate-600/40 bg-slate-700/20 text-slate-400',
    dot: 'bg-slate-500',
  },
  CONFIRMED: {
    label: 'Confirmed',
    box: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200',
    dot: 'bg-emerald-300',
  },
}

// One badge for both borrow request and booking statuses
export default function StatusBadge({ status }) {
  const tone = TONES[status] ?? TONES.CANCELLED

  return (
    <span
      data-status={status}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ${tone.box}`}
    >
      <span className={`size-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
      {tone.label}
    </span>
  )
}
