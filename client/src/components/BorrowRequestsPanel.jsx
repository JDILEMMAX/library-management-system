import { useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { ClipboardList, Coins, Loader2, X } from 'lucide-react'
import { API_URL, apiMessage, authConfig } from '../lib/api'
import { describeDue, formatFine } from '../lib/borrow'
import { formatDate } from '../lib/book'
import StatusBadge from './StatusBadge'

const CANCELLABLE = ['REQUESTED', 'APPROVED']

// The patron's own requests, newest first, with their status and any fine
export default function BorrowRequestsPanel({ requests, loading, error, token, onChanged }) {
  const [busyId, setBusyId] = useState(null)
  const [failure, setFailure] = useState(null)

  const cancel = async (id) => {
    setBusyId(id)
    setFailure(null)
    try {
      await axios.patch(
        `${API_URL}/borrow-requests/${id}`,
        { status: 'CANCELLED' },
        authConfig(token),
      )
      onChanged()
    } catch (err) {
      setFailure({ id, message: apiMessage(err) })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section aria-labelledby="requests-heading" className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <h2 id="requests-heading" className="text-2xl font-semibold">
          Borrow requests
        </h2>
        {requests && (
          <p className="font-mono text-sm text-slate-500">
            {requests.length} {requests.length === 1 ? 'request' : 'requests'}
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="glass rounded-2xl border-rose-500/30 px-5 py-4 text-sm text-rose-200">
          Could not load your borrow requests. Reload the page to try again.
        </p>
      )}

      {!error && !requests && loading && (
        <div aria-busy="true" className="space-y-3">
          {[0, 1].map((slot) => (
            <div key={slot} className="skeleton h-20 rounded-2xl" />
          ))}
        </div>
      )}

      {requests && requests.length === 0 && (
        <div className="glass-inset flex items-center gap-3 rounded-2xl p-5 text-sm text-slate-400">
          <ClipboardList className="size-5 text-slate-600" aria-hidden="true" />
          Nothing requested yet. Use Request to borrow on any saved book.
        </div>
      )}

      {requests && requests.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2">
          {requests.map((request) => (
            <li
              key={request.id}
              data-testid="borrow-request-item"
              className={`glass flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl p-4 ${
                request.status === 'CANCELLED' ? 'opacity-60' : ''
              }`}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <Link
                  to={`/books/${request.bookId}`}
                  className="line-clamp-2 font-semibold text-slate-100 transition-colors hover:text-cyan-200"
                >
                  {request.bookTitle}
                </Link>
                <p className="truncate text-sm text-slate-400">{request.bookAuthor}</p>
                <p className="font-mono text-[11px] text-slate-500">
                  Requested {formatDate(request.requestDate)}
                  {describeDue(request) && ` - ${describeDue(request)}`}
                </p>
                {request.fineAmount > 0 && (
                  <p
                    data-testid="fine-amount"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-xs font-semibold text-rose-200"
                  >
                    <Coins className="size-3.5" aria-hidden="true" />
                    Fine charged: {formatFine(request.fineAmount)}
                  </p>
                )}
                {failure?.id === request.id && (
                  <p role="alert" className="text-xs text-rose-300">
                    {failure.message}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={request.status} />
                {CANCELLABLE.includes(request.status) && (
                  <button
                    type="button"
                    onClick={() => cancel(request.id)}
                    disabled={busyId === request.id}
                    aria-label={`Cancel request for ${request.bookTitle}`}
                    className="press grid size-9 place-items-center rounded-lg border border-slate-700 text-slate-400 hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-200 disabled:opacity-50"
                  >
                    {busyId === request.id ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <X className="size-4" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
