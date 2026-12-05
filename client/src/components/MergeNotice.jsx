import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { BookmarkCheck, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const VISIBLE_MS = 8000

// Toast confirming that a guest's saved books were folded into their account on login
export default function MergeNotice() {
  const { mergeNotice, dismissMergeNotice } = useAuth()

  useEffect(() => {
    if (!mergeNotice) return
    const timer = setTimeout(dismissMergeNotice, VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [mergeNotice, dismissMergeNotice])

  if (!mergeNotice) return null
  const { added, total } = mergeNotice

  return (
    <div
      role="status"
      data-testid="merge-notice"
      className="glass-strong fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md items-start gap-3 rounded-2xl border-emerald-400/30 p-4 shadow-glow-emerald animate-fade-up md:bottom-6"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-300">
        <BookmarkCheck className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-slate-100">
          {added} guest {added === 1 ? 'book' : 'books'} added to your account
        </p>
        <p className="mt-0.5 text-slate-400">
          Your reading list now holds {total} {total === 1 ? 'title' : 'titles'}.{' '}
          <Link
            to="/reading-list"
            onClick={dismissMergeNotice}
            className="font-semibold text-cyan-300 hover:text-cyan-200"
          >
            View list
          </Link>
        </p>
      </div>
      <button
        type="button"
        onClick={dismissMergeNotice}
        aria-label="Dismiss"
        className="press grid size-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
