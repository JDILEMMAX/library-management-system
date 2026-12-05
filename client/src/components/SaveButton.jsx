import { Bookmark, BookmarkCheck } from 'lucide-react'
import { useReadingList } from '../context/ReadingListContext'

// Toggles a book in the reading list. "icon" floats over a cover, "full" carries a label
export default function SaveButton({ book, variant = 'icon', className = '' }) {
  const { isSaved, toggleBook } = useReadingList()
  const saved = isSaved(book.id)
  const Icon = saved ? BookmarkCheck : Bookmark

  if (variant === 'full') {
    return (
      <button
        type="button"
        onClick={() => toggleBook(book)}
        aria-pressed={saved}
        title={saved ? 'Remove from Reading List' : 'Save to Reading List'}
        className={`press group inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold ${
          saved
            ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 shadow-glow-emerald hover:bg-emerald-500/25'
            : 'border-cyan-500/40 bg-cyan-500 text-slate-950 hover:bg-cyan-400 hover:shadow-glow-cyan'
        } ${className}`}
      >
        <Icon key={String(saved)} className="size-4 animate-pop" aria-hidden="true" />
        {saved ? 'Saved' : 'Save to Reading List'}
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={() => toggleBook(book)}
      aria-pressed={saved}
      aria-label={`Save ${book.title} to Reading List`}
      title={saved ? 'Saved. Click to remove' : 'Save to Reading List'}
      className={`press grid size-9 place-items-center rounded-full border backdrop-blur-md transition-colors ${
        saved
          ? 'border-emerald-400/60 bg-emerald-500/25 text-emerald-200 shadow-glow-emerald'
          : 'border-white/10 bg-slate-950/70 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200'
      } ${className}`}
    >
      <Icon key={String(saved)} className="size-4 animate-pop" aria-hidden="true" />
    </button>
  )
}
