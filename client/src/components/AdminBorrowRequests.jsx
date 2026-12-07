import { useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import {
  BookCheck,
  CheckCircle2,
  Coins,
  HandHelping,
  Loader2,
  PackageCheck,
  XCircle,
} from 'lucide-react'
import { API_URL, apiMessage, authConfig } from '../lib/api'
import { formatDate } from '../lib/book'
import { describeDue, estimateFine, formatFine } from '../lib/borrow'
import StatusBadge from './StatusBadge'

const FILTERS = ['ALL', 'REQUESTED', 'APPROVED', 'BORROWED', 'OVERDUE', 'RETURNED', 'CANCELLED']
const LOAN_OPTIONS = [7, 14, 21, 28]

const label = (status) => status.charAt(0) + status.slice(1).toLowerCase()

function ActionButton({ icon: Icon, children, onClick, busy, tone = 'neutral' }) {
  const styles = {
    primary: 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 hover:shadow-glow-cyan',
    success: 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 hover:shadow-glow-emerald',
    neutral:
      'border border-slate-700 bg-slate-800/60 text-slate-200 hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-200',
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className={`press inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold disabled:pointer-events-none disabled:opacity-60 ${styles[tone]}`}
    >
      {busy ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <Icon className="size-4" aria-hidden="true" />
      )}
      {children}
    </button>
  )
}

function RequestRow({ request, token, onChanged }) {
  const [busy, setBusy] = useState(null)
  const [message, setMessage] = useState('')
  const [loanDays, setLoanDays] = useState(14)

  const move = async (status, extra = {}) => {
    setBusy(status)
    setMessage('')
    try {
      await axios.patch(
        `${API_URL}/admin/borrow-requests/${request.id}`,
        { status, ...extra },
        authConfig(token),
      )
      onChanged()
    } catch (error) {
      setMessage(apiMessage(error))
    } finally {
      setBusy(null)
    }
  }

  const late = ['BORROWED', 'OVERDUE'].includes(request.status) && estimateFine(request.dueDate) > 0
  const stock = request.book?.availableCopies

  return (
    <li
      data-testid="admin-request"
      data-request-id={request.id}
      className="glass space-y-3 rounded-2xl p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 space-y-1">
          <Link
            to={`/books/${request.bookId}`}
            className="line-clamp-2 text-lg font-semibold leading-snug text-slate-100 transition-colors hover:text-cyan-200"
          >
            {request.bookTitle}
          </Link>
          <p className="text-sm text-slate-400">{request.bookAuthor}</p>
        </div>
        <StatusBadge status={request.status} />
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">Patron</dt>
          <dd className="truncate font-medium text-slate-200" title={request.user.email}>
            {request.user.name}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">Requested</dt>
          <dd className="font-mono text-slate-300">{formatDate(request.requestDate)}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">Timeline</dt>
          <dd className="font-mono text-slate-300">{describeDue(request) || 'Not started'}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
            {request.status === 'RETURNED' ? 'Fine charged' : 'Copies on shelf'}
          </dt>
          <dd
            className={`font-mono ${
              request.status === 'RETURNED' && request.fineAmount > 0 ? 'text-rose-300' : 'text-slate-300'
            }`}
            data-testid={request.status === 'RETURNED' ? 'fine-charged' : undefined}
          >
            {request.status === 'RETURNED' ? formatFine(request.fineAmount) : stock}
          </dd>
        </div>
      </dl>

      {late && (
        <p
          data-testid="late-estimate"
          className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200"
        >
          <Coins className="size-4 shrink-0" aria-hidden="true" />
          Past due. Returning now charges {formatFine(estimateFine(request.dueDate))}
        </p>
      )}

      {['REQUESTED', 'APPROVED', 'BORROWED', 'OVERDUE'].includes(request.status) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
          {request.status === 'REQUESTED' && (
            <>
              <ActionButton
                icon={CheckCircle2}
                tone="primary"
                busy={busy === 'APPROVED'}
                onClick={() => move('APPROVED')}
              >
                Approve
              </ActionButton>
              <ActionButton icon={XCircle} busy={busy === 'CANCELLED'} onClick={() => move('CANCELLED')}>
                Decline
              </ActionButton>
            </>
          )}
          {request.status === 'APPROVED' && (
            <>
              <label className="flex items-center gap-2 text-sm text-slate-400">
                Loan
                <select
                  value={loanDays}
                  onChange={(event) => setLoanDays(Number(event.target.value))}
                  aria-label={`Loan length for ${request.bookTitle}`}
                  className="rounded-lg border border-slate-700 bg-slate-950/60 px-2 py-1.5 text-sm text-slate-100 [color-scheme:dark]"
                >
                  {LOAN_OPTIONS.map((days) => (
                    <option key={days} value={days}>
                      {days} days
                    </option>
                  ))}
                </select>
              </label>
              <ActionButton
                icon={HandHelping}
                tone="primary"
                busy={busy === 'BORROWED'}
                onClick={() => move('BORROWED', { loanDays })}
              >
                Mark borrowed
              </ActionButton>
              <ActionButton icon={XCircle} busy={busy === 'CANCELLED'} onClick={() => move('CANCELLED')}>
                Cancel
              </ActionButton>
            </>
          )}
          {['BORROWED', 'OVERDUE'].includes(request.status) && (
            <ActionButton
              icon={PackageCheck}
              tone="success"
              busy={busy === 'RETURNED'}
              onClick={() => move('RETURNED')}
            >
              Mark returned
            </ActionButton>
          )}
        </div>
      )}

      {message && (
        <p role="alert" className="text-sm text-rose-300">
          {message}
        </p>
      )}
    </li>
  )
}

export default function AdminBorrowRequests({ requests, loading, error, token, onChanged }) {
  const [filter, setFilter] = useState('ALL')

  if (error) {
    return (
      <p role="alert" className="glass rounded-2xl border-rose-500/30 px-5 py-4 text-sm text-rose-200">
        Could not load borrow requests. Reload the page to try again.
      </p>
    )
  }
  if (!requests) {
    return (
      <div aria-busy={loading} className="space-y-3">
        {[0, 1, 2].map((slot) => (
          <div key={slot} className="skeleton h-36 rounded-2xl" />
        ))}
      </div>
    )
  }

  const counts = requests.reduce((tally, request) => {
    tally[request.status] = (tally[request.status] ?? 0) + 1
    return tally
  }, {})
  const visible = filter === 'ALL' ? requests : requests.filter((request) => request.status === filter)

  return (
    <div className="space-y-5">
      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
        {FILTERS.map((status) => {
          const active = filter === status
          const total = status === 'ALL' ? requests.length : (counts[status] ?? 0)
          return (
            <button
              key={status}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(status)}
              className={`press inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold ${
                active
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                  : 'border-slate-700 bg-slate-900/50 text-slate-400 hover:text-slate-100'
              }`}
            >
              {status === 'ALL' ? 'All' : label(status)}
              <span className="rounded-full bg-slate-800 px-1.5 font-mono text-[11px] text-slate-300">{total}</span>
            </button>
          )
        })}
      </div>

      {visible.length === 0 ? (
        <div className="glass-inset flex items-center gap-3 rounded-2xl p-6 text-sm text-slate-400">
          <BookCheck className="size-5 text-slate-600" aria-hidden="true" />
          No requests with this status.
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((request) => (
            <RequestRow key={request.id} request={request} token={token} onChanged={onChanged} />
          ))}
        </ul>
      )}
    </div>
  )
}
