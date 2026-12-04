import { Check, RefreshCw } from 'lucide-react'

function Pill({ active, onClick, children, count }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`press group inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold ${
        active
          ? 'border-cyan-400/60 bg-gradient-to-r from-cyan-500/25 to-emerald-500/20 text-cyan-100 shadow-glow-cyan'
          : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:-translate-y-0.5 hover:border-slate-600 hover:text-slate-100'
      }`}
    >
      <span
        className={`grid overflow-hidden transition-all duration-300 ${
          active ? 'w-4 opacity-100' : 'w-0 opacity-0'
        }`}
      >
        <Check className="size-4 text-emerald-300" strokeWidth={3} aria-hidden="true" />
      </span>
      {children}
      {typeof count === 'number' && (
        <span
          className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none ${
            active ? 'bg-cyan-400/20 text-cyan-200' : 'bg-slate-800 text-slate-500'
          }`}
        >
          {count}
        </span>
      )}
    </button>
  )
}

export default function GenreFilter({ genres, status, selectedId, onSelect, onRetry }) {
  return (
    <div
      role="group"
      aria-label="Filter by genre"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
    >
      <Pill active={selectedId === null} onClick={() => onSelect(null)}>
        All genres
      </Pill>

      {status === 'loading' &&
        [72, 96, 84, 104].map((width) => (
          <div
            key={width}
            aria-hidden="true"
            style={{ width }}
            className="skeleton h-[38px] shrink-0 rounded-full"
          />
        ))}

      {status === 'ready' &&
        genres.map((genre) => (
          <Pill
            key={genre.id}
            active={selectedId === genre.id}
            onClick={() => onSelect(genre.id)}
            count={genre._count?.books}
          >
            {genre.name}
          </Pill>
        ))}

      {status === 'error' && (
        <button
          type="button"
          onClick={onRetry}
          className="press inline-flex shrink-0 items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-sm font-semibold text-rose-300 hover:bg-rose-500/20"
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Genres unavailable. Retry
        </button>
      )}
    </div>
  )
}
