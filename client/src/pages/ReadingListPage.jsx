import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, BookMarked, LogIn, Trash2, X } from 'lucide-react'
import BookCover from '../components/BookCover'
import BorrowButton from '../components/BorrowButton'
import BorrowRequestsPanel from '../components/BorrowRequestsPanel'
import StateMessage from '../components/StateMessage'
import { useAuth } from '../context/AuthContext'
import { useReadingList } from '../context/ReadingListContext'
import { formatDate } from '../lib/book'
import { useResource } from '../lib/useResource'

const CONFIRM_WINDOW_MS = 4000

function ReadingListItem({ book, index, onRemove, action }) {
  return (
    <li
      data-testid="reading-list-item"
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
      className="glass group flex flex-col gap-3 rounded-2xl p-3 pr-4 animate-fade-up transition-colors hover:border-cyan-500/30 sm:p-4"
    >
      <div className="flex items-center gap-4 sm:gap-5">
      <Link
        to={`/books/${book.id}`}
        className="flex min-w-0 flex-1 items-center gap-4 sm:gap-5"
        aria-label={`${book.title} by ${book.author}`}
      >
        <BookCover
          book={book}
          compact
          decorative
          className="w-16 shrink-0 rounded-xl ring-1 ring-white/10 sm:w-20"
        />
        <span className="min-w-0 space-y-1">
          {book.genre && (
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              {book.genre.name}
            </span>
          )}
          <span className="line-clamp-2 block text-base font-semibold leading-snug transition-colors group-hover:text-cyan-100 sm:text-lg">
            {book.title}
          </span>
          <span className="block truncate text-sm text-slate-400">{book.author}</span>
          <span className="block truncate font-mono text-[11px] text-slate-500">
            {book.isbn}
            <span className="hidden sm:inline"> - saved {formatDate(book.savedAt)}</span>
          </span>
        </span>
      </Link>

      <button
        type="button"
        onClick={() => onRemove(book.id)}
        aria-label={`Remove ${book.title} from Reading List`}
        title="Remove from Reading List"
        className="press grid size-10 shrink-0 place-items-center rounded-xl border border-slate-700 text-slate-400 hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-200"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
      </div>
      <div className="border-t border-slate-800/80 pt-3">{action}</div>
    </li>
  )
}

export default function ReadingListPage() {
  const navigate = useNavigate()
  const { readingList, count, removeBook, clearList } = useReadingList()
  const { isAuthenticated, token } = useAuth()
  const borrow = useResource(isAuthenticated ? '/borrow-requests' : null, token)
  // Clearing needs a second click so a stray tap cannot wipe the list
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    if (!confirming) return
    const timer = setTimeout(() => setConfirming(false), CONFIRM_WINDOW_MS)
    return () => clearTimeout(timer)
  }, [confirming])

  const handleClear = () => {
    if (!confirming) {
      setConfirming(true)
      return
    }
    clearList()
    setConfirming(false)
  }

  const requestsPanel = isAuthenticated && (
    <BorrowRequestsPanel
      requests={borrow.data}
      loading={borrow.loading}
      error={borrow.error}
      token={token}
      onChanged={borrow.reload}
    />
  )

  if (count === 0) {
    return (
      <div className="space-y-12">
        <StateMessage
          tone="empty"
          icon={BookMarked}
          title="Your reading list is empty"
          description="Tap the bookmark on any book to save it here. Your list stays on this device between visits."
          actions={[{ label: 'Browse the catalog', onClick: () => navigate('/'), primary: true }]}
        />
        {requestsPanel}
      </div>
    )
  }

  // Newest saves first
  const books = [...readingList].reverse()

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 pt-2">
        <div className="space-y-3">
          <p className="inline-flex items-center gap-2 rounded-full border border-cyan-500/20 bg-cyan-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
            <BookMarked className="size-3.5" aria-hidden="true" />
            {isAuthenticated ? 'Saved to your account' : 'Guest list'}
          </p>
          <h1 className="text-4xl font-semibold leading-[1.05] sm:text-5xl">
            Reading <span className="text-gradient">list</span>
          </h1>
          <p className="text-slate-400" aria-live="polite">
            <span className="font-semibold text-slate-100">{count}</span>{' '}
            {count === 1 ? 'book' : 'books'} saved
          </p>
        </div>

        <button
          type="button"
          onClick={handleClear}
          className={`press inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold ${
            confirming
              ? 'border-rose-400/60 bg-rose-500/20 text-rose-100 shadow-[0_0_24px_-6px_rgb(244_63_94/0.7)]'
              : 'border-slate-700 bg-slate-800/60 text-slate-300 hover:border-rose-500/40 hover:text-rose-200'
          }`}
        >
          <Trash2 className="size-4" aria-hidden="true" />
          {confirming ? 'Click again to confirm' : 'Clear list'}
        </button>
      </header>

      {!isAuthenticated && (
        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl border-cyan-500/25 px-5 py-4 text-sm">
          <p className="flex items-center gap-2 text-slate-300">
            <LogIn className="size-4 text-cyan-300" aria-hidden="true" />
            Log in to keep these books with your account. They merge in automatically.
          </p>
          <Link
            to="/login"
            className="press inline-flex items-center gap-1.5 font-semibold text-cyan-300 hover:text-cyan-200"
          >
            Log in
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

      <ul className="grid gap-3 lg:grid-cols-2">
        {books.map((book, index) => (
          <ReadingListItem
            key={book.id}
            book={book}
            index={index}
            onRemove={removeBook}
            action={
              isAuthenticated ? (
                <BorrowButton
                  book={book}
                  requests={borrow.data}
                  token={token}
                  onChanged={borrow.reload}
                />
              ) : (
                <Link
                  to="/login"
                  state={{ from: { pathname: '/reading-list' } }}
                  className="press inline-flex items-center gap-1.5 text-sm font-semibold text-cyan-300 hover:text-cyan-200"
                >
                  <LogIn className="size-4" aria-hidden="true" />
                  Log in to request this book
                </Link>
              )
            }
          />
        ))}
      </ul>

      {requestsPanel}
    </div>
  )
}
