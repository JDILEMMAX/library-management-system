import { ArrowDownAZ, ArrowUpAZ } from 'lucide-react'

const FIELDS = [
  { value: 'title', label: 'Title' },
  { value: 'author', label: 'Author' },
]

export default function SortControls({ sortBy, sortOrder, onSortByChange, onToggleOrder }) {
  const descending = sortOrder === 'desc'
  const OrderIcon = descending ? ArrowDownAZ : ArrowUpAZ

  return (
    <div className="flex items-center gap-2">
      <span className="hidden text-xs font-semibold uppercase tracking-widest text-slate-500 sm:inline">
        Sort by
      </span>
      <div
        role="group"
        aria-label="Sort field"
        className="glass-inset inline-flex rounded-xl p-1"
      >
        {FIELDS.map(({ value, label }) => {
          const active = sortBy === value
          return (
            <button
              key={value}
              type="button"
              onClick={() => onSortByChange(value)}
              aria-pressed={active}
              className={`press rounded-lg px-3.5 py-1.5 text-sm font-semibold ${
                active
                  ? 'bg-cyan-500/20 text-cyan-100 shadow-[inset_0_0_0_1px_rgb(34_211_238/0.4)]'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>
      <button
        type="button"
        onClick={onToggleOrder}
        aria-label={descending ? 'Sorted Z to A. Switch to A to Z' : 'Sorted A to Z. Switch to Z to A'}
        title={descending ? 'Z to A' : 'A to Z'}
        className="press glass-inset grid size-10 place-items-center rounded-xl text-emerald-300 hover:border-emerald-500/40 hover:text-emerald-200"
      >
        <OrderIcon className="size-5" aria-hidden="true" />
      </button>
    </div>
  )
}
