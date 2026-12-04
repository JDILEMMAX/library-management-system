import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  SearchX,
  ServerCrash,
  WifiOff,
} from 'lucide-react'
import { API_URL, describeError } from '../lib/api'
import { sortBooks } from '../lib/book'
import BookCard from './BookCard'
import BookCardSkeleton from './BookCardSkeleton'
import StateMessage from './StateMessage'

const GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4'

function Pagination({ meta, onPageChange }) {
  const { page, totalPages } = meta
  if (totalPages <= 1) return null

  const buttonClass =
    'press inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:border-cyan-500/40 hover:text-cyan-100 disabled:pointer-events-none disabled:opacity-40'

  return (
    <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-3">
      <button
        type="button"
        className={buttonClass}
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        Previous
      </button>
      <span className="glass-inset rounded-xl px-4 py-2.5 font-mono text-sm text-slate-300">
        {page} / {totalPages}
      </span>
      <button
        type="button"
        className={buttonClass}
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        Next
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  )
}

export default function BookGrid({
  search,
  genreId,
  sortBy,
  sortOrder,
  page,
  limit,
  onPageChange,
  onResetFilters,
}) {
  // Sort is applied on the client, so only these four params reach the API
  const requestKey = JSON.stringify([genreId, search, page, limit])
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ key: null, data: null, error: null })

  useEffect(() => {
    const controller = new AbortController()
    const key = JSON.stringify([requestKey, attempt])

    axios
      .get(`${API_URL}/books`, {
        params: { genreId: genreId ?? undefined, search: search || undefined, page, limit },
        signal: controller.signal,
      })
      .then((response) => setResult({ key, data: response.data, error: null }))
      .catch((error) => {
        if (axios.isCancel(error)) return
        setResult({ key, data: null, error: describeError(error) })
      })

    // A newer request supersedes this one, so a slow response can never overwrite fresh results
    return () => controller.abort()
  }, [requestKey, attempt, genreId, search, page, limit])

  const currentKey = JSON.stringify([requestKey, attempt])
  const isCurrent = result.key === currentKey
  const isLoading = !isCurrent
  const error = isCurrent ? result.error : null
  // Keep showing the previous results while the next ones load
  const data = result.data

  const books = useMemo(
    () => (data ? sortBooks(data.data, sortBy, sortOrder) : []),
    [data, sortBy, sortOrder],
  )

  const retry = () => setAttempt((value) => value + 1)

  if (error) {
    const copy = {
      network: {
        icon: WifiOff,
        title: 'Cannot reach the library server',
        description: `The catalog API at ${API_URL} did not respond. Check that the backend is running and try again.`,
      },
      'rate-limited': {
        icon: ServerCrash,
        title: 'Too many requests',
        description: 'The server asked us to slow down. Wait a few seconds and try again.',
      },
      server: {
        icon: ServerCrash,
        title: 'The catalog hit a snag',
        description: 'The server returned an unexpected error. Try again in a moment.',
      },
      'not-found': {
        icon: ServerCrash,
        title: 'That request was rejected',
        description: 'The catalog could not understand the current filters. Reset them and try again.',
      },
    }[error.kind]

    return (
      <StateMessage
        role="alert"
        tone="error"
        icon={copy.icon}
        title={copy.title}
        description={copy.description}
        actions={[
          { label: 'Try again', onClick: retry, icon: RefreshCw, primary: true },
          { label: 'Reset filters', onClick: onResetFilters },
        ]}
      />
    )
  }

  if (!data) {
    return (
      <div className={GRID} aria-busy="true" aria-label="Loading books">
        {Array.from({ length: limit }, (_, index) => (
          <BookCardSkeleton key={index} />
        ))}
      </div>
    )
  }

  const { meta } = data

  if (books.length === 0) {
    const filtered = Boolean(search) || genreId !== null
    const pastEnd = meta.total > 0 && page > 1
    return (
      <StateMessage
        tone="empty"
        icon={SearchX}
        title={pastEnd ? 'That page is empty' : 'No books found'}
        description={
          pastEnd
            ? 'There are no more results past this point.'
            : filtered
              ? 'Nothing on the shelves matches your search and genre. Try a different spelling or clear the filters.'
              : 'The catalog is empty right now. Check back soon.'
        }
        actions={
          pastEnd
            ? [{ label: 'Back to first page', onClick: () => onPageChange(1), primary: true }]
            : filtered
              ? [{ label: 'Clear filters', onClick: onResetFilters, primary: true }]
              : []
        }
      />
    )
  }

  return (
    <section aria-label="Book catalog">
      <div className="mb-4 flex items-center justify-between text-sm text-slate-400">
        <p aria-live="polite">
          <span className="font-semibold text-slate-100">{meta.total}</span>{' '}
          {meta.total === 1 ? 'title' : 'titles'}
        </p>
        {isLoading && (
          <span className="inline-flex items-center gap-2 text-cyan-300">
            <span className="size-1.5 animate-pulse-dot rounded-full bg-cyan-300" />
            Updating
          </span>
        )}
      </div>

      <div
        className={`${GRID} transition-opacity duration-300 ${
          isLoading ? 'pointer-events-none opacity-50' : 'opacity-100'
        }`}
        aria-busy={isLoading}
      >
        {books.map((book, index) => (
          <BookCard key={book.id} book={book} index={index} />
        ))}
      </div>

      <Pagination meta={meta} onPageChange={onPageChange} />
    </section>
  )
}
